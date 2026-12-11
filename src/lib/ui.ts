export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function initials(name: string | null | undefined): string {
  if (!name) return 'SC'
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function displayName(
  name: string | null | undefined,
  email: string | null | undefined,
): string {
  if (name && name.trim()) return name.trim()
  if (email) return email.split('@')[0]
  return 'Account'
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return 'Something went wrong. Try again.'
}

export function statusLabel(status: string): string {
  return status.replace(/-/g, ' ').toUpperCase()
}

export function relativeDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
