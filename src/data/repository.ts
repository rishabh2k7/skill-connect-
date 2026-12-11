import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import type {
  Application,
  ApplicationStatus,
  Job,
  SearchResult,
  WorkerProfile,
} from './types'
import { categories, demoJobs, demoWorkers } from './demo'
import type { Category } from './types'
import type { SearchFilters } from '../lib/search'

export const DEMO_NOTICE =
  'These listings are demo content, not real vacancies. Applications to demo jobs are not delivered.'

function score(job: Job, terms: string[]): number {
  if (!terms.length) return 1
  const hay = `${job.title} ${job.description} ${job.company_name ?? ''} ${job.location ?? ''} ${job.category ?? ''}`.toLowerCase()
  return terms.reduce((total, term) => {
    if (!hay.includes(term)) return total
    const weight = job.title.toLowerCase().includes(term) ? 3 : 1
    return total + weight
  }, 0)
}

function sortJobs(jobs: Job[], sort: SearchFilters['sort']): Job[] {
  const list = [...jobs]
  switch (sort) {
    case 'recent':
      return list.sort((a, b) => b.created_at.localeCompare(a.created_at))
    case 'pay-high':
      return list.sort((a, b) => (b.pay_max ?? b.pay_min ?? 0) - (a.pay_max ?? a.pay_min ?? 0))
    case 'pay-low':
      return list.sort(
        (a, b) => (a.pay_min ?? a.pay_max ?? Number.MAX_SAFE_INTEGER) - (b.pay_min ?? b.pay_max ?? Number.MAX_SAFE_INTEGER),
      )
    case 'title':
      return list.sort((a, b) => a.title.localeCompare(b.title))
    default:
      return list
  }
}

export async function getCategories(): Promise<Category[]> {
  const sb = getSupabase()
  if (sb) {
    const { data, error } = await sb.from('categories').select('*').order('sort')
    if (!error && data?.length) return data as Category[]
  }
  return categories
}

export async function searchJobs(filters: SearchFilters): Promise<SearchResult> {
  const terms = filters.q.toLowerCase().split(/\s+/).filter(Boolean)

  if (isSupabaseConfigured) {
    const sb = getSupabase()
    if (sb) {
      let query = sb.from('jobs').select('*', { count: 'exact' }).eq('status', 'published')
      if (filters.category) query = query.eq('category', filters.category)
      if (filters.location) query = query.ilike('location', `%${filters.location}%`)
      if (filters.arrangement) query = query.eq('work_arrangement', filters.arrangement)
      if (filters.employment) query = query.eq('employment_type', filters.employment)
      if (filters.experience) query = query.eq('experience_level', filters.experience)
      if (filters.q) {
        query = query.textSearch('search', filters.q.trim(), { type: 'websearch' })
      }
      const { data, error, count } = await query
      if (!error && data) {
        return {
          jobs: sortJobs(data as Job[], filters.sort),
          total: count ?? data.length,
          source: 'supabase',
        }
      }
    }
  }

  const matched = demoJobs
    .filter((j) => j.status === 'published')
    .filter((j) => (filters.category ? j.category === filters.category : true))
    .filter((j) => (filters.location ? j.location?.toLowerCase().includes(filters.location.toLowerCase()) : true))
    .filter((j) => (filters.arrangement ? j.work_arrangement === filters.arrangement : true))
    .filter((j) => (filters.employment ? j.employment_type === filters.employment : true))
    .filter((j) => (filters.experience ? j.experience_level === filters.experience : true))
    .map((j) => ({ job: j, hits: score(j, terms) }))
    .filter(({ hits }) => (terms.length ? hits > 0 : true))

  const ordered =
    filters.sort === 'relevance'
      ? matched.sort((a, b) => b.hits - a.hits).map((m) => m.job)
      : sortJobs(matched.map((m) => m.job), filters.sort)

  return { jobs: ordered, total: ordered.length, source: 'demo' }
}

export async function getJob(id: string): Promise<Job | null> {
  const sb = getSupabase()
  if (sb) {
    const { data, error } = await sb.from('jobs').select('*').eq('id', id).single()
    if (!error && data) return data as Job
  }
  return demoJobs.find((j) => j.id === id) ?? null
}

export async function getJobsByCategory(slug: string): Promise<Job[]> {
  const res = await searchJobs({
    q: '',
    category: slug,
    location: '',
    arrangement: '',
    employment: '',
    experience: '',
    sort: 'recent',
    page: 1,
  })
  return res.jobs
}

export async function listWorkers(filters: {
  skill?: string
  keyword?: string
  location?: string
  availability?: string
} = {}): Promise<WorkerProfile[]> {
  const sb = getSupabase()
  if (sb) {
    let query = sb
      .from('worker_profiles')
      .select('*, profiles(display_name)')
      .eq('is_public', true)
    if (filters.location) query = query.ilike('location', `%${filters.location}%`)
    const { data, error } = await query
    if (!error && data) {
      let rows = (
        data as Array<WorkerProfile & { profiles?: { display_name: string | null } }>
      ).map((row) => ({
        ...row,
        display_name: row.display_name ?? row.profiles?.display_name ?? null,
      }))
      if (filters.skill) rows = rows.filter((w) => w.skills.some((s) => s.toLowerCase().includes(filters.skill!.toLowerCase())))
      if (filters.keyword) {
        const k = filters.keyword.toLowerCase()
        rows = rows.filter(
          (w) =>
            (w.headline ?? '').toLowerCase().includes(k) ||
            (w.bio ?? '').toLowerCase().includes(k) ||
            w.skills.some((s) => s.toLowerCase().includes(k)),
        )
      }
      if (filters.availability) {
        rows = rows.filter((w) => (w.availability ?? '').toLowerCase().includes(filters.availability!.toLowerCase()))
      }
      return rows
    }
  }

  let rows = demoWorkers.filter((w) => w.is_public)
  if (filters.location) rows = rows.filter((w) => w.location?.toLowerCase().includes(filters.location!.toLowerCase()))
  if (filters.skill) rows = rows.filter((w) => w.skills.some((s) => s.toLowerCase().includes(filters.skill!.toLowerCase())))
  if (filters.keyword) {
    const k = filters.keyword.toLowerCase()
    rows = rows.filter(
      (w) =>
        (w.headline ?? '').toLowerCase().includes(k) ||
        (w.bio ?? '').toLowerCase().includes(k) ||
        w.skills.some((s) => s.toLowerCase().includes(k)),
    )
  }
  if (filters.availability) {
    rows = rows.filter((w) => (w.availability ?? '').toLowerCase().includes(filters.availability!.toLowerCase()))
  }
  return rows
}

export async function getWorker(id: string): Promise<WorkerProfile | null> {
  const sb = getSupabase()
  if (sb) {
    const { data, error } = await sb
      .from('worker_profiles')
      .select('*, profiles(display_name)')
      .eq('id', id)
      .maybeSingle()
    if (!error && data) {
      const row = data as WorkerProfile & { profiles?: { display_name: string | null } }
      return { ...row, display_name: row.display_name ?? row.profiles?.display_name ?? null }
    }
  }
  return demoWorkers.find((w) => w.id === id) ?? null
}

export async function allSkills(): Promise<string[]> {
  const set = new Set<string>()
  for (const w of demoWorkers) w.skills.forEach((s) => set.add(s))
  return [...set].sort()
}

// ---------------------------------------------------------------------------
// Authenticated actions and account data
// ---------------------------------------------------------------------------

function requireSupabase() {
  const sb = getSupabase()
  if (!sb) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.',
    )
  }
  return sb
}

async function invokeFunction<T>(
  name: string,
  body: object,
): Promise<T> {
  const sb = requireSupabase()
  const { data, error } = await sb.functions.invoke(name, { body })
  if (!error) return data as T

  let message = error.message || 'The request failed.'
  const context = (error as { context?: Response }).context
  if (context) {
    try {
      const payload = (await context.clone().json()) as {
        error?: { message?: string }
      }
      if (payload?.error?.message) message = payload.error.message
    } catch {
      // Keep the transport message when the body is not JSON.
    }
  }
  throw new Error(message)
}

export interface SavedJobRow {
  job_id: string
  created_at: string
  job: Job | null
}

export async function getSavedJobs(userId: string): Promise<Job[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('saved_jobs')
    .select('job_id, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const ids = ((data ?? []) as SavedJobRow[]).map((row) => row.job_id)
  if (!ids.length) return []

  const { data: jobs, error: jobsError } = await sb
    .from('jobs')
    .select('*')
    .in('id', ids)
  if (jobsError) throw new Error(jobsError.message)

  const byId = new Map(((jobs ?? []) as Job[]).map((job) => [job.id, job]))
  return ids
    .map((id) => byId.get(id))
    .filter((job): job is Job => Boolean(job))
}

export async function isJobSaved(userId: string, jobId: string): Promise<boolean> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('saved_jobs')
    .select('job_id')
    .eq('user_id', userId)
    .eq('job_id', jobId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return Boolean(data)
}

export async function saveJob(userId: string, jobId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('saved_jobs')
    .insert({ user_id: userId, job_id: jobId })
  if (error && error.code !== '23505') throw new Error(error.message)
}

export async function unsaveJob(userId: string, jobId: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('saved_jobs')
    .delete()
    .eq('user_id', userId)
    .eq('job_id', jobId)
  if (error) throw new Error(error.message)
}

export interface ApplicationWithJob extends Application {
  job: Job | null
}

export async function getMyApplication(
  jobId: string,
  workerId: string,
): Promise<Application | null> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('applications')
    .select('*')
    .eq('job_id', jobId)
    .eq('worker_id', workerId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Application | null) ?? null
}

export async function getMyApplications(
  workerId: string,
): Promise<ApplicationWithJob[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('applications')
    .select('*')
    .eq('worker_id', workerId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const applications = (data ?? []) as Application[]
  if (!applications.length) return []

  const { data: jobs, error: jobsError } = await sb
    .from('jobs')
    .select('*')
    .in('id', applications.map((application) => application.job_id))
  if (jobsError) throw new Error(jobsError.message)

  const byId = new Map(((jobs ?? []) as Job[]).map((job) => [job.id, job]))
  return applications.map((application) => ({
    ...application,
    job: byId.get(application.job_id) ?? null,
  }))
}

export async function applyToJob(input: {
  jobId: string
  coverNote?: string
  resumePath?: string | null
}): Promise<Application> {
  const result = await invokeFunction<{ application: Application }>(
    'apply-to-job',
    {
      job_id: input.jobId,
      cover_note: input.coverNote ?? null,
      resume_path: input.resumePath ?? null,
    },
  )
  return result.application
}

export async function uploadResume(file: File): Promise<string> {
  const slot = await invokeFunction<{ path: string; token: string }>(
    'resume-upload-url',
    { file_name: file.name, content_type: file.type || undefined },
  )
  const sb = requireSupabase()
  const { error } = await sb.storage
    .from('resumes')
    .uploadToSignedUrl(slot.path, slot.token, file)
  if (error) throw new Error(error.message)
  return slot.path
}

export async function getResumeUrl(applicationId: string): Promise<string> {
  const result = await invokeFunction<{ signed_url: string }>(
    'resume-download-url',
    { application_id: applicationId },
  )
  return result.signed_url
}

export async function getEmployerJobs(userId: string): Promise<Job[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('jobs')
    .select('*')
    .eq('posted_by', userId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as Job[]
}

export async function getApplicationCounts(
  jobIds: string[],
): Promise<Record<string, number>> {
  if (!jobIds.length) return {}
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('applications')
    .select('job_id')
    .in('job_id', jobIds)
  if (error) throw new Error(error.message)

  const counts: Record<string, number> = {}
  for (const row of (data ?? []) as Array<{ job_id: string }>) {
    counts[row.job_id] = (counts[row.job_id] ?? 0) + 1
  }
  return counts
}

export interface JobApplicant extends Application {
  worker_name: string | null
  headline: string | null
  skills: string[]
  location: string | null
  availability: string | null
}

export async function getJobApplications(
  jobId: string,
): Promise<JobApplicant[]> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('applications')
    .select('*')
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)

  const applications = (data ?? []) as Application[]
  if (!applications.length) return []

  const workerIds = [...new Set(applications.map((application) => application.worker_id))]

  const [{ data: profiles, error: profilesError }, { data: workerProfiles }] =
    await Promise.all([
      sb.from('profiles').select('id, display_name').in('id', workerIds),
      sb
        .from('worker_profiles')
        .select('id, headline, skills, location, availability')
        .in('id', workerIds),
    ])

  if (profilesError) throw new Error(profilesError.message)

  const names = new Map(
    ((profiles ?? []) as Array<{ id: string; display_name: string | null }>).map(
      (profile) => [profile.id, profile.display_name],
    ),
  )
  const details = new Map(
    (
      (workerProfiles ?? []) as Array<{
        id: string
        headline: string | null
        skills: string[] | null
        location: string | null
        availability: string | null
      }>
    ).map((profile) => [profile.id, profile]),
  )

  return applications.map((application) => {
    const detail = details.get(application.worker_id)
    return {
      ...application,
      worker_name: names.get(application.worker_id) ?? null,
      headline: detail?.headline ?? null,
      skills: detail?.skills ?? [],
      location: detail?.location ?? null,
      availability: detail?.availability ?? null,
    }
  })
}

export async function updateApplicationStatus(
  applicationId: string,
  status: ApplicationStatus,
): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('applications')
    .update({ status })
    .eq('id', applicationId)
  if (error) throw new Error(error.message)
}

export async function getOwnWorkerProfile(
  userId: string,
): Promise<WorkerProfile | null> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('worker_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as WorkerProfile | null) ?? null
}

export interface WorkerProfileInput {
  headline: string | null
  bio: string | null
  skills: string[]
  location: string | null
  availability: string | null
  is_public: boolean
  resume_path?: string | null
}

export async function saveWorkerProfile(
  userId: string,
  input: WorkerProfileInput,
): Promise<WorkerProfile> {
  const sb = requireSupabase()
  const { data, error } = await sb
    .from('worker_profiles')
    .upsert({ id: userId, ...input }, { onConflict: 'id' })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data as WorkerProfile
}

export async function updateDisplayName(
  userId: string,
  displayName: string,
): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', userId)
  if (error) throw new Error(error.message)
}

export interface JobInput {
  title: string
  description: string
  company_name?: string | null
  category?: string | null
  location?: string | null
  work_arrangement?: string | null
  employment_type?: string | null
  experience_level?: string | null
  pay_min?: number | null
  pay_max?: number | null
  pay_currency?: string
  pay_period?: string | null
  responsibilities?: string[]
  requirements?: string[]
  status?: 'draft' | 'published' | 'closed'
}

export async function createJob(input: JobInput): Promise<Job> {
  const result = await invokeFunction<{ job: Job }>('manage-job', input)
  return result.job
}

export async function updateJob(
  jobId: string,
  input: Partial<JobInput>,
): Promise<Job> {
  const result = await invokeFunction<{ job: Job }>('manage-job', {
    job_id: jobId,
    ...input,
  })
  return result.job
}
