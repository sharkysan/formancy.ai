/**
 * The level every write the server makes that can wait on another request's names, rather than
 * inherits from the session (0266, 0267).
 *
 * Each of them is argued from what PostgreSQL does at `read committed` once the other request's
 * transaction ends: an UPDATE or a DELETE that waited for a row tests its condition again against
 * the row as the other committed it, and an `INSERT … ON CONFLICT` that waited for a key finds the
 * row the other inserted. That is what makes a row count the answer — a file leased to one request,
 * a response stored once, a count incremented twice. At `repeatable read` and `serializable`
 * PostgreSQL does neither: it refuses the write that waited with 40001, which a request answers as a
 * 500 and a background pass as a failure. A database, a role or a connection string can make either
 * the sessions' default without anybody reading this adapter; named, the answer does not depend on it.
 *
 * Not named on reads or on a plain INSERT, which no case could make wait. A read takes no lock. A
 * fresh id meets no row another request holds, and the foreign-key check an insert makes takes a
 * key-share lock on the form, which a publish or a change of access, writing no key, does not block;
 * an email two accounts are made for at once fails the second at `read committed` too. And
 * `serializable` can refuse a transaction that waited on nothing only where one serializable
 * transaction both read what another wrote and wrote what a third read: of what is left at that
 * level, the only writes that read are those foreign-key checks, and they read forms, which the
 * server writes only at `read committed`.
 */
export const RETESTED_AFTER_A_WAIT = { isolationLevel: 'read committed' } as const
