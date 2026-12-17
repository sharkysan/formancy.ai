import type postgres from 'postgres'

/**
 * The level every connection the server writes on starts at (0266, 0267).
 *
 * Each guarded write is argued from what PostgreSQL does at `read committed` once the other
 * request's transaction ends: an UPDATE or a DELETE that waited for a row tests its condition again
 * against the row as the other committed it, and an `INSERT … ON CONFLICT` that waited for a key
 * finds the row the other inserted. That is what makes a row count the answer — a file leased to
 * one request, a response stored once, a count incremented twice. At `repeatable read` and
 * `serializable` PostgreSQL does neither: it refuses the write that waited with 40001, which a
 * request answers as a 500 and a background pass as a failure. A database or a role can make
 * either the sessions' default without anybody reading the adapters.
 *
 * Asked for as each connection starts, a parameter of the connection rather than a statement of
 * each write: PostgreSQL ranks one sent at connect above every default a deployment can set, and
 * applies it to each connection as it opens, so a default changed after the server started reaches
 * none of them either (`isolation.integration.test.ts`). Named on each write instead, it cost a
 * transaction around every one — three round trips more on a challenge spent, a lease, a draft
 * saved. And with all of the server's transactions at `read committed`, `serializable` has nothing
 * of the server's to refuse: it watches only serializable transactions.
 */
export const SESSIONS_AT_READ_COMMITTED = { default_transaction_isolation: 'read committed' } as const

const LEVEL = 'default_transaction_isolation'
const ASKED = SESSIONS_AT_READ_COMMITTED[LEVEL]

/**
 * Throws, by the parameter's name and never the address, unless every connection `sql` opens sends
 * each of `given` as given. `whose` is what the pool is for, in what it says.
 *
 * Settled as the pool is made, without a connection: postgres.js lays the address's own parameters
 * over the ones it was handed, so an address naming one sends that instead, and one naming it in
 * other capitals sends both, which PostgreSQL reads as one name and takes the later of. An
 * address's `options` is not one of them: PostgreSQL applies it before the parameters, which
 * outrank it (`isolation.integration.test.ts`).
 */
export function refuseWhatTheAddressReplaces(sql: postgres.Sql, given: Readonly<Record<string, string | number>>, whose: string): void {
  const sent = Object.entries(sql.options.connection)
  for (const [name, value] of Object.entries(given)) {
    const named = sent.filter(([key]) => key.toLowerCase() === name)
    if (named.length === 0) {
      throw new Error(
        `The pool ${whose} was given does not set ${name}, so its connections would start at whatever the database or the role says. Make it with postgres(address, { connection: { ${name}: '${String(value)}' } }).`,
      )
    }
    if (named.some(([, set]) => String(set).toLowerCase() !== String(value).toLowerCase())) {
      // The address is not repeated: it carries the database's password.
      throw new Error(
        `The database's address (DATABASE_URL) sets ${name}, which ${whose}'s connections set themselves and postgres.js would let it replace. Take it out of the address; set it on the database or the role if the rest of the server needs it.`,
      )
    }
  }
}

/**
 * Throws unless a connection of `sql` started at `read committed`, which is what PostgreSQL says
 * rather than what the pool asked for. Between them a connection pooler may drop a parameter it
 * does not know instead of passing it on, and every write would then run at the database's default
 * with nothing saying so: this says so, as the server starts.
 *
 * It asks one connection, once. A pooler that passes the parameter on for that connection and not
 * for a later one, a default changed after start behind a pooler that drops the parameter, and a
 * server connection another of a pooler's clients set to another level are past it; and a pooler
 * that drops the parameter in front of a database whose default is `read committed` passes it,
 * rightly, until that default changes.
 */
export async function confirmReadCommitted(sql: postgres.Sql): Promise<void> {
  const [row] = await sql<Array<{ level: string }>>`SELECT current_setting('default_transaction_isolation') AS level`
  const level = row?.level ?? 'no level'
  if (level !== ASKED) {
    throw new Error(
      `The database's connections start at ${level}, not ${ASKED}, though the server asks for ${ASKED} as each starts: something between them, a connection pooler, did not pass ${LEVEL} on. At ${level}, two requests writing one row at once are answered 500.`,
    )
  }
}
