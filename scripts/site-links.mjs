import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { SITE_ORIGIN } from './site-headers.mjs'

/**
 * What formancy.ai serves from another repository, under this site's own address: each paid module's pages (0242). They are not in this build, so
 * nothing here can say whether they answer.
 */
const ELSEWHERE = ['/data/', '/report/', '/health/']

/**
 * The links of the built site that lead nowhere on it: to a page that is not there, or to a part of one that has no such part.
 *
 * Asked of every page that was built, the documentation's among them, since a link is typed by hand and a page is renamed by somebody else. The start
 * page's last one, "Quickstart", led to an address that no page ever had, and it built and was deployed for as long as it stood there (0320).
 */
export function deadLinks(site) {
  const pages = readdirSync(site, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.html'))
  const read = new Map()
  const html = (file) => {
    if (!read.has(file)) read.set(file, readFileSync(join(site, file), 'utf8'))
    return read.get(file)
  }

  const dead = new Set()
  for (const page of pages) {
    const at = `${SITE_ORIGIN}/${page.replace(/(^|\/)index\.html$/, '$1')}`
    for (const [, written] of html(page).matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
      const url = new URL(written.replaceAll('&amp;', '&'), at)
      if (url.origin !== SITE_ORIGIN || ELSEWHERE.some((path) => url.pathname.startsWith(path))) continue
      const path = decodeURIComponent(url.pathname)
      const file = [path, join(path, 'index.html')].map((each) => each.replaceAll('\\', '/').slice(1)).find((each) => each !== '' && isFile(join(site, each)))
      if (file === undefined) dead.add(`/${page} -> ${written}`)
      // A part is looked for in what was sent. The playground's and the starter's parts are drawn by a script, and nothing links to one.
      else if (url.hash.length > 1 && file.endsWith('.html') && !html(file).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`)) {
        dead.add(`/${page} -> ${written}, which has no such part`)
      }
    }
  }
  return [...dead].sort()
}

const isFile = (path) => existsSync(path) && statSync(path).isFile()
