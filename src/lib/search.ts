import type { EmploymentType, ExperienceLevel, WorkArrangement } from '../data/types'

export type SortKey = 'relevance' | 'recent' | 'pay-high' | 'pay-low' | 'title'

export interface SearchFilters {
  q: string
  category: string
  location: string
  arrangement: string
  employment: string
  experience: string
  sort: SortKey
  page: number
}

export const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'recent', label: 'Newest first' },
  { value: 'pay-high', label: 'Pay: high to low' },
  { value: 'pay-low', label: 'Pay: low to high' },
  { value: 'title', label: 'Title A–Z' },
]

export const ARRANGEMENTS: Array<{ value: WorkArrangement; label: string }> = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'on-site', label: 'On-site' },
]

export const EMPLOYMENT_TYPES: Array<{ value: EmploymentType; label: string }> = [
  { value: 'full-time', label: 'Full-time' },
  { value: 'part-time', label: 'Part-time' },
  { value: 'contract', label: 'Contract' },
  { value: 'freelance', label: 'Freelance' },
  { value: 'temporary', label: 'Temporary' },
  { value: 'internship', label: 'Internship' },
  { value: 'gig', label: 'Gig' },
]

export const EXPERIENCE_LEVELS: Array<{ value: ExperienceLevel; label: string }> = [
  { value: 'none', label: 'No experience' },
  { value: 'entry', label: 'Entry' },
  { value: 'mid', label: 'Mid' },
  { value: 'senior', label: 'Senior' },
]

const DEFAULTS: SearchFilters = {
  q: '',
  category: '',
  location: '',
  arrangement: '',
  employment: '',
  experience: '',
  sort: 'relevance',
  page: 1,
}

export function readFilters(params: URLSearchParams): SearchFilters {
  const sort = params.get('sort') as SortKey | null
  return {
    q: params.get('q')?.trim() ?? DEFAULTS.q,
    category: params.get('category')?.trim() ?? DEFAULTS.category,
    location: params.get('location')?.trim() ?? DEFAULTS.location,
    arrangement: params.get('arrangement')?.trim() ?? DEFAULTS.arrangement,
    employment: params.get('employment')?.trim() ?? DEFAULTS.employment,
    experience: params.get('experience')?.trim() ?? DEFAULTS.experience,
    sort: SORT_OPTIONS.some((s) => s.value === sort) ? (sort as SortKey) : DEFAULTS.sort,
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export function writeFilters(filters: Partial<SearchFilters>): string {
  const params = new URLSearchParams()
  const merged = { ...DEFAULTS, ...filters }
  const pairs: Array<[string, string]> = [
    ['q', merged.q],
    ['category', merged.category],
    ['location', merged.location],
    ['arrangement', merged.arrangement],
    ['employment', merged.employment],
    ['experience', merged.experience],
  ]
  for (const [key, value] of pairs) {
    if (value) params.set(key, value)
  }
  if (merged.sort !== DEFAULTS.sort) params.set('sort', merged.sort)
  if (merged.page > 1) params.set('page', String(merged.page))
  const qs = params.toString()
  return qs ? `/jobs?${qs}` : '/jobs'
}

export function activeFilterCount(filters: SearchFilters): number {
  return ['q', 'category', 'location', 'arrangement', 'employment', 'experience'].filter(
    (k) => Boolean(filters[k as keyof SearchFilters]),
  ).length
}

const CITY_HINTS = [
  'Bengaluru', 'Bangalore', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata',
  'Ahmedabad', 'Jaipur', 'Lucknow', 'Surat', 'Kanpur', 'Nagpur', 'Indore', 'Thane',
  'Bhopal', 'Visakhapatnam', 'Patna', 'Vadodara', 'Ghaziabad', 'Ludhiana', 'Agra',
  'Nashik', 'Faridabad', 'Meerut', 'Rajkot', 'Varanasi', 'Srinagar', 'Aurangabad',
  'Dhanbad', 'Amritsar', 'Navi Mumbai', 'Allahabad', 'Ranchi', 'Howrah', 'Coimbatore',
  'Gurugram', 'Gurgaon', 'Noida', 'Kochi', 'Chandigarh', 'Mysuru', 'Madurai', 'Jodhpur',
]

const EMPLOYMENT_HINTS: Array<[EmploymentType, string[]]> = [
  ['part-time', ['part time', 'part-time', 'weekend', 'weekends', 'evening', 'evenings']],
  ['freelance', ['freelance', 'freelancing', 'freelancer']],
  ['gig', ['gig', 'gigs', 'daily work', 'per day']],
  ['contract', ['contract', 'contractor', 'contracting']],
  ['temporary', ['temporary', 'temp', 'seasonal', 'short term', 'short-term']],
  ['internship', ['intern', 'internship', 'interns']],
  ['full-time', ['full time', 'full-time', 'permanent']],
]

const EXPERIENCE_HINTS: Array<[ExperienceLevel, string[]]> = [
  ['senior', ['senior', 'lead', 'principal', 'experienced', 'head of']],
  ['mid', ['mid level', 'mid-level', 'intermediate']],
  ['entry', ['junior', 'entry', 'entry level', 'entry-level', 'graduate', 'no experience']],
]

/**
 * Rule-based natural-language parser. Turns queries like
 * "Electricians needed in Bengaluru" or "Weekend work in Lucknow"
 * into structured filters plus a residual free-text term.
 */
export function parseNaturalLanguage(query: string): {
  filters: Partial<SearchFilters>
  residual: string
} {
  let text = ` ${query.toLowerCase()} `.replace(/\s+/g, ' ')
  const filters: Partial<SearchFilters> = {}

  const city = CITY_HINTS.find((c) => text.includes(` ${c.toLowerCase()}`))
  if (city) {
    text = text.replace(new RegExp(`\\b${city}\\b`, 'i'), ' ')
    filters.location =
      city === 'Bangalore' ? 'Bengaluru' : city === 'Gurgaon' ? 'Gurugram' : city
  } else {
    const m = text.match(/\bin\s+([a-z][a-z\s-]{2,25}?)(?=\s(?:needed|work|job|role|position|$)|\s*$)/)
    if (m) {
      filters.location = m[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())
      text = text.replace(m[0], ' ')
    }
  }

  for (const [value, hints] of EMPLOYMENT_HINTS) {
    if (hints.some((h) => text.includes(` ${h}`))) {
      filters.employment = value
      for (const h of hints) text = text.replace(new RegExp(`\\s${h}\\b`, 'g'), ' ')
      break
    }
  }

  for (const [value, hints] of EXPERIENCE_HINTS) {
    if (hints.some((h) => text.includes(` ${h}`))) {
      filters.experience = value
      for (const h of hints) text = text.replace(new RegExp(`\\s${h}\\b`, 'g'), ' ')
      break
    }
  }

  if (/\bremote\b/.test(text)) {
    filters.arrangement = 'remote'
    text = text.replace(/\sremote\b/g, ' ')
  }

  text = text
    .replace(/\b(needed|require[ds]?|hiring|looking for|we are|for|a|an|the|job|work|role|position|in|near|me|now)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return { filters, residual: text }
}

export function formatPay(
  min: number | null,
  max: number | null,
  currency: string | null,
  period: string | null,
): string | null {
  if (min == null && max == null) return null
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : ''
  const fmt = (n: number) =>
    n >= 100000 ? `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L` : n.toLocaleString('en-IN')
  const periodLabel = period ? ` / ${period}` : ''
  if (min != null && max != null) {
    return `${symbol}${fmt(min)} – ${symbol}${fmt(max)}${periodLabel}`
  }
  return `${symbol}${fmt((min ?? max) as number)}${periodLabel}`
}

export function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 30) {
    const weeks = Math.floor(days / 7)
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`
  }
  if (days < 365) {
    const months = Math.floor(days / 30)
    return `${months} ${months === 1 ? 'month' : 'months'} ago`
  }
  const years = Math.floor(days / 365)
  return `${years} ${years === 1 ? 'year' : 'years'} ago`
}
