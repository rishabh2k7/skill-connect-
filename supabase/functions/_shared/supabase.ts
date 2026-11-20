import {
  createClient,
  type SupabaseClient,
  type User,
} from 'npm:@supabase/supabase-js@2'
import { ApiError } from './http.ts'

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new ApiError(500, `Missing ${name} in the function environment.`, 'misconfigured')
  return value
}

/** Service-role client. Never send this to the browser and never use it
 *  before an explicit authorization check. */
export function adminClient(): SupabaseClient {
  return createClient(
    requiredEnv('SUPABASE_URL'),
    requiredEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
}

/** RLS-scoped client that acts as the calling user. */
export function userClient(accessToken: string): SupabaseClient {
  return createClient(
    requiredEnv('SUPABASE_URL'),
    requiredEnv('SUPABASE_ANON_KEY'),
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    },
  )
}

export interface AuthContext {
  user: User
  token: string
  client: SupabaseClient
}

export async function requireUser(request: Request): Promise<AuthContext> {
  const header = request.headers.get('Authorization') ?? ''
  const token = header.replace(/^Bearer\s+/i, '').trim()

  if (!token) {
    throw new ApiError(401, 'Sign in to continue.', 'missing_token')
  }

  const client = userClient(token)
  const { data, error } = await client.auth.getUser(token)

  if (error || !data.user) {
    throw new ApiError(401, 'Your session has expired. Sign in again.', 'invalid_token')
  }

  return { user: data.user, token, client }
}
