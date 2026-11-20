import { handleOptions } from '../_shared/cors.ts'
import {
  ApiError,
  errorResponse,
  json,
  readJson,
  requireMethod,
} from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { stringField } from '../_shared/validation.ts'

const ALLOWED_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

Deno.serve(async (request) => {
  const preflight = handleOptions(request)
  if (preflight) return preflight

  try {
    requireMethod(request, ['POST'])

    const { user } = await requireUser(request)
    const body = await readJson(request)

    const fileName = stringField(body, 'file_name', {
      required: true,
      max: 200,
    }) as string

    const baseName = fileName.split(/[\\/]/).pop() ?? ''
    if (baseName !== fileName) {
      throw new ApiError(400, 'file_name cannot contain a path.', 'invalid_input')
    }

    const extension = baseName.includes('.')
      ? baseName.split('.').pop()?.toLowerCase()
      : undefined
    if (!extension || !ALLOWED_TYPES[extension]) {
      throw new ApiError(
        400,
        'Resumes must be a PDF, DOC or DOCX file.',
        'unsupported_type',
      )
    }

    const declaredType = stringField(body, 'content_type', { max: 120 })
    if (declaredType && declaredType !== ALLOWED_TYPES[extension]) {
      throw new ApiError(
        400,
        'content_type does not match the file extension.',
        'unsupported_type',
      )
    }

    const path = `${user.id}/${crypto.randomUUID()}.${extension}`
    const admin = adminClient()

    const { data, error } = await admin.storage
      .from('resumes')
      .createSignedUploadUrl(path)

    if (error || !data) {
      console.error('resume-upload-url signing failed', error)
      throw new ApiError(
        500,
        'Could not prepare the upload. Try again.',
        'sign_failed',
      )
    }

    return json(request, {
      path: data.path,
      token: data.token,
      signed_url: data.signedUrl,
      expires_in: 7200,
    })
  } catch (error) {
    return errorResponse(request, error)
  }
})
