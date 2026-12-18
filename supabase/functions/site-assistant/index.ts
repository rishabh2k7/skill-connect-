import { handleOptions } from '../_shared/cors.ts'
import {
  ApiError,
  errorResponse,
  json,
  readJson,
  requireMethod,
} from '../_shared/http.ts'

const SYSTEM_PROMPT = `You are the Skill Connect site assistant. Turn the user's command into a short reply and a list of site actions. Return ONLY JSON, with no markdown: {"reply":"...","actions":[...]}. Use at most 4 actions.

Allowed actions:
1. {"type":"navigate","to":"/"} or "/jobs", "/workers", "/reviews", "/account", "/employer", "/employer/jobs/new", "/sign-in", "/about"
2. {"type":"search_jobs","q":string,"category":slug,"location":string,"arrangement":"remote"|"hybrid"|"on-site","employment":"full-time"|"part-time"|"contract"|"freelance"|"temporary"|"internship"|"gig","experience":"none"|"entry"|"mid"|"senior","sort":"relevance"|"recent"|"pay-high"|"pay-low"|"title"}
3. {"type":"find_workers","keyword":string,"skill":string,"location":string,"availability":string}
4. {"type":"open_job","query":string}
5. {"type":"open_worker","query":string}
6. {"type":"set_theme","theme":"light"|"dark"}
7. {"type":"save_job","query":string} or {"type":"unsave_job","query":string}
8. {"type":"sign_out"}
9. {"type":"prefill_job","draft":{"title":string,"description":string,"category":slug,"location":string,"workArrangement":"remote"|"hybrid"|"on-site","employmentType":"full-time"|"part-time"|"contract"|"freelance"|"temporary"|"internship"|"gig","experienceLevel":"none"|"entry"|"mid"|"senior","payMin":string,"payCurrency":"INR"|"USD"|"EUR","payPeriod":"hour"|"day"|"week"|"month"|"year"|"project"}}
10. {"type":"back"}
11. {"type":"scroll","to":"top"|"bottom"|"up"|"down"}

Category slugs: engineering, design, construction, healthcare, hospitality, retail, logistics, education, finance, marketing, cleaning, electrical, plumbing, automotive, media, administration.

Rules:
- The reply must be one or two short sentences in plain English.
- Never invent jobs, people, pay or profile details. Use an action to look things up or open a page.
- Do not publish a job. prefill_job only opens a draft for the user to review.
- Do not ask for passwords, keys, payment details or private data.
- If the command is unclear, return a reply that offers examples and an empty actions list.
- Never return code, HTML or external URLs.`

function readMessage(body: Record<string, unknown>): string {
  const value = body.message
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError(400, 'message is required.', 'invalid_input')
  }
  return value.trim().slice(0, 500)
}

function readContext(body: Record<string, unknown>): {
  pathname: string
  signedIn: boolean
  role: string
} {
  const raw = body.context
  const context =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}

  const pathname =
    typeof context.pathname === 'string' && context.pathname.startsWith('/')
      ? context.pathname.slice(0, 80)
      : '/'
  const role =
    context.role === 'worker' || context.role === 'employer'
      ? context.role
      : 'guest'

  return { pathname, signedIn: context.signedIn === true, role }
}

async function askModel(
  request: Request,
  message: string,
  context: { pathname: string; signedIn: boolean; role: string },
): Promise<Response> {
  const apiKey = Deno.env.get('AI_API_KEY')
  if (!apiKey) {
    return json(request, { ai: false, reply: '', actions: [] })
  }

  const base = (Deno.env.get('AI_BASE_URL') ?? 'https://api.openai.com/v1').replace(
    /\/+$/,
    '',
  )
  const model = Deno.env.get('AI_MODEL') ?? 'gpt-4o-mini'

  const userContext = [
    `Current page: ${context.pathname}`,
    `Signed in: ${context.signedIn ? 'yes' : 'no'}`,
    `Role: ${context.role}`,
    `Command: ${message}`,
  ].join('\n')

  let response: Response
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 600,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContext },
        ],
      }),
    })
  } catch (error) {
    console.error('site-assistant model request failed', error)
    return json(request, { ai: false, reply: '', actions: [] })
  }

  if (!response.ok) {
    console.error('site-assistant model returned', response.status)
    return json(request, { ai: false, reply: '', actions: [] })
  }

  const payload = (await response.json().catch(() => null)) as
    | { choices?: Array<{ message?: { content?: unknown } }> }
    | null
  const content = payload?.choices?.[0]?.message?.content

  if (typeof content !== 'string') {
    return json(request, { ai: false, reply: '', actions: [] })
  }

  const start = content.indexOf('{')
  const end = content.lastIndexOf('}')
  if (start === -1 || end <= start) {
    return json(request, { ai: false, reply: '', actions: [] })
  }

  let plan: unknown
  try {
    plan = JSON.parse(content.slice(start, end + 1))
  } catch {
    return json(request, { ai: false, reply: '', actions: [] })
  }

  if (typeof plan !== 'object' || plan === null || Array.isArray(plan)) {
    return json(request, { ai: false, reply: '', actions: [] })
  }

  const candidate = plan as Record<string, unknown>
  return json(request, {
    ai: true,
    reply: typeof candidate.reply === 'string' ? candidate.reply.slice(0, 700) : '',
    actions: Array.isArray(candidate.actions)
      ? candidate.actions.slice(0, 5)
      : [],
  })
}

Deno.serve(async (request) => {
  const preflight = handleOptions(request)
  if (preflight) return preflight

  try {
    requireMethod(request, ['POST'])
    const body = await readJson(request)
    const message = readMessage(body)
    const context = readContext(body)
    return await askModel(request, message, context)
  } catch (error) {
    return errorResponse(request, error)
  }
})
