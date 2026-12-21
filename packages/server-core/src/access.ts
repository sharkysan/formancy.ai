import type { FormAccess, FormRecord } from './ports.js'

/**
 * Whether this caller may submit this form at all, before any of the work.
 *
 * Every branch that is not an explicit permission returns false. An allowlist
 * that exists but does not name the origin refuses; an origin header that is
 * absent refuses, because absent is not the same as allowed; an empty
 * allowlist refuses everything, because a list of no origins is a list.
 */
export function maySubmit(form: FormRecord, actor: 'anonymous' | 'authenticated', origin: string | undefined): boolean {
  if (actor === 'authenticated') return true
  if (form.accessSubmit !== 'public') return false

  const allowed = form.allowedOrigins
  if (allowed === null) return true
  if (origin === undefined) return false

  // Exact match, never a prefix or suffix one: `https://evil-example.ch` ends
  // with the same characters as `example.ch` and must not pass, and
  // `https://example.ch:8443` is a different origin from `https://example.ch`.
  return allowed.includes(origin)
}

/**
 * What the audit log records of a change of a form's access: who may submit and
 * from where, as the change left it and as it found it.
 *
 * The allowlist goes in words, not as stored, because what is stored has two
 * empties meaning opposite things — no list, which `maySubmit` reads as any
 * origin, and a list of none, which it reads as no origin — and a log that
 * wrote either as nothing, or a list left out of the request as `unchanged`
 * while the request cleared it, recorded a form opened to every site as no
 * change at all. A list is written as JSON, so that it reads back as the list
 * stored whatever its items hold; the route takes any strings.
 *
 * The allowlist is what an anonymous response to a public form is checked
 * against; `submit` beside it says whether there are any.
 */
export function accessChangeDetail(
  before: FormAccess,
  after: FormAccess,
): Readonly<Record<'submit' | 'allowedOrigins' | 'submitBefore' | 'allowedOriginsBefore', string>> {
  return {
    submit: after.accessSubmit,
    allowedOrigins: originsInWords(after.allowedOrigins),
    submitBefore: before.accessSubmit,
    allowedOriginsBefore: originsInWords(before.allowedOrigins),
  }
}

function originsInWords(allowed: readonly string[] | null): string {
  if (allowed === null) return 'no allowlist: any origin'
  if (allowed.length === 0) return 'empty allowlist: no origin'
  return `allowlist: ${JSON.stringify(allowed)}`
}
