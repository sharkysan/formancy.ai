import { describe, expect, test } from 'vitest'
import { ADDED_CALLS } from './added-calls.js'
import { fixedCapabilities } from './capabilities.js'
import { compile } from './compile.js'
import type { CompileOptions } from './compile.js'
import { evaluate } from './evaluate.js'
import type { DeclaredType } from './types.js'

/**
 * A call a later version of the format added is not there below it (0255).
 *
 * Packages 0.14.0, version 6's last reader, had none of these, and a version 6 document published
 * with one — `dec` of a number field, which 0.14.0 type-checked and failed at every evaluation —
 * is immutable. Read with them, its rules would come to work: a `visible` rule that failed open
 * would hide a field and clear what was typed, a `validate` rule that refused every response would
 * accept one. Compiled for its version, it fails as it did. One table says which calls these are,
 * so the engine that leaves them out and the publish that names them read the same list.
 */
const capabilities = fixedCapabilities({ nowMs: 0, today: '2026-12-13', random: 0 })

/** A call to `signature` with a variable of each parameter's type: `dec(a0, a1)`, a0 a double, a1 an int. */
function callTo(signature: string): { source: string; variables: Record<string, DeclaredType> } {
  const name = signature.slice(0, signature.indexOf('('))
  const params = signature.slice(name.length + 1, -1).split(', ') as DeclaredType[]
  return {
    source: `${name}(${params.map((_, at) => `a${String(at)}`).join(', ')})`,
    variables: Object.fromEntries(params.map((type, at) => [`a${String(at)}`, type])),
  }
}

describe('a call a later version added', () => {
  // Without the version, every call is there: a caller compiling an expression of its own, outside a
  // document, gets what the newest version has, as before.
  test.each(Object.entries(ADDED_CALLS))('%s is there from version %s, and when no version is given', (signature, version) => {
    const { source, variables } = callTo(signature)

    expect(compile(source, { kind: 'computed', variables, specVersion: version }).ok).toBe(true)
    expect(compile(source, { kind: 'computed', variables }).ok).toBe(true)
  })

  // The table and the registrations are one decision: a signature in the table that the environment
  // still registers below its version would keep the stored document's rules working where 0.14.0's
  // failed, and nothing else would say so.
  test.each(Object.entries(ADDED_CALLS))('%s is not there in version %s - 1, as on 0.14.0', (signature, version) => {
    const { source, variables } = callTo(signature)
    const before = compile(source, { kind: 'computed', variables, specVersion: version - 1 })

    expect(before.ok).toBe(false)
    if (!before.ok) expect(before.error.kind).toBe('type')
  })
})

describe('dec of a number field, in a version 6 document', () => {
  // A number field is `dyn` to the engine, so `dec(price)` type-checks in any version and is decided
  // when it runs. 0.14.0 failed it at every evaluation, naming dec(double); so does version 6 here.
  const v6: CompileOptions = { kind: 'computed', variables: { price: 'dyn' }, specVersion: 6 }
  const run = (options: CompileOptions, price: unknown) => {
    const compiled = compile('string(dec(price))', options)
    if (!compiled.ok) throw compiled.error
    return evaluate(compiled.program, { price }, { capabilities })
  }

  test('fails when it runs, naming dec(double), as on 0.14.0', () => {
    const result = run(v6, 19.9)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toContain('dec(double)')
  })

  // What 0.14.0 read, it still reads: a version 6 rule given text or a whole count is unchanged.
  test('reads text as 0.14.0 did', () => {
    expect(run(v6, '19.90')).toMatchObject({ ok: true, value: '19.90' })
  })

  test('and from version 7 reads the number', () => {
    expect(run({ ...v6, specVersion: 7 }, 19.9)).toMatchObject({ ok: true, value: '19.9' })
  })
})
