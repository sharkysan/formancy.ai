import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Storage } from '@formancy/server-core'
import { collectFiles, startFileCollector } from './file-collector.js'
import type { FileStore } from './file-store.js'
import { createServerLog } from './server-log.js'

/**
 * The collector deletes things, and it had no test.
 *
 * What it decides — which files count as abandoned — lives in `collectAbandonedFiles`
 * and is tested there. What is left here is the order of two irreversible steps, what a
 * file the store refuses holds back, and three timing properties, each of which only shows
 * up after hours of running: a pass must not overlap itself, a thrown pass must not stop
 * the timer, and `stop()` must actually stop it.
 */

interface FileRow {
  id: string
  storageKey: string
}

/** A store and a storage that record what they were asked to do, in order. */
function fakes(abandoned: FileRow[]) {
  const order: string[] = []
  const removed: string[] = []
  const deletedRows: string[][] = []
  let failOn: string | undefined

  const store: FileStore = {
    put: async () => undefined,
    open: async () => undefined,
    sizeOf: async () => undefined,
    remove: async (key: string) => {
      if (key === failOn) throw new Error(`the store refused ${key}`)
      order.push(`bytes:${key}`)
      removed.push(key)
    },
  }

  const storage = {
    takeAbandonedFiles: async () => {
      order.push('take')
      return abandoned
    },
    deleteFiles: async (ids: readonly string[]) => {
      order.push(`rows:${ids.join(',')}`)
      deletedRows.push([...ids])
    },
  } as unknown as Storage

  return {
    store,
    storage,
    order,
    removed,
    deletedRows,
    failAt: (key: string) => {
      failOn = key
    },
  }
}

/** Let the pass's promise chain settle without advancing the fake clock. */
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 12; turn += 1) await Promise.resolve()
}

describe('startFileCollector', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test('takes the files before it removes any bytes', async () => {
    // A file a submission can still claim while its bytes go is a submission accepted with an
    // attachment that is about to be gone (0270). Taken, it can no longer be claimed.
    const world = fakes([{ id: 'f1', storageKey: 'k1' }])
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    expect(world.order).toEqual(['take', 'bytes:k1', 'rows:f1'])
  })

  test('deletes the BYTES before the row, never the other way round', async () => {
    // The one ordering that matters, and it is not symmetric. A row with no bytes is a
    // broken reference somebody finds the moment they try to download it; bytes with no
    // row are invisible and the disk fills up silently.
    const world = fakes([{ id: 'f1', storageKey: 'k1' }])
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    expect(world.order.filter((step) => step !== 'take')).toEqual(['bytes:k1', 'rows:f1'])
  })

  test('deletes the rows in one call once every file’s bytes are gone', async () => {
    const world = fakes([
      { id: 'f1', storageKey: 'k1' },
      { id: 'f2', storageKey: 'k2' },
    ])
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    expect(world.order).toEqual(['take', 'bytes:k1', 'bytes:k2', 'rows:f1,f2'])
  })

  test('a file the store refuses keeps its row, and the files on both sides of it are collected', async () => {
    // Two failures at once. A row deleted for a file whose bytes are still there loses track of
    // them for ever, because the collector walks rows. And a pass that stopped at the refused file
    // deleted no row at all and never reached the files after it, so one file always refused kept
    // every row and every byte that came after it, for good (0287).
    const world = fakes([
      { id: 'f1', storageKey: 'k1' },
      { id: 'f2', storageKey: 'k2' },
      { id: 'f3', storageKey: 'k3' },
    ])
    world.failAt('k2')

    await expect(collectFiles(world.storage, world.store, new Date(), 24)).rejects.toThrow('the store refused k2')

    expect(world.order).toEqual(['take', 'bytes:k1', 'bytes:k3', 'rows:f1,f3'])
  })

  test('a store that refuses every file has no row deleted, and is complained about once', async () => {
    // Every row still names bytes that are there. One line a pass, not one a file: a store that
    // refuses a flood would otherwise write a line for each of them, every fifteen minutes.
    const world = fakes([
      { id: 'f1', storageKey: 'k1' },
      { id: 'f2', storageKey: 'k2' },
    ])
    const refusing: FileStore = { ...world.store, remove: async (key) => Promise.reject(new Error(`the store refused ${key}`)) }
    const written: string[] = []
    startFileCollector(world.storage, refusing, { intervalMs: 1000, log: createServerLog({ write: (line) => written.push(line) }, 'info') })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    expect(world.order).toEqual(['take'])
    expect(written).toHaveLength(1)
  })

  test('files refused at once hold nothing up, however many come first', async () => {
    // What a limit on how many are refused would get wrong. Files in a directory another user made
    // are all refused, at once, and PostgreSQL may hand them back before every other file: a pass
    // that gave up after some of them would not reach one it could remove.
    const locked = Array.from({ length: 1000 }, (_, index) => ({ id: `l${String(index)}`, storageKey: `locked/${String(index)}` }))
    const world = fakes([...locked, { id: 'f1', storageKey: 'k1' }])
    const store: FileStore = {
      ...world.store,
      remove: async (key) => (key.startsWith('locked/') ? Promise.reject(new Error(`the store refused ${key}`)) : world.store.remove(key)),
    }

    await expect(collectFiles(world.storage, store, new Date(), 24)).rejects.toThrow('the store refused locked/0')

    expect(world.order).toEqual(['take', 'bytes:k1', 'rows:f1'])
  })

  test('a store that stops answering ends the pass once its refusals have taken a minute, and the rows of what it removed go', async () => {
    // The server gives up on a request the object store took and never answered after thirty seconds. A
    // pass that went on through a flood would take days over it, and say nothing until it was done. The
    // minute is added up over the pass: a file removed in between does not start it again.
    const world = fakes(Array.from({ length: 7 }, (_, index) => ({ id: `f${String(index)}`, storageKey: `k${String(index)}` })))
    const asked: string[] = []
    const store: FileStore = {
      ...world.store,
      remove: async (key) => {
        asked.push(key)
        if (key === 'k0' || key === 'k2') return world.store.remove(key)
        return new Promise((_, reject) => setTimeout(() => reject(new Error(`no answer about ${key}`)), 30_000))
      },
    }

    const pass = collectFiles(world.storage, store, new Date(), 24).then(
      () => undefined,
      (error: unknown) => error,
    )
    await vi.advanceTimersByTimeAsync(10 * 60_000)

    expect(await pass).toEqual(new Error('no answer about k1'))
    expect(asked).toEqual(['k0', 'k1', 'k2', 'k3'])
    expect(world.deletedRows).toEqual([['f0', 'f2']])
  })

  test('a slow store that refuses nothing is given all the time it takes', async () => {
    // Only a refusal counts against the minute. A clock over the whole pass would cut one short that
    // was getting through its files, at every pass, with nothing in the log to say so.
    const files = Array.from({ length: 100 }, (_, index) => ({ id: `f${String(index)}`, storageKey: `k${String(index)}` }))
    const world = fakes(files)
    const store: FileStore = {
      ...world.store,
      remove: async (key) => {
        await new Promise((resolve) => setTimeout(resolve, 5_000))
        await world.store.remove(key)
      },
    }

    const pass = collectFiles(world.storage, store, new Date(), 24)
    await vi.advanceTimersByTimeAsync(files.length * 5_000)
    await pass

    expect(world.deletedRows).toEqual([files.map((file) => file.id)])
  })

  test('touches nothing when there is nothing abandoned', async () => {
    // Not merely tidy: `deleteFiles([])` against a real database is a statement with an
    // empty IN list, which some drivers turn into a delete of everything. It asks, each pass.
    const world = fakes([])
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(3000)
    await settle()

    expect(world.order).toEqual(['take', 'take', 'take'])
  })

  test('does nothing until the first interval elapses', async () => {
    // A collector that ran on construction would surprise a caller who started it
    // before finishing their own setup.
    const world = fakes([{ id: 'f1', storageKey: 'k1' }])
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await settle()

    expect(world.order).toEqual([])
  })

  test('a pass that throws complains, without what was thrown, and comes back', async () => {
    // A collector that stops is a disk that fills up, and nothing is watching it. Its
    // complaint is the error's kind, never its words: the store's error names the key,
    // and was printed whole to standard error until the log had a rule (C3).
    const world = fakes([{ id: 'f1', storageKey: 'planted-storage-key-2c9d' }])
    world.failAt('planted-storage-key-2c9d')
    const written: string[] = []
    startFileCollector(world.storage, world.store, {
      intervalMs: 1000,
      log: createServerLog({ write: (line) => written.push(line) }, 'info'),
    })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()
    expect(written.map((line) => JSON.parse(line) as unknown)).toEqual([{ time: expect.any(String), level: 'error', event: 'collector.failed', kind: 'Error' }])
    expect(written.join('')).not.toContain('planted')

    // Still running: the next pass happens.
    world.failAt('nothing')
    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    expect(world.order).toEqual(['take', 'take', 'bytes:planted-storage-key-2c9d', 'rows:f1'])
  })

  test('given no log, it complains on standard error, through the same rule', async () => {
    // Exported, so a host can start it without the server's log. It complained to
    // standard error before there was a log, and still does — without the store's words.
    const world = fakes([{ id: 'f1', storageKey: 'planted-storage-key-77e0' }])
    world.failAt('planted-storage-key-77e0')
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    startFileCollector(world.storage, world.store, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(1000)
    await settle()

    const said = stderr.mock.calls.map(([chunk]) => String(chunk)).filter((chunk) => chunk.includes('"event"'))
    expect(said.map((line) => JSON.parse(line) as unknown)).toEqual([{ time: expect.any(String), level: 'error', event: 'collector.failed', kind: 'Error' }])
    expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join('')).not.toContain('planted')
  })

  test('does not start a pass while one is still running', async () => {
    // A slow store and a short interval would otherwise have two passes deleting the
    // same file, and the second one's `deleteFiles` naming rows the first already
    // removed.
    let release = (): void => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const world = fakes([{ id: 'f1', storageKey: 'k1' }])
    const slow: FileStore = {
      ...world.store,
      remove: async (key: string) => {
        await held
        await world.store.remove(key)
      },
    }
    startFileCollector(world.storage, slow, { intervalMs: 1000 })

    await vi.advanceTimersByTimeAsync(5000)
    await settle()
    expect(world.order).toEqual(['take'])

    release()
    await settle()

    expect(world.order).toEqual(['take', 'bytes:k1', 'rows:f1'])
  })

  test('stop() means stop', async () => {
    const world = fakes([{ id: 'f1', storageKey: 'k1' }])
    const collector = startFileCollector(world.storage, world.store, { intervalMs: 1000 })
    collector.stop()

    await vi.advanceTimersByTimeAsync(10_000)
    await settle()

    expect(world.order).toEqual([])
  })
})
