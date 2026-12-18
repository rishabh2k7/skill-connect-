import { env, pipeline } from '@huggingface/transformers'

const MODEL_ID = 'onnx-community/whisper-tiny.en'
const TARGET_RATE = 16000

type Transcriber = (
  audio: Float32Array,
  options?: Record<string, unknown>,
) => Promise<{ text?: string } | Array<{ text?: string }>>

export interface VoiceProgress {
  percent?: number
  file?: string
}

let transcriberPromise: Promise<Transcriber> | null = null

export function loadVoiceModel(
  onProgress?: (progress: VoiceProgress) => void,
): Promise<Transcriber> {
  if (transcriberPromise) return transcriberPromise

  transcriberPromise = (async () => {
    env.allowLocalModels = false
    env.useBrowserCache = true

    const wasm = env.backends.onnx.wasm as { numThreads?: number } | undefined
    if (wasm) {
      wasm.numThreads = window.crossOriginIsolated
        ? Math.min(4, navigator.hardwareConcurrency || 1)
        : 1
    }

    const voice = await pipeline('automatic-speech-recognition', MODEL_ID, {
      dtype: 'q8',
      progress_callback: (progress: {
        status?: string
        file?: string
        progress?: number
      }) => {
        if (progress.status !== 'progress' || typeof progress.progress !== 'number') {
          return
        }
        onProgress?.({
          percent: Math.max(0, Math.min(100, Math.round(progress.progress))),
          file: progress.file,
        })
      },
    })

    return voice as unknown as Transcriber
  })().catch((error) => {
    transcriberPromise = null
    throw error
  })

  return transcriberPromise
}

async function decodeToMono16k(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer()
  const context = new AudioContext()

  let decoded: AudioBuffer
  try {
    decoded = await context.decodeAudioData(arrayBuffer)
  } finally {
    await context.close().catch(() => {})
  }

  if (!decoded.duration) throw new Error('The recording was empty.')

  const frames = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE))
  const offline = new OfflineAudioContext(1, frames, TARGET_RATE)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()

  const rendered = await offline.startRendering()
  return rendered.getChannelData(0)
}

export async function transcribeAudio(
  blob: Blob,
  onProgress?: (progress: VoiceProgress) => void,
): Promise<string> {
  const audio = await decodeToMono16k(blob)
  const transcriber = await loadVoiceModel(onProgress)
  const result = await transcriber(audio)
  const text = Array.isArray(result) ? result[0]?.text : result.text
  return tidyTranscript((text ?? '').trim())
}

/** Collapses a sentence that the small model repeated on noise or silence. */
function tidyTranscript(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim()
  const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean)
  if (sentences.length < 3) return trimmed
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const first = normalize(sentences[0])
  if (first && sentences.every((sentence) => normalize(sentence) === first)) {
    return sentences[0]
  }
  return trimmed
}

function requestMicrophone(ms: number): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    let settled = false

    const timer = window.setTimeout(() => {
      settled = true
      reject(new DOMException('Microphone permission timed out.', 'TimeoutError'))
    }, ms)

    navigator.mediaDevices.getUserMedia({ audio: true }).then(
      (stream) => {
        window.clearTimeout(timer)
        if (settled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        settled = true
        resolve(stream)
      },
      (error) => {
        window.clearTimeout(timer)
        if (!settled) {
          settled = true
          reject(error)
        }
      },
    )
  })
}

export function stopMicrophone(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}

/** Asks for the microphone first, so a blocked mic fails before the model download. */
export async function openMicrophone(timeoutMs = 20000): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not supported in this browser.')
  }

  if (navigator.permissions?.query) {
    try {
      const permission = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      })
      if (permission.state === 'denied') {
        throw new DOMException('Microphone access is blocked.', 'NotAllowedError')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError') {
        throw error
      }
    }
  }

  const stream = await requestMicrophone(timeoutMs)
  const track = stream.getAudioTracks()[0]
  if (!track) {
    stopMicrophone(stream)
    throw new DOMException('No microphone was found.', 'NotFoundError')
  }
  return stream
}

/**
 * Records one spoken command. It stops early when the speaker goes quiet, and
 * always stops at durationMs.
 */
export async function recordCommand(
  stream: MediaStream,
  durationMs: number,
  signal: AbortSignal,
): Promise<Blob> {
  if (signal.aborted) {
    throw new DOMException('Recording was cancelled.', 'AbortError')
  }

  const track = stream.getAudioTracks()[0]
  if (!track || track.readyState === 'ended') {
    throw new DOMException('The microphone stopped.', 'NotReadableError')
  }

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Audio recording is not supported in this browser.')
  }

  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : ''
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []

  let audioContext: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let samples: Float32Array<ArrayBuffer> | null = null

  try {
    audioContext = new AudioContext()
    if (audioContext.state === 'suspended') {
      await audioContext.resume().catch(() => undefined)
    }
    const source = audioContext.createMediaStreamSource(stream)
    analyser = audioContext.createAnalyser()
    analyser.fftSize = 1024
    source.connect(analyser)
    samples = new Float32Array(analyser.fftSize)
  } catch {
    analyser = null
    samples = null
    if (audioContext) {
      void audioContext.close().catch(() => undefined)
      audioContext = null
    }
  }

  return await new Promise<Blob>((resolve, reject) => {
    let finished = false
    let monitor = 0
    const useAnalyser = Boolean(analyser && samples)
    const minMs = Math.min(1400, durationMs)
    const silenceMs = 850
    let speechStarted = false
    let lastVoiceAt = 0
    let noiseFloor = 0.01
    const startedAt = performance.now()

    const stop = () => {
      if (!finished && recorder.state === 'recording') recorder.stop()
    }

    const onAbort = () => stop()
    signal.addEventListener('abort', onAbort, { once: true })

    const maxTimer = window.setTimeout(stop, durationMs)

    const cleanup = () => {
      window.clearTimeout(maxTimer)
      window.clearInterval(monitor)
      signal.removeEventListener('abort', onAbort)
      if (audioContext) {
        void audioContext.close().catch(() => undefined)
        audioContext = null
      }
    }

    if (analyser && samples) {
      monitor = window.setInterval(() => {
        if (finished || recorder.state !== 'recording' || !analyser || !samples) return
        analyser.getFloatTimeDomainData(samples)
        let sum = 0
        for (let index = 0; index < samples.length; index++) {
          sum += samples[index] * samples[index]
        }
        const rms = Math.sqrt(sum / samples.length)
        const now = performance.now()
        const elapsed = now - startedAt

        // Learn the room noise for the first 300 ms, then listen just above it.
        if (elapsed < 300) {
          noiseFloor = Math.min(0.025, Math.max(0.001, rms))
          return
        }

        const threshold = Math.max(0.003, Math.min(0.03, noiseFloor * 2.5))
        if (rms > threshold) {
          speechStarted = true
          lastVoiceAt = now
        }
        if (speechStarted && elapsed > minMs && now - lastVoiceAt > silenceMs) {
          stop()
        }
      }, 70)
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }

    recorder.onerror = () => {
      if (finished) return
      finished = true
      cleanup()
      reject(new Error('The recording failed.'))
    }

    recorder.onstop = () => {
      if (finished) return
      finished = true
      cleanup()
      if (useAnalyser && !speechStarted) {
        reject(new DOMException('No speech was detected.', 'NoSpeechError'))
        return
      }
      if (!chunks.length) {
        reject(new Error('No audio was captured.'))
        return
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
    }

    if (signal.aborted) {
      finished = true
      cleanup()
      reject(new DOMException('Recording was cancelled.', 'AbortError'))
      return
    }

    try {
      recorder.start(120)
    } catch (error) {
      finished = true
      cleanup()
      reject(error)
    }
  })
}
