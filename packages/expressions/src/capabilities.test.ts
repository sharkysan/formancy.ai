import { describe, expect, test } from 'vitest'
import { captureCapabilities, fixedCapabilities } from './capabilities.js'

describe('captureCapabilities', () => {
  test('reads each source exactly once so one pass cannot see time move', () => {
    let nowCalls = 0
    let randomCalls = 0
    const captured = captureCapabilities({
      now: () => {
        nowCalls += 1
        return 1_700_000_000_000 + nowCalls
      },
      today: () => '2026-09-19',
      random: () => {
        randomCalls += 1
        return 0.25
      },
    })

    expect(nowCalls).toBe(1)
    expect(randomCalls).toBe(1)
    expect(captured).toEqual({ nowMs: 1_700_000_000_001, today: '2026-09-19', random: 0.25 })
  })

  test('freezes the result, so nothing can rewrite the pass mid-evaluation', () => {
    const captured = captureCapabilities({
      now: () => 0,
      today: () => '2026-09-19',
      random: () => 0,
    })

    expect(Object.isFrozen(captured)).toBe(true)
  })
})

describe('fixedCapabilities', () => {
  test('accepts a recorded snapshot, which is how a submission is replayed', () => {
    const replayed = fixedCapabilities({ nowMs: 1_700_000_000_000, today: '2026-09-19', random: 0 })

    expect(replayed).toEqual({ nowMs: 1_700_000_000_000, today: '2026-09-19', random: 0 })
  })

  test('rejects values that would make a replay disagree with the original', () => {
    expect(() => fixedCapabilities({ nowMs: 1.5, today: '2026-09-19', random: 0 })).toThrow(RangeError)
    expect(() => fixedCapabilities({ nowMs: 0, today: '19.09.2026', random: 0 })).toThrow(RangeError)
    expect(() => fixedCapabilities({ nowMs: 0, today: '2026-09-19', random: 1 })).toThrow(RangeError)
    expect(() => fixedCapabilities({ nowMs: 0, today: '2026-09-19', random: -0.1 })).toThrow(RangeError)
  })
})

describe('the viewer’s roles', () => {
  const clock = { now: () => 0, today: () => '2026-12-14', random: () => 0 }

  // Read by reference, the host's own array could change the viewer part-way through a pass, and
  // read twice, two rules of one pass could judge two viewers: the pass owns one frozen copy.
  test('are drawn once, and the pass keeps a frozen copy', () => {
    const live = ['reviewer']
    let asked = 0
    const captured = captureCapabilities({
      ...clock,
      roles: () => {
        asked += 1
        return live
      },
    })
    live.push('admin')

    expect(asked).toBe(1)
    expect(captured.roles).toEqual(['reviewer'])
    expect(Object.isFrozen(captured.roles)).toBe(true)
  })

  // "Nobody said" and "holds none" are different answers, and only the first may make `hasRole`
  // an error: a source with no `roles` leaves them out, one answering none holds an empty list. Left
  // out as a key too, or `'roles' in` a capture, or its keys, would say a host named a viewer.
  test('are left out for a source that has none, which is not an empty list', () => {
    expect(captureCapabilities(clock)).not.toHaveProperty('roles')
    expect(fixedCapabilities({ nowMs: 0, today: '2026-12-14', random: 0 })).not.toHaveProperty('roles')
    expect(captureCapabilities({ ...clock, roles: () => [] }).roles).toEqual([])
  })

  // A source with `roles` passed the engine's check when it was built. One answering nothing at run
  // time, as a host reading a session not loaded yet does, would be captured as "nobody said": the
  // call would err and a `disabled` rule written `!hasRole("reviewer")` fail open, enabling the
  // control. A string would answer `hasRole` by its characters. The pass refuses all three.
  test.each([
    { said: 'undefined', answer: undefined },
    { said: 'null', answer: null },
    { said: 'a string', answer: 'reviewer' },
  ])('are refused when roles() answers $said', ({ answer }) => {
    expect(() => captureCapabilities({ ...clock, roles: () => answer as unknown as readonly string[] })).toThrow(RangeError)
  })

  // A JavaScript host handing the list itself, `roles: ['reviewer']`, passes the engine's check, which
  // asks only that `roles` is there, and then failed every pass with "source.roles is not a function".
  // Refused as any other answer that is not one, in words saying what `roles` must be.
  test('are refused when roles is not a function', () => {
    expect(() => captureCapabilities({ ...clock, roles: ['reviewer'] as unknown as () => readonly string[] })).toThrow(
      new RangeError('roles must be a function answering a list of strings'),
    )
  })

  // A set handed in whole, as a replay hands one, with a role that is not a string would answer
  // `hasRole` by whatever the comparison made of it.
  test('are refused by fixedCapabilities when one is not a string', () => {
    const base = { nowMs: 0, today: '2026-12-14', random: 0 }

    expect(() => fixedCapabilities({ ...base, roles: [1 as unknown as string] })).toThrow(RangeError)
    expect(fixedCapabilities({ ...base, roles: ['reviewer'] }).roles).toEqual(['reviewer'])
  })
})
