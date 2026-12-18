import { getSupabase, isSupabaseConfigured } from './supabase'
import { parseAssistantPlan, type AssistantPlan } from './assistant'

export interface AgentContext {
  pathname: string
  signedIn: boolean
  role: string
}

export type AgentStatus = 'ok' | 'busy' | 'offline'

export interface AgentResult {
  plan: AssistantPlan | null
  status: AgentStatus
}

const AGENT_PROMPT = `You are the Skill Connect site agent. You control the site for the user and answer short questions about it. Return ONLY one JSON object with no markdown: {"reply":"...","actions":[...]}.

Site facts: Skill Connect is a marketplace for everyday work. Workers find jobs at /jobs, search people at /workers, read or write reviews at /reviews, and manage saved jobs, applications and their profile at /account. Employers post a job at /employer/jobs/new and review jobs and applicants at /employer.

Allowed actions (use at most 3):
{"type":"navigate","to":"/"|"/jobs"|"/workers"|"/reviews"|"/account"|"/employer"|"/employer/jobs/new"|"/sign-in"|"/about"}
{"type":"search_jobs","q":string,"category":slug,"location":string,"arrangement":"remote"|"hybrid"|"on-site","employment":"full-time"|"part-time"|"contract"|"freelance"|"temporary"|"internship"|"gig","experience":"none"|"entry"|"mid"|"senior","sort":"relevance"|"recent"|"pay-high"|"pay-low"|"title"}
{"type":"find_workers","keyword":string,"skill":string,"location":string,"availability":string}
{"type":"open_job","query":string}
{"type":"open_worker","query":string}
{"type":"set_theme","theme":"light"|"dark"}
{"type":"save_job","query":string} or {"type":"unsave_job","query":string}
{"type":"sign_out"}
{"type":"prefill_job","draft":{"title":string,"description":string,"category":slug,"location":string,"workArrangement":"remote"|"hybrid"|"on-site","employmentType":string,"experienceLevel":string,"payMin":string,"payCurrency":"INR"|"USD"|"EUR","payPeriod":string}}
{"type":"back"}
{"type":"scroll","to":"top"|"bottom"|"up"|"down"}

Category slugs: engineering, design, construction, healthcare, hospitality, retail, logistics, education, finance, marketing, cleaning, electrical, plumbing, automotive, media, administration.

Rules:
- The reply must be one short sentence in plain English.
- Never invent jobs, people, pay or profile details. Use an action to search or open a page.
- Do not publish a job. prefill_job only opens a draft for the user to review.
- Do not ask for passwords, keys or private data.
- If the command is unclear or is a general question, return a short reply and an empty actions list.
- Never return code, HTML or external URLs.`

let edgeAvailable = isSupabaseConfigured

function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

function readOpenAiContent(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> })
    .choices
  const content = choices?.[0]?.message?.content
  return typeof content === 'string' ? content : null
}

async function askEdge(
  message: string,
  context: AgentContext,
  timeoutMs: number,
): Promise<AgentResult> {
  const sb = getSupabase()
  if (!sb) {
    edgeAvailable = false
    return { plan: null, status: 'offline' }
  }

  try {
    const timeout = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), timeoutMs),
    )
    const result = await Promise.race([
      sb.functions.invoke('site-assistant', {
        body: { message, context },
      }),
      timeout,
    ])
    if (!result || result.error || !result.data) {
      edgeAvailable = false
      return { plan: null, status: 'offline' }
    }

    const data = result.data as { ai?: boolean; reply?: unknown; actions?: unknown }
    if (!data.ai) {
      // The function is live but has no model key. Use the public agent.
      edgeAvailable = false
      return { plan: null, status: 'offline' }
    }
    const plan = parseAssistantPlan({ reply: data.reply, actions: data.actions })
    return plan ? { plan, status: 'ok' } : { plan: null, status: 'offline' }
  } catch {
    edgeAvailable = false
    return { plan: null, status: 'offline' }
  }
}

const PUBLIC_MODELS = ['openai-fast', 'gpt-oss-20b', 'openai']

async function askPublicModel(
  model: string,
  message: string,
  context: AgentContext,
  timeoutMs: number,
): Promise<AgentResult> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 400,
        referrer: 'skill-connect',
        messages: [
          { role: 'system', content: AGENT_PROMPT },
          {
            role: 'user',
            content: [
              `Current page: ${context.pathname}`,
              `Signed in: ${context.signedIn ? 'yes' : 'no'}`,
              `Role: ${context.role}`,
              `Command: ${message}`,
            ].join('\n'),
          },
        ],
      }),
    })

    if (response.status === 402 || response.status === 429) {
      return { plan: null, status: 'busy' }
    }
    if (!response.ok) return { plan: null, status: 'offline' }

    const payload: unknown = await response.json().catch(() => null)
    const content = readOpenAiContent(payload)
    if (!content) return { plan: null, status: 'offline' }
    const plan = parseAssistantPlan(extractJson(content))
    return plan ? { plan, status: 'ok' } : { plan: null, status: 'offline' }
  } catch {
    return { plan: null, status: 'offline' }
  } finally {
    window.clearTimeout(timer)
  }
}

async function askPublicAgent(
  message: string,
  context: AgentContext,
  timeoutMs: number,
): Promise<AgentResult> {
  const perTry = Math.min(timeoutMs, 9000)
  let sawBusy = false

  for (const model of PUBLIC_MODELS) {
    const result = await askPublicModel(model, message, context, perTry)
    if (result.status === 'ok' && result.plan) return result
    if (result.status === 'busy') sawBusy = true
  }

  return { plan: null, status: sawBusy ? 'busy' : 'offline' }
}

/**
 * The site's AI agent. It turns a spoken command into a short reply and a
 * validated list of site actions. It tries the Supabase proxy first (when a
 * model key is configured) and falls back to a public keyless model. When no
 * model answers it reports "busy" (rate limited) or "offline" (unreachable).
 */
export async function askSiteAgent(
  message: string,
  context: AgentContext,
  timeoutMs = 14000,
): Promise<AgentResult> {
  if (edgeAvailable) {
    const edgeResult = await askEdge(message, context, timeoutMs)
    if (edgeResult.status === 'ok' && edgeResult.plan) return edgeResult
  }
  return askPublicAgent(message, context, timeoutMs)
}
