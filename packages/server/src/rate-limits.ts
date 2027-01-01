import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor, RateLimitOptions } from '@fastify/rate-limit'

/** So many requests in so many milliseconds: a limit as `AppOptions` takes it. */
export interface Budget {
  readonly max: number
  readonly timeWindowMs: number
}

/**
 * What a limit does when its count cannot be had — the shared store failing, or slower than
 * its bound (0170).
 *
 * - `fallback`: the request is counted in this process and the same budget applied. For a
 *   route a respondent reaches, where refusing would make a fault in the counter an outage
 *   of every form, and admitting uncounted would drop the limit for the load it exists for.
 *   The count is coarse: one budget per app instance, so N replicas allow N times what they
 *   say until the shared counter answers again. The image runs one app in a process.
 * - `refuse`: a 503. For a limit that is what stands between somebody and a thing worth
 *   having — guesses at a password, or the operator's money at a model's provider.
 */
export type WhenUncounted = 'fallback' | 'refuse'

/** The plugin's options, plus the declaration every limit is written with. */
export type DeclaredLimit = RateLimitOptions & { readonly whenUncounted: WhenUncounted }

/**
 * A route's `config.rateLimit`.
 *
 * The failure mode is an argument, so no limit can be written without saying it; left to the
 * plugin, it is an error, which a route answers as a 500 nobody chose. And the window is
 * translated here, once: `timeWindowMs` is this app's name for it and the plugin does not
 * read it, which one route found out by silently taking the global window instead.
 *
 * `skipOnError` is false for both: a fallback route's store answers from the process when
 * the shared count fails, and a refuse route's store still fails. Skipping would drop the
 * limit, which is the failure the fallback is for.
 */
export function limited(budget: Budget, whenUncounted: WhenUncounted): DeclaredLimit {
  return { max: budget.max, timeWindow: budget.timeWindowMs, skipOnError: false, whenUncounted }
}

/**
 * The store `createApp` hands the plugin, around the one it was given.
 *
 * When that store cannot count, a public limit still has a budget: this app keeps one.
 * A login and the model still refuse, because guessing and spending are what those limits
 * are for. Applied only around a store the app was given — with none, the plugin already
 * counts in the process, and there is nothing to fall back from.
 */
export function fallingBack(inner: FastifyRateLimitStoreCtor): FastifyRateLimitStoreCtor {
  const windows: FallbackWindows = {
    held: new Map(),
    nextExpiry: Number.POSITIVE_INFINITY,
  }

  class FallbackStore implements FastifyRateLimitStore {
    readonly #inner: FastifyRateLimitStore
    readonly #route: string
    readonly #refuse: boolean

    constructor(store: FastifyRateLimitStore, route = '', refuse = false) {
      this.#inner = store
      this.#route = route
      this.#refuse = refuse
    }

    incr(key: string, callback: (error: Error | null, result?: { current: number; ttl: number }) => void, timeWindow: number, max: number): void {
      this.#inner.incr(
        key,
        (error, result) => {
          if (error === null && result !== undefined) {
            callback(null, result)
            return
          }
          if (this.#refuse) {
            callback(error)
            return
          }
          callback(null, countHere(windows, `${this.#route}${key}`, timeWindow))
        },
        timeWindow,
        max,
      )
    }

    child(routeOptions: Parameters<FastifyRateLimitStore['child']>[0]): FastifyRateLimitStore {
      // As the PostgreSQL store reads it: the plugin hands a route over as `routeInfo`,
      // which its types do not declare. The declaration travels with the merged params.
      const given = routeOptions as unknown as {
        routeInfo: { method: string | string[]; url: string }
        whenUncounted?: WhenUncounted
      }
      const { method, url } = given.routeInfo
      return new FallbackStore(this.#inner.child(routeOptions), `${[method].flat().join(',')} ${url} `, given.whenUncounted === 'refuse')
    }
  }

  return class extends FallbackStore {
    constructor(options: ConstructorParameters<FastifyRateLimitStoreCtor>[0]) {
      super(new inner(options))
    }
  }
}

interface FallbackWindows {
  readonly held: Map<string, { current: number; started: number; windowMs: number }>
  nextExpiry: number
}

/** A fixed window in this process, as the plugin's own store keeps one: from the key's first request. */
function countHere(windows: FallbackWindows, key: string, timeWindow: number): { current: number; ttl: number } {
  const now = Date.now()
  const held = windows.held.get(key)
  if (held === undefined || held.started + held.windowMs <= now) {
    const ends = now + timeWindow
    windows.held.set(key, { current: 1, started: now, windowMs: timeWindow })
    if (ends < windows.nextExpiry) windows.nextExpiry = ends
    forgetEnded(windows, now)
    return { current: 1, ttl: timeWindow }
  }
  held.current++
  return { current: held.current, ttl: Math.max(0, held.windowMs - (now - held.started)) }
}

/**
 * Drop windows that have ended, so a flood from many addresses cannot keep every key for
 * the life of the process. Only when a new key arrives and the earliest window may have
 * ended: scanning every live window on every new key is work that grows with the flood,
 * and a live window is still counted without that scan.
 */
function forgetEnded(windows: FallbackWindows, now: number): void {
  if (windows.held.size < 1_000 || now < windows.nextExpiry) return
  windows.nextExpiry = Number.POSITIVE_INFINITY
  for (const [key, held] of windows.held) {
    const ends = held.started + held.windowMs
    if (ends <= now) windows.held.delete(key)
    else if (ends < windows.nextExpiry) windows.nextExpiry = ends
  }
}
