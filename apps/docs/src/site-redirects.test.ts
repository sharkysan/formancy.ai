import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The paid modules' pages under formancy.ai are served by Workers of their own, whose routes take
 * `/data/demo` and `/data/demo/` with whatever follows. A route without an asterisk takes no query, so
 * `/data/demo?lang=en` reached this site, which has no such page, and was a 404. A newsletter or a
 * social network that hangs a parameter on a link makes such an address.
 *
 * `apps/site/public/_redirects` sends each on to its slash. Cloudflare's asset server keeps the query of
 * the request where the rule names none, which is its code's behaviour and not its documentation's: the
 * test holds that no rule names one.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const file = join(root, 'apps/site/public/_redirects')

interface Module {
  readonly pages: readonly string[]
  readonly sitemaps: readonly string[]
}

/** Where each module's Workers begin: its pages, and the folder of a sitemap of its own. */
const mounts = (JSON.parse(readFileSync(join(root, 'apps/site/src/paid-modules.json'), 'utf8')) as Module[]).flatMap(({ pages, sitemaps }) =>
  [...pages, ...sitemaps].map((address) => new URL('.', address).pathname),
)

const rules = (): string[][] =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#'))
        .map((line) => line.split(/\s+/))
    : []

describe('an address of a paid module without its slash', () => {
  test('is sent on to the slash, for every page another Worker serves', () => {
    expect(mounts, 'the modules name no page').toContain('/data/demo/')
    expect(
      rules()
        .map(([from, to, status]) => `${from ?? ''} ${to ?? ''} ${status ?? ''}`)
        .sort(),
    ).toEqual(mounts.map((mount) => `${mount.slice(0, -1)} ${mount} 307`).sort())
  })
})
