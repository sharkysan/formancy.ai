import type postgres from 'postgres'
import { describe, expect, test } from 'vitest'
import { constrainFormAccess, UnknownFormAccessError } from './form-access-upgrade.js'

/**
 * Which failures of the step that gives `forms` its check a start names as forms holding an access
 * the check refuses (0274), and which it passes on as they came.
 *
 * No database here: what else can fail at that statement — a connection lost, a lock not had in time
 * — fails the statements before it first on a real one, so it cannot be made to fail there alone. The
 * double fails the step's first statement as it is told, and answers the second with the rows it is
 * given; the refusal on a real database is `form-access-check.integration.test.ts`'s.
 */
function aSession(failure: Error, rows: { path: string }[] = []): { session: postgres.ISql; ran: string[] } {
  const ran: string[] = []
  const tag = (strings: TemplateStringsArray): Promise<unknown> => {
    ran.push(strings.join('$').trim())
    return ran.length === 1 ? Promise.reject(failure) : Promise.resolve(rows)
  }
  return { session: tag as unknown as postgres.ISql, ran }
}

/** What `pending` was rejected with; `resolved` if it was not. */
async function failureOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending
    return 'resolved'
  } catch (error) {
    return error
  }
}

describe('a start whose check on the access fails', () => {
  test('is refused naming the forms, by path, when the check refuses a value they hold', async () => {
    // The one failure the step names: PostgreSQL's `check_violation` on this check, with the forms read
    // after it and the driver's error kept as the cause.
    const refused = Object.assign(new Error('check constraint violated by some row'), { code: '23514', constraint_name: 'forms_access_submit_check' })
    const { session, ran } = aSession(refused, [{ path: 'by-hand' }])

    const failure = await failureOf(constrainFormAccess(session))

    expect(failure).toBeInstanceOf(UnknownFormAccessError)
    expect(failure).toMatchObject({ name: 'UnknownFormAccessError', paths: ['by-hand'], cause: refused })
    expect(ran).toHaveLength(2)
  })

  test.each([
    ['a connection lost', Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })],
    ['a lock not had in time', Object.assign(new Error('canceling statement due to lock timeout'), { code: '55P03' })],
    ['another check refused', Object.assign(new Error('check constraint violated by some row'), { code: '23514', constraint_name: 'another_check' })],
  ])('passes %s on as it came, and reads nothing more', async (_, other) => {
    // Named as a form's stray access, such a failure would send an operator correcting values that are
    // fine, with the query MIGRATIONS.md gives finding none, while what failed was something else.
    const { session, ran } = aSession(other)

    expect(await failureOf(constrainFormAccess(session))).toBe(other)
    expect(ran).toHaveLength(1)
  })
})
