export const brand = {
  name: 'OPENWORK',
  tagline: 'Every kind of work. One place to find it.',
  description: 'OPENWORK is a job marketplace for every kind of worker and employer.',
} as const

export const nav = {
  primary: [
    { label: 'Explore Jobs', to: '/search' },
    { label: 'Explore Workers', to: '/workers' },
    { label: 'Categories', to: '/categories' },
    { label: 'About', to: '/about' },
    { label: 'For Employers', to: '/employers' },
  ],
  post: { label: 'Post a Job', to: '/employers/post' },
  signIn: { label: 'Sign In', to: '/sign-in' },
} as const

export const footer = [
  { label: 'About', to: '/about' },
  { label: 'Browse Jobs', to: '/search' },
  { label: 'Hire Talent', to: '/workers' },
  { label: 'Help Centre', to: '/about#help' },
  { label: 'Privacy', to: '/about#privacy' },
  { label: 'Terms', to: '/about#terms' },
  { label: 'Contact', to: '/about#contact' },
] as const
