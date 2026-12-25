import type { SchemaError } from '@formancy/spec/validate'
import type { PublishResult } from './api.js'

/** What the server sends with a refused publish: a code, and the parts a program can work with. */
export interface RefusedPublish {
  readonly error?: string
  readonly message?: string
  readonly errors?: readonly SchemaError[]
  readonly patterns?: readonly { readonly path: string; readonly pattern: string }[]
  readonly sources?: readonly string[]
  readonly version?: number
}

/** What is wrong with a form, one sentence each, by where in the document it is. */
export const problemsIn = (errors: readonly SchemaError[]): string[] => errors.map(({ path, message }) => `${path} — ${message}`)

/**
 * A refused publish in words.
 *
 * Three of the server's refusals come without a sentence, for a client that shows its own, and this one had none: somebody
 * who used a pattern the server will not run read `unsafe_pattern`.
 */
export function refusalOf(body: RefusedPublish): { message: string; problems?: readonly string[] } {
  switch (body.error) {
    case 'invalid_schema':
      return { message: body.message ?? 'It cannot be published as it is.', problems: problemsIn(body.errors ?? []) }
    case 'unsafe_pattern':
      return {
        message: 'It was not published: a pattern in it can keep the server busy for minutes. Write it another way.',
        problems: (body.patterns ?? []).map(({ path, pattern }) => `${path} — ${pattern}`),
      }
    case 'unknown_options_source':
      return { message: 'It was not published: it takes options from a list this server does not have.', problems: body.sources ?? [] }
    case 'already_published':
      return {
        message: `It was not published. It is version ${String(body.version)} again, word for word, and no version is put out twice. Change something in it, a word in its title for instance, and publish that.`,
      }
    case 'FORM_VERSION_CHANGED':
      return { message: 'It was not published: somebody else has published at this address meanwhile. Nothing you wrote was lost.' }
    default:
      return { message: body.message ?? `It was not published. The server said ${body.error ?? 'nothing more'}.` }
  }
}

/** What a refusal says, and what it lists. */
export function publishProblem(result: Exclude<PublishResult, { ok: true }>): { message: string; problems?: readonly string[] | undefined } {
  if ('conflict' in result) {
    // Not "publish failed", which makes somebody press it again. What they need
    // is that the form moved while they were editing, and to what — nothing of
    // theirs was overwritten, and nothing of theirs was published either.
    return {
      message:
        `Somebody else published this form while you were editing it. It is on version ${String(result.conflict.version)} now. ` +
        'Nothing you wrote was lost and nothing was published — compare the two before publishing again.',
    }
  }
  return result
}
