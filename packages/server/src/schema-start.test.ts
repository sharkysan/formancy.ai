import type postgres from 'postgres'
import { describe, expect, test } from 'vitest'
import { bootstrapSchema } from './db.js'
import { holdDraftsFiles } from './draft-files-upgrade.js'

/**
 * What a start that fails says, when what it does to end cleanly fails as well (0271, 0272).
 *
 * A start lets its lock go however the schema went, and the upgrade rolls back its transaction when a
 * statement in it fails. When that ending fails too, the connection is as good as gone, and its error
 * says so and nothing more: the error worth reading is the one that made the start fail. A `finally`
 * that throws replaces what was thrown before it, so each ending is written not to.
 *
 * No database here: PostgreSQL does not fail a `ROLLBACK` or an unlock on a connection that is still
 * there, and a connection ended at the right moment is a timing, not a case. The double runs the
 * statements it is given, answering each by what it starts with.
 */
type Answer = (statement: string) => unknown

/** A connection answering each statement by `answer`, and the statements it was given, in order. */
function aSession(answer: Answer): { session: postgres.ISql; ran: string[] } {
  const ran: string[] = []
  const run = (statement: string): Promise<unknown> => {
    ran.push(statement)
    try {
      return Promise.resolve(answer(statement))
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }
  const tag = (strings: TemplateStringsArray): Promise<unknown> => run(strings.join('$').trim())
  const session = Object.assign(tag, { unsafe: (statement: string) => run(statement.trim()) })
  return { session: session as unknown as postgres.ISql, ran }
}

/** A pool whose one connection is `session`, and whether it was handed back. */
function aPool(session: postgres.ISql): { pool: postgres.Sql; released: () => boolean } {
  let handedBack = false
  const reserved = Object.assign(session, { release: () => (handedBack = true) })
  const pool = { reserve: () => Promise.resolve(reserved) }
  return { pool: pool as unknown as postgres.Sql, released: () => handedBack }
}

/** What `pending` was rejected with, as its message; `resolved` if it was not. */
async function failureOf(pending: Promise<unknown>): Promise<string> {
  try {
    await pending
    return 'resolved'
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe('a start whose schema fails, and whose ending fails after it', () => {
  test('fails with what failed the schema, not with the unlock that failed after it, and hands its connection back', async () => {
    // Thrown from a `finally`, the unlock's failure was what the operator read: a connection error,
    // naming nothing of the statement that stopped the start.
    const { session, ran } = aSession((statement) => {
      if (statement.startsWith('SELECT pg_advisory_lock')) return []
      if (statement.startsWith('SELECT pg_advisory_unlock')) throw new Error('the unlock failed')
      throw new Error('the schema failed')
    })
    const { pool, released } = aPool(session)

    expect(await failureOf(bootstrapSchema(pool))).toBe('the schema failed')
    expect(ran.at(-1)).toMatch(/^SELECT pg_advisory_unlock/)
    expect(released()).toBe(true)
  })

  test('and a start whose schema was made fails with the unlock that failed: a lock that may not have gone is not kept quiet', async () => {
    // The twin of the case above: the unlock's failure is swallowed only behind another one.
    const { session } = aSession((statement) => {
      if (statement.startsWith('SELECT pg_advisory_unlock')) throw new Error('the unlock failed')
      if (statement.startsWith('SELECT to_regclass')) return [{ name: 'draft_files' }]
      return []
    })
    const { pool, released } = aPool(session)

    expect(await failureOf(bootstrapSchema(pool))).toBe('the unlock failed')
    expect(released()).toBe(true)
  })
})

describe('the upgrade, when a statement in its transaction fails and so does the rollback after it', () => {
  test('fails with what failed the upgrade, not with the rollback', async () => {
    // The same shape: the rollback's error, thrown from the `catch`, replaced the upgrade's.
    const { session, ran } = aSession((statement) => {
      if (statement.startsWith('SELECT to_regclass')) return [{ name: null }]
      if (statement === 'BEGIN') return []
      if (statement === 'ROLLBACK') throw new Error('the rollback failed')
      throw new Error('the upgrade failed')
    })

    expect(await failureOf(holdDraftsFiles(session))).toBe('the upgrade failed')
    expect(ran.at(-1)).toBe('ROLLBACK')
  })
})
