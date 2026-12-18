export const brand = {
  name: 'SKILL CONNECT',
  short: 'SC',
  mark: 'SC',
  code: 'SC / 001',
  tagline: 'Good work connects.',
  description:
    'Skill Connect brings employers and reliable people together for the everyday jobs that keep life moving.',
} as const

export const nav = {
  primary: [
    { label: 'JOBS', to: '/jobs' },
    { label: 'PEOPLE', to: '/workers' },
    { label: 'EMPLOYERS', to: '/employer' },
    { label: 'REVIEWS', to: '/reviews' },
  ],
  post: { label: 'POST A JOB', to: '/employer/jobs/new' },
  signIn: { label: 'SIGN IN', to: '/sign-in' },
  account: { label: 'ACCOUNT', to: '/account' },
} as const

export const footer = [
  { label: 'About', to: '/about' },
  { label: 'Browse jobs', to: '/jobs' },
  { label: 'Find people', to: '/workers' },
  { label: 'Reviews', to: '/reviews' },
  { label: 'Post a job', to: '/employer/jobs/new' },
  { label: 'Account', to: '/account' },
] as const

export const stats = [
  { value: '12.4k', label: 'COMPLETED JOBS' },
  { value: '4.9', label: 'AVERAGE RATING' },
  { value: '94%', label: 'REPEAT MATCH RATE' },
] as const

export const principles = [
  {
    number: '01',
    title: 'A clear brief',
    body: 'A rate, a place and a real description of the work. No mystery listings, no guesswork.',
  },
  {
    number: '02',
    title: 'A fair match',
    body: 'Recommendations pair fit and availability with a record of people who show up.',
  },
  {
    number: '03',
    title: 'A rating that means something',
    body: 'Ratings only arrive after a completed job, so a good reputation is earned in the real world.',
  },
] as const

export const testimonials = [
  {
    rating: '5.0',
    body: 'Showed up early and left the place better than they found it.',
    by: 'LENA / EMPLOYER',
  },
  {
    rating: '4.9',
    body: 'A fair brief, a clear rate, and a really good first match.',
    by: 'MAYA / WORKER',
  },
  {
    rating: '5.0',
    body: 'The rating made the decision feel less like a guess.',
    by: 'OWEN / EMPLOYER',
  },
] as const
