import { resolveText, resolvedLocale } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'

/**
 * What stands elsewhere, or on another page: nothing to an answer, and what somebody did who has just moved it.
 *
 * Apart from the changes `diffSchemas` gives, since it gives none for these: a page scopes nothing and an order means nothing to what is
 * stored ([0015](../../../docs/decisions/0015-diff-before-server.md)).
 */
export function arrangementInWords(before: FormSchema, after: FormSchema): string[] {
  const [was, now] = [places(before), places(after)]
  const both = [...now.keys()].filter((path) => was.has(path))
  const moved = both.filter((path) => was.get(path)!.page !== now.get(path)!.page)
  // Page by page, over those that stayed on theirs: one moved away, or two pages that change places, put no question before another.
  const stayed = (places: ReadonlyMap<string, Place>): string[] =>
    [...places.keys()]
      .filter((path) => both.includes(path) && !moved.includes(path))
      .sort((one, other) => pageOf(places, one).localeCompare(pageOf(places, other)))
  const paged = [before, after].map((document) => document.model.fields.filter(({ type }) => type === 'page'))
  return [
    ...pages(paged[0]!, paged[1]!, before, after),
    // On pages that are there in both. Where the pages themselves have come or gone, that says it.
    ...moved.flatMap((path) => {
      const page = paged[1]!.find(({ key }) => key === now.get(path)!.page)
      return page === undefined || !paged[0]!.some(({ key }) => key === page.key)
        ? []
        : [`${now.get(path)!.name} stands on the page ${nameOf(page, after)} now.`]
    }),
    ...(inOrder(stayed(was), stayed(now)) ? [] : ['The questions are in another order.']),
    ...both.flatMap((path) => {
      const [old, fresh] = [was.get(path)!.options, now.get(path)!.options]
      return inOrder(
        old.filter((value) => fresh.includes(value)),
        fresh.filter((value) => old.includes(value)),
      )
        ? []
        : [`${now.get(path)!.name} lists its options in another order.`]
    }),
  ]
}

function pages(was: readonly FieldDef[], now: readonly FieldDef[], before: FormSchema, after: FormSchema): string[] {
  if (was.length === 0 && now.length === 0) return []
  if (was.length === 0) return ['The form is divided into pages now.']
  if (now.length === 0) return ['The form is no longer divided into pages.']
  const stays = (page: FieldDef, others: readonly FieldDef[]): FieldDef | undefined => others.find(({ key }) => key === page.key)
  return [
    ...now.filter((page) => stays(page, was) === undefined).map((page) => `New page: ${nameOf(page, after)}.`),
    ...was.filter((page) => stays(page, now) === undefined).map((page) => `The page ${nameOf(page, before)} is gone.`),
    ...now.flatMap((page) => {
      const old = stays(page, was)
      return old === undefined || nameOf(old, before) === nameOf(page, after) ? [] : [`The page ${nameOf(old, before)} is called ${nameOf(page, after)} now.`]
    }),
    ...(inOrder(
      was.filter((page) => stays(page, now) !== undefined).map(({ key }) => key),
      now.filter((page) => stays(page, was) !== undefined).map(({ key }) => key),
    )
      ? []
      : ['The pages are in another order.']),
  ]
}

const pageOf = (places: ReadonlyMap<string, Place>, path: string): string => places.get(path)?.page ?? ''

interface Place {
  readonly page: string | undefined
  readonly name: string
  readonly options: readonly string[]
}

/** Each question by its data path, in the order the form asks them, with the page it stands on. */
function places(document: FormSchema): Map<string, Place> {
  const found = new Map<string, Place>()
  const walk = (fields: readonly FieldDef[], scope: string, page: string | undefined): void => {
    for (const field of fields) {
      if (field.type === 'page') walk(field.fields ?? [], scope, field.key)
      else {
        const path = scope + field.key
        found.set(path, { page, name: nameOf(field, document), options: (field.options ?? []).map(({ value }) => value) })
        walk(field.fields ?? [], `${path}.`, page)
      }
    }
  }
  walk(document.model.fields, '', undefined)
  return found
}

const inOrder = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((value, index) => value === other[index])

const nameOf = ({ label, key }: FieldDef, document: FormSchema): string =>
  `“${label === undefined ? key : resolveText(document, label, resolvedLocale(document, document.i18n?.defaultLocale ?? 'en'))}”`
