export type UserRole = 'worker' | 'employer'
export type WorkArrangement = 'remote' | 'hybrid' | 'on-site'
export type EmploymentType =
  | 'full-time'
  | 'part-time'
  | 'contract'
  | 'freelance'
  | 'temporary'
  | 'internship'
  | 'gig'
export type ExperienceLevel = 'none' | 'entry' | 'mid' | 'senior'
export type PayPeriod = 'hour' | 'day' | 'week' | 'month' | 'year' | 'project'
export type JobStatus = 'draft' | 'published' | 'closed'
export type ApplicationStatus =
  | 'submitted'
  | 'reviewing'
  | 'shortlisted'
  | 'rejected'
  | 'hired'

export interface Profile {
  id: string
  role: UserRole
  display_name: string | null
  avatar_url: string | null
  created_at?: string
}

export interface Category {
  slug: string
  name: string
  description: string | null
  icon: string | null
  sort: number | null
}

export interface Organization {
  id: string
  owner_id: string
  name: string
  website: string | null
  logo_url: string | null
  about: string | null
  created_at?: string
}

export interface Job {
  id: string
  organization_id: string | null
  posted_by: string | null
  company_name: string | null
  title: string
  description: string
  responsibilities: string[]
  requirements: string[]
  category: string | null
  location: string | null
  work_arrangement: WorkArrangement | null
  employment_type: EmploymentType | null
  experience_level: ExperienceLevel | null
  pay_min: number | null
  pay_max: number | null
  pay_currency: string | null
  pay_period: PayPeriod | null
  is_demo: boolean
  status: JobStatus
  created_at: string
}

export interface WorkerProfile {
  id: string
  display_name?: string | null
  headline: string | null
  bio: string | null
  skills: string[]
  location: string | null
  preferred_work_types: string[]
  availability: string | null
  experience: Array<{
    title?: string
    company?: string
    years?: number | string
  }>
  portfolio: Array<{ title?: string; url?: string; image_path?: string }>
  resume_path: string | null
  is_public: boolean
  created_at?: string
}

export interface Application {
  id: string
  job_id: string
  worker_id: string
  cover_note: string | null
  resume_path: string | null
  status: ApplicationStatus
  created_at: string
}

export interface SavedJob {
  user_id: string
  job_id: string
  created_at?: string
}

export interface SearchResult {
  jobs: Job[]
  total: number
  source: 'supabase' | 'demo'
}
