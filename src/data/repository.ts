import { getSupabase, isSupabaseConfigured } from '../lib/supabase'
import type { SearchResult, WorkerProfile, Job } from './types'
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
        const tsquery = filters.q.trim().split(/\s+/).join(' & ')
        query = query.textSearch('search', tsquery, { type: 'websearch' })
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
    .filter(({ job, hits }) => (terms.length ? hits > 0 : true))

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
    let query = sb.from('worker_profiles').select('*').eq('is_public', true)
    if (filters.location) query = query.ilike('location', `%${filters.location}%`)
    const { data, error } = await query
    if (!error && data) {
      let rows = data as WorkerProfile[]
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
      .eq('is_public', true)
      .single()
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
