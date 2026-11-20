import { handleOptions } from '../_shared/cors.ts'
import {
  ApiError,
  errorResponse,
  json,
  readJson,
  requireMethod,
} from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { requiredUuid, stringField } from '../_shared/validation.ts'

const DEMO_MESSAGE =
  'These listings are demo content, not real vacancies. Applications to demo jobs are not delivered.'

interface JobRow {
  id: string
  status: string
  is_demo: boolean
  posted_by: string | null
  organization_id: string | null
}

interface ProfileRow {
  role: string
}

Deno.serve(async (request) => {
  const preflight = handleOptions(request)
  if (preflight) return preflight

  try {
    requireMethod(request, ['POST'])

    const { user, client } = await requireUser(request)
    const body = await readJson(request)

    const jobId = requiredUuid(body, 'job_id')
    const coverNote = stringField(body, 'cover_note', { max: 4000 })
    const resumePath = stringField(body, 'resume_path', { max: 300 })

    if (
      resumePath !== undefined &&
      resumePath !== null &&
      !resumePath.startsWith(`${user.id}/`)
    ) {
      throw new ApiError(
        400,
        'resume_path must point at a file you uploaded.',
        'invalid_input',
      )
    }

    const admin = adminClient()

    const { data: job, error: jobError } = await admin
      .from('jobs')
      .select('id, status, is_demo, posted_by, organization_id')
      .eq('id', jobId)
      .maybeSingle<JobRow>()

    if (jobError) {
      console.error('apply-to-job job lookup failed', jobError)
      throw new ApiError(500, 'Could not load this job.', 'lookup_failed')
    }
    if (!job) throw new ApiError(404, 'Job not found.', 'not_found')
    if (job.status !== 'published') {
      throw new ApiError(409, 'This job is not accepting applications.', 'job_closed')
    }
    if (job.is_demo) throw new ApiError(409, DEMO_MESSAGE, 'demo_job')

    let ownsJob = job.posted_by === user.id
    if (!ownsJob && job.organization_id) {
      const { data: organization } = await admin
        .from('organizations')
        .select('owner_id')
        .eq('id', job.organization_id)
        .maybeSingle<{ owner_id: string }>()
      ownsJob = organization?.owner_id === user.id
    }
    if (ownsJob) {
      throw new ApiError(
        409,
        'You cannot apply to a job you posted.',
        'own_job',
      )
    }

    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle<ProfileRow>()

    if (profileError) {
      console.error('apply-to-job profile lookup failed', profileError)
      throw new ApiError(500, 'Could not load your profile.', 'lookup_failed')
    }
    if (!profile) {
      throw new ApiError(403, 'Complete your profile before applying.', 'no_profile')
    }
    if (profile.role !== 'worker') {
      throw new ApiError(
        403,
        'Only worker accounts can apply to jobs.',
        'employer_account',
      )
    }

    const { data: application, error } = await client
      .from('applications')
      .insert({
        job_id: jobId,
        worker_id: user.id,
        cover_note: coverNote ?? null,
        resume_path: resumePath ?? null,
      })
      .select('id, job_id, worker_id, cover_note, resume_path, status, created_at')
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new ApiError(
          409,
          'You have already applied to this job.',
          'already_applied',
        )
      }
      console.error('apply-to-job insert failed', error)
      throw new ApiError(400, 'Could not submit this application.', 'insert_failed')
    }

    return json(request, { application }, 201)
  } catch (error) {
    return errorResponse(request, error)
  }
})
