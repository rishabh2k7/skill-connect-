import { handleOptions } from '../_shared/cors.ts'
import {
  ApiError,
  errorResponse,
  json,
  readJson,
  requireMethod,
} from '../_shared/http.ts'
import { requireUser } from '../_shared/supabase.ts'
import {
  currencyField,
  EMPLOYMENT_TYPES,
  enumField,
  EXPERIENCE_LEVELS,
  JOB_STATUSES,
  numberField,
  PAY_PERIODS,
  requiredUuid,
  stringArrayField,
  stringField,
  WORK_ARRANGEMENTS,
} from '../_shared/validation.ts'

interface JobRow {
  id: string
  posted_by: string | null
  organization_id: string | null
}

interface OrganizationRow {
  id: string
  owner_id: string
  name: string
}

interface ProfileRow {
  role: string
}

async function requireEmployer(client: Awaited<ReturnType<typeof requireUser>>['client'], userId: string) {
  const { data: profile, error } = await client
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle<ProfileRow>()

  if (error) {
    console.error('manage-job profile lookup failed', error)
    throw new ApiError(500, 'Could not load your profile.', 'lookup_failed')
  }
  if (!profile || profile.role !== 'employer') {
    throw new ApiError(
      403,
      'Only employer accounts can manage jobs.',
      'employer_only',
    )
  }
}

function optionalOrganizationId(body: Record<string, unknown>): string | null {
  if (body.organization_id === undefined || body.organization_id === null) {
    return null
  }
  return requiredUuid(body, 'organization_id')
}

async function createJob(
  request: Request,
  context: Awaited<ReturnType<typeof requireUser>>,
  body: Record<string, unknown>,
) {
  await requireEmployer(context.client, context.user.id)

  const status = enumField(body, 'status', JOB_STATUSES) ?? 'draft'
  if (status === 'closed') {
    throw new ApiError(
      400,
      'New jobs can start as draft or published.',
      'invalid_input',
    )
  }

  const title = stringField(body, 'title', { required: true, min: 3, max: 160 }) as string
  const description = stringField(body, 'description', {
    required: true,
    min: 20,
    max: 20000,
  }) as string

  const organizationId = optionalOrganizationId(body)
  let organization: OrganizationRow | null = null

  if (organizationId) {
    const { data, error } = await context.client
      .from('organizations')
      .select('id, owner_id, name')
      .eq('id', organizationId)
      .maybeSingle<OrganizationRow>()

    if (error) {
      console.error('manage-job organization lookup failed', error)
      throw new ApiError(500, 'Could not load this organization.', 'lookup_failed')
    }
    if (!data) throw new ApiError(404, 'Organization not found.', 'not_found')
    if (data.owner_id !== context.user.id) {
      throw new ApiError(
        403,
        'You do not own this organization.',
        'not_organization_owner',
      )
    }
    organization = data
  }

  const { data: job, error } = await context.client
    .from('jobs')
    .insert({
      posted_by: context.user.id,
      organization_id: organizationId,
      company_name:
        stringField(body, 'company_name', { max: 120 }) ?? organization?.name ?? null,
      title,
      description,
      responsibilities: stringArrayField(body, 'responsibilities') ?? [],
      requirements: stringArrayField(body, 'requirements') ?? [],
      category: stringField(body, 'category', { max: 64 }),
      location: stringField(body, 'location', { max: 120 }),
      work_arrangement: enumField(body, 'work_arrangement', WORK_ARRANGEMENTS) ?? null,
      employment_type: enumField(body, 'employment_type', EMPLOYMENT_TYPES) ?? null,
      experience_level: enumField(body, 'experience_level', EXPERIENCE_LEVELS) ?? null,
      pay_min: numberField(body, 'pay_min') ?? null,
      pay_max: numberField(body, 'pay_max') ?? null,
      pay_currency: currencyField(body) ?? 'INR',
      pay_period: enumField(body, 'pay_period', PAY_PERIODS) ?? null,
      status,
    })
    .select('*')
    .single()

  if (error) {
    console.error('manage-job insert failed', error)
    if (error.code === '23503') {
      throw new ApiError(400, 'Category or organization not found.', 'invalid_reference')
    }
    throw new ApiError(400, 'Could not create this job.', 'insert_failed')
  }

  return json(request, { job }, 201)
}

async function updateJob(
  request: Request,
  context: Awaited<ReturnType<typeof requireUser>>,
  body: Record<string, unknown>,
) {
  await requireEmployer(context.client, context.user.id)

  const jobId = requiredUuid(body, 'job_id')

  const { data: job, error: jobError } = await context.client
    .from('jobs')
    .select('id, posted_by, organization_id')
    .eq('id', jobId)
    .maybeSingle<JobRow>()

  if (jobError) {
    console.error('manage-job job lookup failed', jobError)
    throw new ApiError(500, 'Could not load this job.', 'lookup_failed')
  }
  if (!job) throw new ApiError(404, 'Job not found.', 'not_found')

  let allowed = job.posted_by === context.user.id
  if (!allowed && job.organization_id) {
    const { data: organization } = await context.client
      .from('organizations')
      .select('owner_id')
      .eq('id', job.organization_id)
      .maybeSingle<{ owner_id: string }>()
    allowed = organization?.owner_id === context.user.id
  }
  if (!allowed) {
    throw new ApiError(403, 'You cannot edit this job.', 'not_job_owner')
  }

  const patch: Record<string, unknown> = {}

  const title = stringField(body, 'title', { min: 3, max: 160 })
  if (title !== undefined) {
    if (title === null) throw new ApiError(400, 'title cannot be empty.', 'invalid_input')
    patch.title = title
  }

  const description = stringField(body, 'description', { min: 20, max: 20000 })
  if (description !== undefined) {
    if (description === null) {
      throw new ApiError(400, 'description cannot be empty.', 'invalid_input')
    }
    patch.description = description
  }

  const status = enumField(body, 'status', JOB_STATUSES)
  if (status !== undefined) {
    if (status === null) throw new ApiError(400, 'status cannot be empty.', 'invalid_input')
    patch.status = status
  }

  const companyName = stringField(body, 'company_name', { max: 120 })
  if (companyName !== undefined) patch.company_name = companyName

  const category = stringField(body, 'category', { max: 64 })
  if (category !== undefined) patch.category = category

  const location = stringField(body, 'location', { max: 120 })
  if (location !== undefined) patch.location = location

  const arrangement = enumField(body, 'work_arrangement', WORK_ARRANGEMENTS)
  if (arrangement !== undefined) patch.work_arrangement = arrangement

  const employment = enumField(body, 'employment_type', EMPLOYMENT_TYPES)
  if (employment !== undefined) patch.employment_type = employment

  const experience = enumField(body, 'experience_level', EXPERIENCE_LEVELS)
  if (experience !== undefined) patch.experience_level = experience

  const payMin = numberField(body, 'pay_min')
  if (payMin !== undefined) patch.pay_min = payMin

  const payMax = numberField(body, 'pay_max')
  if (payMax !== undefined) patch.pay_max = payMax

  const currency = currencyField(body)
  if (currency !== undefined) patch.pay_currency = currency

  const payPeriod = enumField(body, 'pay_period', PAY_PERIODS)
  if (payPeriod !== undefined) patch.pay_period = payPeriod

  const responsibilities = stringArrayField(body, 'responsibilities')
  if (responsibilities !== undefined) patch.responsibilities = responsibilities

  const requirements = stringArrayField(body, 'requirements')
  if (requirements !== undefined) patch.requirements = requirements

  if (Object.keys(patch).length === 0) {
    throw new ApiError(400, 'No supported fields were provided.', 'no_changes')
  }

  const { data: updated, error } = await context.client
    .from('jobs')
    .update(patch)
    .eq('id', jobId)
    .select('*')
    .single()

  if (error) {
    console.error('manage-job update failed', error)
    if (error.code === '23503') {
      throw new ApiError(400, 'Category not found.', 'invalid_reference')
    }
    throw new ApiError(400, 'Could not update this job.', 'update_failed')
  }

  return json(request, { job: updated })
}

Deno.serve(async (request) => {
  const preflight = handleOptions(request)
  if (preflight) return preflight

  try {
    requireMethod(request, ['POST', 'PATCH'])

    const context = await requireUser(request)
    const body = await readJson(request)

    if (request.method === 'POST') {
      return await createJob(request, context, body)
    }
    return await updateJob(request, context, body)
  } catch (error) {
    return errorResponse(request, error)
  }
})
