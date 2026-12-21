import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, matchesGlob } from 'node:path'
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
 * A file CodeRabbit cannot read brings every default back at once: by its documentation, a
 * file that fails to parse or holds a value of the wrong type is dropped for that review. So
 * the first case holds the whole file to the settings and values that were read against
 * CodeRabbit's schema. What this cannot check is that CodeRabbit still spells them this way.
 * No copy of its schema is held here, and a check that fetched it would answer from the
 * network, differently in CI than locally. The file was read against `schema.v2.json` on
 * 2026-12-21, which the record says.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

type Toggle = { enabled?: unknown }

/** The parts of CodeRabbit's settings the cases below read. */
type Settings = {
  reviews?: {
    high_level_summary?: unknown
    request_changes_workflow?: unknown
    auto_approvals?: Toggle & { allow_author_approval?: unknown }
    finishing_touches?: Record<string, unknown>
    post_merge_actions?: unknown[]
    path_filters?: unknown[]
    tools?: Record<string, Toggle>
  }
  knowledge_base?: { code_guidelines?: Toggle & { filePatterns?: unknown[] } }
}

const text = (): string => readFileSync(join(repo, '.coderabbit.yaml'), 'utf8')
const settings = (): Settings => parse(text()) as Settings

const boolean = (value: unknown): boolean => typeof value === 'boolean'
const strings = (value: unknown): boolean => Array.isArray(value) && value.every((each) => typeof each === 'string')

/**
 * Every setting the file may hold, each read against CodeRabbit's `schema.v2.json` on
 * 2026-12-21, with a test of the values that schema accepts for it. A setting added to the
 * file is added here once somebody has read it there.
 */
const read: Readonly<Record<string, (value: unknown) => boolean>> = {
  language: (value) => value === 'en-GB',
  'reviews.high_level_summary': boolean,
  'reviews.auto_approvals.enabled': boolean,
  'reviews.auto_approvals.allow_author_approval': boolean,
  'reviews.finishing_touches.unit_tests.enabled': boolean,
  'reviews.finishing_touches.autofix.enabled': boolean,
  'reviews.finishing_touches.fix_ci.enabled': boolean,
  'reviews.finishing_touches.resolve_merge_conflict.enabled': boolean,
  'reviews.pre_merge_checks.title.mode': (value) => value === 'off' || value === 'warning' || value === 'error',
  'reviews.in_progress_fortune': boolean,
  'reviews.sequence_diagrams': boolean,
  'reviews.path_filters': strings,
  'reviews.tools.eslint.enabled': boolean,
  'reviews.tools.biome.enabled': boolean,
  'reviews.tools.oxc.enabled': boolean,
  'knowledge_base.code_guidelines.enabled': (value) => value === true,
  'knowledge_base.code_guidelines.filePatterns': strings,
}

/** Each setting in a parsed document by its dotted path; a list is one setting. */
const leaves = (node: unknown, path: string[] = []): [string, unknown][] =>
  node !== null && typeof node === 'object' && !Array.isArray(node)
    ? Object.entries(node).flatMap(([key, value]) => leaves(value, [...path, key]))
    : [[path.join('.'), node]]

/** The finishing touches that commit to the branch, each enabled by CodeRabbit's default. */
const committing = ['unit_tests', 'autofix', 'fix_ci', 'resolve_merge_conflict'] as const

/** Every file git holds, as a path from the repository's root. */
const tracked = (): string[] =>
  execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\n')
    .filter(Boolean)

/**
 * The files a generator writes, by what each says of itself: a first line naming the
 * generator, or, for a page, the note the spec reference opens with, which its generator's
 * source and this file also hold.
 */
const generated = (): string[] =>
  tracked().filter((path) => {
    if (!/\.(md|ts|js|mjs|yml|yaml|json)$/.test(path) || !existsSync(join(repo, path))) return false
    const content = readFileSync(join(repo, path), 'utf8')
    return (content.split('\n', 1)[0] ?? '').includes('GENERATED by') || (path.endsWith('.md') && content.includes(':::note[This page is generated]'))
  })

describe('the CodeRabbit configuration', () => {
  test("holds only settings read against CodeRabbit's schema, each with a value it accepts", () => {
    /*
     * A misspelt key, a value of the wrong type or a setting nobody read — `inheritance`,
     * which takes settings from elsewhere — leaves every case below passing on the keys they
     * read, while CodeRabbit drops the file and writes its summary into the description
     * again. `enabled: "false"` is a string here, and fails as one.
     */
    for (const [path, value] of leaves(parse(text()))) {
      const accepts = read[path]

      expect(accepts, `${path} was not read against CodeRabbit's schema`).toBeDefined()
      expect(accepts?.(value), `${path}: ${JSON.stringify(value)} is not a value the schema was read to accept`).toBe(true)
    }
  })

  test('writes no summary into the description of a pull request', () => {
    /*
     * With its default, CodeRabbit appended "Summary by CodeRabbit" to #400's description,
     * and it was taken out by hand before the merge. A description is what its author says
     * the change does, and the reviewer of a regulated change reads it as that; text nobody
     * wrote, under the author's name, is the wrong statement this repository holds worse than
     * an absent one.
     */
    expect(settings().reviews?.high_level_summary, 'the summary would be written into the description').toBe(false)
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

  test('approves nothing, and lets no author have it approve their own pull request', () => {
    /*
     * An approval is a maintainer's (§11.6 of the architecture). `auto_approvals.enabled` is
     * off by CodeRabbit's default and stated anyway, so that turning it on is an edit to a
     * line here rather than a line nobody sees added. `request_changes_workflow` is its
     * legacy spelling, which turns the same thing on. Whether `@coderabbitai approve`
     * approves with it off, CodeRabbit's command reference and its schema disagree, so an
     * author is refused the command as well.
     */
    const reviews = settings().reviews

    expect(reviews?.auto_approvals?.enabled, 'auto_approvals.enabled is not stated as off').toBe(false)
    expect(reviews?.auto_approvals?.allow_author_approval, 'an author could have it approve their own').toBe(false)
    expect(reviews?.request_changes_workflow ?? false, 'the legacy spelling turns approvals back on').toBe(false)
  })

  test('leaves linting to the rules this repository publishes', () => {
    /*
     * The four formancy repositories lint by one set of rules, `@formancy/code-style`'s
     * (0225), and CI runs them with every rule, the type-aware ones included. Biome and
     * Oxlint run rules of their own, so their findings argue with rules already decided.
     * CodeRabbit's ESLint, by its documentation, runs without type information, so at best
     * it repeats part of a gate that has already run.
     */
    const tools = settings().reviews?.tools ?? {}

    for (const linter of ['eslint', 'biome', 'oxc']) {
      expect(tools[linter]?.enabled, `tools.${linter} would lint by other rules`).toBe(false)
    }
  })

  test('leaves every generated file out of a review, and nothing else', () => {
    /*
     * A suggestion against a generated file is undone by the next run of its generator
     * (CLAUDE.md), so each one is left out, found by what it says of itself rather than
     * listed here. A filter is matched against the files git holds: one that matches none,
     * such as a path that moved or a directory without its `/**`, filters nothing and still
     * reads as though it did, and one that matches a file nobody generates hides it from
     * review.
     */
    const files = tracked()
    const made = generated()
    const filters = (settings().reviews?.path_filters ?? []) as string[]
    const excluded = (path: string): boolean => filters.some((filter) => matchesGlob(path, filter.slice(1)))

    expect(made, 'the generated files are no longer found by what they say').toContain('packages/spec/src/generated/document-validator.js')
    for (const filter of filters) {
      expect(filter.startsWith('!'), `${filter} would narrow the review to itself`).toBe(true)
      const matched = files.filter((path) => matchesGlob(path, filter.slice(1)))
      expect(matched, `${filter} matches no file`).not.toEqual([])
      expect(
        matched.filter((path) => !made.includes(path)),
        `${filter} leaves out a file nobody generates`,
      ).toEqual([])
    }
    expect(
      made.filter((path) => !excluded(path)),
      'a generated file is reviewed',
    ).toEqual([])
  })

  test('reads its review guidelines from files that are there', () => {
    // A guideline file that was renamed, or guidelines turned off, is a review against
    // nothing, which nobody notices, because the review still arrives.
    const guidelines = settings().knowledge_base?.code_guidelines
    const patterns = (guidelines?.filePatterns ?? []) as string[]

    expect(guidelines?.enabled ?? true, 'the guidelines are turned off').toBe(true)
    expect(patterns).toContain('CLAUDE.md')
    for (const pattern of patterns) {
      expect(existsSync(join(repo, pattern)), `${pattern} names nothing`).toBe(true)
    }
  })
})
