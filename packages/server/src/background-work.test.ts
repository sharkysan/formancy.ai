import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Storage } from '@formancy/server-core'
import { startBackgroundWork } from './background-work.js'
import type { FileStore } from './file-store.js'
import { createServerLog } from './server-log.js'

/**
 * What the server runs beside its routes, started by the one function `main.ts` and a deployment
 * composing `createApp` itself both call. Each worker's timing is its own file's to test; what is
 * tested here is that each is started, with what it is given, and that one call stops them all.
 */

const HOUR = 60 * 60_000

/** A storage answering only what the four workers ask, counting each question, or failing it. */
function fake() {
  const asked = { outbox: 0, collector: 0, sweeper: 0, drafts: 0 }
  let fails = false
  const answer =
    <T>(worker: keyof typeof asked, value: T) =>
    async (): Promise<T> => {
      asked[worker] += 1
      if (fails) throw Object.assign(new Error('Failed query'), { code: '57P01' })
      return value
    }
  const storage = {
    claimDueDeliveries: answer('outbox', []),
    takeAbandonedFiles: answer('collector', []),
    forgetExpiredChallenges: answer('sweeper', undefined),
    deleteExpiredDrafts: answer('drafts', 0),
  } as unknown as Storage
  return {
    storage,
    asked,
    fail: () => {
      fails = true
    },
  }
}

// Never asked: with nothing abandoned there are no bytes to remove.
const fileStore = {} as FileStore

describe('startBackgroundWork', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('starts the outbox worker, the file collector, the challenge sweeper and the draft sweeper', async () => {
    // A deployment composing `createApp` started none of them: its deliveries queued for ever, its
    // abandoned bytes stayed and its spent challenges were never forgotten, and nothing said so. A
    // worker left out here is left out of the image as well, where the container's tests see it. The
    // draft sweeper is here so that a host composing the server deletes expired drafts too, with no
    // change to its composition (0271): left out, a draft a deployment promised to forget is kept.
    const world = fake()
    const work = startBackgroundWork(world.storage, { fileStore })

    await vi.advanceTimersByTimeAsync(HOUR)
    work.stop()

    expect(world.asked.outbox).toBeGreaterThan(0)
    expect(world.asked.collector).toBeGreaterThan(0)
    expect(world.asked.sweeper).toBeGreaterThan(0)
    expect(world.asked.drafts).toBeGreaterThan(0)
  })

  test('one stop stops all four', async () => {
    // A shutdown that left one timer running would go on asking a database whose pool it has just
    // ended, and keep the process from exiting on its own.
    const world = fake()
    const work = startBackgroundWork(world.storage, { fileStore })
    await vi.advanceTimersByTimeAsync(HOUR)
    work.stop()
    const before = { ...world.asked }

    await vi.advanceTimersByTimeAsync(2 * HOUR)

    expect(world.asked).toEqual(before)
  })

  test('without a file store starts the other three, and no collector', async () => {
    // A deployment that takes no uploads still sends its webhooks, still hands out challenges and
    // still keeps drafts, which expire whether or not they name a file; the collector has no store to
    // remove bytes from.
    const world = fake()
    const work = startBackgroundWork(world.storage)

    await vi.advanceTimersByTimeAsync(HOUR)
    work.stop()

    expect(world.asked.outbox).toBeGreaterThan(0)
    expect(world.asked.sweeper).toBeGreaterThan(0)
    expect(world.asked.drafts).toBeGreaterThan(0)
    expect(world.asked.collector).toBe(0)
  })

  test("each worker's failed pass is a line in the log it is given", async () => {
    // A log dropped on the way to one worker would put that worker's failures on standard error, by
    // the same rule but not where the operator reads the app's log.
    const world = fake()
    world.fail()
    const written: string[] = []
    const work = startBackgroundWork(world.storage, { fileStore, log: createServerLog({ write: (line) => written.push(line) }, 'error') })

    await vi.advanceTimersByTimeAsync(HOUR)
    work.stop()

    const events = new Set(written.map((line) => (JSON.parse(line) as { event: string }).event))
    expect([...events].sort()).toEqual(['collector.failed', 'drafts.sweep.failed', 'outbox.failed', 'sweeper.failed'])
  })
})
