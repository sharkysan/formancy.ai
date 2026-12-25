import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * A budget on the size of a source file, with a ratchet.
 *
 * Size is a signal rather than a verdict — `engine.ts` is one subject, its parts
 * coupled through the graph — so this is not a rule against long files. It is a rule against
 * a file quietly becoming *the place things go*, which is what every one of the
 * entries below did.
 *
 * The ratchet is the part that matters. An entry is a CEILING and its number is
 * the file's size on the day it was measured, so the file cannot grow; and when
 * it shrinks past that number this fails as well, which forces the entry down
 * rather than leaving stale headroom nobody needs. **The list is meant to
 * empty.** A new file over the budget is not added to it.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

/** Lines, for a file that is one subject read top to bottom. */
const BUDGET = 600

/**
 * What was already over it, measured 2026-09-29, each capped where it stood and lowered to its formatted length on 2026-10-30 (Prettier shortened them all).
 *
 * Read the notes: they say what the seam is, because a number with no plan is a
 * permission slip. Two of these are generated and one is data, and those are
 * marked as such — splitting a generated file is splitting its generator.
 */
const CEILINGS: Record<string, { lines: number; why: string }> = {
  'packages/builder-core/src/session.ts': {
    lines: 1114,
    why: 'One factory holding every command. The seam is one concern per file — model, arrangement, translation, version — over a shared attempt/commit core. The repath family left for `repath.ts` when this budget refused the rule rewriting, which is the seam working as intended. Finding things — a field by key path, a container, a layout node by position — left for `navigate.ts` when the builder’s words moved into the catalogue: none of it is a command. The generic property setter left for `properties.ts`, and the precision carry (a field’s bounds, default and rules) went to `reprecision.ts`, which freed six lines. The translation commands left for `translation.ts` the day one of them needed a line this ceiling would not give.',
  },
  'packages/core/src/engine.ts': {
    lines: 671,
    why: "The engine is one subject and its parts are genuinely coupled through the graph. The seam, if there is one, is the check and skip machinery — whose protocol types left for `checks.ts` to pay for the `formId` option, since this budget allows no growth at all; what counts as an answer per type left for `answered.ts` when the matrix brought its own idea of one; the validation report's type left for `error-codes.ts`, beside the codes it carries, to pay for the import that types them; when a computed field became read-only, which fields a rule writes went to `computed-targets.ts` and the top-level walk `expressionProblems` shares to `top-level-fields.ts`; and a repeater's rows — their identity, their bounds and the commands that change them — left for `rows.ts` when the bounds needed lines this ceiling would not give; and how each top-level field is declared to its expressions left for `top-level-fields.ts`, read from the format's answer table, when the computed result's shape needed lines (0189); and which types are drawn as a group left for `props.ts`, beside the reasoning that needs it, when a field's description needed lines (0194); and the path helper `topSegment` to `path.ts`, beside the rest, when a field's default needed lines (0197); and `FieldSnapshot`, the contract a renderer reads, to `snapshot.ts` when a rule's message needed lines on it (0198); and what a field's props read from its definition — grouped, described, counted — to `props.ts`, which is handed the definition, when a character count needed a line (0203); and how a stored answer is read into the bag, a list stored as null as no rows, to `top-level-fields.ts`, beside how each is declared, when that fix needed lines this ceiling would not give; and what a computed rule depends on, which is the order of the computed pass and its cycle gate, to `computed-order.ts` when a dependency became the field rather than its top-level name (0240); and the skip machinery — which pages the answers walk past, and what a response stores without them — to `skips.ts` when a skipped page's answers had to stay out of what is stored (0246); and which row rules' state belongs to rows that no longer exist, to `rows.ts` beside what a row is, when the pass needed lines to run again over an answer a hiding cleared (0247); and what a host hands the engine and gets back, `FormEngineOptions` and `FormEngine`, to `engine-contract.ts`, the seam `snapshot.ts` set for the renderer's half, with which fields a suggestion still writes to `suggestions.ts`, when the `suggest` kind needed lines (0249); and what a person's write does that no other write does — the suggestions it releases, and now the choices it clears from a list reading what it changed — to `persons-write.ts`, with `setValue`'s body, when that clearing needed lines this ceiling would not give (0253); and a field's walk node to `rows.ts`, as `FieldNode`, the one type a repeater's node already was there, when a form opened read-only needed lines for its snapshot's `computed` and its refusal of the server (0258); and the schema walk with the compiling of the document's rules — the declarations, the row variables they reserve, every expression rule and skip, and the order the writing rules run in — to `prepared-form.ts`, a question about the document alone, when a host building many engines over one document needed them compiled once and shared by every engine (0260); and the refusal of a host that cannot answer what the rules ask — a capabilities source for any rule or skip, and the viewer's roles for one that calls `hasRole` — to `capability-check.ts`, whether this host meets what the document asks being a question of the two together and of neither the passes nor the preparation, when the roles brought a second such refusal (0261). The check machinery, which needs the store and so had not followed, left for `check-runs.ts`, handed the store, when what a check says came to decide whether a form may be sent (0086): from 804 lines to 683, with the loop that runs a rule once or for each row, written four times over, become one. The walk of a repeater's template — a row's fields at that row's paths, and the definition at a path inside one — left for `prepared-form.ts`, beside the walk of the document it mirrors, when the options an offered rule withdraws needed lines this ceiling would not give (0262): both answer what shape the document has and change only when it does, and what the offered rules withdraw on each pass is `offered-options.ts`'s. Where a rule runs and what it is handed there, its row's bag, left for `rule-runs.ts` when what a rule had too much to look at for had to be remembered (0314).",
  },
  'packages/conformance/src/builtin-fixtures.ts': {
    lines: 3009,
    why: 'GENERATED from fixtures/*.json. Splitting this means splitting the fixtures, which are the unit of meaning — so this number moves when the suite gains a case, which is the one entry here whose growth is not a signal.',
  },
  'apps/site/src/app.tsx': {
    lines: 706,
    why: 'The landing page, one long document. The seam is one section per file — and the chrome has already gone that way: the bar, the footer, the brand mark and the backdrop left for `chrome.tsx` when the site grew a second page that had written its own, which is the ratchet pointing at something real rather than at a line count. The licence section followed to `licence.tsx` when it gained the paid modules and this ceiling allowed no growth. The paid modules’ own section went to `modules.tsx`, and the finale left for `finale.tsx` to pay for the lines that place it, which took this ceiling down (0242). The labels over its headings and the two wide feature cards went, which took it down again (0280, 0281), and the running submission left for `panel.tsx` when it learned to step aside (0282).',
  },
}

const ROOTS = ['packages', 'apps']
const SKIP = new Set(['node_modules', 'dist', 'coverage', 'out-tsc', '.astro', 'generated'])

/** Every source file a person maintains: no tests, no build output, no generated code. */
function sources(): Array<{ path: string; lines: number }> {
  const found: Array<{ path: string; lines: number }> = []

  const walk = (directory: string): void => {
    // The directory entry says what it is, so nothing is stat'ed before it is read:
    // a check and a use apart is a race (CodeQL js/file-system-race), harmless in a
    // test and still the shape to avoid.
    for (const dirent of readdirSync(directory, { withFileTypes: true })) {
      const entry = dirent.name
      if (SKIP.has(entry)) continue
      const full = join(directory, entry)
      if (dirent.isDirectory()) {
        walk(full)
        continue
      }
      if (!dirent.isFile()) continue
      if (!/\.(tsx?|vue)$/.test(entry) || /\.(test|spec)\.tsx?$/.test(entry)) continue
      if (/\.d\.ts$/.test(entry)) continue
      found.push({
        path: relative(repo, full).replaceAll('\\', '/'),
        lines: readFileSync(full, 'utf8').split('\n').length,
      })
    }
  }

  for (const root of ROOTS) walk(join(repo, root))
  return found
}

describe('how big a source file may be', () => {
  test('is reading the repository at all', () => {
    // A guard on the guard: an empty listing would make both assertions below
    // vacuously true, and both of them are about absence.
    const found = sources()
    expect(found.length).toBeGreaterThan(100)
    expect(found.some(({ path }) => path === 'packages/core/src/engine.ts')).toBe(true)
  })

  test('is under the budget, unless it is one of the files being worked down', () => {
    const over = sources()
      .filter(({ path, lines }) => lines > BUDGET && CEILINGS[path] === undefined)
      .map(({ path, lines }) => `${path} (${String(lines)})`)

    expect(over, 'over budget and not on the list — split it rather than adding it').toEqual([])
  })

  test('and a file on that list may not grow', () => {
    const grown = sources()
      .filter(({ path, lines }) => {
        const ceiling = CEILINGS[path]
        return ceiling !== undefined && lines > ceiling.lines
      })
      .map(({ path, lines }) => `${path} (${String(lines)} > ${String(CEILINGS[path]?.lines)})`)

    expect(grown).toEqual([])
  })

  test('and a file that has shrunk takes its ceiling down with it', () => {
    // The ratchet. Without this an entry keeps granting room the file no longer
    // needs, and the list stops being a plan and becomes a list of exemptions.
    const slack = sources()
      .filter(({ path, lines }) => {
        const ceiling = CEILINGS[path]
        return ceiling !== undefined && lines < ceiling.lines
      })
      .map(({ path, lines }) => `${path} is ${String(lines)}; lower its ceiling from ${String(CEILINGS[path]?.lines)}`)

    expect(slack).toEqual([])
  })

  test('and the list only names files that exist, with a reason each', () => {
    // An entry for a file that moved would grant a budget to nothing and hide
    // the file's real size under its new name.
    const present = new Set(sources().map(({ path }) => path))
    for (const [path, ceiling] of Object.entries(CEILINGS)) {
      expect(present.has(path), `${path} is on the list and not in the repository`).toBe(true)
      // A number with no plan is a permission slip.
      expect(ceiling.why.length, `${path} has no note saying where the seam is`).toBeGreaterThan(40)
    }
  })
})
