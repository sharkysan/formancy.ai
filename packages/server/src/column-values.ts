/**
 * Whether a value can be compared with a column at all. PostgreSQL refuses a value its column cannot
 * hold with an error where the in-memory storage finds no row, so every storage query by a value from
 * outside asks these first and answers no row without asking the database (0172, 0173).
 *
 * Its own module, beside the tables rather than in `db.ts`, because the upgrade 0271 makes on start
 * reads with it and `db.ts` starts that upgrade: here, neither imports the other.
 */

/**
 * Whether `id` can be compared with a `uuid` column: the hyphenated form every id this server
 * mints has. PostgreSQL refuses anything it cannot read as a uuid with an error, `22P02`, where
 * a `text` column — or the in-memory storage — finds no row; so a lookup by an id from a URL
 * that is not one answers no row without asking (0172). A spelling PostgreSQL would also read,
 * braced or without hyphens, names no row either: no id was handed out in one.
 */
export function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
}

/**
 * Whether `value` can be compared with a `text` column: PostgreSQL holds no NUL character in
 * text and refuses one with an error, `22021`, where the in-memory storage finds no row. So a
 * lookup by a value with one — a form's path from a URL, an API key's prefix from a header —
 * answers no row without asking, as `isUuid` does for its column (0173). No row was ever
 * written with one, since no write of one ever succeeded.
 */
export function fitsText(value: string): boolean {
  return !value.includes('\u0000')
}
