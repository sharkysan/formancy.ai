import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (...path: string[]): string => readFileSync(join(repo, ...path), 'utf8')

/** Of prose, where a line may end anywhere. */
const inOneLine = (text: string): string => text.replace(/\s+/g, ' ')

// Whose the name is, and where it is registered, is said in three places and is one fact. Said another
// way in one of them, a reader would be told of a mark that is not there, or of another owner (0295).
test('the README and the site say of the name what TRADEMARK.md says', () => {
  const said = /"formancy" is (a trademark of [^.]+)\./.exec(inOneLine(read('TRADEMARK.md')))?.[1]
  expect(said).toBeDefined()
  expect(inOneLine(read('README.md'))).toContain(said)
  expect(inOneLine(read('apps', 'site', 'src', 'chrome.tsx'))).toContain(said)
})

// The sign says "registered" to a reader anywhere, and in some countries saying so of a mark that is not
// registered there is an offence. The sentence names the two places where it is.
test('and none of them puts the bare sign beside it', () => {
  for (const file of [['TRADEMARK.md'], ['README.md'], ['apps', 'site', 'src', 'chrome.tsx']]) {
    expect(read(...file), file.join('/')).not.toMatch(/formancy\s*(®|&reg;)/i)
  }
})
