import { corsHeaders } from './cors.ts'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, message: string, code = 'request_failed') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function json(
  request: Request,
  body: unknown,
  status = 200,
): Response {
  const headers = corsHeaders(request)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(body), { status, headers })
}

export function errorResponse(request: Request, error: unknown): Response {
  if (error instanceof ApiError) {
    return json(
      request,
      { error: { code: error.code, message: error.message } },
      error.status,
    )
  }

  console.error('Unhandled function error', error)
  return json(
    request,
    { error: { code: 'internal_error', message: 'Something went wrong.' } },
    500,
  )
}

export function requireMethod(request: Request, methods: string[]): void {
  if (!methods.includes(request.method)) {
    throw new ApiError(405, `Method ${request.method} is not allowed.`, 'method_not_allowed')
  }
}

export async function readJson(
  request: Request,
): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON.', 'invalid_json')
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ApiError(400, 'Request body must be a JSON object.', 'invalid_json')
  }

  return body as Record<string, unknown>
}
