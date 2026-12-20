// Whether each paid module's product page, as formancy.ai serves it, names the module's
// latest release (0273).
//
// A product page's release is typed by hand in apps/site/src/products/<id>.tsx and in its
// index.html's structured data, and the module is released from a repository of its own, so
// no pull request here can see the two part: Formancy Data's page said 0.5.0 from 12 December
// 2026, when 0.6.0 was released, until 20 December. The workflow product-pages.yml runs this
// once a day. For every module in apps/site/src/paid-modules.json -- the list the footer and
// the sitemaps are read from -- it reads the release the served page's SoftwareApplication
// names and the latest release of the module's repository on GitHub, and fails when they
// differ, when the page names none, and when either could not be read.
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
export function servedVersion(html) {
  for (const match of html.matchAll(STRUCTURED)) {
    const data = JSON.parse(match[1])
    const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data]
    const software = nodes.find((node) => node['@type'] === 'SoftwareApplication' && typeof node.softwareVersion === 'string')
    if (software !== undefined) return software.softwareVersion
  }
  return undefined
}

/**
 * What is wrong, one sentence each: `served` maps a module's `product` to the release its
 * page names, `latest` its `repository` to the tag of its latest release, either undefined
 * where it was not read.
 */
export function problems(modules, served, latest) {
  return modules.flatMap((module) => {
    const page = `${SITE}${module.product}`
    const repository = `${OWNER}/${module.repository}`
    const version = served[module.product]
    const tag = latest[module.repository]
    if (version === undefined) return [`${module.name}: ${page} names no release in its structured data`]
    if (tag === undefined) return [`${module.name}: the latest release of ${repository} could not be read`]
    return tag === `v${version}` ? [] : [`${module.name}: ${page} names release ${version}, but the latest release of ${repository} is ${tag}`]
  })
}

async function servedPage(product) {
  try {
    const response = await fetch(`${SITE}${product}`, { headers: { accept: 'text/html' } })
    return response.ok ? servedVersion(await response.text()) : undefined
  } catch {
    return undefined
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
  const served = Object.fromEntries(await Promise.all(modules.map(async (module) => [module.product, await servedPage(module.product)])))
  const latest = Object.fromEntries(await Promise.all(modules.map(async (module) => [module.repository, await latestTag(module.repository)])))
  for (const module of modules) {
    console.log(`${module.name}: page ${String(served[module.product])}, latest release ${String(latest[module.repository])}`)
  }
  const found = problems(modules, served, latest)
  for (const problem of found) console.error(problem)
  if (found.length > 0) process.exitCode = 1
}
