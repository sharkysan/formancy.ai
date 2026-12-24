import { existsSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Whether this server serves the admin, read from `FORMANCY_ADMIN`
 * ([0291](../../../docs/decisions/0291-the-server-serves-the-admin.md)).
 *
 * Unset or empty, it serves the one that came with it: the image carries the admin beside the
 * server, and the npm package carries none. `off` serves none, for a deployment that is an API and
 * nothing else; `on` is unset said aloud, and stops a server that has none to serve. Anything else
 * stops it too: `false` left an admin reachable that whoever wrote it believed was gone.
 *
 * A module of its own because `main.ts` connects to a database when it is imported.
 */
export function adminDirectoryFrom(env: Readonly<Record<string, string | undefined>>, beside: string): string | undefined {
  const value = env['FORMANCY_ADMIN']?.trim() ?? ''
  if (value === 'off') return undefined
  if (value !== '' && value !== 'on') {
    throw new Error(`FORMANCY_ADMIN is "${value}", which is neither on nor off. Write off to serve no admin, or leave it unset.`)
  }
  if (existsSync(join(beside, 'index.html'))) return beside
  if (value === 'on') throw new Error(`FORMANCY_ADMIN is on, and there is no admin in ${beside}. The container image carries it; the npm package does not.`)
  return undefined
}
