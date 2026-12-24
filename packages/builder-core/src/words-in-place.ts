import { canonicalize, isMessageRef, resolveText } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { nodeAt } from './layout.js'
import type { LayoutAddress } from './layout.js'
import { locate } from './navigate.js'
import { setProperty } from './properties.js'
import type { BuilderSession } from './session.js'

/**
 * Editing what a translated text says, in the panel where everything else about a field is edited
 * ([0288](../../../docs/decisions/0288-a-translated-text-is-reworded-in-place.md)).
 *
 * A text in the document is a literal or a reference into the catalogue, and the panels knew the
 * literal alone: a reference showed as an empty box, and what was typed into it was written over
 * the reference, so one word in one language took the words of every language out of the form.
 *
 * So a panel is handed the words, and what it hands back is put where they came from. Decided here
 * for both builders, and the editors go on editing plain words, as a host using one alone does.
 */

/** A document's words, and nothing else of it. */
type Worded = Pick<FormSchema, 'i18n'>

/** A reference into the catalogue, as the document writes it. */
interface Reference {
  readonly $t: string
}

/**
 * What an object in words was made of: a choice, a column, a picture.
 *
 * The editors change a list by copying its items with a spread, which carries this along, and
 * `JSON.stringify`, by which they and the session compare and copy, does not see it. So an item
 * brings its references back wherever it stands by then. Worked out afterwards from the two lists,
 * by place or by value, a choice was given its neighbour's translations as soon as an editor was
 * ahead of a document that had refused an edit, or two items had one value.
 */
const FROM = Symbol('formancy.wordsFrom')

/**
 * The reference a text of an item was given in place of a shared one, by what the item was made of.
 *
 * An editor may offer its next edit before it has been handed the document its last one made: a
 * second letter typed while the page is still busy with the first. That edit is still made of the
 * shared reference, and nothing else but the original refers to it by then, so without this the
 * original's words were taken for the ones being edited.
 */
const MOVED = new WeakMap<object, Record<string, Reference>>()

/**
 * `value` as a panel edits it: each reference in it replaced by what it says in the language the
 * form is written in, and by nothing where that language has no such message — never by its id.
 * A value without one is handed back as it is, the same object.
 */
export function inWords(document: Worded, value: unknown): unknown {
  if (isReference(value)) return wordsOf(document, value)
  if (!hasReference(value)) return value
  if (Array.isArray(value)) return value.map((item) => inWords(document, item))
  const held = value as Record<string, unknown>
  return { ...Object.fromEntries(Object.entries(held).map(([key, item]) => [key, inWords(document, item)])), [FROM]: held }
}

/**
 * The language a panel's words are in, where saying so matters: `node` has a translated text of
 * its own, and the form another language that keeps what it says.
 */
export function languageEdited(document: Worded, node: unknown): string | undefined {
  const { i18n } = document
  if (i18n === undefined || Object.keys(i18n.messages).length < 2 || !isRecord(node)) return undefined
  // Its own texts, not those of the fields or the nodes inside it, which have a panel each.
  const own = Object.entries(node).filter(([key]) => key !== 'fields' && key !== 'children')
  return own.some(([, value]) => hasReference(value)) ? i18n.defaultLocale : undefined
}

/**
 * Whether the person is still typing, or has left the box empty.
 *
 * Only an emptied text asks. On the way to other words a box is empty for a moment, and a
 * reference dropped there would not come back with the next letter; left empty, the text goes.
 */
export type Typing = 'typing' | 'left'

/**
 * Offer a field's property as a panel edited it: words where the document may hold references.
 *
 * `value` is made of what `inWords` handed over, and a list's items have to be copied by spreading
 * them, as `{ ...item, label }`. An item copied any other way, through JSON or `structuredClone`,
 * has lost what it was made of, and its words are then written as they stand, for every language.
 */
export function offerFieldWords(session: BuilderSession, keyPath: readonly string[], property: string, value: unknown, when: Typing = 'typing'): void {
  const found = locate(session.document(), keyPath)
  offer(session, held(found?.siblings[found.index], property), value, when, {
    alone: (next) => session.setFieldProperty(keyPath, property, next),
    within: (draft, next) => setProperty(draft, keyPath, property, next, session.text),
  })
}

/** The same for a property of a node in the arrangement, and `value` is made the same way. */
export function offerLayoutWords(session: BuilderSession, address: LayoutAddress, property: string, value: unknown, when: Typing = 'typing'): void {
  offer(session, held(nodeAt(session.document(), address.layout, address.path), property), value, when, {
    alone: (next) => session.setLayoutNodeProperty(address, property, next),
    within: (draft, next) => {
      const node = nodeAt(draft, address.layout, address.path)
      if (node !== undefined) Object.assign(node, { [property]: next })
    },
  })
}

/** The two ways a property is written: by its own command, or as part of an edit of more. */
interface Write {
  alone(value: unknown): void
  within(draft: FormSchema, value: unknown): void
}

function offer(session: BuilderSession, before: unknown, value: unknown, when: Typing, write: Write): void {
  // An empty box means "no value", not "the empty string": writing '' would put a property into
  // the document the author just cleared.
  const typed = value === '' ? undefined : value
  if (!hasReference(before)) {
    // Taken away already, as the box was emptied: leaving it is no edit, and nothing to undo.
    if (when === 'typing') write.alone(typed)
    return
  }

  const document = session.document()
  const edit = rewording(document, when)
  // As the session copies a document: a key given as `undefined` is a key that is not there.
  const put = edit.putBack(before, typed)
  const next = put === undefined ? undefined : (JSON.parse(JSON.stringify(put)) as unknown)
  const changed = next === undefined || canonicalize(next) !== canonicalize(before)

  if (edit.messages.size === 0) {
    if (changed) write.alone(next)
    return
  }
  // The words and what refers to them in one edit: one step to undo, and refused together, so an
  // edit the validator turns down leaves the catalogue as it was.
  const draft = session.exportDocument()
  if (changed) write.within(draft, next)
  // Spread rather than assigned, so that an id such as `__proto__` is a message like any other.
  const catalogues = draft.i18n!.messages
  for (const [locale, messages] of edit.messages) catalogues[locale] = { ...catalogues[locale], ...messages }
  session.replaceDocument(draft)
}

/**
 * One edit: what a panel handed back, with its references again, and the messages it changes, by
 * locale and id — more than the default locale's only where a shared message is taken apart.
 */
function rewording(document: FormSchema, when: Typing) {
  const messages = new Map<string, Record<string, string>>()
  const write = (locale: string, id: string, words: string): void => void messages.set(locale, { ...messages.get(locale), [id]: words })

  /** An id nothing has or asks for: one not referred to may still be somebody's kept words (0084). */
  const mint = (id: string): string => {
    const taken = [...Object.values(document.i18n?.messages ?? {}), ...messages.values()]
    let at = 2
    const has = (one: string): boolean => taken.some((catalogue) => Object.hasOwn(catalogue, one)) || timesReferred(document, one) > 0
    while (has(`${id}.${String(at)}`)) at += 1
    return `${id}.${String(at)}`
  }

  const reword = (before: Reference, words: string): Reference | string => {
    const { i18n } = document
    if (i18n === undefined) return words
    if (timesReferred(document, before.$t) < 2) {
      write(i18n.defaultLocale, before.$t, words)
      return before
    }
    // Said somewhere else too: a duplicated field, a block, a "Yes" several questions share. The
    // panel shows this text alone, so this one alone changes, with every language's words along.
    const id = mint(before.$t)
    for (const [locale, catalogue] of Object.entries(i18n.messages)) {
      if (Object.hasOwn(catalogue, before.$t)) write(locale, id, catalogue[before.$t]!)
    }
    write(i18n.defaultLocale, id, words)
    return { $t: id }
  }

  /** One text: the reference it was, a literal where there is no catalogue, or nothing. */
  const text = (before: Reference, typed: unknown, emptied: 'may go' | 'stays'): unknown => {
    const said = wordsOf(document, before)
    if (typed === undefined || typed === '') {
      // Not one that said nothing to begin with: tabbing through an empty box is no edit.
      return emptied === 'may go' && when === 'left' && said !== '' ? undefined : before
    }
    if (typeof typed !== 'string') return typed
    return typed === said ? before : reword(before, typed)
  }

  /**
   * An item of a list, or a picture inside one: `from` is what it was when it was put in words, and
   * `current` whether the document still holds that. Then it says itself what it refers to, and an
   * entry it has is of an edit that was undone.
   */
  const item = (from: unknown, typed: Record<PropertyKey, unknown>, current: boolean): Record<string, unknown> => {
    // By its names, which leaves the origin behind: the document has no use for it.
    const next: Record<string, unknown> = Object.fromEntries(Object.entries(typed))
    const origin = from as Record<string, unknown>
    if (current) MOVED.delete(origin)
    for (const [key, held] of Object.entries(origin)) {
      const now = typed[key]
      if (isReference(held)) {
        const moved = MOVED.get(origin)?.[key]
        const was = moved !== undefined && timesReferred(document, moved.$t) > 0 ? moved : held
        // A choice without a label is refused, so an empty one keeps what it said.
        const back = text(was, now, key === 'label' ? 'stays' : 'may go')
        if (isReference(back) && back.$t !== was.$t) MOVED.set(origin, { ...MOVED.get(origin), [key]: back })
        if (back === undefined) delete next[key]
        else next[key] = back
      } else if (isRecord(now) && hasReference(held)) next[key] = item(held, now, current)
    }
    return next
  }

  return {
    messages,
    putBack: (before: unknown, typed: unknown): unknown => {
      if (isReference(before)) return text(before, typed, 'may go')
      return Array.isArray(typed)
        ? typed.map((each: unknown) => (isRecord(each) && FROM in each ? item(each[FROM], each, Array.isArray(before) && before.includes(each[FROM])) : each))
        : typed
    },
  }
}

function wordsOf(document: Worded, reference: Reference): string {
  return resolveText(document, reference, document.i18n?.defaultLocale ?? '') ?? ''
}

function timesReferred(document: FormSchema, id: string): number {
  const count = (value: unknown): number => {
    if (isReference(value)) return value.$t === id ? 1 : 0
    if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + count(item), 0)
    return isRecord(value) ? count(Object.values(value)) : 0
  }
  return count([document.model, document.layouts, document.logic])
}

function hasReference(value: unknown): boolean {
  if (isReference(value)) return true
  if (Array.isArray(value)) return value.some(hasReference)
  return isRecord(value) && Object.values(value).some(hasReference)
}

function isReference(value: unknown): value is Reference {
  return isMessageRef(value as Parameters<typeof isMessageRef>[0])
}

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function held(node: unknown, property: string): unknown {
  return isRecord(node) ? node[property] : undefined
}
