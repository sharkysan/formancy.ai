import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'

/**
 * CodeRabbit reviews a pull request here and decides nothing
 * ([0276](../../../docs/decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)).
 *
 * Its defaults go further than a reviewer's comments. It writes a summary into the pull
 * request's description, under its author's name. It offers to commit to the branch: tests
 * it wrote, fixes for its own comments, for a failing build and for a merge conflict. And it
 * would lint the code by rules of its own, which are not the ones this repository publishes.
 * Each is a setting in `.coderabbit.yaml`, and CodeRabbit reads that file from the pull
 * request's own branch, so the edit that brings one back is a line in a pull request. That
 * line looks like configuration. These cases make it fail.
 *
 * What this cannot check is that CodeRabbit still spells its settings this way. Its schema
 * refuses a key it does not know, but no copy of it is held here, and a check that fetched
 * it would answer from the network, differently in CI than locally. The file was read
 * against `schema.v2.json` on 2026-12-21, which the record says.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

type Toggle = { enabled?: unknown }

/** The parts of CodeRabbit's settings these cases read; the rest are its defaults. */
type Settings = {
  reviews?: {
    high_level_summary?: unknown
    high_level_summary_in_walkthrough?: unknown
    request_changes_workflow?: unknown
    auto_approvals?: Toggle
    finishing_touches?: Record<string, unknown>
    post_merge_actions?: unknown[]
    path_filters?: unknown[]
    tools?: Record<string, Toggle>
  }
  knowledge_base?: { code_guidelines?: { filePatterns?: unknown[] } }
}

const settings = (): Settings => parse(readFileSync(join(repo, '.coderabbit.yaml'), 'utf8')) as Settings

/** The finishing touches that commit to the branch, each enabled by CodeRabbit's default. */
const committing = ['unit_tests', 'autofix', 'fix_ci', 'resolve_merge_conflict'] as const

describe('the CodeRabbit configuration', () => {
  test('writes no summary into the description of a pull request', () => {
    /*
     * With its default, CodeRabbit appended "Summary by CodeRabbit" to #400's description,
     * and it was taken out by hand before the merge. A description is what its author says
     * the change does, and the reviewer of a regulated change reads it as that; text nobody
     * wrote, under the author's name, is the wrong statement this repository holds worse than
     * an absent one. The summary is kept, in CodeRabbit's own comment.
     */
    const reviews = settings().reviews

    expect(reviews?.high_level_summary, 'the summary would be written into the description').toBe(false)
    expect(reviews?.high_level_summary_in_walkthrough, 'the summary would be lost rather than moved').toBe(true)
  })

  test('turns off every finishing touch that commits to the branch, and adds none', () => {
    /*
     * Each of these, on, puts a commit or a pull request on a contributor's branch that a
     * person did not write: tests nobody watched fail first, which LIFECYCLE.md does not
     * accept as tests, and fixes to a build or a conflict that nobody reasoned about. A
     * missing entry is CodeRabbit's default, which is on, so absence fails here as well.
     */
    const touches = settings().reviews?.finishing_touches ?? {}

    for (const touch of committing) {
      expect((touches[touch] as Toggle | undefined)?.enabled, `finishing_touches.${touch} is not turned off`).toBe(false)
    }

    // Any other touch, `simplify` or one added under `custom`, commits the same way.
    const others = Object.entries(touches).filter(([name]) => !(committing as readonly string[]).includes(name))
    for (const [name, value] of others) {
      const on = Array.isArray(value) ? value.length > 0 : (value as Toggle).enabled !== false
      expect(on, `finishing_touches.${name} is on`).toBe(false)
    }
  })

  test('runs no action after a merge', () => {
    // A post-merge action is a prompt CodeRabbit carries out on `main` after the merge,
    // past the last point at which anybody reviewed anything.
    expect(settings().reviews?.post_merge_actions ?? []).toEqual([])
  })

  test('approves nothing on its own', () => {
    /*
     * An approval is a maintainer's (§11.6 of the architecture). `auto_approvals.enabled` is
     * off by CodeRabbit's default and stated anyway, so that turning it on is an edit to a
     * line here rather than a line nobody sees added. `request_changes_workflow` is its
     * legacy spelling, which turns the same thing on.
     */
    const reviews = settings().reviews

    expect(reviews?.auto_approvals?.enabled, 'auto_approvals.enabled is not stated as off').toBe(false)
    expect(reviews?.request_changes_workflow ?? false, 'the legacy spelling turns approvals back on').toBe(false)
  })

  test('leaves linting to the rules this repository publishes', () => {
    /*
     * The four formancy repositories lint by one set of rules, `@formancy/code-style`'s
     * (0225), and CI runs them. Biome and Oxlint run rules of their own, so their findings
     * argue with rules already decided. ESLint is CodeRabbit's run of the same config with
     * nothing built, and the type-aware rules read the built declarations, so what it
     * reports is what a missing build looks like.
     */
    const tools = settings().reviews?.tools ?? {}

    for (const linter of ['eslint', 'biome', 'oxc']) {
      expect(tools[linter]?.enabled, `tools.${linter} would lint by other rules`).toBe(false)
    }
  })

  test('leaves out of a review only files that are there', () => {
    /*
     * The filters keep the generated files out of a review, where a suggestion is undone by
     * the next build (CLAUDE.md). A filter whose file was moved filters nothing and still
     * reads as though it did, so each must name a path that exists.
     */
    const filters = (settings().reviews?.path_filters ?? []) as string[]

    expect(filters.length).toBeGreaterThan(0)
    for (const filter of filters) {
      expect(filter.startsWith('!'), `${filter} would narrow the review to itself`).toBe(true)
      const path = filter.slice(1).replace(/\/\*\*$/, '')
      expect(existsSync(join(repo, path)), `${filter} names nothing`).toBe(true)
    }
  })

  test('reads its review guidelines from files that are there', () => {
    // A guideline file that was renamed is a review against nothing, which nobody notices,
    // because the review still arrives.
    const patterns = (settings().knowledge_base?.code_guidelines?.filePatterns ?? []) as string[]

    expect(patterns).toContain('CLAUDE.md')
    for (const pattern of patterns) {
      expect(existsSync(join(repo, pattern)), `${pattern} names nothing`).toBe(true)
    }
  })
})
