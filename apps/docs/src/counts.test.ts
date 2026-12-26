import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { countTemplates, newestFrozenSpecVersion } from '../../site/derived-figures.js'

/**
 * The decision records, and the counts of them written into prose.
 *
 * This is the fact most certain to go stale, because it changes without anybody
 * editing the sentence that states it — and the branch that adds a record is
 * never the branch that prints the total. It went wrong three times: the README
 * said "Forty-eight" when there were sixty, and the landing page's literal
 * turned `main` red twice through a semantic merge conflict, two branches that
 * did not conflict textually.
 *
 * Spelled-out numbers are the worst of them, because "Forty-eight" does not
 * read as a number to somebody skimming, so it survives twelve additions in a
 * way that "48" would not.
 *
 * So neither document carries a number any more. The page derives one at build
 * time and the README does without. What is guarded here is that arrangement,
 * because putting a literal back would pass every other test in the repository
 * until the next record was added — which is precisely how the last three got
 * in ([0060](../../../docs/decisions/0060-documentation-is-checked.md)).
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const read = (...parts: string[]): string => readFileSync(join(repo, ...parts), 'utf8')

/** A decision record is a numbered Markdown file, the same rule the site uses. */
function decisionRecords(): string[] {
  return readdirSync(join(repo, 'docs', 'decisions')).filter((name) => /^\d{4}-.*\.md$/.test(name))
}

describe('the decision-record count', () => {
  test('is not written into the README at all', () => {
    const readme = read('README.md')

    // The convention is to prefer wording without a number where a number is
    // not the point, because a static Markdown file has no build step to derive
    // one in. "The decision records" cannot go stale.
    expect(readme).toContain('[The decision records](./docs/decisions/)')

    // And nothing reintroduces one. Whatever word sits before the phrase is
    // read out and checked against what is allowed, rather than guessed at with
    // a pattern for "looks like a number" — the first attempt at that flagged
    // "The". Both `60 decision records` and `Sixty decision records` are caught,
    // and the second is the one that actually happened.
    //
    // The capture is letters, digits and hyphens only, so the `[` of a Markdown
    // link never lands in it. An earlier version captured non-whitespace and
    // stripped the bracket afterwards, which CodeQL correctly flagged: a
    // single-argument `replace` removes only the first one, so the guard would
    // have misread `[[The` as a count.
    const ALLOWED = ['The', 'the']
    const words = [...readme.matchAll(/([A-Za-z0-9-]+) decision records/g)].map((match) => match[1]!)

    expect(
      words.filter((word) => !ALLOWED.includes(word)),
      'the README states a record count again — prefer wording without a number',
    ).toEqual([])
  })
})

describe('the number of templates on the landing page', () => {
  test('is counted from the catalogue when the site is built, not written into it', () => {
    // It was a count of decision records until 2026-12-23, which says nothing to somebody
    // choosing a form builder. Handed to the page as a Vite define, as that one was, so a
    // template added is on the page the moment it merges.
    expect(read('apps', 'site', 'src', 'app.tsx')).toContain('String(__TEMPLATES__)')
    expect(read('apps', 'site', 'derived-figures.ts')).toContain('templates/catalog.json')
    // And what it counts is what there is: the forms in the directory, not the entries again.
    const forms = readdirSync(join(repo, 'templates'), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.form.json'))
    expect(countTemplates()).toBe(forms.length)
  })

  test('is what the site asserts, against a differently-resolved list', () => {
    // The site's own case counts the forms through a bundler glob while the build counts the
    // catalogue's entries. Two definitions of "a template", which is what keeps that test from
    // being a tautology — so it has to stay a glob, not be quietly changed to read the define.
    expect(read('apps', 'site', 'src', 'start-page.test.tsx')).toContain("import.meta.glob('../../../templates/**/*.form.json')")
  })
})

describe('every decision record', () => {
  const records = decisionRecords()

  test('is numbered in sequence, with no gaps or repeats', () => {
    // A gap means a record was deleted rather than marked superseded, which the
    // set's own rule forbids: a reversed decision keeps its number and points
    // forward. A repeat means two branches picked the same number, which is the
    // ordinary way this collides.
    const numbers = records.map((name) => Number(name.slice(0, 4))).sort((a, b) => a - b)

    expect(numbers.length).toBeGreaterThan(0)
    expect(numbers).toEqual(numbers.map((_, index) => index + 1))
  })

  test('says what would fail if it were violated', () => {
    // The field that makes the set auditable rather than aspirational. Where
    // nothing enforces a decision the record must say so in those words, not
    // omit the line and leave the reader to assume something does.
    const missing = records.filter((name) => !read('docs', 'decisions', name).includes('**Verified by:**'))

    expect(missing).toEqual([])
  })

  test('carries a status and a date', () => {
    const malformed = records.filter((name) => {
      const text = read('docs', 'decisions', name)
      return !/- \*\*Status:\*\* /.test(text) || !/- \*\*Date:\*\* \d{4}-\d{2}-\d{2}/.test(text)
    })

    expect(malformed).toEqual([])
  })

  test('has a title matching its number', () => {
    // `0058-a-breaker-per-destination.md` must open `# 0058 — …`. A record
    // renumbered in a rebase but not retitled is cited by the wrong number
    // everywhere else, and the citations are how the set is read.
    const mismatched = records.filter((name) => {
      const number = name.slice(0, 4)
      return !read('docs', 'decisions', name).startsWith(`# ${number} — `)
    })

    expect(mismatched).toEqual([])
  })

  test('is listed in the index that says what the set is', () => {
    // `docs/decisions/README.md` is how the set is entered. A record that is
    // not in it exists only for somebody who already knows the number.
    const index = read('docs', 'decisions', 'README.md')

    const unlisted = records.filter((name) => !index.includes(name))

    expect(unlisted).toEqual([])
  })
})

describe('the package version on the landing page', () => {
  test('is derived at build time, not written into the page', () => {
    // It was a literal -- `packages 0.1.0, pre-alpha` -- and a release is exactly the
    // branch that changes it while the page is never the branch that shows it. The same
    // mistake the two counts above were written for, made a third time.
    // `chrome.tsx` since the footer became the shared one both pages render.
    expect(read('apps', 'site', 'src', 'chrome.tsx')).toContain('__PACKAGE_VERSION__')
    expect(read('apps', 'site', 'derived-figures.ts')).toContain('packageVersion')
    for (const config of ['vite.config.ts', 'vitest.config.ts']) {
      // Both, because a define missing from the test config makes the page throw in
      // tests only -- which is a build that passes and a suite that cannot run.
      expect(read('apps', 'site', config), config).toContain('__PACKAGE_VERSION__')
    }
  })

  test('is not a literal anywhere in the page, under any version', () => {
    // Derived from the manifests rather than looking for one known string: whatever
    // version the repository is on must not appear in the page source, whichever it is.
    const version = (JSON.parse(read('package.json')) as { version: string }).version
    expect(version).toMatch(/^\d+\.\d+\.\d+/)
    // Every source file of the page rather than a list of them: it was two files
    // and then three, and a literal in any is the same wrong number on the same page.
    const files = readdirSync(join(repo, 'apps', 'site', 'src')).filter((file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'))
    expect(files).toContain('chrome.tsx')
    for (const file of files) {
      expect(read('apps', 'site', 'src', file), file).not.toContain(version)
    }
  })
})

describe('the spec version on the landing page', () => {
  test('is the newest frozen one, derived at build time: every version the code speaks above it is open', () => {
    // The footer named `CURRENT_SPEC_VERSION` beside the packages' version, and once spec 7 opened
    // it said "Spec version 7 · packages 0.14.0" (0249). It now names the newest frozen version on
    // its own, since a version freezes in one pull request and is released in another. Held here
    // against the code's own list of versions and MIGRATIONS' headings rather than by repeating the
    // derivation: the version named is one the code speaks, frozen, and every newer one is open.
    const migrations = read('MIGRATIONS.md')
    const open = [...migrations.matchAll(/^## Spec version (\d+) is OPEN/gm)].map((match) => match[1]!)
    const frozen = [...migrations.matchAll(/^## Spec version (\d+) is FROZEN/gm)].map((match) => match[1]!)
    const types = read('packages', 'spec', 'src', 'types.ts')
    const versions = [...(/export const SPEC_VERSIONS = \[([^\]]*)\]/.exec(types)?.[1] ?? '').matchAll(/'(\d+)'/g)].map((match) => match[1]!)
    expect(versions.length, 'no versions were read out of the code').toBeGreaterThan(5)

    const named = newestFrozenSpecVersion()
    expect(versions).toContain(named)
    expect(frozen).toContain(named)
    expect(versions.filter((version) => Number(version) > Number(named)).sort()).toEqual([...open].sort())

    expect(read('apps', 'site', 'src', 'chrome.tsx')).toContain('__FROZEN_SPEC_VERSION__')
    expect(read('apps', 'site', 'src', 'chrome.tsx')).not.toContain('CURRENT_SPEC_VERSION')
    for (const config of ['vite.config.ts', 'vitest.config.ts']) {
      expect(read('apps', 'site', config), config).toContain('__FROZEN_SPEC_VERSION__: JSON.stringify(newestFrozenSpecVersion())')
    }
  })
})

describe('the card a shared link shows', () => {
  /*
   * `public/og.png` is what a chat app, a search result and a social post display, and
   * the one before this outlived two rewrites of the headline: the page said "Build the
   * form. Ship your product." while every shared link still said "One engine, in the
   * browser and on the server."
   *
   * Nothing could catch that while the image was a PNG somebody once exported. It is
   * rendered from `og-card.tsx` now, so the headline is source — and this is what fails
   * when the page's headline moves without the card's following it.
   *
   * The image itself is still exported by hand; what is checked is the thing that
   * produces it. `docs/images/README.md` says how.
   */
  const headlineOf = (...parts: string[]): string => {
    const source = read(...parts)
    const opened = source.indexOf('<h1>')
    expect(opened, `${parts.join('/')} has no <h1>`).toBeGreaterThan(-1)
    const closed = source.indexOf('</h1>', opened)

    return (
      source
        .slice(opened + '<h1>'.length, closed)
        // JSX: drop the tags, drop the expressions, keep the words.
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
  }

  test('says what the page says', () => {
    const page = headlineOf('apps', 'site', 'src', 'app.tsx')
    // A guard on the guard: two empty strings would agree with each other.
    expect(page.length).toBeGreaterThan(10)
    expect(headlineOf('apps', 'site', 'src', 'og-card.tsx')).toBe(page)
  })

  test('is rendered from source rather than being a picture nobody can regenerate', () => {
    // The gate that makes the case above worth having: an `og-card.tsx` nothing renders
    // would pass the comparison and still ship last year's PNG.
    expect(read('apps', 'site', 'src', 'main.tsx')).toContain('OgCard')
    expect(existsSync(join(repo, 'apps', 'site', 'public', 'og.png'))).toBe(true)
    // And each paid module's, drawn at `?og` on its product page (0242).
    expect(read('apps', 'site', 'src', 'product-main.tsx')).toContain('ProductOgCard')
  })

  test('and every page of the site names a card the site ships, at the size its head says', () => {
    /*
     * A page's `og:image` is an address under formancy.ai, and nothing reads it but the
     * apps a link is shared in: a card that was never taken, or saved under another name,
     * deploys without a word and every share shows none. So the file has to be in
     * `apps/site/public` at that address's path, which the build copies to it. Its width and
     * height are read off the PNG's own header and held to `og:image:width` and `height`,
     * which an app lays the card out by before it loads it, so a card taken at another
     * scale fails here rather than being cropped by each app differently. Asked of every
     * `index.html` the site builds, so the paid modules' product pages (0242) and any page
     * added later are held too.
     *
     * The pages are the ones git holds, not whatever `index.html` lies under the directory: a
     * walk that skipped a list of known folders also found the coverage report another task
     * had written into `apps/site/coverage` first, and failed CI depending on which ran first.
     * `public` is copied as it is rather than built, so its pages are not asked.
     */
    const site = join(repo, 'apps', 'site')
    const found = execFileSync('git', ['ls-files', '--', 'apps/site'], { cwd: repo, encoding: 'utf8' })
      .split('\n')
      .filter((path) => path.endsWith('/index.html') && !path.startsWith('apps/site/public/'))
      .map((path) => join(repo, ...path.split('/')))
    expect(found.map((page) => page.slice(site.length + 1).replaceAll('\\', '/'))).toEqual(expect.arrayContaining(['index.html', 'products/report/index.html']))

    const cards = found.map((page) => {
      const html = readFileSync(page, 'utf8')
      const meta = (property: string): string => new RegExp(`<meta\\s+property="${property}"\\s+content="([^"]*)"`).exec(html)?.[1] ?? ''
      const image = meta('og:image')
      expect(image, `${page} names no card`).toMatch(/^https:\/\/formancy\.ai\/.+\.png$/)
      const file = join(site, 'public', ...image.slice('https://formancy.ai/'.length).split('/'))
      expect(existsSync(file), `${page} names ${image}, which apps/site/public does not hold`).toBe(true)
      // A PNG's header: the signature, then the IHDR chunk, whose first two fields are the
      // width and the height, big-endian, at bytes 16 and 20.
      const png = readFileSync(file)
      expect(png.subarray(1, 4).toString('latin1'), image).toBe('PNG')
      return { image, size: `${String(png.readUInt32BE(16))}x${String(png.readUInt32BE(20))}`, said: `${meta('og:image:width')}x${meta('og:image:height')}` }
    })
    expect(cards.filter((card) => card.size !== card.said)).toEqual([])
    expect(cards.map((card) => card.image)).toContain('https://formancy.ai/products/report/og.png')
  })
})
