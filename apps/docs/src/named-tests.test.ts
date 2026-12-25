import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * Every test a document names is in the repository.
 *
 * A record's **Verified by** line and the safety analysis say which test holds a claim, and a reader who doubts the claim
 * goes there. Tests are moved, split and joined by changes that are about something else: when this was written, seven of
 * those names led nowhere, some of them for months, and the claim beside each read as held all the same.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const tracked = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n')

const EXTENSION = /\.(?:tsx?|mjs)$/
const TESTS = tracked.filter((path) => /\.test\.(?:tsx?|mjs)$/.test(path))

/** What is told as history, about a test that went with what it tested. The document says that it is gone. */
const GONE: Readonly<Record<string, string>> = {
  'apps/playground/src/demo-model.test.ts': 'the dialog that stood in for a model, until a person carried the model’s turn (#227)',
}

/** A path, or a name alone, with its extension or without, as prose has each of them. */
const NAMED = /(?<![\w./-])(?:[\w.@-]+\/)*[\w-][\w.-]*\.test(?:\.(?:tsx?|mjs))?(?![\w-]|\.\w)/g

/** The names in `text` that no test in the repository answers to. */
function missing(text: string): string[] {
  return (
    [...text.matchAll(NAMED)]
      // A link says the way there from the document, and what it leads to is the same file.
      .map(([name]) => name.replace(/^(?:\.\.?\/)+/, ''))
      .filter((name) => GONE[name] === undefined)
      .filter((name) => {
        const answers = (path: string): boolean => path === name || path.replace(EXTENSION, '') === name
        return !TESTS.some((path) => (name.includes('/') ? answers(path) || path.endsWith(`/${name}`) : answers(basename(path))))
      })
  )
}

const documents = tracked.filter(
  (path) =>
    /\.mdx?$/.test(path) && (/^(?:docs|apps\/docs\/src\/content)\//.test(path) || /^(?:packages\/[^/]+\/)?README\.md$/.test(path) || path === 'CLAUDE.md'),
)

describe('the tests that the documents name', () => {
  test('are in the repository', () => {
    expect(documents.length).toBeGreaterThan(100)

    expect(documents.flatMap((path) => missing(readFileSync(join(repo, path), 'utf8')).map((name) => `${path} names ${name}`))).toEqual([])
  })

  test('are read as prose writes them, and one that is not there is found', () => {
    // A pattern that knew one spelling would pass over the others, and say that all is well.
    expect(missing('Held by `packages/core/src/checks.test.ts`, `checks.test.ts`, and each renderer’s `conformance.test`.')).toEqual([])
    expect(missing('`packages/react/src/checks.test.ts`, `nowhere.test.tsx`, `nowhere.test`.')).toEqual([
      'packages/react/src/checks.test.ts',
      'nowhere.test.tsx',
      'nowhere.test',
    ])
    // The ending of many files is not the name of one.
    expect(missing('Files that end in `.integration.test.ts` need Docker.')).toEqual([])
  })
})
