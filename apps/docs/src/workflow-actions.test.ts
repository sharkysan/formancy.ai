import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { isMap, isScalar, isSeq, parseDocument } from 'yaml'

/**
 * Third-party actions run pinned to a commit, with the tag in a comment.
 *
 * `release.yml` states the rule and the reason: a tag is a mutable pointer, and
 * whoever controls an action's repository can move it to different code, which then
 * runs with the workflow's secrets. Nothing held the rule, so `ci.yml` handed
 * `CODECOV_TOKEN` to `codecov/codecov-action@v7` — found by CodeQL
 * (actions/unpinned-tag), not by anything here. This reads every workflow, so a step
 * added anywhere is held to it.
 *
 * GitHub's own actions (`actions/*`, `github/*`) are exempt, as CodeQL exempts them:
 * they are published by the platform the workflow already trusts with everything.
 */
const here = dirname(fileURLToPath(import.meta.url))
const workflows = join(here, '..', '..', '..', '.github', 'workflows')

interface Step {
  readonly file: string
  readonly action: string
  readonly ref: string
  /** The comment on the same line, without its `#`. */
  readonly comment: string
}

/**
 * Every `uses:` of every job and every step, read by a YAML parser rather than by a
 * pattern, so the key is found however it is spelled — quoted or not, in a flow mapping,
 * with its value folded onto the next line — and a line in a `run:` script that happens
 * to start with `uses:` is not taken for one.
 */
function steps(): Step[] {
  const found: Step[] = []
  for (const file of readdirSync(workflows).filter((name) => /\.ya?ml$/.test(name))) {
    const jobs = parseDocument(readFileSync(join(workflows, file), 'utf8')).get('jobs')
    if (!isMap(jobs)) continue
    for (const { value: job } of jobs.items) {
      if (!isMap(job)) continue
      const jobSteps = job.get('steps')
      const uses = [job.get('uses', true), ...(isSeq(jobSteps) ? jobSteps.items.map((step) => (isMap(step) ? step.get('uses', true) : undefined)) : [])]
      for (const node of uses) {
        if (!isScalar(node) || typeof node.value !== 'string') continue
        const [action = '', ref = ''] = node.value.split('@')
        found.push({ file, action, ref, comment: node.comment ?? '' })
      }
    }
  }
  return found
}

const firstParty = (action: string): boolean => action.startsWith('./') || action.startsWith('docker://') || /^(actions|github)\//.test(action)

describe('the actions the workflows run', () => {
  test('are found at all, so the rule below cannot pass by reading nothing', () => {
    // release.yml pins five third-party actions; a reader that missed them all would
    // report every workflow clean.
    expect(steps().filter((step) => !firstParty(step.action)).length).toBeGreaterThanOrEqual(5)
  })

  test('from a third party are pinned to a commit hash, with the tag they were in a comment', () => {
    const unpinned = steps()
      .filter((step) => !firstParty(step.action))
      .filter((step) => !/^[0-9a-f]{40}$/.test(step.ref) || !/^\s*v\d/.test(step.comment))
      .map((step) => `${step.file}: ${step.action}@${step.ref}`)

    expect(unpinned).toEqual([])
  })
})

/**
 * GitHub's own actions run at or above the first major of each that left Node 20.
 *
 * GitHub deprecated Node 20 for actions and runs one that asks for it on Node 24 regardless,
 * with a warning on the run naming it
 * (https://github.blog/changelog/2025-09-19-deprecation-of-node-20-on-github-actions-runners/).
 * `main`'s CI run on 2026-12-21 carried it on every job, for `actions/checkout@v4`, and on
 * most for `actions/setup-node@v4` and `actions/cache@v4` as well, and nothing here noticed:
 * a major is a line nobody re-reads once it works.
 *
 * Each number is the first major whose `action.yml` declares `runs.using: node24`, read from
 * the action's repository on 2026-12-21 — the major before it declares `node20`. It is a
 * floor, not a pin: a workflow may run any major at or above it. An action of GitHub's that
 * is not in this table fails the test rather than passing it, so whoever adds one looks up
 * its runtime once, here, rather than nobody ever. A commit-pinned one, as `actions/attest`
 * is, is read by the tag in its comment.
 */
const firstMajorOffNode20: ReadonlyMap<string, number> = new Map([
  ['actions/attest', 3],
  ['actions/cache', 5],
  ['actions/checkout', 5],
  ['actions/dependency-review-action', 5],
  ['actions/setup-node', 5],
  ['github/codeql-action', 4],
])

/** `github/codeql-action/init` is an action of the repository `github/codeql-action`, whose actions share one tag. */
const repository = (action: string): string => action.split('/').slice(0, 2).join('/')
const publishedByGitHub = (step: Step): boolean => /^(actions|github)\//.test(step.action)

/** The major the step runs: from its tag, or from the tag in its comment when it is pinned to a commit. */
function major(step: Step): number | undefined {
  const tag = /^v(\d+)(?:\.|$)/.exec(step.ref) ?? /^\s*v(\d+)(?:[.\s]|$)/.exec(step.comment)
  return tag === null ? undefined : Number(tag[1])
}

describe("GitHub's own actions the workflows run", () => {
  test('are found at all, so the floor below cannot pass by reading nothing', () => {
    // Every job checks out and most set up Node; a reader that found none of them would
    // report every workflow clean.
    expect(
      steps()
        .filter(publishedByGitHub)
        .map((step) => repository(step.action)),
    ).toEqual(expect.arrayContaining(['actions/checkout', 'actions/setup-node', 'actions/cache']))
  })

  test('each have a first major off Node 20 stated here', () => {
    // An action this table does not know would otherwise pass on any major, Node 20's
    // included.
    const unknown = steps()
      .filter(publishedByGitHub)
      .filter((step) => !firstMajorOffNode20.has(repository(step.action)))
      .map((step) => `${step.file}: ${step.action}@${step.ref}`)

    expect(unknown).toEqual([])
  })

  test('run at or above it, so none of them runs on Node 20', () => {
    // actions/checkout@v4, actions/setup-node@v4 and actions/cache@v4 declare node20, and
    // GitHub forces each onto Node 24 with a deprecation warning on every run.
    const below = steps()
      .filter(publishedByGitHub)
      .flatMap((step) => {
        const floor = firstMajorOffNode20.get(repository(step.action))
        if (floor === undefined) return []
        const runs = major(step)
        if (runs === undefined) return [`${step.file}: ${step.action}@${step.ref} names no major`]
        return runs < floor ? [`${step.file}: ${step.action}@${step.ref} is v${runs}, below v${floor}`] : []
      })

    expect(below).toEqual([])
  })
})
