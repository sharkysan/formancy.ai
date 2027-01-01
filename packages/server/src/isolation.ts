import type postgres from 'postgres'

/**
 * The level every connection the server writes on asks for as it starts (0266, 0267).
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
 * The query postgres.js reads from an address, as `parseUrl` reads it: the search parameters of
 * the tail after `://`. 4.4.0 keeps a `connection` option when the query names the same key, so
 * the merge `sql.options.connection` is no longer the address; 4.3.0 still lays the query over
 * the option, and a name in other capitals is a different key on both.
 */
function addressQuery(address: string): URLSearchParams {
  const marker = address.indexOf('://')
  if (marker === -1) return new URLSearchParams()
  const rest = address.slice(marker + 3)
  const end = rest.search(/[/?]/)
  return new URL(`postgres://x${end === -1 ? '' : rest.slice(end)}`).searchParams
}

/** The address query's value for `name`, in any capitals, when it is not `asked` as written. */
function addressGivesOther(address: string, name: string, asked: string): string | undefined {
  for (const [key, value] of addressQuery(address)) {
    if (key.toLowerCase() === name && value.toLowerCase() !== asked.toLowerCase()) return value
  }
  return undefined
}

/**
 * Throws unless every connection `sql` opens asks for `read committed`, which every write the
 * storage makes is argued from: by the parameter's name, never the address, which carries the
 * database's password. Settled as the pool is handed over, without a connection.
 *
 * A pool asking for another level asks for it in the parameters it was made with or in its
 * address's query string. The merge `sql.options.connection` is what 4.4.0 will send: a
 * `connection` option outranks the same key in the query, and a name in other capitals is still
 * laid beside it. The merge keeps no query string, so this names both places the level can come
 * from. When the address is known, a query that names another level is refused even where 4.4.0
 * would keep the option: 4.3.0, still in `^4.3.0`, would let that query replace it.
 * `refuseAnAddressOverriding`, for a pool whose maker knows what it gave, names the address.
 */
export function refuseAPoolNotAtReadCommitted(sql: postgres.Sql, address?: string): void {
  // Every spelling: postgres.js sends each, and PostgreSQL reads them as one name and takes the later.
  const asked = Object.entries(sql.options.connection)
    .filter(([name]) => name.toLowerCase() === LEVEL)
    .map(([, value]) => String(value).toLowerCase())
  if (asked.length === 0) {
    throw new Error(
      `The pool the storage was given does not ask for ${LEVEL}, so its connections would start at whatever the database or the role says, and every write the storage makes is argued from ${ASKED}. Merge SESSIONS_AT_READ_COMMITTED, exported beside the storage, into the pool's connection parameters: postgres(address, { connection: { ...yours, ...SESSIONS_AT_READ_COMMITTED } }).`,
    )
  }
  const other = asked.find((value) => value !== ASKED) ?? (address === undefined ? undefined : addressGivesOther(address, LEVEL, ASKED)?.toLowerCase())
  if (other !== undefined) {
    throw new Error(
      `The pool the storage was given asks for ${LEVEL} '${other}', and every write the storage makes is argued from '${ASKED}'. It is named either in the connection parameters the pool was made with or in its address's query string: take it out of both, and merge SESSIONS_AT_READ_COMMITTED into the parameters.`,
    )
  }
}

/**
 * Throws unless the address leaves each of `given` as its maker handed it to postgres.js.
 * `given` is what those connections ask for. The merge `sql.options.connection` is what the
 * installed driver will send: 4.4.0 keeps the option when the query names the same key, and
 * 4.3.0 lays the query over it. Either way an address that names another value is refused, by
 * the parameter, never the address itself. `whose` is what the connections are for.
 * Values are compared as written, in any case: `1s` for a `statement_timeout` of 1000 is refused,
 * though PostgreSQL would read them as one.
 *
 * The same name in other capitals is sent as well, and PostgreSQL takes the later. An address's
 * `options` is not one of them: PostgreSQL applies it before the parameters, which outrank it
 * (`isolation.integration.test.ts`).
 */
export function refuseAnAddressOverriding(sql: postgres.Sql, given: Readonly<Record<string, string | number>>, whose: string, address: string): void {
  const sent = Object.entries(sql.options.connection)
  for (const [name, value] of Object.entries(given)) {
    const asked = String(value)
    const replaced =
      sent.some(([key, set]) => key.toLowerCase() === name && String(set).toLowerCase() !== asked.toLowerCase()) ||
      addressGivesOther(address, name, asked) !== undefined
    if (replaced) {
      throw new Error(
        `The database's address gives ${name} a value other than the one ${whose}'s connections ask for, or the same value written another way. Take it out of the address; set it on the database or the role if the rest of the server needs it.`,
      )
    }
  }
}

/**
 * Throws unless a connection of `sql` started at `read committed`, which is what PostgreSQL says
 * rather than what the pool asked for. Something can set the level per connection after the
 * request for it — a connection pooler that drops a startup parameter it does not know, a login
 * event trigger — and every write would then run at another level with nothing saying so: this
 * says so, as the server starts, with what holds whatever a pooler does with the parameter.
 *
 * It asks one connection, once. A pooler that passes the parameter on for that connection and not
 * for a later one, a default changed after start behind a pooler that drops the parameter, a login
 * trigger made after start, and a server connection another of a pooler's clients set to another
 * level are past it; and a pooler that drops the parameter in front of a database whose default is
 * `read committed` passes it, rightly, until that default changes.
 */
export async function confirmReadCommitted(sql: postgres.Sql): Promise<void> {
  const [row] = await sql<Array<{ level: string }>>`SELECT current_setting('default_transaction_isolation') AS level`
  const level = row?.level ?? 'no level'
  if (level !== ASKED) {
    throw new Error(
      `The database's connections start at ${level}, not ${ASKED}, though the server asks for ${ASKED} as each one starts: something sets ${LEVEL} after that request, for each connection — a connection pooler that drops the parameter, or a login event trigger. At ${level}, two requests writing one row at once are answered 500. Keep the database's or the role's default at ${ASKED} (ALTER DATABASE … SET ${LEVEL} = '${ASKED}'), which holds whatever a pooler does with the parameter, and take away a login trigger that sets the level.`,
    )
  }
}
