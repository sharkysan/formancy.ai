import { describe, expect, test } from 'vitest'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import type { CompileOptions } from './compile.js'
import { evaluate } from './evaluate.js'
import { EXPRESSION_KINDS } from './kinds.js'

/**
 * `hasRole("reviewer")`: whether the person filling the form in holds a role, as the host says
 * through `capabilities.roles` (0261).
 */
const clock = { nowMs: 0, today: '2026-12-14', random: 0 }
const disabled: CompileOptions = { kind: 'disabled', variables: {} }

function asViewer(roles: readonly string[] | undefined, source = 'hasRole("reviewer")') {
  const compiled = compile(source, disabled)
  if (!compiled.ok) throw compiled.error
  return evaluate(compiled.program, {}, { capabilities: fixedCapabilities({ ...clock, roles }) })
}

describe('hasRole', () => {
  // The whole point of the function: a control a reviewer may change and nobody else may.
  test('is true for a viewer holding the role and false for one holding another', () => {
    expect(asViewer(['author', 'reviewer'])).toMatchObject({ ok: true, value: true })
    expect(asViewer(['author'])).toMatchObject({ ok: true, value: false })
    expect(asViewer([])).toMatchObject({ ok: true, value: false })
  })

  // Matched by case or by prefix, a viewer holding "Reviewer" or "reviewer-trainee" would be given
  // the reviewer's controls; a role is the host's string, compared as it is.
  test('compares a role exactly, case included', () => {
    expect(asViewer(['Reviewer'])).toMatchObject({ ok: true, value: false })
    expect(asViewer(['reviewer-trainee', 'review'])).toMatchObject({ ok: true, value: false })
  })

  // Answering false for a pass that carries no roles would guess that nobody holds one, and a rule
  // keeping a field from a role, `visible` when `!hasRole("guest")`, would show it to a viewer nobody
  // named. The engine refuses to be built first; this is the floor under it for a caller without one.
  test('is an error, not false, when the pass carries no roles', () => {
    const outcome = asViewer(undefined, '!hasRole("reviewer")')

    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.error.kind).toBe('runtime')
  })

  // The floor is the call, not the rule. CEL's `&&` and `||` answer when one side decides and the
  // other errs, so a rule around the call can still answer without roles, as though it had judged a
  // viewer. A caller with no engine, the builder's explanation of a rule among them, is not saved by
  // the error: the refusal when the engine is built is the guard. Pinned so the documents saying so
  // stay true; it errs only where the other side does not decide.
  test('errs without roles, but a rule around it answers where the other side decides', () => {
    const around = (source: string, status: string) => {
      const compiled = compile(source, { kind: 'disabled', variables: { status: 'string' } })
      if (!compiled.ok) throw compiled.error
      return evaluate(compiled.program, { status }, { capabilities: fixedCapabilities(clock) })
    }

    expect(around('!hasRole("guest") && status == "x"', 'y')).toMatchObject({ ok: true, value: false })
    expect(around('hasRole("reviewer") || status == "x"', 'x')).toMatchObject({ ok: true, value: true })
    expect(around('!hasRole("guest") && status == "x"', 'x').ok).toBe(false)
  })
})

describe('which expressions may call it', () => {
  // A kind without it would refuse a rule that only shows, requires or fills something for one
  // role; a `suggest` among them, which differs from `computed` only in when it writes.
  test.each(EXPRESSION_KINDS)('a %s expression', (kind) => {
    expect(compile('hasRole("reviewer")', { kind, variables: {} }).ok).toBe(true)
  })

  // A reproducible caller — a report rendered twice from the same data — has nothing to capture the
  // roles in, as it has nothing for the clock: allowed, `hasRole("reviewer") ? total : 0` would print
  // 42 for one reader and 0 for another over the same data. Refused, with a reason true of the call (0228).
  test.each(EXPRESSION_KINDS)('not a reproducible %s expression', (kind) => {
    const compiled = compile('hasRole("reviewer")', { kind, variables: {}, reproducible: true })

    expect(compiled.ok ? undefined : compiled.error.code).toBe('function_not_allowed')
    expect(compiled.ok ? undefined : compiled.error.hint).toMatch(/who is viewing/)
  })

  // Version 7 added it. A version 6 document calling it is one packages 0.14.0, version 6's last
  // reader, refuse, so its rule must not compile here either, or the two readers of one stored
  // document would disagree about it (0255, 0051).
  test('from version 7, and not in a version 6 document', () => {
    expect(compile('hasRole("reviewer")', { ...disabled, specVersion: 7 }).ok).toBe(true)
    const before = compile('hasRole("reviewer")', { ...disabled, specVersion: 6 })

    expect(before.ok).toBe(false)
    if (!before.ok) expect(before.error.kind).toBe('type')
  })
})
