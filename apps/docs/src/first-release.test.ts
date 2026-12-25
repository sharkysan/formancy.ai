import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * A package that is not on npm yet is not offered as though it were, and the page stops saying so once it is.
 *
 * The site is built from `main`, and a package reaches npm with the next release. In between, a page that says
 * `npm install @formancy/…` sends somebody to a 404, which the documentation has done before (0190). Whether a name is on npm
 * is a question for the network, so it is read from the changelog: a package named under *Unreleased* and under no release has
 * not been in one. The release moves those lines under its version, and then this fails until the words are gone.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (path: string): string => readFileSync(join(repo, path), 'utf8')

/** The packages a changelog tells of for the first time under *Unreleased*. */
function newIn(changelog: string): string[] {
  const [, unreleased = '', ...released] = changelog.split(/^## /m)
  if (!unreleased.startsWith('Unreleased')) return []
  const named = (text: string): Set<string> => new Set([...text.matchAll(/@formancy\/[a-z][a-z-]*/g)].map(([name]) => name))
  const before = named(released.join('\n'))
  return [...named(unreleased)].filter((name) => !before.has(name))
}

const SAID = /\bnot on npm yet\b/i

/** What is wrong with a document, given the packages that are new. */
function wrongWith(text: string, added: readonly string[]): string[] {
  const offered = [...text.matchAll(/^\s*(?:npm (?:install|i)|pnpm add|yarn add) .*$/gm)].flatMap(([line]) =>
    added.filter((name) => new RegExp(`${name}(?![\\w-])`).test(line)),
  )
  return [
    ...(SAID.test(text) ? [] : offered.map((name) => `installs ${name} and does not say that it is not on npm yet`)),
    ...(SAID.test(text) && offered.length === 0 ? ['says that something is not on npm yet, and installs nothing that is new'] : []),
  ]
}

const pages = readdirSync(join(repo, 'apps', 'docs', 'src', 'content', 'docs'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name))
  .map((entry) => relative(repo, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))

describe('a package that no release has had', () => {
  test('is said not to be on npm yet where it is installed, and nothing else is', () => {
    const added = newIn(read('CHANGELOG.md'))
    const documents = ['README.md', ...readdirSync(join(repo, 'packages')).map((name) => `packages/${name}/README.md`), ...pages]

    expect(
      documents.flatMap((path) => {
        let text: string
        try {
          text = read(path)
        } catch {
          return []
        }
        return wrongWith(text, added).map((problem) => `${path} ${problem}`)
      }),
    ).toEqual([])
  })

  test('is found by the changelog, and is no longer new once a release has it', () => {
    const line = '- **Added: `@formancy/new`** beside `@formancy/old`.'
    const before = '## 1.0.0\n\n- `@formancy/old` came.\n'
    expect(newIn(`# Changelog\n\n## Unreleased\n\n${line}\n\n${before}`)).toEqual(['@formancy/new'])
    expect(newIn(`# Changelog\n\n## Unreleased\n\n## 1.1.0\n\n${line}\n\n${before}`)).toEqual([])
    expect(newIn(`# Changelog\n\n## 1.1.0\n\n${line}\n\n${before}`)).toEqual([])
  })

  test('and each way of being wrong is told', () => {
    expect(wrongWith('```bash\nnpm install @formancy/new @formancy/old\n```', ['@formancy/new'])).toHaveLength(1)
    expect(wrongWith('Not on npm yet.\n\n```bash\nnpm install @formancy/new\n```', ['@formancy/new'])).toEqual([])
    expect(wrongWith('Not on npm yet.\n\n```bash\nnpm install @formancy/new\n```', [])).toHaveLength(1)
    // A name that begins like another is another.
    expect(wrongWith('npm install @formancy/new-thing', ['@formancy/new'])).toEqual([])
  })
})
