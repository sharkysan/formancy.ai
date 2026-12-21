// Whether each paid module's product page names the module's latest release (0273), read from
// the page's file in this repository, and whether formancy.ai serves the page that file is
// (0278).
//
// A product page's release is typed by hand in apps/site/src/products/<id>.tsx and in its
// index.html's structured data, and the module is released from a repository of its own, so
// no pull request here can see the two part: Formancy Data's page said 0.5.0 from 12 December
// 2026, when 0.6.0 was released, until 20 December. The workflow product-pages.yml runs this
// once a day on main, which the site is deployed from. For every module in
// apps/site/src/paid-modules.json -- the list the footer and the sitemaps are read from -- it
// reads the release the SoftwareApplication in the page's index.html names and the latest
// release of the module's repository on GitHub, and fails when they differ, when the page
// names none, and when the latest release could not be read.
//
// It then asks formancy.ai for each page, and fails when the page served names another release
// than its file: the deploy from main has not reached it. A page that could not be read -- an
// error, a status other than success, a challenge from the site's bot protection, or no release
// in what came back -- fails nothing and is printed, as a warning in Actions. The first run on
// GitHub's runners, on 2026-12-21, read none of the three pages, which answered from elsewhere
// with the release each file names; reading the served page alone made the check red every
// morning for a reason that was not the page's.
//
// `node scripts/product-releases.mjs` prints what it compared and exits 1 on any problem.
// GITHUB_TOKEN, when set, is sent to GitHub's API, whose limit without one is low.
//
// Node's built-ins only, so the workflow needs no install.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SITE = 'https://formancy.ai'
export const OWNER = 'sharkysan'

const STRUCTURED = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g

/** The release `html`'s SoftwareApplication names as its `softwareVersion`, or undefined when no such node names one. */
export function namedRelease(html) {
  for (const match of html.matchAll(STRUCTURED)) {
    const data = JSON.parse(match[1])
    const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data]
    const software = nodes.find((node) => node['@type'] === 'SoftwareApplication' && typeof node.softwareVersion === 'string')
    if (software !== undefined) return software.softwareVersion
  }
  return undefined
}

/** Where this repository keeps `module`'s product page, from its root: the file the site sends for it. */
export function pageFile(module) {
  return `apps/site${module.product}index.html`
}

/**
 * What formancy.ai's `response` to a page's request says: the release the page names, or why
 * it could not be read -- a status other than success, a challenge, which Cloudflare marks with
 * `cf-mitigated` whatever its status, or no release in what came back.
 */
export async function servedAnswer(response) {
  const challenge = response.headers.get('cf-mitigated')
  if (!response.ok || challenge !== null) {
    return { unread: `HTTP ${response.status}${challenge === null ? '' : `, cf-mitigated: ${challenge}`}` }
  }
  let release
  try {
    release = namedRelease(await response.text())
  } catch (error) {
    return { unread: `HTTP ${response.status}, its structured data unreadable: ${String(error)}` }
  }
  return release === undefined ? { unread: `HTTP ${response.status}, with no release in its structured data` } : { release }
}

/**
 * What is wrong, one sentence each: `pages` maps a module's `product` to the release its file
 * here names, `latest` its `repository` to the tag of its latest release, either undefined
 * where it was not read, and `served` its `product` to formancy.ai's answer for the page. A
 * page formancy.ai did not let be read is none of them; `unread` says it.
 */
export function problems(modules, pages, latest, served) {
  return modules.flatMap((module) => {
    const file = pageFile(module)
    const repository = `${OWNER}/${module.repository}`
    const version = pages[module.product]
    const tag = latest[module.repository]
    const release = served[module.product]?.release
    const found = []
    if (version === undefined) found.push(`${module.name}: ${file} names no release in its structured data`)
    if (tag === undefined) found.push(`${module.name}: the latest release of ${repository} could not be read`)
    if (version !== undefined && tag !== undefined && tag !== `v${version}`) {
      found.push(`${module.name}: ${file} names release ${version}, but the latest release of ${repository} is ${tag}`)
    }
    if (version !== undefined && release !== undefined && release !== version) {
      found.push(`${module.name}: ${SITE}${module.product} serves release ${release}, but ${file} names ${version}: the deploy from main has not reached it`)
    }
    return found
  })
}

/** The pages formancy.ai did not let be read, one sentence each, which fail nothing. */
export function unread(modules, served) {
  return modules.flatMap((module) => {
    const why = served[module.product]?.unread
    return why === undefined ? [] : [`${module.name}: ${SITE}${module.product} could not be read (${why}); the release it serves was not compared`]
  })
}

async function servedPage(product) {
  try {
    return await servedAnswer(await fetch(`${SITE}${product}`, { headers: { accept: 'text/html' } }))
  } catch (error) {
    const code = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : ''
    return { unread: `${String(error)}${code}` }
  }
}

async function latestTag(repository) {
  const headers = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  try {
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${repository}/releases/latest`, { headers })
    if (!response.ok) return undefined
    const release = await response.json()
    return typeof release.tag_name === 'string' ? release.tag_name : undefined
  } catch {
    return undefined
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..')
  const modules = JSON.parse(readFileSync(join(root, 'apps', 'site', 'src', 'paid-modules.json'), 'utf8'))
  const pages = Object.fromEntries(modules.map((module) => [module.product, namedRelease(readFileSync(join(root, pageFile(module)), 'utf8'))]))
  const latest = Object.fromEntries(await Promise.all(modules.map(async (module) => [module.repository, await latestTag(module.repository)])))
  const served = Object.fromEntries(await Promise.all(modules.map(async (module) => [module.product, await servedPage(module.product)])))
  for (const module of modules) {
    const answer = served[module.product]
    console.log(
      `${module.name}: ${pageFile(module)} names ${String(pages[module.product])}, formancy.ai serves ${answer.release ?? 'a page not read'}, ` +
        `latest release ${String(latest[module.repository])}`,
    )
  }
  for (const note of unread(modules, served)) console.log(process.env.GITHUB_ACTIONS === 'true' ? `::warning::${note}` : note)
  const found = problems(modules, pages, latest, served)
  for (const problem of found) console.error(problem)
  if (found.length > 0) process.exitCode = 1
}
