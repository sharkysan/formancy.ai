import { isMessageRef, resolveText } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { nodeAt } from './layout.js'
import type { LayoutAddress } from './layout.js'
import { locate } from './navigate.js'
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

/**
 * `value` as a panel edits it: each reference in it replaced by what it says in the language the
 * form is written in, and by nothing where that language has no such message — never by its id.
 */
export function inWords(document: Worded, value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => inWords(document, item))
  if (typeof value !== 'object' || value === null) return value
  if (isReference(value)) return resolveText(document, value, document.i18n?.defaultLocale ?? '') ?? ''
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, inWords(document, held)]))
}

/**
 * The language a panel's words are in, where saying so matters: `node` has a translated text of
 * its own, and the form another language that keeps what it says.
 */
export function languageEdited(document: Worded, node: unknown): string | undefined {
  const { i18n } = document
  if (i18n === undefined || Object.keys(i18n.messages).length < 2 || typeof node !== 'object' || node === null) return undefined
  // Its own texts, not those of the fields or the nodes inside it, which have a panel each.
  const own = Object.entries(node).filter(([key]) => key !== 'fields' && key !== 'children')
  return own.some(([, value]) => hasReference(value)) ? i18n.defaultLocale : undefined
}

/**
 * Whether the person is still typing, or has left the box.
 *
 * Only an emptied text asks. On the way to other words a box is empty for a moment, and a
 * reference dropped there would not come back with the next letter; left empty, the text goes.
 */
export type Typing = 'typing' | 'left'

/** Offer a field's property as a panel edited it: words where the document may hold references. */
export function offerFieldWords(session: BuilderSession, keyPath: readonly string[], property: string, value: unknown, when: Typing = 'typing'): void {
  const found = locate(session.document(), keyPath)
  const node = found?.siblings[found.index]
  offer(session, held(node, property), value, when, (next) => session.setFieldProperty(keyPath, property, next))
}

/** The same for a property of a node in the arrangement. */
export function offerLayoutWords(session: BuilderSession, address: LayoutAddress, property: string, value: unknown, when: Typing = 'typing'): void {
  const node = nodeAt(session.document(), address.layout, address.path)
  offer(session, held(node, property), value, when, (next) => session.setLayoutNodeProperty(address, property, next))
}

function offer(session: BuilderSession, before: unknown, value: unknown, when: Typing, write: (value: unknown) => void): void {
  // An empty box means "no value", not "the empty string": writing '' would put a property into
  // the document the author just cleared.
  const typed = value === '' ? undefined : value
  if (!hasReference(before)) {
    // Taken away already, as the box was emptied: leaving it is no edit, and nothing to undo.
    if (when === 'typing') write(typed)
    return
  }

  const document = session.document()
  const reworded = new Map<string, string>()
  const next = putBack(document, before, typed, when, reworded)

  // One edit in a panel changes one text or one other thing, so each is one step to undo.
  const locale = document.i18n?.defaultLocale
  if (locale !== undefined) for (const [id, words] of reworded) session.setMessage(locale, id, words)
  if (JSON.stringify(next) !== JSON.stringify(before)) write(next)
}

/** `typed` with the references of `before` where its words were, and the words that changed. */
function putBack(document: Worded, before: unknown, typed: unknown, when: Typing, reworded: Map<string, string>): unknown {
  if (isReference(before)) {
    if (typed === undefined || typed === '') return when === 'left' ? undefined : before
    // Without a catalogue there is nothing to put the words into, and a literal is what is left.
    if (typeof typed !== 'string' || document.i18n === undefined) return typed
    if (typed !== inWords(document, before)) reworded.set(before.$t, typed)
    return before
  }

  if (Array.isArray(before) && Array.isArray(typed)) {
    return typed.map((item, at) => putBack(document, partnerOf(before, typed, item, at), item, when, reworded))
  }

  if (isRecord(before) && isRecord(typed)) {
    const next = { ...typed }
    for (const [key, held] of Object.entries(before)) {
      if (!(key in typed) && !isReference(held)) continue
      const back = putBack(document, held, typed[key], when, reworded)
      if (back === undefined) delete next[key]
      else next[key] = back
    }
    return next
  }

  return typed
}

/**
 * What an item of an edited list was before.
 *
 * By place while the list has its length or has grown, since an editor adds at the end and changes
 * an item where it stands, its value included. Once it is shorter an item was removed and the
 * places after it have moved, so by what names an item: a choice's value, a column's field. By
 * place, each choice after the removed one would have taken its neighbour's translations.
 */
function partnerOf(before: readonly unknown[], typed: readonly unknown[], item: unknown, at: number): unknown {
  if (typed.length >= before.length) return before[at]
  const name = nameIn(item)
  return before.find((candidate) => nameIn(candidate) === name)
}

function nameIn(item: unknown): unknown {
  return isRecord(item) ? (item['value'] ?? item['field']) : undefined
}

function hasReference(value: unknown): boolean {
  if (isReference(value)) return true
  if (Array.isArray(value)) return value.some(hasReference)
  return isRecord(value) && Object.values(value).some(hasReference)
}

function isReference(value: unknown): value is { $t: string } {
  return isMessageRef(value as Parameters<typeof isMessageRef>[0])
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function held(node: unknown, property: string): unknown {
  return isRecord(node) ? node[property] : undefined
}
