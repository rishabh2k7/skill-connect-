import { ApiError } from './http.ts'

type Body = Record<string, unknown>

export const WORK_ARRANGEMENTS = ['remote', 'hybrid', 'on-site'] as const
export const EMPLOYMENT_TYPES = [
  'full-time',
  'part-time',
  'contract',
  'freelance',
  'temporary',
  'internship',
  'gig',
] as const
export const EXPERIENCE_LEVELS = ['none', 'entry', 'mid', 'senior'] as const
export const PAY_PERIODS = ['hour', 'day', 'week', 'month', 'year', 'project'] as const
export const JOB_STATUSES = ['draft', 'published', 'closed'] as const
export const APPLICATION_STATUSES = [
  'submitted',
  'reviewing',
  'shortlisted',
  'rejected',
  'hired',
] as const

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function requiredUuid(body: Body, key: string): string {
  const value = body[key]
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw new ApiError(400, `${key} must be a valid UUID.`, 'invalid_input')
  }
  return value
}

interface StringOptions {
  required?: boolean
  min?: number
  max?: number
}

/**
 * Returns `undefined` when the key is absent, `null` when the caller sent an
 * explicit null or an empty optional string, and a trimmed string otherwise.
 */
export function stringField(
  body: Body,
  key: string,
  { required = false, min = 1, max = 20000 }: StringOptions = {},
): string | null | undefined {
  const value = body[key]

  if (value === undefined) {
    if (required) throw new ApiError(400, `${key} is required.`, 'invalid_input')
    return undefined
  }

  if (value === null) {
    if (required) throw new ApiError(400, `${key} is required.`, 'invalid_input')
    return null
  }

  if (typeof value !== 'string') {
    throw new ApiError(400, `${key} must be a string.`, 'invalid_input')
  }

  const text = value.trim()
  if (!text) {
    if (required) throw new ApiError(400, `${key} cannot be empty.`, 'invalid_input')
    return null
  }

  if (text.length < min || text.length > max) {
    throw new ApiError(
      400,
      `${key} must be between ${min} and ${max} characters.`,
      'invalid_input',
    )
  }

  return text
}

export function enumField<T extends string>(
  body: Body,
  key: string,
  allowed: readonly T[],
  required = false,
): T | null | undefined {
  const value = body[key]

  if (value === undefined) {
    if (required) throw new ApiError(400, `${key} is required.`, 'invalid_input')
    return undefined
  }

  if (value === null) {
    if (required) throw new ApiError(400, `${key} is required.`, 'invalid_input')
    return null
  }

  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new ApiError(
      400,
      `${key} must be one of: ${allowed.join(', ')}.`,
      'invalid_input',
    )
  }

  return value as T
}

interface NumberOptions {
  min?: number
  max?: number
}

export function numberField(
  body: Body,
  key: string,
  { min = 0, max = 1_000_000_000 }: NumberOptions = {},
): number | null | undefined {
  const value = body[key]

  if (value === undefined) return undefined
  if (value === null) return null

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ApiError(400, `${key} must be a number.`, 'invalid_input')
  }

  if (value < min || value > max) {
    throw new ApiError(400, `${key} is out of range.`, 'invalid_input')
  }

  return value
}

export function stringArrayField(
  body: Body,
  key: string,
  { maxItems = 30, maxLength = 500 }: { maxItems?: number; maxLength?: number } = {},
): string[] | undefined {
  const value = body[key]
  if (value === undefined) return undefined

  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ApiError(400, `${key} must be an array of strings.`, 'invalid_input')
  }

  if (value.length > maxItems) {
    throw new ApiError(400, `${key} accepts at most ${maxItems} items.`, 'invalid_input')
  }

  const items = value.map((item) => item.trim()).filter(Boolean)
  if (items.some((item) => item.length > maxLength)) {
    throw new ApiError(
      400,
      `${key} items must be ${maxLength} characters or fewer.`,
      'invalid_input',
    )
  }

  return items
}

export function currencyField(body: Body): string | undefined {
  const value = body.pay_currency
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
    throw new ApiError(
      400,
      'pay_currency must be a three-letter ISO code such as INR.',
      'invalid_input',
    )
  }
  return value
}
