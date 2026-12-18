import { parseNaturalLanguage, type SearchFilters } from './search'

export type AssistantTheme = 'dark' | 'light'

export interface AssistantJobDraft {
  title?: string
  companyName?: string
  category?: string
  location?: string
  workArrangement?: string
  employmentType?: string
  experienceLevel?: string
  payMin?: string
  payMax?: string
  payCurrency?: string
  payPeriod?: string
  description?: string
  responsibilities?: string
  requirements?: string
  status?: 'draft' | 'published' | 'closed'
}

export type AssistantAction =
  | { type: 'navigate'; to: string }
  | {
      type: 'search_jobs'
      q?: string
      category?: string
      location?: string
      arrangement?: string
      employment?: string
      experience?: string
      sort?: SearchFilters['sort']
    }
  | {
      type: 'find_workers'
      keyword?: string
      skill?: string
      location?: string
      availability?: string
    }
  | { type: 'open_job'; query: string }
  | { type: 'open_worker'; query: string }
  | { type: 'set_theme'; theme: AssistantTheme }
  | { type: 'save_job'; query: string }
  | { type: 'unsave_job'; query: string }
  | { type: 'sign_out' }
  | { type: 'prefill_job'; draft: AssistantJobDraft }
  | { type: 'back' }
  | { type: 'scroll'; to: 'top' | 'bottom' | 'up' | 'down' }

export interface AssistantPlan {
  reply: string
  actions: AssistantAction[]
  matched: boolean
  source: 'command' | 'ai'
}

export const ASSISTANT_JOB_DRAFT_KEY = 'sk-assistant-job-draft'

const CATEGORY_HINTS: Array<{ slug: string; label: string; terms: string[] }> = [
  {
    slug: 'engineering',
    label: 'engineering',
    terms: [
      'engineering',
      'engineer',
      'developer',
      'software',
      'react',
      'frontend',
      'front-end',
      'backend',
      'full stack',
      'full-stack',
      'devops',
      'web',
      'app',
    ],
  },
  {
    slug: 'design',
    label: 'design',
    terms: ['design', 'designer', 'ux', 'ui', 'graphic', 'brand', 'illustrator'],
  },
  {
    slug: 'construction',
    label: 'construction',
    terms: [
      'construction',
      'carpenter',
      'carpentry',
      'builder',
      'fit-out',
      'fitout',
      'mason',
      'painter',
      'painting',
    ],
  },
  {
    slug: 'healthcare',
    label: 'healthcare',
    terms: ['healthcare', 'health', 'nurse', 'nursing', 'caregiver', 'care', 'dental', 'medical'],
  },
  {
    slug: 'hospitality',
    label: 'hospitality',
    terms: [
      'hospitality',
      'kitchen',
      'chef',
      'cook',
      'waiter',
      'waitress',
      'barista',
      'hotel',
      'restaurant',
    ],
  },
  {
    slug: 'retail',
    label: 'retail',
    terms: ['retail', 'store', 'shop', 'sales assistant', 'cashier', 'merchandiser'],
  },
  {
    slug: 'logistics',
    label: 'logistics',
    terms: [
      'logistics',
      'warehouse',
      'driver',
      'driving',
      'delivery',
      'courier',
      'packer',
      'picker',
      'dispatch',
      'supply chain',
    ],
  },
  {
    slug: 'education',
    label: 'education',
    terms: ['education', 'teacher', 'tutor', 'teaching', 'trainer', 'instructor'],
  },
  {
    slug: 'finance',
    label: 'finance',
    terms: ['finance', 'accountant', 'accounting', 'bookkeeper', 'auditor', 'payroll'],
  },
  {
    slug: 'marketing',
    label: 'marketing',
    terms: ['marketing', 'seo', 'social media', 'content', 'copywriter', 'growth', 'ads'],
  },
  {
    slug: 'cleaning',
    label: 'cleaning',
    terms: ['cleaning', 'cleaner', 'housekeeping', 'janitor', 'domestic'],
  },
  {
    slug: 'electrical',
    label: 'electrical',
    terms: ['electrical', 'electrician', 'electricity', 'wiring', 'electric'],
  },
  {
    slug: 'plumbing',
    label: 'plumbing',
    terms: ['plumbing', 'plumber', 'pipe', 'boiler'],
  },
  {
    slug: 'automotive',
    label: 'automotive',
    terms: ['automotive', 'mechanic', 'car', 'vehicle', 'motorbike'],
  },
  {
    slug: 'media',
    label: 'media',
    terms: ['media', 'video', 'editor', 'photographer', 'photo', 'film', 'animation', 'audio'],
  },
  {
    slug: 'administration',
    label: 'administration',
    terms: ['administration', 'admin', 'receptionist', 'office manager', 'secretary', 'data entry'],
  },
]

const CATEGORY_SLUGS = new Set(CATEGORY_HINTS.map((category) => category.slug))
const PEOPLE_HINTS: Record<string, string> = {
  engineering: 'developer',
  design: 'designer',
  construction: 'carpenter',
  healthcare: 'nurse',
  hospitality: 'kitchen',
  retail: 'store',
  logistics: 'warehouse',
  education: 'teacher',
  finance: 'bookkeeper',
  marketing: 'marketing',
  cleaning: 'cleaner',
  electrical: 'electrician',
  plumbing: 'plumber',
  automotive: 'mechanic',
  media: 'video',
  administration: 'office',
}
const EMPLOYMENT_VALUES = [
  'full-time',
  'part-time',
  'contract',
  'freelance',
  'temporary',
  'internship',
  'gig',
] as const
const ARRANGEMENT_VALUES = ['remote', 'hybrid', 'on-site'] as const
const EXPERIENCE_VALUES = ['none', 'entry', 'mid', 'senior'] as const
const PAY_PERIODS = ['hour', 'day', 'week', 'month', 'year', 'project'] as const
const SORT_VALUES = ['relevance', 'recent', 'pay-high', 'pay-low', 'title'] as const
const ROUTES = ['/', '/jobs', '/workers', '/sign-in', '/account', '/employer', '/about', '/reviews']

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function titleCase(value: string): string {
  return value
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text) return undefined
  return text.slice(0, max)
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return typeof value === 'string' && options.includes(value as T) ? (value as T) : undefined
}

function normalizeKeyword(value: string): string {
  return value
    .replace(/[.,!?;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim()
}

function findCategory(text: string) {
  return CATEGORY_HINTS.find((category) =>
    category.terms.some((term) =>
      new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i').test(text),
    ),
  )
}

function extractPlace(text: string): string | undefined {
  const match = text.match(/\b(?:in|near|around)\s+([a-z][a-z\s.'-]{1,40})/)
  if (!match) return undefined

  let place = match[1]
    .split(
      /\s+(?:with|who|that|paying|pay|for|and|jobs?|work|roles?|available|remote|hybrid|on-site|full-time|part-time|contract|freelance|temporary|internship|gig|please)\b/,
    )[0]
    .replace(/\b(?:the|a|an|jobs?|work|roles?|now|today)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (place.length < 2 || place.length > 40) return undefined
  if (place.toLowerCase() === 'bangalore') place = 'bengaluru'
  if (place.toLowerCase() === 'gurgaon') place = 'gurugram'
  return titleCase(place)
}

function extractPay(text: string): { min: string; period?: string; currency: string } | undefined {
  const match = text.match(
    /(?:paying|pay|rate|salary|at|budget)\s*(?:₹|rs\.?|inr|\$|usd|€|eur)?\s*([\d][\d,]*)\s*(?:per|\/|an?\s+|each\s+)?\s*(hour|day|week|month|year|project)?/,
  )
  if (!match) return undefined

  const min = match[1].replace(/,/g, '')
  if (!min || Number(min) <= 0) return undefined

  const currency = /\$|\busd\b/i.test(text) ? 'USD' : /€|\beur\b/i.test(text) ? 'EUR' : 'INR'
  const period = oneOf(match[2], PAY_PERIODS)
  return { min, period, currency }
}

function cleanJobTitle(value: string): string | undefined {
  const title = titleCase(
    value
      .replace(/\b(?:a|an|the|new|job|role|vacancy|listing|please)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
  return title.length >= 2 ? title.slice(0, 70) : undefined
}

function extractJobTitle(text: string): string | undefined {
  const forMatch = text.match(
    /\b(?:for|hiring|hire|need|seeking)\s+(?:a\s+|an\s+|the\s+)?([a-z][a-z\s-]{2,40}?)(?=\s+(?:in|at|near|paying|with|on|for|who|to)\b|$)/,
  )
  if (forMatch) return cleanJobTitle(forMatch[1])

  const roleMatch = text.match(
    /\b(?:post|create|list|add)\s+(?:a\s+|an\s+)?([a-z][a-z\s-]{2,30}?)\s+(?:job|role|vacancy|listing)\b/,
  )
  if (roleMatch && roleMatch[1].trim() !== 'job') return cleanJobTitle(roleMatch[1])

  return undefined
}

function fallback(value: string): AssistantPlan {
  return {
    reply: value,
    actions: [],
    matched: false,
    source: 'command',
  }
}

function plan(value: string, actions: AssistantAction[]): AssistantPlan {
  return { reply: value, actions, matched: true, source: 'command' }
}

export function planLocalCommand(input: string): AssistantPlan {
  const raw = input.trim()
  // Speech engines often add a full stop or a comma to the transcript.
  const text = raw
    .toLowerCase()
    .replace(/[.!?;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) {
    return fallback('Type a command, for example “find electrician jobs” or “show people in Kochi”.')
  }

  if (/^(help|commands?|\?|what can you do)\b/.test(text) || /how (do|can) i\b/.test(text)) {
    return plan(
      'Try “find electrician jobs”, “show people in Kochi”, “go to jobs”, “light mode”, “scroll down”, or “open my account”.',
      [],
    )
  }

  const simpleNav = text.match(
    /^(?:please\s+)?(?:take me to|navigate to|go to|go|open|show(?: me)?|view)\s+(?:the\s+)?(jobs?|job board|people|workers|talent|employers?|employer dashboard|dashboard|account|my account|sign[- ]?in|log[- ]?in|about|home|home page|post a job|new job|reviews?|review page|feedback)(?:\s+(?:page|section|board|screen))?$/,
  )
  if (simpleNav) {
    const dest = simpleNav[1]
    if (/^(jobs?|job board)$/.test(dest)) {
      return plan('Opening the job board.', [{ type: 'navigate', to: '/jobs' }])
    }
    if (/^(people|workers|talent)$/.test(dest)) {
      return plan('Opening the people directory.', [{ type: 'navigate', to: '/workers' }])
    }
    if (/^(employers?|employer dashboard|dashboard)$/.test(dest)) {
      return plan('Opening the employer dashboard.', [{ type: 'navigate', to: '/employer' }])
    }
    if (/^(account|my account)$/.test(dest)) {
      return plan('Opening your account.', [{ type: 'navigate', to: '/account' }])
    }
    if (/^(sign[- ]?in|log[- ]?in)$/.test(dest)) {
      return plan('Opening the sign-in page.', [{ type: 'navigate', to: '/sign-in' }])
    }
    if (/^about$/.test(dest)) {
      return plan('Opening the about page.', [{ type: 'navigate', to: '/about' }])
    }
    if (/^(reviews?|review page|feedback)$/.test(dest)) {
      return plan('Opening the reviews page.', [{ type: 'navigate', to: '/reviews' }])
    }
    if (/^(home|home page)$/.test(dest)) {
      return plan('Going home.', [{ type: 'navigate', to: '/' }])
    }
    if (/^(post a job|new job)$/.test(dest)) {
      return plan('Opening the job form.', [{ type: 'navigate', to: '/employer/jobs/new' }])
    }
  }

  if (/^back$/.test(text) || /\bgo back\b/.test(text) || /^previous page$/.test(text)) {
    return plan('Going back.', [{ type: 'back' }])
  }

  const scrollMatch = text.match(/\bscroll\s+(?:to\s+)?(top|bottom|up|down)\b/)
  if (scrollMatch) {
    const to = scrollMatch[1] as 'top' | 'bottom' | 'up' | 'down'
    const replies: Record<typeof to, string> = {
      top: 'Scrolling to the top.',
      bottom: 'Scrolling to the bottom.',
      up: 'Scrolling up.',
      down: 'Scrolling down.',
    }
    return plan(replies[to], [{ type: 'scroll', to }])
  }

  if (/\b(sign out|log out|logout)\b/.test(text)) {
    return plan('Signing you out.', [{ type: 'sign_out' }])
  }

  if (
    (text === 'light' || /\b(light|brighter|bright)\b/.test(text)) &&
    /\b(mode|theme|switch|make|turn|use|background|look|set|change)\b/.test(text)
  ) {
    return plan('Light mode on.', [{ type: 'set_theme', theme: 'light' }])
  }

  if (
    (text === 'dark' || /\b(dark|darker)\b/.test(text)) &&
    /\b(mode|theme|switch|make|turn|use|background|look|set|change)\b/.test(text)
  ) {
    return plan('Dark mode on.', [{ type: 'set_theme', theme: 'dark' }])
  }

  const wantsPostJob =
    /\b(post|create|list|add)\b.*\b(job|role|vacancy|listing)\b/.test(text) ||
    /\b(hire|hiring)\b/.test(text)

  if (wantsPostJob) {
    const title = extractJobTitle(text)
    const location = extractPlace(text)
    const pay = extractPay(text)
    const parsed = parseNaturalLanguage(text)
    const category = findCategory(title ?? text)

    let arrangement = parsed.filters.arrangement
    if (!arrangement) {
      if (/\bhybrid\b/.test(text)) arrangement = 'hybrid'
      else if (/\b(on-?site|in office|office based)\b/.test(text)) arrangement = 'on-site'
    }

    const employment = parsed.filters.employment
    const experience = parsed.filters.experience

    if (!title) {
      return plan('Opening the job form. Add the role and details.', [
        { type: 'navigate', to: '/employer/jobs/new' },
      ])
    }

    const payLine = pay
      ? ` Pay: ${pay.currency === 'INR' ? '₹' : pay.currency === 'USD' ? '$' : '€'}${pay.min}${pay.period ? ` per ${pay.period}` : ''}.`
      : ''
    const description = `${title} needed${location ? ` in ${location}` : ''}. Share the full brief, start date and tools required.${payLine}`

    const draft: AssistantJobDraft = {
      title,
      description,
      status: 'draft',
    }
    if (location) draft.location = location
    if (category) draft.category = category.slug
    if (arrangement) draft.workArrangement = arrangement
    if (employment) draft.employmentType = employment
    if (experience) draft.experienceLevel = experience
    if (pay) {
      draft.payMin = pay.min
      draft.payCurrency = pay.currency
      if (pay.period) draft.payPeriod = pay.period
    }

    return plan(
      `I opened a draft for ${title}${location ? ` in ${location}` : ''}. Check the details and publish it.`,
      [{ type: 'prefill_job', draft }],
    )
  }

  if (/\b(save|bookmark)\b/.test(text) && /\b(job|role|listing)\b/.test(text)) {
    const query = normalizeKeyword(
      text
        .replace(/\b(save|bookmark|this|the|a|an|job|role|listing|please|for|me)\b/g, ' ')
        .replace(/\s+/g, ' '),
    )
    return plan(
      query ? `Saving the ${query} job.` : 'Saving the newest job.',
      [{ type: 'save_job', query }],
    )
  }

  if (/\b(unsave|remove|unbookmark)\b/.test(text) && /\b(job|role|listing)\b/.test(text)) {
    const query = normalizeKeyword(
      text
        .replace(/\b(unsave|unbookmark|remove|this|the|a|an|job|role|listing|please|for|me)\b/g, ' ')
        .replace(/\s+/g, ' '),
    )
    return plan(
      query ? `Removing the ${query} job from saved jobs.` : 'Removing the newest saved job.',
      [{ type: 'unsave_job', query }],
    )
  }

  if (/\b(my|the)\s+(account|profile)\b/.test(text) || /\b(my account|account page)\b/.test(text)) {
    return plan('Opening your account.', [{ type: 'navigate', to: '/account' }])
  }

  const workerMatch = text.match(
    /\b(?:open|show|view)\s+(?:me\s+)?(?:the\s+)?(?:profile\s+of\s+)?([a-z][a-z\s.'-]{2,40}?)(?:'s)?\s+(?:profile|worker)\b/,
  )
  if (workerMatch) {
    const query = normalizeKeyword(workerMatch[1].replace(/'s$/, '').replace(/\b(my|the)\b/g, ''))
    if (!query) return plan('Opening the people directory.', [{ type: 'navigate', to: '/workers' }])
    return plan(`Opening the profile for “${query}”.`, [
      { type: 'open_worker', query },
    ])
  }

  const jobMatch = text.match(
    /\b(?:open|show|view|go to)\s+(?:me\s+)?(?:the\s+)?(.+?)\s+(?:job|role|listing)\b/,
  )
  if (jobMatch) {
    const query = normalizeKeyword(
      jobMatch[1].replace(/\b(job|role|listing|the|a|an)\b/g, '').replace(/\s+/g, ' '),
    )
    if (!query) return plan('Opening the job board.', [{ type: 'navigate', to: '/jobs' }])
    return plan(`Opening the ${query} job.`, [{ type: 'open_job', query }])
  }

  const wantsPeople =
    /\b(people|person|profiles?|workers?|talent|candidates?|someone|freelancers?)\b/.test(text)
  const wantsPeopleAction =
    /\b(find|show|search|open|list|browse|need|looking|who|any|all|view|see|display|go|goto)\b/.test(text)

  if (wantsPeople && wantsPeopleAction) {
    const parsed = parseNaturalLanguage(text)
    const location = parsed.filters.location ?? extractPlace(text)

    let keyword = normalizeKeyword(
      parsed.residual
        .replace(
          /\b(take me to|go to|people|person|profiles?|workers?|talent|candidates?|someone|freelancers?|find|show|search|open|list|browse|need|looking|for|with|who|can|do|does|any|all|me|please|the|a|an|directory|page|section|view|see|display|go|goto|to)\b/g,
          ' ',
        )
        .replace(/\s+/g, ' '),
    )

    const category = findCategory(keyword || text)
    if (category) {
      for (const term of category.terms) {
        keyword = keyword.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), ' ')
      }
      keyword = normalizeKeyword(keyword)
      if (!keyword) keyword = PEOPLE_HINTS[category.slug] ?? category.label
    }

    const availability = /\b(available now|immediate|immediately|right away)\b/.test(text)
      ? 'immediate'
      : undefined

    const replyParts = [keyword ? `matching “${keyword}”` : '', location ? `in ${location}` : '']
      .filter(Boolean)
      .join(' ')

    return plan(`Showing people${replyParts ? ` ${replyParts}` : ''}.`, [
      {
        type: 'find_workers',
        keyword: keyword || undefined,
        location: location || undefined,
        availability,
      },
    ])
  }

  const category = findCategory(text)
  const wantsJobs =
    /\b(jobs?|work|roles?|openings?|vacanc(?:y|ies)|hiring)\b/.test(text) || Boolean(category)

  if (wantsJobs) {
    const parsed = parseNaturalLanguage(text)
    const filters: Partial<SearchFilters> = { ...parsed.filters }

    if (category) filters.category = category.slug
    if (!filters.arrangement) {
      if (/\bhybrid\b/.test(text)) filters.arrangement = 'hybrid'
      else if (/\b(on-?site|in office|office based)\b/.test(text)) {
        filters.arrangement = 'on-site'
      }
    }
    if (/\b(latest|newest|recent|just posted)\b/.test(text)) filters.sort = 'recent'
    if (/\b(highest|best)\s+pay\b/.test(text)) filters.sort = 'pay-high'
    if (/\b(lowest|cheapest)\s+pay\b/.test(text)) filters.sort = 'pay-low'

    let q = parsed.residual
    if (category) {
      for (const term of category.terms) {
        q = q.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), ' ')
      }
    }
    q = normalizeKeyword(
      q
        .replace(
          /\b(jobs?|work|roles?|find|show|search|me|for|a|an|the|please|latest|newest|recent|highest|lowest|pay|hybrid|on-site|onsite|remote|available|what|which|are|is|there|current|new|all|any|some|can|you|help)\b/g,
          ' ',
        )
        .replace(/\s+/g, ' '),
    )

    const action: AssistantAction = {
      type: 'search_jobs',
      q: q || undefined,
      category: filters.category,
      location: filters.location,
      arrangement: filters.arrangement,
      employment: filters.employment,
      experience: filters.experience,
      sort: filters.sort,
    }

    const descriptor = [
      filters.arrangement,
      filters.employment,
      filters.experience,
      category?.label,
    ]
      .filter(Boolean)
      .join(' ')

    if (!filters.category && !filters.location && !filters.arrangement && !filters.employment && !filters.experience && !q) {
      return plan('Opening the job board.', [{ type: 'navigate', to: '/jobs' }])
    }

    const label = descriptor ? `${descriptor} jobs` : 'jobs'
    const place = filters.location ? ` in ${filters.location}` : ''
    const term = q ? ` for “${q}”` : ''

    return plan(`Opening ${label}${place}${term}.`, [action])
  }

  if (/\b(employer|dashboard|my jobs|posted jobs)\b/.test(text)) {
    return plan('Opening the employer dashboard.', [
      { type: 'navigate', to: '/employer' },
    ])
  }

  if (/\b(people|workers|talent)\b/.test(text)) {
    return plan('Opening the people directory.', [
      { type: 'navigate', to: '/workers' },
    ])
  }

  if (/\b(job board|jobs|find work)\b/.test(text)) {
    return plan('Opening the job board.', [{ type: 'navigate', to: '/jobs' }])
  }

  if (/\babout\b/.test(text)) {
    return plan('Opening the about page.', [{ type: 'navigate', to: '/about' }])
  }

  if (/\b(reviews?|review page|feedback|testimonials?)\b/.test(text)) {
    return plan('Opening the reviews page.', [{ type: 'navigate', to: '/reviews' }])
  }

  if (/\b(sign in|log in|login)\b/.test(text)) {
    return plan('Opening the sign-in page.', [
      { type: 'navigate', to: '/sign-in' },
    ])
  }

  if (/\b(home|start page|beginning)\b/.test(text)) {
    return plan('Going home.', [{ type: 'navigate', to: '/' }])
  }

  // Spoken search commands work without the AI agent. Any leftover words
  // become a job keyword search, so “find the light” still does something useful.
  const spokenSearch = text.match(
    /^(?:please\s+)?(?:find|search(?:\s+for)?|look\s+for|show(?:\s+me)?|get(?:\s+me)?|i\s+(?:need|want)|any|some)\s+(.+)$/,
  )
  if (spokenSearch) {
    const query = spokenSearch[1]
    const parsed = parseNaturalLanguage(query)
    const spokenCategory = findCategory(query)
    const location = parsed.filters.location ?? extractPlace(query)

    let keyword = parsed.residual
    if (spokenCategory) {
      for (const term of spokenCategory.terms) {
        keyword = keyword.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), ' ')
      }
    }
    keyword = normalizeKeyword(
      keyword.replace(
        /\b(find|search|look|look for|show|me|get|please|some|any|a|an|the|i|need|want|for|jobs?|work|roles?|listings?|people|person|profiles?|workers?)\b/g,
        ' ',
      ),
    )

    if (!keyword && !spokenCategory && !location) {
      return plan('Opening the job board.', [{ type: 'navigate', to: '/jobs' }])
    }

    const parts = [
      location ? `in ${location}` : '',
      keyword ? `for “${keyword}”` : '',
    ]
      .filter(Boolean)
      .join(' ')

    return plan(`Opening jobs${parts ? ` ${parts}` : ''}.`, [
      {
        type: 'search_jobs',
        q: keyword || undefined,
        category: spokenCategory?.slug,
        location: location || undefined,
        ...parsed.filters,
      },
    ])
  }

  return fallback(
    'I can open pages, search jobs and people, switch the theme, save jobs, start a job post, or sign you out. Try “find electrician jobs in Bengaluru”.',
  )
}

function readRoute(value: unknown): string | undefined {
  const to = readText(value, 120)
  if (!to || !to.startsWith('/') || to.startsWith('//') || /\s/.test(to)) {
    return undefined
  }
  return ROUTES.some(
    (route) => to === route || (route !== '/' && to.startsWith(`${route}/`)),
  )
    ? to
    : undefined
}

function readDraft(value: unknown): AssistantJobDraft | undefined {
  if (!isRecord(value)) return undefined
  const draft: AssistantJobDraft = {}

  const title = readText(value.title, 120)
  if (title) draft.title = title
  const companyName = readText(value.companyName, 120)
  if (companyName) draft.companyName = companyName
  const category = readText(value.category, 40)
  if (category && CATEGORY_SLUGS.has(category)) draft.category = category
  const location = readText(value.location, 80)
  if (location) draft.location = location
  const workArrangement = oneOf(value.workArrangement, ARRANGEMENT_VALUES)
  if (workArrangement) draft.workArrangement = workArrangement
  const employmentType = oneOf(value.employmentType, EMPLOYMENT_VALUES)
  if (employmentType) draft.employmentType = employmentType
  const experienceLevel = oneOf(value.experienceLevel, EXPERIENCE_VALUES)
  if (experienceLevel) draft.experienceLevel = experienceLevel
  const payMin = readText(value.payMin, 20)
  if (payMin) draft.payMin = payMin
  const payMax = readText(value.payMax, 20)
  if (payMax) draft.payMax = payMax
  const payCurrency = oneOf(value.payCurrency, ['INR', 'USD', 'EUR'])
  if (payCurrency) draft.payCurrency = payCurrency
  const payPeriod = oneOf(value.payPeriod, PAY_PERIODS)
  if (payPeriod) draft.payPeriod = payPeriod
  const description = readText(value.description, 4000)
  if (description) draft.description = description
  const responsibilities = readText(value.responsibilities, 4000)
  if (responsibilities) draft.responsibilities = responsibilities
  const requirements = readText(value.requirements, 4000)
  if (requirements) draft.requirements = requirements
  const status = oneOf(value.status, ['draft', 'published', 'closed'] as const)
  if (status) draft.status = status

  return Object.keys(draft).length ? draft : undefined
}

function readAction(value: unknown): AssistantAction | undefined {
  if (!isRecord(value) || typeof value.type !== 'string') return undefined

  switch (value.type) {
    case 'navigate': {
      const to = readRoute(value.to)
      return to ? { type: 'navigate', to } : undefined
    }
    case 'search_jobs': {
      const action: AssistantAction = {
        type: 'search_jobs',
        q: readText(value.q, 80),
        category: readText(value.category, 40),
        location: readText(value.location, 80),
        arrangement: oneOf(value.arrangement, ARRANGEMENT_VALUES),
        employment: oneOf(value.employment, EMPLOYMENT_VALUES),
        experience: oneOf(value.experience, EXPERIENCE_VALUES),
        sort: oneOf(value.sort, SORT_VALUES),
      }
      if (action.type === 'search_jobs' && action.category && !CATEGORY_SLUGS.has(action.category)) {
        delete action.category
      }
      return action
    }
    case 'find_workers':
      return {
        type: 'find_workers',
        keyword: readText(value.keyword, 80),
        skill: readText(value.skill, 80),
        location: readText(value.location, 80),
        availability: readText(value.availability, 40),
      }
    case 'open_job': {
      const query = readText(value.query, 80)
      return query ? { type: 'open_job', query } : undefined
    }
    case 'open_worker': {
      const query = readText(value.query, 80)
      return query ? { type: 'open_worker', query } : undefined
    }
    case 'set_theme': {
      const theme = oneOf(value.theme, ['dark', 'light'] as const)
      return theme ? { type: 'set_theme', theme } : undefined
    }
    case 'save_job':
      return { type: 'save_job', query: readText(value.query, 80) ?? '' }
    case 'unsave_job':
      return { type: 'unsave_job', query: readText(value.query, 80) ?? '' }
    case 'sign_out':
      return { type: 'sign_out' }
    case 'back':
      return { type: 'back' }
    case 'scroll': {
      const to = oneOf(value.to, ['top', 'bottom', 'up', 'down'] as const)
      return to ? { type: 'scroll', to } : undefined
    }
    case 'prefill_job': {
      const draft = readDraft(value.draft)
      return draft ? { type: 'prefill_job', draft } : undefined
    }
    default:
      return undefined
  }
}

/** Validates an AI response before any action can touch the site. */
export function parseAssistantPlan(value: unknown): AssistantPlan | null {
  if (!isRecord(value)) return null
  const reply = readText(value.reply, 700) ?? ''
  const actions = Array.isArray(value.actions)
    ? value.actions
        .map(readAction)
        .filter((action): action is AssistantAction => Boolean(action))
        .slice(0, 5)
    : []

  if (!reply && !actions.length) return null
  return { reply, actions, matched: true, source: 'ai' }
}

export function saveAssistantJobDraft(draft: AssistantJobDraft): void {
  try {
    sessionStorage.setItem(ASSISTANT_JOB_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // A blocked storage API only stops the prefill; the form still opens.
  }
}

export function takeAssistantJobDraft(): AssistantJobDraft | null {
  try {
    const raw = sessionStorage.getItem(ASSISTANT_JOB_DRAFT_KEY)
    if (!raw) return null
    sessionStorage.removeItem(ASSISTANT_JOB_DRAFT_KEY)
    return readDraft(JSON.parse(raw)) ?? null
  } catch {
    return null
  }
}
