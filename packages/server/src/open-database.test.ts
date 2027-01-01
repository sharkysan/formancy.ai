import { describe, expect, test } from 'vitest'
import { openDatabase } from './open-database.js'

/**
 * The server's start on a database's address, refused before it connects when the address would
 * change what its connections ask for (0170, 0267, 0331).
 *
 * Nothing listens on the address, so a start that got as far as connecting fails with the
 * driver's `ECONNREFUSED`, and one refused first fails with the refusal: which of the two came back
 * says whether anything was sent to the database. What happens once it is reached is
 * `open-database.integration.test.ts`'s.
 */
const address = 'postgres://formancy:a-database-password@127.0.0.1:1/formancy'

/** What starting on `query` after the address failed with. */
async function startOn(query: string): Promise<string> {
  try {
    const opened = await openDatabase(`${address}${query}`)
    await opened.end()
    return 'started'
  } catch (error) {
    return error instanceof Error ? `${error.message} ${String((error as { code?: unknown }).code)}` : String(error)
  }
}

describe("the server's start on an address that would change its connections' parameters", () => {
  test.each([
    ['the level the storage asks for', '?default_transaction_isolation=serializable', 'default_transaction_isolation', "the storage's"],
    ['the bound the counter asks for', '?statement_timeout=0', 'statement_timeout', "the rate limits' counter's"],
    // Compared as written: PostgreSQL reads `1s` as the counter's 1000 ms, and the start refuses it
    // anyway. Refusing an address that changes nothing costs a line taken out of it; reading units
    // here would be a second parser of PostgreSQL's settings to keep in step with the first.
    ['the bound the counter asks for, written another way', '?statement_timeout=1s', 'statement_timeout', "the rate limits' counter's"],
  ])('giving %s another value is refused before anything connects, by the name and never the address', async (_, query, name, whose) => {
    // A start that connected before refusing — to make the schema, or to check the level — would
    // have touched the database for a server that was never going to run, and refused only once the
    // database answered.
    const failure = await startOn(query)

    expect(failure).toContain(`The database's address gives ${name}`)
    expect(failure).toContain(whose)
    expect(failure).not.toContain('ECONNREFUSED')
    expect(failure).not.toContain('a-database-password')
  })

  test('naming neither gets as far as connecting', async () => {
    // Guards the refusals above against a start refused for any address: this one is refused only by
    // the database not being there.
    expect(await startOn('?application_name=formancy')).toContain('ECONNREFUSED')
  })
})
