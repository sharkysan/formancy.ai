import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { namedRelease, pageFile, problems, servedAnswer, unread } from '../../../scripts/product-releases.mjs'
import type { PaidModule } from '../../../scripts/product-releases.mjs'

/**
 * Whether each paid module's product page names the module's latest release (0273), read from
 * the page's file here, and whether formancy.ai serves that file (0278).
 *
 * The page's release is typed by hand in this repository, and the module is released from
 * another, so nothing in a pull request here can see the two part. The workflow
 * `product-pages.yml` runs `scripts/product-releases.mjs` once a day on main against each
 * page's file, each module's latest release on GitHub and the pages formancy.ai serves. What
 * can be held without the network is held here: how a page's release is read from its head,
 * what counts as the two disagreeing, what an answer the site would not let be read is, and
 * that the files the check reads are this repository's product pages.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const MODULES = JSON.parse(readFileSync(join(root, 'apps', 'site', 'src', 'paid-modules.json'), 'utf8')) as PaidModule[]

/** A head whose structured data is `graph`, as a product page's `index.html` writes it. */
const head = (graph: unknown): string =>
  `<!doctype html><html><head><title>t</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script></head><body></body></html>`

const DATA: PaidModule = { name: 'Formancy Data', product: '/products/data/', repository: 'formancy.ai-data', pages: [], sitemaps: [] }
const REPORT: PaidModule = { name: 'Formancy Report', product: '/products/report/', repository: 'formancy.ai-report', pages: [], sitemaps: [] }

describe('the release a page names', () => {
  // The release is the SoftwareApplication's, the node a search engine reads it from; the
  // page's other nodes, a WebPage and a BreadcrumbList, carry none, and a version read from
  // the wrong node, or from the page's text, would compare something nobody is shown as the
  // release.
  test("is its SoftwareApplication's softwareVersion, and none when it has no such node", () => {
    const page = head([
      { '@type': 'WebPage', version: '9.9.9' },
      { '@type': 'SoftwareApplication', softwareVersion: '0.6.0' },
    ])
    expect(namedRelease(page)).toBe('0.6.0')
    expect(namedRelease(head([{ '@type': 'WebPage' }]))).toBeUndefined()
    expect(namedRelease('<!doctype html><html><head><title>t</title></head><body>Release 0.6.0</body></html>')).toBeUndefined()
  })

  // The check reads each page from the path `pageFile` names, and this reads the same path: a
  // path that named no page would stop the run on a missing file every day, and one that named
  // another file would compare a release no page shows.
  test('is read from every product page this repository builds, at the path the check reads', () => {
    for (const module of MODULES) {
      expect(pageFile(module), module.name).toBe(`apps/site${module.product}index.html`)
      const html = readFileSync(join(root, pageFile(module)), 'utf8')
      expect(namedRelease(html), module.name).toMatch(/^\d+\.\d+\.\d+$/)
    }
  })
})

describe('a page and its module disagreeing', () => {
  // The failure this exists for: Formancy Data's page said 0.5.0 from 12 December 2026, when
  // 0.6.0 was released, until 20 December, and nothing failed.
  test("is a page's release other than its repository's latest, said with both", () => {
    expect(
      problems(
        [DATA, REPORT],
        { '/products/data/': '0.5.0', '/products/report/': '0.3.0' },
        { 'formancy.ai-data': 'v0.6.0', 'formancy.ai-report': 'v0.3.0' },
        {},
      ),
    ).toEqual(['Formancy Data: apps/site/products/data/index.html names release 0.5.0, but the latest release of sharkysan/formancy.ai-data is v0.6.0'])
    expect(problems([DATA], { '/products/data/': '0.6.0' }, { 'formancy.ai-data': 'v0.6.0' }, {})).toEqual([])
  })

  // Fail closed: a page with no release, and a repository with none or none read, are not
  // a page that agrees. A check that passed when it could read nothing would pass on the day
  // GitHub was down, and on a page whose head lost its structured data.
  test('is a page with no release, and a repository whose latest release was not read', () => {
    expect(problems([DATA], { '/products/data/': undefined }, { 'formancy.ai-data': 'v0.6.0' }, {})).toEqual([
      'Formancy Data: apps/site/products/data/index.html names no release in its structured data',
    ])
    expect(problems([DATA], { '/products/data/': '0.6.0' }, { 'formancy.ai-data': undefined }, {})).toEqual([
      'Formancy Data: the latest release of sharkysan/formancy.ai-data could not be read',
    ])
  })

  // Every module the footer links is checked, read from the list the footer, the sitemaps and
  // now this check share: a fourth module added there is checked without anyone remembering to.
  test('is asked of every module in paid-modules.json, each with its repository', () => {
    expect(MODULES.length).toBeGreaterThan(0)
    for (const module of MODULES) expect(module.repository, module.name).toMatch(/^formancy\.ai-[a-z]+$/)
  })
})

describe('the page formancy.ai serves', () => {
  // The file is right and the site still shows the old page: a deploy from main that failed or
  // has not finished. Comparing the file alone would pass while every visitor read the old
  // release.
  test('is a problem when it names another release than its file, said as a deploy that has not reached it', () => {
    const pages = { '/products/data/': '0.7.0' }
    const latest = { 'formancy.ai-data': 'v0.7.0' }
    expect(problems([DATA], pages, latest, { '/products/data/': { release: '0.6.0' } })).toEqual([
      'Formancy Data: https://formancy.ai/products/data/ serves release 0.6.0, but apps/site/products/data/index.html names 0.7.0: the deploy from main has not reached it',
    ])
    expect(problems([DATA], pages, latest, { '/products/data/': { release: '0.7.0' } })).toEqual([])
  })

  // The run of 2026-12-21: from GitHub's runners none of the three pages could be read, while
  // each served the release its file names, and the check said each "names no release". A
  // page the site would not let be read says nothing about the page, so it fails nothing and
  // is said as what it is, with the answer that made it so.
  test('fails nothing when it could not be read, and says why', () => {
    const served = { '/products/data/': { unread: 'HTTP 403, cf-mitigated: challenge' } }
    expect(problems([DATA], { '/products/data/': '0.7.0' }, { 'formancy.ai-data': 'v0.7.0' }, served)).toEqual([])
    expect(unread([DATA, REPORT], { ...served, '/products/report/': { release: '0.3.0' } })).toEqual([
      'Formancy Data: https://formancy.ai/products/data/ could not be read (HTTP 403, cf-mitigated: challenge); the release it serves was not compared',
    ])
  })

  // What could not be read is told apart from what was: a challenge Cloudflare marks, whatever
  // its status, an error status, and a page that came back without a release, each named; and a
  // page that came back with one is that release. Taking a challenge for a page would compare a
  // release nobody serves; taking a page for a challenge would never compare one.
  test("is read from the site's answer, or said to be unread with the answer's status", async () => {
    const answer = (body: string, status: number, headers: Record<string, string> = {}) =>
      servedAnswer(new Response(body, { status, headers: { 'content-type': 'text/html', ...headers } }))
    const page = head([{ '@type': 'SoftwareApplication', softwareVersion: '0.7.0' }])
    expect(await answer(page, 200)).toEqual({ release: '0.7.0' })
    expect(await answer('<html>Just a moment...</html>', 403, { 'cf-mitigated': 'challenge' })).toEqual({ unread: 'HTTP 403, cf-mitigated: challenge' })
    expect(await answer(page, 200, { 'cf-mitigated': 'challenge' })).toEqual({ unread: 'HTTP 200, cf-mitigated: challenge' })
    expect(await answer('busy', 503)).toEqual({ unread: 'HTTP 503' })
    expect(await answer('<html><head></head></html>', 200)).toEqual({ unread: 'HTTP 200, with no release in its structured data' })
  })
})
