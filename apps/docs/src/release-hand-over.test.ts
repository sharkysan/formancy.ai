import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { differences, digestsOf } from '../../../scripts/digests.mjs'
import { publishable } from '../../../scripts/pack.mjs'
import { inOrder, problems } from '../../../scripts/publish-tarballs.mjs'

/**
 * What goes from the job that builds a release to the one that publishes it (0309).
 *
 * The workflow runs these two scripts once a release, and nobody sees them fail before. Which jobs run them, and in which order, is held by
 * `workflow-actions.test.ts`.
 */
describe('the digests a release is handed over with', () => {
  let directory = ''
  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'formancy-digests-'))
    writeFileSync(join(directory, 'b.tgz'), 'two')
    writeFileSync(join(directory, 'a.tgz'), 'one')
  })
  afterEach(() => {
    rmSync(directory, { recursive: true })
  })

  test('are what sha256sum says, by name', () => {
    expect(digestsOf(directory)).toEqual([
      '7692c3ad3540bb803c020b3aee66cd8887123234ea0c6e7143c0add73ff431ed  a.tgz',
      '3fc4ccfe745870e2c0d99f71f30ff0656c8dedd41cc1d7d3d376b0dbe685e2f3  b.tgz',
    ])
  })

  test('tell of a file that is another, that is gone and that is one more', () => {
    const handed = digestsOf(directory)
    expect(differences(digestsOf(directory), handed)).toEqual([])
    writeFileSync(join(directory, 'a.tgz'), 'another')
    expect(differences(digestsOf(directory), handed)).toHaveLength(2)
    rmSync(join(directory, 'a.tgz'))
    expect(differences(digestsOf(directory), handed)).toEqual([`not here: ${handed[0]!}`])
    writeFileSync(join(directory, 'a.tgz'), 'one')
    writeFileSync(join(directory, 'c.tgz'), 'three')
    expect(differences(digestsOf(directory), handed)).toEqual([expect.stringMatching(/^not handed over: .* c\.tgz$/)])
  })

  test('are refused where there are none, which would agree with an empty directory', () => {
    // An output that was renamed is an empty text to the job that reads it, and no error.
    expect(differences([], [])).not.toEqual([])
  })
})

describe('what a release publishes', () => {
  test('is every package that is not private, each after the ones of them it needs', () => {
    // The other way round, whoever installs one in that minute is told that there is no such version of the next.
    const names = inOrder(publishable()).map(({ name }) => name)
    expect([...names].sort()).toEqual(
      publishable()
        .map(({ name }) => name)
        .sort(),
    )
    for (const [first, then] of [
      ['@formancy/spec', '@formancy/core'],
      ['@formancy/expressions', '@formancy/core'],
      ['@formancy/core', '@formancy/react'],
      ['@formancy/challenge', '@formancy/server-core'],
      ['@formancy/server-core', '@formancy/server'],
    ] as const) {
      expect(names.indexOf(first), `${first} before ${then}`).toBeLessThan(names.indexOf(then))
      expect(names).toContain(first)
    }
  })

  test('is refused where a tarball is missing, or one is there that is no package of it', () => {
    const packages = inOrder(publishable())
    const files = packages.map(({ file }) => file)
    expect(problems(packages, files)).toEqual([])
    expect(problems(packages, files.slice(1))).toEqual([`${files[0]!} is missing`])
    expect(problems(packages, [...files, 'formancy-core-0.0.1.tgz'])).toEqual(['formancy-core-0.0.1.tgz is no package of this release'])
  })
})
