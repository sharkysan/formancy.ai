import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { deadLinks } from '../../../scripts/site-links.mjs'

/**
 * What `pnpm build:web` asks of every link it built. The start page's last link led to an address no page ever had, and was deployed (0320).
 *
 * On a small site of its own, since the real one is built after these run: what is asked of that one is asked by the build itself.
 */
let site: string
beforeAll(() => {
  site = mkdtempSync(join(tmpdir(), 'site-links-'))
  const page = (path: string, body: string): void => {
    mkdirSync(dirname(join(site, path)), { recursive: true })
    writeFileSync(join(site, path), `<html><body>${body}</body></html>`)
  }
  page(
    'index.html',
    '<h2 id="modules">Modules</h2><a href="/docs/">there</a><a href="#modules">there</a><a href="/docs/#start">there</a><a class="x" href="/docs/gone/">gone</a><a href="/docs/#gone">gone</a><a href="https://formancy.ai/templates/gone/">gone</a><a href="https://formancy.ai/docs/">there</a>' +
      '<a href="/data/demo/">of another repository</a><a href="https://example.com/gone">of another site</a><a href="mailto:info@example.com">mail</a>',
  )
  page('docs/index.html', '<h2 id="start">Start</h2><a href="../">there</a><a href="./also-gone/?a=1&amp;b=2">gone</a><a href="picture.png">there</a>')
  writeFileSync(join(site, 'docs', 'picture.png'), '')
})
afterAll(() => rmSync(site, { recursive: true, force: true }))

test('a link to a page or to a part of one that is not there is named, and no other', () => {
  expect(deadLinks(site)).toEqual([
    '/docs/index.html -> ./also-gone/?a=1&amp;b=2',
    '/index.html -> /docs/#gone, which has no such part',
    '/index.html -> /docs/gone/',
    '/index.html -> https://formancy.ai/templates/gone/',
  ])
})
