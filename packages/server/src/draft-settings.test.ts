import { describe, expect, test } from 'vitest'
import { DRAFT_LIFETIME_DAYS } from '@formancy/server-core'
import type { Storage } from '@formancy/server-core'
import { createApp } from './app.js'
import { checkedDraftLifetimeDays, draftLifetimeDaysFrom, LONGEST_DRAFT_LIFETIME_DAYS } from './draft-settings.js'

/**
 * How long a saved draft is kept after its last save, read from the environment
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * A wrong value here deletes people's answers: zero expires every draft as it is saved, and a
 * unit typed as days keeps them for centuries. So it is refused at startup, where an operator is
 * looking, rather than read as something else.
 */
describe('FORMANCY_DRAFT_LIFETIME_DAYS', () => {
  test('unset is the documented thirty days', () => {
    // The default the self-hosting page, .env.example and both compose files state.
    expect(draftLifetimeDaysFrom({})).toBe(DRAFT_LIFETIME_DAYS)
    expect(DRAFT_LIFETIME_DAYS).toBe(30)
  })

  test('a whole number of days is taken as written', () => {
    // The ordinary case, which an over-eager check would refuse along with the bad ones.
    expect(draftLifetimeDaysFrom({ FORMANCY_DRAFT_LIFETIME_DAYS: '90' })).toBe(90)
  })

  test('one day is allowed, and so is a hundred years, and a day more is not', () => {
    // An off-by-one at either end would refuse the shortest or the longest lifetime a deployment can
    // mean, or admit one that is not a lifetime.
    expect(draftLifetimeDaysFrom({ FORMANCY_DRAFT_LIFETIME_DAYS: '1' })).toBe(1)
    expect(draftLifetimeDaysFrom({ FORMANCY_DRAFT_LIFETIME_DAYS: String(LONGEST_DRAFT_LIFETIME_DAYS) })).toBe(LONGEST_DRAFT_LIFETIME_DAYS)
    expect(() => draftLifetimeDaysFrom({ FORMANCY_DRAFT_LIFETIME_DAYS: String(LONGEST_DRAFT_LIFETIME_DAYS + 1) })).toThrow(/FORMANCY_DRAFT_LIFETIME_DAYS/)
  })

  test.each([
    ['zero', '0'],
    ['negative', '-30'],
    ['fractional', '30.5'],
    ['empty', ''],
    ['a unit rather than a number', '30d'],
    ['in seconds rather than days', '2592000'],
  ])('a value that is %s is refused, with the variable named', (_label, value) => {
    // Zero or less expires every draft as it is saved, and the sweep then deletes them; a fraction is
    // a lifetime nobody wrote on purpose; and thirty days written in seconds keeps every draft for some
    // seven thousand years. A misread setting is cheapest to fix while the server refuses to start.
    expect(() => draftLifetimeDaysFrom({ FORMANCY_DRAFT_LIFETIME_DAYS: value })).toThrow(/FORMANCY_DRAFT_LIFETIME_DAYS/)
  })
})

describe('the same lifetime, passed to createApp by a deployment that embeds the server', () => {
  // A deployment embedding @formancy/server never reads the environment, so the check is where the
  // number is used as well, or a save's arithmetic rests on main.ts.
  const storage = {} as Storage

  test('is refused when it is not a whole number of days from one to a hundred years', async () => {
    await expect(createApp(storage, { authSecret: 'unit-test-secret-with-enough-length', draftLifetimeDays: 0 })).rejects.toThrow(/draftLifetimeDays/)
    await expect(createApp(storage, { authSecret: 'unit-test-secret-with-enough-length', draftLifetimeDays: 1.5 })).rejects.toThrow(/draftLifetimeDays/)
  })

  test('checkedDraftLifetimeDays names whatever it was given to check', () => {
    // The message is the operator's only clue which setting to fix.
    expect(() => checkedDraftLifetimeDays(0, 'someSetting')).toThrow(/someSetting/)
    expect(checkedDraftLifetimeDays(1, 'someSetting')).toBe(1)
  })
})
