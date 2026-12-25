import { describe, expect, test } from 'vitest'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import { evaluate } from './evaluate.js'

/**
 * What `matches()` is handed to match with: a pattern written in the expression, and never an answer.
 *
 * A pattern is a program of its own, and how long it runs is decided by what it says. One that is written in the rule can be looked at
 * before the form is published. One that somebody types into the form cannot.
 */
const compiled = (source: string) => compile(source, { kind: 'validate', variables: { code: 'string', other: 'string', all: 'list' } })

describe('the pattern of matches()', () => {
  test('is one written in the expression, and the program says which', () => {
    const outcome = compiled(`code.matches("^[A-Z]{2}$") && !other.matches('x+')`)
    expect(outcome.ok && outcome.program.patterns).toEqual(['^[A-Z]{2}$', 'x+'])
  })

  test.each(['code.matches(other)', 'code.matches("^" + other)', 'all.exists(each, code.matches(each))', 'code.matches(true ? "a" : "b")'])(
    'is refused where it is worked out: %s',
    (source) => {
      const outcome = compiled(source)
      expect(outcome).toMatchObject({ ok: false, error: { kind: 'policy', code: 'pattern_not_literal' } })
    },
  )

  test('is told of in a program without one as none', () => {
    const outcome = compiled('code.size() > 2')
    expect(outcome.ok && outcome.program.patterns).toEqual([])
  })
})

describe('the time zone of a calendar getter', () => {
  const inZone = (zone: string) => compile(`timestamp("2026-07-01T00:00:00Z").getHours(${zone}) == 2`, { kind: 'validate', variables: { code: 'string' } })

  test('is written in the expression as well, since asking for one that is none takes the calendar longer than anything else here', () => {
    expect(inZone('"Europe/Zurich"').ok).toBe(true)
    expect(inZone('code')).toMatchObject({ ok: false, error: { kind: 'policy', code: 'time_zone_not_literal' } })
    expect(compiled('code.size() > 2 && timestamp("2026-07-01T00:00:00Z").getHours() == 0').ok).toBe(true)
  })

  test('and one that is none is asked for once', () => {
    const wrong = inZone('"Europe/Nowhere"')
    if (!wrong.ok) throw wrong.error
    const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-07-01', random: 0 })
    expect(evaluate(wrong.program, { code: '' }, { capabilities })).toMatchObject({ ok: false, error: { kind: 'runtime' } })
    const started = Date.now()
    for (let at = 0; at < 200; at += 1) evaluate(wrong.program, { code: '' }, { capabilities })
    expect(Date.now() - started).toBeLessThan(500)
  })
})
