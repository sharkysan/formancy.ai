import { diffSchemas } from '@formancy/spec'
import type { Change } from '@formancy/spec'
import type { ServerDeps } from './deps.js'
import { ATTEMPTS, judgeDocument, overtaken, standingOf } from './publishing.js'
import type { PublishRefusal } from './publishing.js'
import { sendResponsesTo } from './responses-sent-to.js'
import type { ResponsesTried } from './responses-sent-to.js'

/** What a publish would come to. A refusal is the publish's own, in the same words. */
export type PreviewOutcome =
  | {
      ok: true
      /** The version it would be, or the one that is out where the document is that one. */
      version: number
      schemaHash: string
      /** That the document is the version that is out, whoever put it there, and a publish would change nothing. */
      alreadyOut?: true
      /** What the publish would say of it: rules that read nothing, examples that stop holding. */
      warnings: readonly string[]
      /** Against the version that is out. Empty for a first version. */
      changes: Change[]
      /** Absent where there is nothing that could make a difference: a first version, or no change. */
      answers?: ResponsesTried
      /** How many responses were read for it, for whoever keeps a log of who has read what. */
      responsesRead?: number
    }
  | PublishRefusal

/** How many responses are tried where nobody says. Chosen and not measured: enough to show a change that hurts, in a moment. */
const RESPONSES = 200

/**
 * What publishing a document would come to, asked before it is done and with nothing written.
 *
 * A published version is there for good, and what it costs is found out by those who fill it in next. The gate says whether a
 * document may be published, and the diff what is different. Neither says how many of the people who have answered so far would
 * be refused now, which is what somebody about to press the button would want to know.
 *
 * Judged by the publish's own two functions, so the two cannot come to disagree.
 */
export async function previewPublish(
  deps: ServerDeps,
  input: { path: string; schema: unknown; basedOnSchemaHash?: string | null; responses?: number },
): Promise<PreviewOutcome> {
  const judged = await judgeDocument(deps, input.schema)
  if (!judged.ok) return judged

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const standing = await standingOf(deps, input, judged)
    if (standing === undefined) continue
    if ('ok' in standing) return standing

    const { hash: schemaHash, schema, warnings } = judged
    if (standing.kind === 'out') return { ok: true, version: standing.current.version, alreadyOut: true, schemaHash, warnings, changes: [] }
    const { form, version } = standing
    const sent = form === undefined ? undefined : await sendResponsesTo(deps, form.id, schema, input.responses ?? RESPONSES)
    return {
      ok: true,
      version,
      schemaHash,
      warnings: standing.warnings,
      changes: form?.current === undefined ? [] : diffSchemas(form.current.schema, schema),
      ...(sent === undefined ? {} : { answers: sent.answers, responsesRead: sent.read }),
    }
  }
  return overtaken(deps, input.path)
}
