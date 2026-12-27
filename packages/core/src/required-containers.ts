import { modelDataFields } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'

/** A group or a page that is `required`, by its own word or by a rule: it asks for nothing. */
export interface RequiredContainer {
  /** The group's data path, as a rule names it, or the page's key. */
  target: string
  /** What the author has to change, in their words. */
  message: string
}

/**
 * Where `required` stands on a group or a page, which are no question (0323).
 *
 * It could mean that one of the questions has to be answered or that each of them has, and the format says neither, so the engine asks for nothing by it, in every
 * release. Taken for either, half of the forms that have it would ask for less than their author meant, and nobody would be told.
 *
 * **This reports and does not refuse**, as `unknownReferences` does and for its reason: a document that is valid stays valid.
 */
export function requiredContainers(schema: FormSchema): RequiredContainer[] {
  const fields = modelDataFields(schema.model)
  const groups = new Set(fields.filter(({ def }) => def.type === 'group').map(({ path }) => path))
  const flagged = (target: string, what: 'group' | 'page'): RequiredContainer => ({
    target,
    message:
      `"${target}" is marked as required and is a ${what}, which is no question: nothing is asked for. ` +
      (what === 'page'
        ? 'Mark the questions on it that have to be answered.'
        : 'Mark the questions in it that have to be answered, or put a validate rule on the group.'),
  })

  return [
    ...pagesOf(schema.model.fields).flatMap(({ key, required }) => (required === true ? [flagged(key, 'page')] : [])),
    ...fields.flatMap(({ path, def }) => (def.type === 'group' && def.required === true ? [flagged(path, 'group')] : [])),
    ...(schema.logic?.rules ?? []).flatMap(({ kind, target }) =>
      kind === 'required' && groups.has(target)
        ? [
            {
              target,
              message: `The required rule on "${target}" is about a group, which is no question: nothing is asked for. Put it on the questions in it that have to be answered, or put a validate rule on the group.`,
            },
          ]
        : [],
    ),
  ]
}

/** A page has no data path, so the walk of those passes it over. It stands at the top of a form and nowhere else. */
const pagesOf = (fields: readonly FieldDef[]): FieldDef[] => fields.filter(({ type }) => type === 'page')
