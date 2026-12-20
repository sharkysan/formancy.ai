/**
 * How long this deployment keeps a saved draft after its last save
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * Its own module for the reason `upload-settings.ts` is one: `main.ts` connects to a database when
 * it is imported, so nothing in it can be tested, and this is a setting whose wrong values delete
 * people's answers.
 */
import { DRAFT_LIFETIME_DAYS } from '@formancy/server-core'

/**
 * The longest lifetime a deployment may set, in days: about a hundred years. Not a policy — a
 * deployment that means to keep drafts for ever can write this — but the line past which a number is
 * more likely a lifetime written in seconds or hours than one written in days.
 */
export const LONGEST_DRAFT_LIFETIME_DAYS = 36_500

/**
 * `value`, once it is a lifetime the server can keep: a whole number of days, at least one, at most
 * `LONGEST_DRAFT_LIFETIME_DAYS`. Throws naming `setting`, because the message is all an operator has
 * to go on.
 */
export function checkedDraftLifetimeDays(value: number, setting: string): number {
  if (!Number.isInteger(value) || value < 1 || value > LONGEST_DRAFT_LIFETIME_DAYS) {
    throw new Error(
      `${setting} must be a whole number of days from 1 to ${String(LONGEST_DRAFT_LIFETIME_DAYS)}: how long a saved draft is kept after its last save.`,
    )
  }
  return value
}

/**
 * The lifetime `FORMANCY_DRAFT_LIFETIME_DAYS` sets, or `DRAFT_LIFETIME_DAYS` when it is unset.
 *
 * Empty is refused rather than read as unset, as `FORMANCY_MAX_FILE_BYTES` is: the compose files
 * substitute the default for an empty value, so an empty one here was set by hand, to something.
 */
export function draftLifetimeDaysFrom(env: Readonly<Record<string, string | undefined>>): number {
  const raw = env['FORMANCY_DRAFT_LIFETIME_DAYS']
  if (raw === undefined) return DRAFT_LIFETIME_DAYS
  // Number('') is 0 and Number('30d') is NaN, and the range refuses both.
  return checkedDraftLifetimeDays(Number(raw), 'FORMANCY_DRAFT_LIFETIME_DAYS')
}
