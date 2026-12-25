import type { ServerDeps } from './deps.js'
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
 * Whether this caller may keep a draft of the form at this path: whoever may send it, by the same function. True of a path with no form,
 * which is another answer and is given by whoever looks for it.
 */
export async function mayDraft(
  deps: Pick<ServerDeps, 'storage'>,
  { path, actor, origin }: { path: string; actor: 'anonymous' | 'authenticated'; origin: string | undefined },
): Promise<boolean> {
  const form = await deps.storage.getFormByPath(path)
  return form === undefined || maySubmit(form, actor, origin)
}

/**
 * What the audit log records of a change of a form's access: who may submit and
 * from where, as the change left it and as it found it.
 *
 * The allowlist goes in words, not as stored, because what is stored has two
 * empties meaning opposite things — no list, which `maySubmit` never asks about
 * an origin, and a list of none, by which it refuses every anonymous response —
 * and a log that wrote either as nothing, or a list left out of the request as
 * `unchanged` while the request cleared it, recorded a form opened to every
 * site as no change at all. The words are true whatever `submit` says beside
 * them: the allowlist is asked only about an anonymous response to a public
 * form, and "no origin" was not chosen, since it reads as a request that sends
 * none.
 *
 * A list is written as JSON, where a publish joins its sources' names with
 * `, `: a source's name is held by the spec's pattern to letters, digits and
 * hyphens, and an origin here is whatever string the route was sent, a comma
 * or a space included, so only an encoding that escapes reads back as the list
 * stored.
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
  if (allowed === null) return 'no allowlist: any origin, or none sent'
  if (allowed.length === 0) return 'empty allowlist: every anonymous response refused'
  return `allowlist: ${JSON.stringify(allowed)}`
}
