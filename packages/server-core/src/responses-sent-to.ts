import { createFormEngine, prepareForm } from '@formancy/core'
import type { BuiltInErrorCode, CapabilitySource } from '@formancy/core'
import { checksThatPass } from '@formancy/core/authoring'
import { matchFields } from '@formancy/spec'
import type { FieldMatch, FormSchema } from '@formancy/spec'
import type { ServerDeps } from './deps.js'
import { answersGivenTo } from './draft-migration.js'
import type { FormVersionRecord, SubmissionPlace } from './ports.js'

/** What became of a form's responses, sent to a document as they stand. */
export interface ResponsesTried {
  /** How many were tried, the newest first. */
  tried: number
  /** Whether there are others that were not: older ones, or one whose own version could not be asked. */
  more: boolean
  /** Those the document would refuse for something the version they were sent to takes. */
  refused: number
  /** Those that both would refuse today, and for the same: a day that has gone by since. The change makes no difference to them. */
  refusedEitherWay: number
  /** The questions that refuse them and what for, the one with the most first. A response refused for two reasons is in both. */
  because: Array<{ path: string; code: string; responses: number }>
}

/** How many are read before the storage is asked again. */
const PAGE = 20

/**
 * How long it goes on, in milliseconds, before it says what it has. Asked after each response, so the one it is at is finished.
 *
 * The engine takes longer over a list the more rows it has, and a form with long lists took over ten seconds for two hundred responses,
 * while somebody waited to press a button. Chosen: about as long as somebody waits without wondering.
 */
const AT_MOST_MS = 1_000

/**
 * Sends a form's newest responses to `schema` in thought: which would it refuse that the version each was sent to takes?
 *
 * **Both are asked, today, and compared question by question.** A response sent for a day that has gone by since is refused by the form as
 * it was as well, and counting that would blame the change for the calendar. Left out whole, it hid what the change does refuse it for:
 * as the responses to a booking grew old, a question made required came to trouble fewer and fewer of them, and in the end none.
 *
 * Each response follows its fields as a draft does (`answersGivenTo`), so one is not refused for a question that has only been
 * renamed. What somebody else has to be asked is not asked: a `check` is taken as answered, since asking another system about
 * hundreds of responses to draw a preview is not the preview's to do; whether a list from a source still has what was chosen is left
 * open; and who sent a response is not known, so a rule that asks finds nobody's roles, in either document.
 */
export async function sendResponsesTo(
  deps: ServerDeps,
  formId: string,
  schema: FormSchema,
  atMost: number,
): Promise<{
  readonly answers: ResponsesTried
  /** How many were read for it, which is more than were tried where the time was over or a version could not be asked. */
  readonly read: number
}> {
  const next = judgeOf(schema)
  const versions = new Map((await deps.storage.listVersionsByForm(formId)).map((version) => [version.id, version]))
  const sentTo = new Map<string, SentTo | undefined>()
  const until = deps.capabilities.now() + AT_MOST_MS

  let read = 0
  let tried = 0
  let left = false
  let refused = 0
  let refusedEitherWay = 0
  const because = new Map<string, { path: string; code: string; responses: number }>()
  const tryOne = (was: SentTo, data: unknown): void => {
    tried += 1
    const given = atOneMoment(deps)
    const problems = next(answersGivenTo(was.version.schema, schema, data), given)
    const already = problems.size === 0 ? problems : new Set([...was.judge(data, given)].map((reason) => was.now(reason)))
    const fresh = [...problems].filter((reason) => !already.has(reason))
    if (fresh.length > 0) refused += 1
    else if (problems.size > 0) refusedEitherWay += 1
    for (const reason of fresh) {
      const { path, code } = partsOf(reason)
      because.set(reason, { path, code, responses: (because.get(reason)?.responses ?? 0) + 1 })
    }
  }

  let before: SubmissionPlace | undefined
  let ended = false
  while (!ended && read < atMost) {
    const page = await deps.storage.pageSubmissionsByForm(formId, Math.min(PAGE, atMost - read), before)
    read += page.length
    ended = page.length === 0
    for (const { id, submittedAt, formVersionId, data } of page) {
      before = { submittedAt, id }
      if (!sentTo.has(formVersionId)) sentTo.set(formVersionId, asSentTo(versions.get(formVersionId), schema))
      const was = sentTo.get(formVersionId)
      // A version that the engine refuses today cannot say what it took. Publishing over it is the way to mend that, so it stops nothing.
      if (was === undefined) left = true
      else tryOne(was, data)
      // After each, and not after a page of them: one alone is as long as a response takes to be received.
      await deps.othersFirst?.()
      if (deps.capabilities.now() >= until) {
        ended = true
        break
      }
    }
  }

  // Whether there is one more is asked of the storage, and nothing in it is looked at.
  const answers = {
    tried,
    more: left || (before !== undefined && (await deps.storage.pageSubmissionsByForm(formId, 1, before)).length > 0),
    refused,
    refusedEitherWay,
    because: [...because.values()].sort(
      (one, other) => other.responses - one.responses || one.path.localeCompare(other.path) || one.code.localeCompare(other.code),
    ),
  }
  return { answers, read }
}

/** A reason, taken apart. A path has no space in it, and a code of the document's own may have several. */
function partsOf(reason: string): { readonly path: string; readonly code: string } {
  const at = reason.indexOf(' ')
  return { path: reason.slice(0, at), code: reason.slice(at + 1) }
}

/** The clock and the dice for one response, the same for both versions: what differs between them is then the document's doing. */
function atOneMoment({ capabilities }: ServerDeps): CapabilitySource {
  const [now, today, random] = [capabilities.now(), capabilities.today(), capabilities.random()]
  return { ...capabilities, now: () => now, today: () => today, random: () => random, roles: () => [] }
}

/** A version responses were sent to, asked today. */
interface SentTo {
  readonly version: FormVersionRecord
  readonly judge: Judge
  /** A reason of this version's, by the path its question has in the document the responses are tried against. */
  readonly now: (reason: string) => string
}

function asSentTo(version: FormVersionRecord | undefined, schema: FormSchema): SentTo | undefined {
  if (version === undefined) return undefined
  const paths = pathsAfter(matchFields(version.schema.model.fields, schema.model.fields), '', '')
  try {
    return {
      version,
      judge: judgeOf(version.schema),
      now: (reason) => {
        const { path, code } = partsOf(reason)
        return `${paths.get(path) ?? path} ${code}`
      },
    }
  } catch {
    return undefined
  }
}

/** Where each question of a version stands in the next: another path where it, or what it is in, was renamed. */
function pathsAfter(matches: readonly FieldMatch[], before: string, after: string): Map<string, string> {
  return new Map(
    matches.flatMap(({ before: was, after: now, within }): Array<[string, string]> => {
      if (was === undefined || now === undefined) return []
      const inside = (field: typeof was, scope: string): string => `${scope}${field.key}${field.type === 'repeater' ? '[].' : '.'}`
      return [[before + was.key, after + now.key], ...pathsAfter(within, inside(was, before), inside(now, after))]
    }),
  )
}

/** What a document would refuse a response for, each as its question's path and a code: a list's column once, whichever of its rows it is. */
type Judge = (data: unknown, given: CapabilitySource) => ReadonlySet<string>

function judgeOf(schema: FormSchema): Judge {
  // Compiled once for all of the responses rather than for each (0260).
  const prepared = prepareForm(schema)
  const checks = checksThatPass(schema)
  const own = new Set(schema.logic?.rules?.flatMap(({ code }) => (code === undefined ? [] : [code])))
  return (data, capabilities) => {
    const outcome = createFormEngine({ schema, prepared, initialValue: data ?? {}, capabilities, mode: 'server', checks }).submit()
    return new Set(
      outcome.ok
        ? []
        : Object.entries(outcome.errors).flatMap(([path, codes]) =>
            // A rule may answer with a sentence it has made of the answers, and this says nothing of what is in them.
            codes.map((code) => `${path.replace(/\[\d+\]/g, '[]')} ${Object.hasOwn(BUILT_IN, code) || own.has(code) ? code : 'invalid'}`),
          ),
    )
  }
}

/** The engine's own codes. `satisfies` it, so one that is added there does not compile here until it is. */
const BUILT_IN = {
  required: true,
  invalid: true,
  check_unavailable: true,
  too_much: true,
  type: true,
  option: true,
  duplicate: true,
  row: true,
  min: true,
  max: true,
  step: true,
  minLength: true,
  maxLength: true,
  pattern: true,
  mask: true,
  email: true,
  url: true,
  uuid: true,
  shape: true,
  earliest: true,
  latest: true,
  minItems: true,
  maxItems: true,
  maxFileSize: true,
  accept: true,
  exclusive: true,
  box: true,
  maxPoints: true,
} satisfies Record<BuiltInErrorCode, true>
