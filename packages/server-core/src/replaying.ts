import { createFormEngine, prepareForm } from '@formancy/core'
import type { Check, FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { ServerDeps } from './deps.js'
import { overlongLists } from './list-lengths.js'

/**
 * How many answers of one response the deployment is asked about, unless it says otherwise.
 *
 * Chosen, not measured: above a list anybody fills in by hand, and far below the 25,000 rows that one body of the size the server takes
 * can hold, each of which was a question to the deployment that anybody could have put with one request.
 */
export const CHECKS_PER_RESPONSE = 500

type Judged =
  | { readonly ok: true; readonly engine: FormEngine; /** How many answers the deployment was asked about. */ readonly asked: number }
  | { readonly ok: false; readonly kind: 'invalid'; readonly errors: Record<string, string[]> }

export type Replayed =
  | Judged
  /** With the checks that were to be asked and that this deployment does not have, for whoever runs it. */
  | (Extract<Judged, { ok: false }> & { readonly checksMissing: readonly string[] })
  | { readonly ok: false; readonly kind: 'too_many_checks'; readonly asked: number; readonly limit: number }

/**
 * The engine over the answers a response was sent with, on the side whose word is the last.
 *
 * Judged first by what the document says, with every check taken as passed, and only a response that is fine by that is asked about.
 * So the deployment is asked neither about an answer of another kind than its field nor about rows its list does not take, and how
 * often it would be asked is known before it is asked at all.
 */
export async function replay(
  deps: Pick<ServerDeps, 'capabilities' | 'checks' | 'checksPerResponse'>,
  schema: FormSchema,
  data: unknown,
  roles: readonly string[] | undefined,
): Promise<Replayed> {
  const overlong = overlongLists(schema, data)
  if (overlong !== undefined) return { ok: false, kind: 'invalid', errors: overlong }

  const prepared = prepareForm(schema)
  // Drawn once for both judgings. A rule that reads the clock or a number of its own would else work out one answer as they are counted
  // and another as they are asked about.
  const [now, today, random] = [deps.capabilities.now(), deps.capabilities.today(), deps.capabilities.random()]
  const capabilities = {
    ...deps.capabilities,
    now: () => now,
    today: () => today,
    random: () => random,
    ...(roles === undefined ? {} : { roles: () => roles }),
  }
  const judge = async (checks: Readonly<Record<string, Check>>): Promise<Judged> => {
    const engine = createFormEngine({
      schema,
      prepared,
      // Never undefined: an engine handed nothing starts a new form, with the author's defaults,
      // and a replay of nothing would store answers nobody sent (0197).
      initialValue: data ?? {},
      capabilities,
      // The side this replay is, which was never said. Without it the server ran
      // as a CLIENT: a `runsOn: "server"` rule was skipped in the one place it was
      // meant to run and a `runsOn: "client"` rule ran in the one place it was
      // meant not to — both halves of [0043] backwards, in the product, with
      // nothing reporting it.
      mode: 'server',
      checks,
    })
    // Checks are asked by the engine and answered later. Awaiting before `submit`
    // is what makes the server the authority on them rather than a second opinion
    // that happened to be quick.
    await engine.settle()
    const { ok, errors } = engine.submit()
    return ok ? { ok, engine, asked: 0 } : { ok, kind: 'invalid', errors }
  }

  const asked: string[] = []
  const named = (schema.logic?.rules ?? []).flatMap(({ kind, check }) => (kind === 'check' && check !== undefined ? [check] : []))
  const alone = await judge(Object.fromEntries(named.map((name) => [name, ({ check }) => void asked.push(check)])))
  if (!alone.ok || asked.length === 0) return alone

  const limit = deps.checksPerResponse ?? CHECKS_PER_RESPONSE
  if (asked.length > limit) return { ok: false, kind: 'too_many_checks', asked: asked.length, limit }

  const checks = deps.checks ?? {}
  const judged = await judge(checks)
  const checksMissing = [...new Set(asked)].filter((name) => !Object.hasOwn(checks, name))
  if (judged.ok) return { ...judged, asked: asked.length }
  return checksMissing.length === 0 ? judged : { ...judged, checksMissing }
}
