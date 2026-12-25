import { describe, expect, test } from 'vitest'
import { STEPS_PER_PASS } from './budget.js'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import { capturePass, evaluate } from './evaluate.js'
import type { CompileOptions } from './compile.js'
import type { EvaluateOptions } from './evaluate.js'

const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-09-19', random: 0 })

const source = { now: () => 0, today: () => '2026-09-19', random: () => 0 }

const withS: CompileOptions = { kind: 'visible', variables: { s: 'string' } }

function program(source: string, options: CompileOptions) {
  const compiled = compile(source, options)
  if (!compiled.ok) throw compiled.error
  return compiled.program
}

function run(source: string, values: Record<string, unknown>, options: CompileOptions = withS, extra?: Partial<EvaluateOptions>) {
  return evaluate(program(source, options), values, { capabilities, ...extra })
}

/**
 * The reviewer's amplification shape: a collection produced INSIDE the
 * expression, iterated with more internal work per element. Nothing here reads
 * the value bag per iteration, so before internal metering the whole walk was
 * free and its cost was linear in a field's length.
 */
const AMPLIFIER = 's.split("").map(c, "abcdefgh".split("").exists(d, d == "z")).size() > 0'

describe('collections produced inside an expression are metered', () => {
  test('the oversized repro fails fast on the value bound, identically every time', () => {
    const compiled = program(AMPLIFIER, withS)
    const values = { s: 'a'.repeat(4_000_000) }

    const started = Date.now()
    const first = evaluate(compiled, values, { capabilities })
    const second = evaluate(compiled, values, { capabilities })
    const elapsed = Date.now() - started

    expect(first.ok).toBe(false)
    if (first.ok || second.ok) return
    expect(first.error.code).toBe('value_limit_exceeded')
    expect(first.error.message).toMatch(/\bs\b/)
    expect(second.error.code).toBe(first.error.code)
    expect(second.error.message).toBe(first.error.message)
    // "Deterministic and quick": both refusals together, without evaluating.
    expect(elapsed).toBeLessThan(500)
  })

  test('the repro at a legal field length fails on steps, identically every time', () => {
    const compiled = program(AMPLIFIER, withS)
    const values = { s: 'a'.repeat(16_000) }

    const first = evaluate(compiled, values, { capabilities })
    const second = evaluate(compiled, values, { capabilities })

    expect(first.ok).toBe(false)
    if (first.ok || second.ok) return
    expect(first.error.kind).toBe('budget')
    expect(first.error.code).toBe('steps_exceeded')
    expect(second.error.code).toBe(first.error.code)
    expect(second.error.message).toBe(first.error.message)
  })

  test('split charges in proportion to the list it produces', () => {
    const outcome = run('s.split("").size() > 0', { s: 'a'.repeat(1000) })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.steps).toBeGreaterThanOrEqual(1000)
  })

  test('iterating an internal collection charges per element', () => {
    const outcome = run('s.split("").exists(c, c == "z")', { s: 'a'.repeat(500) })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // Production of the 500-element list plus one step per iteration.
    expect(outcome.steps).toBeGreaterThanOrEqual(1000)
  })

  test('the same evaluation costs the same steps every time', () => {
    const compiled = program('s.split("").exists(c, c == "z")', withS)
    const values = { s: 'a'.repeat(200) }

    const first = evaluate(compiled, values, { capabilities })
    const second = evaluate(compiled, values, { capabilities })

    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    expect(first.steps).toBe(second.steps)
  })

  test('string concatenation charges in proportion to what it builds', () => {
    const outcome = run('(s + s + s + s).contains("z")', { s: 'a'.repeat(6400) }, withS, { budget: { maxSteps: 100 } })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.error.code).toBe('steps_exceeded')
  })

  test('a string scan inside a comprehension charges by what it scans', () => {
    // contains() walks its receiver on every iteration; unpriced, a bounded
    // field rescanned thousands of times is still a lot of free CPU.
    const outcome = run(
      'items.all(x, s.contains("z") == false)',
      { items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], s: 'a'.repeat(6400) },
      { kind: 'visible', variables: { items: 'list', s: 'string' } },
    )

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    // Ten iterations, each charged ~6400/64 for the scan.
    expect(outcome.steps).toBeGreaterThanOrEqual(1000)
  })

  test('a comprehension over a literal collection still pays per iteration', () => {
    const outcome = run('[1, 2, 3, 4].all(x, x > 0)', {}, { kind: 'visible', variables: {} })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.steps).toBeGreaterThanOrEqual(4)
  })

  test('ordinary form expressions stay far below the default budget', () => {
    const items = Array.from({ length: 100 }, (_, index) => ({ n: index }))
    const outcome = run(
      'items.all(x, x.n >= 0)',
      { items },
      {
        kind: 'visible',
        variables: { items: 'list' },
      },
    )

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.value).toBe(true)
    expect(outcome.steps).toBeLessThan(2000)
  })
})

describe('what a text is made into is charged by its length', () => {
  // A step is under a microsecond, and each of these did in one what took up to an hour: how long is up to whoever types the text.
  const digits = '9'.repeat(16_000)

  test('a decimal, a step for every sixteen digits, and none more for an amount', () => {
    const [short, long] = [run('dec(s) > dec("1")', { s: '1250.50' }), run('dec(s) > dec("1")', { s: digits })]
    expect(short.ok && short.steps).toBe(3)
    expect(long.ok && long.steps).toBe(3 + 1_000)
    expect(run(`${Array.from({ length: 30 }, () => 'dec(s)').join(' * ')} > dec("1")`, { s: digits })).toMatchObject({
      ok: false,
      error: { code: 'steps_exceeded' },
    })
  })

  test('a decimal written out', () => {
    const outcome = run('string(dec(s)) != ""', { s: digits })
    expect(outcome.ok && outcome.steps).toBeGreaterThanOrEqual(2_000)
  })

  test('a duration is short, or none', () => {
    // The library reads one from the front again for each of its digits.
    expect(run('duration(s) > duration("1h")', { s: '2h45m' })).toMatchObject({ ok: true, value: true })
    const started = Date.now()
    expect(run('duration(s) > duration("1h")', { s: digits })).toMatchObject({ ok: false, error: { kind: 'runtime' } })
    expect(run('duration(dyn(s)) > duration("1h")', { s: digits })).toMatchObject({ ok: false, error: { kind: 'runtime' } })
    expect(run('duration(s + s) > duration("1h")', { s: digits.slice(0, 8_000) })).toMatchObject({ ok: false })
    expect(run('[s].exists(x, duration(x) > duration("1h"))', { s: digits })).toMatchObject({ ok: false })
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  const steps = (source: string, values: Record<string, unknown>, options: CompileOptions = withS): number => {
    const outcome = run(source, values, options, { budget: { maxSteps: 10_000_000 } })
    if (!outcome.ok) throw outcome.error
    return outcome.steps
  }

  test.each(['s.contains(t)', 's.indexOf(t) == 1', 's.lastIndexOf(t) == 1', 's.split(t).size() == 1'])(
    'a text looked for in another, by the length of both: %s',
    (source) => {
      // Looked for at each place of the one, up to the whole length of the other: the two lengths multiplied, and not the first alone.
      const both: CompileOptions = { kind: 'visible', variables: { s: 'string', t: 'string' } }
      const needle = `${'a'.repeat(4_000)}b${'a'.repeat(4_000)}`
      expect(steps(source, { s: 'a'.repeat(16_000), t: needle }, both)).toBeGreaterThan(50_000)
      expect(steps(source, { s: 'a note of a few words', t: 'few' }, both)).toBeLessThan(30)
      // A search inside of either does not take the place of the one it is handed to.
      const long = { s: 'a'.repeat(16_000), t: needle }
      expect(steps(source.replace('(t)', '(t.contains("a") ? t : "")'), long, both)).toBeGreaterThan(50_000)
      expect(steps(source.replace(/^s/, '(s.contains("a") ? s : "")'), long, both)).toBeGreaterThan(50_000)
    },
  )

  test('an answer that is a map, compared with one that is not, by its keys', () => {
    const loose: CompileOptions = { kind: 'visible', variables: { s: 'dyn' } }
    const wide = Object.fromEntries(Array.from({ length: 1_000 }, (_, at) => [`k${String(at)}`, 1]))
    expect(steps('s == "x"', { s: wide }, loose)).toBeGreaterThanOrEqual(1_000)
    // And a row of a list with many columns costs a rule that reads one of them about what a narrow one does.
    const list: CompileOptions = { kind: 'visible', variables: { items: 'list', n: 'double' } }
    const rows = (columns: number) =>
      Array.from({ length: 100 }, (_, a) => ({ a, ...Object.fromEntries(Array.from({ length: columns }, (_none, at) => [`c${String(at)}`, 1])) }))
    const [narrow, broad] = [1, 30].map((columns) => steps('items.filter(x, x.a == n).size() <= 1', { items: rows(columns), n: 5 }, list)) as [number, number]
    expect(broad).toBeLessThan(narrow * 1.3)
    expect(narrow).toBeLessThan(1_050)
  })

  test('a duration costs what reading one does', () => {
    expect(steps('duration(s) > duration("1h")', { s: '2h45m' })).toBeGreaterThanOrEqual(2 * 50)
  })

  test('the hour in a time zone, which is asked of the calendar of the host', () => {
    const outcome = run('timestamp("2026-07-01T00:00:00Z").getHours("Europe/Zurich") == 2', {})
    expect(outcome).toMatchObject({ ok: true, value: true })
    expect(outcome.ok && outcome.steps).toBeGreaterThanOrEqual(200)
  })
})

describe('a pass has a budget of its own', () => {
  const items = Array.from({ length: 900 }, (_, at) => ({ a: at }))
  const once = program('items.filter(x, x.a == n).size() <= 1', { kind: 'visible', variables: { items: 'list', n: 'double' } })

  test('which its expressions spend together, and the next pass has it whole', () => {
    // Each within its own budget, and as many of them as there are rows: a rule that looks through its list, for each row of it.
    const pass = capturePass(source)
    let done = 0
    let steps = 0
    for (;;) {
      const outcome = evaluate(once, { items, n: done }, pass)
      if (!outcome.ok) {
        expect(outcome.error).toMatchObject({ kind: 'budget', code: 'steps_exceeded' })
        break
      }
      done += 1
      steps += outcome.steps
    }
    expect(done).toBeGreaterThan(50)
    expect(steps).toBeLessThanOrEqual(STEPS_PER_PASS)
    expect(evaluate(once, { items, n: 1 }, pass)).toMatchObject({ ok: false, error: { code: 'steps_exceeded' } })
    expect(evaluate(once, { items, n: 1 }, capturePass(source))).toMatchObject({ ok: true })
    // A million steps, each of them counted once more where coverage is measured.
  }, 60_000)

  test('and an evaluation that fails takes more of it than one that does not, because the failure is written down', () => {
    const [well, badly] = ['s != "x"', 'int(s) > 1'].map((source_) => {
      const pass = capturePass(source)
      evaluate(program(source_, withS), { s: 'no number' }, pass)
      return pass.passBudget.left
    }) as [number, number]
    expect(well - badly).toBeGreaterThan(30)
  })

  test('and an evaluation takes something of it, however little it does', () => {
    const nothing = program('true', withS)
    const pass = capturePass(source)
    let done = 0
    while (evaluate(nothing, {}, pass).ok) done += 1
    expect(done).toBeLessThanOrEqual(STEPS_PER_PASS / 10)
    expect(done).toBeGreaterThan(20_000)
  })
})
