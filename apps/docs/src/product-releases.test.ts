import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { problems, servedVersion } from '../../../scripts/product-releases.mjs'
import type { PaidModule } from '../../../scripts/product-releases.mjs'

/**
 * Whether each paid module's product page names the module's latest release (0273).
 *
 * The page's release is typed by hand in this repository, and the module is released from
 * another, so nothing in a pull request here can see the two part. The workflow
 * `product-pages.yml` runs `scripts/product-releases.mjs` once a day against the pages
 * formancy.ai serves and each module's latest release on GitHub. What can be held without
 * the network is held here: how a page's release is read from its head, what counts as the
 * two disagreeing, and that the heads this repository builds are ones the check reads.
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
    expect(servedVersion(page)).toBe('0.6.0')
    expect(servedVersion(head([{ '@type': 'WebPage' }]))).toBeUndefined()
    expect(servedVersion('<!doctype html><html><head><title>t</title></head><body>Release 0.6.0</body></html>')).toBeUndefined()
  })

  // Each product page this repository builds is read by the check as the check reads a
  // served one: a head the parser could not read would fail every day for a page nobody
  // changed.
  test('is read from every product page this repository builds', () => {
    for (const module of MODULES) {
      const html = readFileSync(join(root, 'apps', 'site', module.product, 'index.html'), 'utf8')
      expect(servedVersion(html), module.name).toMatch(/^\d+\.\d+\.\d+$/)
    }
  })
})

describe('a page and its module disagreeing', () => {
  // The failure this exists for: Formancy Data's page said 0.5.0 from 12 December 2026, when
  // 0.6.0 was released, until 20 December, and nothing failed.
  test("is a page's release other than its repository's latest, said with both", () => {
    expect(
      problems([DATA, REPORT], { '/products/data/': '0.5.0', '/products/report/': '0.3.0' }, { 'formancy.ai-data': 'v0.6.0', 'formancy.ai-report': 'v0.3.0' }),
    ).toEqual(['Formancy Data: https://formancy.ai/products/data/ names release 0.5.0, but the latest release of sharkysan/formancy.ai-data is v0.6.0'])
    expect(problems([DATA], { '/products/data/': '0.6.0' }, { 'formancy.ai-data': 'v0.6.0' })).toEqual([])
  })

  // Fail closed: a page with no release, and a repository with none or none read, are not
  // a page that agrees. A check that passed when it could read nothing would pass on the day
  // the site or GitHub was down, and on a page whose head lost its structured data.
  test('is a page with no release, and a repository whose latest release was not read', () => {
    expect(problems([DATA], { '/products/data/': undefined }, { 'formancy.ai-data': 'v0.6.0' })).toEqual([
      'Formancy Data: https://formancy.ai/products/data/ names no release in its structured data',
    ])
    expect(problems([DATA], { '/products/data/': '0.6.0' }, { 'formancy.ai-data': undefined })).toEqual([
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
