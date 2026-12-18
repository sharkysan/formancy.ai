import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Storage } from '@formancy/server-core'
import { startDraftSweeper } from './draft-sweeper.js'
import { createServerLog } from './server-log.js'

/**
 * The sweeper that deletes expired drafts
 * ([0271](../../../docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
 *
 * What it deletes, and what it releases, is `deleteExpiredDrafts`' to decide, and the storage's
 * cases hold it; what is worth testing here is the timing, each a bug that appears only once the
 * process has been up a while: a pass must not overlap itself, a thrown pass must not stop the
 * timer, and `stop()` must stop it.
 */

const PLANTED = 'planted-draft-0d4e'

function fake() {
  const swept: string[] = []
  let fails = false
  let gate: Promise<void> | undefined

  const storage = {
    deleteExpiredDrafts: async (now: string) => {
      if (gate !== undefined) await gate
      if (fails) throw Object.assign(new Error(`Failed query: delete\nparams: ${PLANTED}`), { code: '55P03' })
      swept.push(now)
      return 0
    },
  } as unknown as Storage

  return {
    storage,
    swept,
    fail: (yes: boolean) => {
      fails = yes
    },
    hold: (promise: Promise<void>) => {
      gate = promise
    },
  }
}

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 12; turn += 1) await Promise.resolve()
}

describe('startDraftSweeper', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('sweeps hourly unless told otherwise, with the moment it ran', async () => {
    // A draft goes within an hour of its expiry, which the documentation says.
    const world = fake()
    const sweeper = startDraftSweeper(world.storage)

    await vi.advanceTimersByTimeAsync(60 * 60_000 - 1)
    expect(world.swept).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    sweeper.stop()

    expect(world.swept).toHaveLength(1)
    // An ISO string, because that is what the port takes and compares with each draft's expiry.
    expect(world.swept[0]).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/)
  })

  test('a pass that throws complains, without what was thrown, and comes back', async () => {
    // A sweeper that stops is answers kept past the lifetime the deployment promised, for a reason
    // nobody is watching. Its complaint is the error's kind and code, never the query's parameters (C3).
    const world = fake()
    const written: string[] = []
    world.fail(true)
    const sweeper = startDraftSweeper(world.storage, {
      intervalMs: 1000,
      log: createServerLog({ write: (line) => written.push(line) }, 'info'),
    })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()
    expect(written.map((line) => JSON.parse(line) as unknown)).toEqual([
      { time: expect.any(String), level: 'error', event: 'drafts.sweep.failed', kind: 'Error', code: '55P03' },
    ])
    expect(written.join('')).not.toContain(PLANTED)

    world.fail(false)
    await vi.advanceTimersByTimeAsync(1000)
    await settle()
    sweeper.stop()

    expect(world.swept).toHaveLength(1)
  })

  test('does not start a pass while one is still running', async () => {
    // A slow database and a short interval must not have two sweeps running over each other.
    let release = (): void => undefined
    const world = fake()
    world.hold(
      new Promise<void>((resolve) => {
        release = resolve
      }),
    )
    const sweeper = startDraftSweeper(world.storage, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(5000)
    await settle()
    expect(world.swept).toEqual([])

    release()
    await settle()
    sweeper.stop()

    expect(world.swept).toHaveLength(1)
  })

  test('stop() means stop', async () => {
    const world = fake()
    const sweeper = startDraftSweeper(world.storage, { intervalMs: 1000 })
    sweeper.stop()

    await vi.advanceTimersByTimeAsync(10_000)
    await settle()

    expect(world.swept).toEqual([])
  })
})
