import { handleOptions } from '../_shared/cors.ts'
import {
  ApiError,
  errorResponse,
  json,
  readJson,
  requireMethod,
} from '../_shared/http.ts'
import { adminClient, requireUser } from '../_shared/supabase.ts'
import { requiredUuid } from '../_shared/validation.ts'

interface ApplicationRow {
  id: string
  job_id: string
  worker_id: string
  resume_path: string | null
}

interface JobRow {
  id: string
  posted_by: string | null
  organization_id: string | null
}

const SIGNED_URL_TTL_SECONDS = 60

Deno.serve(async (request) => {
  const preflight = handleOptions(request)
  if (preflight) return preflight

  try {
    requireMethod(request, ['POST'])

    const { user } = await requireUser(request)
    const body = await readJson(request)
    const applicationId = requiredUuid(body, 'application_id')

    const admin = adminClient()

    const { data: application, error } = await admin
      .from('applications')
      .select('id, job_id, worker_id, resume_path')
      .eq('id', applicationId)
      .maybeSingle<ApplicationRow>()

    if (error) {
      console.error('resume-download-url application lookup failed', error)
      throw new ApiError(500, 'Could not load this application.', 'lookup_failed')
    }
    if (!application) {
      throw new ApiError(404, 'Application not found.', 'not_found')
    }
    if (!application.resume_path) {
      throw new ApiError(404, 'No resume is attached to this application.', 'no_resume')
    }

    let allowed = application.worker_id === user.id

    if (!allowed) {
      const { data: job } = await admin
        .from('jobs')
        .select('id, posted_by, organization_id')
        .eq('id', application.job_id)
        .maybeSingle<JobRow>()

      if (job?.posted_by === user.id) {
        allowed = true
      } else if (job?.organization_id) {
        const { data: organization } = await admin
          .from('organizations')
          .select('owner_id')
          .eq('id', job.organization_id)
          .maybeSingle<{ owner_id: string }>()
        allowed = organization?.owner_id === user.id
      }
    }

    if (!allowed) {
      throw new ApiError(
        403,
        'You cannot access this resume.',
        'not_application_party',
      )
    }

    const { data: signed, error: signError } = await admin.storage
      .from('resumes')
      .createSignedUrl(application.resume_path, SIGNED_URL_TTL_SECONDS)

    if (signError || !signed) {
      console.error('resume-download-url signing failed', signError)
      throw new ApiError(
        500,
        'Could not prepare the download. Try again.',
        'sign_failed',
      )
    }

    return json(request, {
      signed_url: signed.signedUrl,
      expires_in: SIGNED_URL_TTL_SECONDS,
    })
  } catch (error) {
    return errorResponse(request, error)
  }
})
