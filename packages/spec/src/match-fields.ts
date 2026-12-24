import type { FieldDef } from './types.js'

/** A field in two versions of a form: in both, or in one alone, where it went or is new. */
export interface FieldMatch {
  readonly before?: FieldDef
  readonly after?: FieldDef
  /** What stands in it, matched the same way, where it is a group in both versions or a repeater in both. */
  readonly within: readonly FieldMatch[]
}

/**
 * Which field of the version before is which field of the version after.
 *
 * Decided here for everybody who asks. The diff an author reads and the move of a saved draft each had
 * a rule of their own, and where the two disagreed an answer stood under another question.
 *
 * By key among the fields of one group, list or form, a page being no place of its own, and first by
 * what a field declares:
 *
 * - A declared rename holds though the version before has the new key as well. That one was deleted, and
 *   its key given to the field that declares it.
 * - A builder declares the first key a field had, however often it was renamed, and the declaration stays
 *   in the document. So two fields that declare one origin are one field, unless the earlier one is
 *   still there under its own key.
 *
 * In that order, and a field is matched once: two versions may say of one that it is two.
 */
export function matchFields(before: readonly FieldDef[], after: readonly FieldDef[]): FieldMatch[] {
  const was = withoutPages(before)
  const now = withoutPages(after)
  const byKey = new Map(was.map((field) => [field.key, field]))
  const byFirstKey = new Map(was.flatMap((field) => (field.renamedFrom === undefined ? [] : [[field.renamedFrom, field] as const])))

  const matched = new Map<FieldDef, FieldDef>()
  const taken = new Set<FieldDef>()
  const claim = (field: FieldDef, origin: FieldDef | undefined): void => {
    if (origin === undefined || matched.has(field) || taken.has(origin)) return
    matched.set(field, origin)
    taken.add(origin)
  }

  for (const field of now) if (field.renamedFrom !== undefined) claim(field, byKey.get(field.renamedFrom))
  const sharing = (field: FieldDef): FieldDef | undefined => (field.renamedFrom === undefined ? undefined : byFirstKey.get(field.renamedFrom))
  const staying = new Set(now.flatMap((field) => (matched.has(field) || (sharing(field)?.key ?? field.key) !== field.key ? [] : [field.key])))
  for (const field of now) {
    const origin = sharing(field)
    if (origin !== undefined && !staying.has(origin.key)) claim(field, origin)
  }
  for (const field of now) claim(field, byKey.get(field.key))

  return [
    ...now.map((field): FieldMatch => {
      const origin = matched.get(field)
      if (origin === undefined) return { after: field, within: [] }
      const holds = origin.type === field.type && (field.type === 'group' || field.type === 'repeater')
      return { before: origin, after: field, within: holds ? matchFields(origin.fields ?? [], field.fields ?? []) : [] }
    }),
    ...was.filter((field) => !taken.has(field)).map((field): FieldMatch => ({ before: field, within: [] })),
  ]
}

/** The fields of one place, those on a page beside those on none. */
function withoutPages(fields: readonly FieldDef[]): FieldDef[] {
  return fields.flatMap((field) => (field.type === 'page' ? withoutPages(field.fields ?? []) : [field]))
}
