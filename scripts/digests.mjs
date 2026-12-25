// The SHA-256 of every file in a directory, printed as `sha256sum` prints it, or compared with what another job printed.
//
// A release is built by one job and published by another (0309). The files go from one to the other as an artifact, which any job of the
// same run could write over. The digests go as an output of the job that made the files, which none of the others can change.
//
//   node scripts/digests.mjs <directory>            prints them
//   node scripts/digests.mjs <directory> --check    compares them with DIGESTS in the environment, and fails if a file is another, is
//                                                   missing or is one more
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'

/** One line for each file, by name. */
export function digestsOf(directory) {
  return readdirSync(directory)
    .sort()
    .map(
      (name) =>
        `${createHash('sha256')
          .update(readFileSync(join(directory, name)))
          .digest('hex')}  ${name}`,
    )
}

/** What is wrong with the files against the lines they were handed over with, or nothing. */
export function differences(found, handed) {
  if (handed.length === 0) return ['no digests were handed over, so nothing says what the files are to be']
  return [
    ...handed.filter((line) => !found.includes(line)).map((line) => `not here: ${line}`),
    ...found.filter((line) => !handed.includes(line)).map((line) => `not handed over: ${line}`),
  ]
}

if (basename(process.argv[1] ?? '') === 'digests.mjs') {
  const [directory, check] = process.argv.slice(2)
  if (directory === undefined || (check !== undefined && check !== '--check')) throw new Error('usage: digests.mjs <directory> [--check]')
  const found = digestsOf(directory)
  if (check === undefined) console.log(found.join('\n'))
  else {
    const wrong = differences(
      found,
      (process.env.DIGESTS ?? '').split('\n').filter((line) => line.trim() !== ''),
    )
    for (const line of wrong) console.error(line)
    if (wrong.length > 0) process.exit(1)
    console.log(`${String(found.length)} files are what was handed over`)
  }
}
