import type postgres from 'postgres'
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { constrainFormAccess, FORM_ACCESS_MIGRATION, FORM_ACCESS_MIGRATION_URL, PATHS_NAMED, UnknownFormAccessError } from './form-access-upgrade.js'

/**
 * Which failures of the step that gives `forms` its check a start names as forms holding an access
 * the check refuses (0274), which it passes on as they came, and what the refusal tells an operator.
 *
 * No database here: what else can fail at that statement — a connection lost, a lock not had in time
 * — fails the statements before it first on a real one, so it cannot be made to fail there alone. The
 * double fails the step's first statement as it is told, and answers the second with the rows it is
 * given, or fails it too; the refusal on a real database is `form-access-check.integration.test.ts`'s.
 */
function aSession(failure: Error, answer: { path: string }[] | Error = []): { session: postgres.ISql; ran: string[] } {
  const ran: string[] = []
  const tag = (strings: TemplateStringsArray): Promise<unknown> => {
    ran.push(strings.join('$').trim())
    if (ran.length === 1) return Promise.reject(failure)
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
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

/**
 * The anchor GitHub gives a Markdown heading line: its words in lower case, without punctuation but
 * `-` and `_`, spaces made `-`.
 */
const githubAnchor = (line: string): string =>
  line
    .replace(/^#+ /, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replaceAll(' ', '-')

/** PostgreSQL refusing to add the check, as the driver reports it. */
const refusal = (): Error =>
  Object.assign(new Error('check constraint "forms_access_submit_check" of relation "forms" is violated by some row'), {
    code: '23514',
    constraint_name: 'forms_access_submit_check',
  })

describe('a start whose check on the access fails', () => {
  test('is refused naming the forms, by path, when the check refuses a value they hold', async () => {
    // The one failure the step names: PostgreSQL's `check_violation` on this check, with the forms read
    // after it and the driver's error kept as the cause.
    const refused = refusal()
    const { session, ran } = aSession(refused, [{ path: 'by-hand' }])

    const failure = await failureOf(constrainFormAccess(session))

    expect(failure).toBeInstanceOf(UnknownFormAccessError)
    expect(failure).toMatchObject({ name: 'UnknownFormAccessError', paths: ['by-hand'], cause: refused })
    expect(ran).toHaveLength(2)
  })

  test('is still refused as such, with the refusal its cause, when reading the forms fails as well', async () => {
    // The read after the refusal is a second trip to the database, which can fail on its own — a
    // connection lost in between. Thrown as it came, that failure would take the refusal's place, and
    // the start would read as a lost connection that a restart cures, when every restart meets the
    // same refusal. What failed reading is on the error as it was thrown, and named in the message by
    // its code alone: the driver's words name the database's address, which a message printed to
    // whoever reads the process's output must not carry, as the log does not (0168). Which forms,
    // the query MIGRATIONS.md gives.
    const refused = refusal()
    const lost = Object.assign(new Error('connect ECONNREFUSED 10.1.2.3:5432'), { code: 'ECONNREFUSED' })
    const { session, ran } = aSession(refused, lost)

    const failure = await failureOf(constrainFormAccess(session))

    expect(failure).toBeInstanceOf(UnknownFormAccessError)
    expect(failure).toMatchObject({ paths: undefined, cause: refused })
    expect((failure as UnknownFormAccessError).unread).toBe(lost)
    const { message } = failure as Error
    expect(message).toContain('ECONNREFUSED')
    expect(message).not.toContain('10.1.2.3')
    expect(message).toContain(FORM_ACCESS_MIGRATION_URL)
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

describe("the refused start's message", () => {
  test('names each form, by path, and where to read what to do', () => {
    // The message is what a stopped process prints, and for most operators all they see of the
    // error: `paths` reaches only a host that catches it. A message naming no form, or no next step,
    // leaves them to find both.
    const error = new UnknownFormAccessError({ paths: ['by-hand', 'scripted'] }, refusal())

    expect(error.message).toContain('"by-hand"')
    expect(error.message).toContain('"scripted"')
    expect(error.message).toContain(FORM_ACCESS_MIGRATION_URL)
  })

  test(`names the first ${PATHS_NAMED} forms and counts the rest, and paths holds every one`, () => {
    // A database with thousands of stray rows would make a message thousands of paths long, in a log
    // line or a terminal. Cut short without a count, it would read as though those were all.
    const paths = Array.from({ length: PATHS_NAMED + 15 }, (_, n) => `form-${String(n + 1).padStart(2, '0')}`)

    const error = new UnknownFormAccessError({ paths }, refusal())

    for (const named of paths.slice(0, PATHS_NAMED)) expect(error.message).toContain(`"${named}"`)
    for (const counted of paths.slice(PATHS_NAMED)) expect(error.message).not.toContain(`"${counted}"`)
    expect(error.message).toContain(' and 15 more')
    expect(error.paths).toEqual(paths)
  })

  test('with no form holding one any longer, names none to correct and still says where to read', () => {
    // The forms are read after the refusal, and a replica of the release before, or an operator, can
    // correct the last one in between. An empty list printed as the forms to correct tells the
    // operator to correct nothing; a start now would succeed.
    const error = new UnknownFormAccessError({ paths: [] }, refusal())

    expect(error.paths).toEqual([])
    expect(error.message).not.toContain('[]')
    expect(error.message).toContain(FORM_ACCESS_MIGRATION_URL)
  })

  test("points at the section of MIGRATIONS.md it names, by an anchor set above that section's heading, in this package's repository", () => {
    // The address the message gives. A fragment no element of the file has opens the file at its top,
    // hundreds of lines above the section; the heading's own anchor changes when a release writes
    // its version in place of `(Unreleased)`, so the file sets one that does not, and it must sit on
    // this section and on no other — nor share its name with another element's `id`, or with the
    // anchor GitHub makes of another heading, either of which a browser may scroll to instead. A
    // repository other than the package's sends the operator to somebody else's file.
    const migrations = readFileSync(new URL('../../../MIGRATIONS.md', import.meta.url), 'utf8')
    const { repository } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { repository: { url: string } }
    const [address, fragment] = FORM_ACCESS_MIGRATION_URL.split('#')

    expect(address).toBe(`${repository.url.replace(/^git\+/, '').replace(/\.git$/, '')}/blob/main/MIGRATIONS.md`)
    const anchor = `<a name="${fragment}"></a>`
    expect(migrations.split(anchor)).toHaveLength(2)
    const below = migrations.slice(migrations.indexOf(anchor) + anchor.length).trimStart()
    expect(below.startsWith(`## ${FORM_ACCESS_MIGRATION} (`)).toBe(true)
    expect(migrations.match(new RegExp(`\\b(?:name|id)\\s*=\\s*["']${fragment}["']`, 'g'))).toHaveLength(1)
    expect(
      migrations
        .split('\n')
        .filter((line) => /^#{1,6} /.test(line))
        .map(githubAnchor),
    ).not.toContain(fragment)
  })
})
