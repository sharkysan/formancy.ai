import { paletteEntries } from '@formancy/builder-core'
import { createFormText, errorSentence } from '@formancy/core/words'
import { canonicalize, matchFields, resolveText, resolvedLocale } from '@formancy/spec'
import type { Change, FieldDef, FieldMatch, FormSchema, Text } from '@formancy/spec'
import { arrangementInWords } from './arrangement-words.js'

/** One thing that would be different, as somebody would say it who has never seen the document. */
export interface ChangeSaid {
  readonly said: string
  /** Whether it may matter to the responses there are, or to somebody who answers like them. */
  readonly matters: boolean
}

/**
 * What a publish would change, in words, for whoever is about to press the button.
 *
 * The comparison is `diffSchemas`, which the server's preview gives, and it speaks to programs and to people who know the format:
 * `model.fields.phone`, "maxLength now accepts less than it did". Here each kind of change is said by the name of its question, by what it
 * was and what it is now. A kind this does not know is said in the comparison's own sentence, and never left out.
 *
 * The comparison says nothing of questions that stand in another order or on another page, since no answer is worth less for it (0015).
 * To somebody who has just moved them it is what they did, so it is said here.
 *
 * What may matter to the responses comes first. The rest keeps the order it is given.
 */
export function changesInWords(changes: readonly Change[], before: FormSchema, after: FormSchema): ChangeSaid[] {
  const gone = new Set(changes.flatMap(({ kind, path }) => (kind === 'field.removed' ? [path.slice(FIELD.length)] : [])))
  const said = [
    ...changes.flatMap((change) => (saidWith(change, gone, before, after) ? [] : inWords(change, before, after))),
    ...arrangementInWords(before, after).map((sentence): ChangeSaid => ({ said: sentence, matters: false })),
  ]
  // The one thing worse than a sentence in the format's words is a heading with nothing under it.
  if (said.length === 0 && canonicalize(before) !== canonicalize(after))
    return [{ said: 'Something changed that there is no sentence for. The JSON view shows it.', matters: true }]
  return [...said.filter(({ matters }) => matters), ...said.filter(({ matters }) => !matters)]
}

const FIELD = 'model.fields.'

/** Whether a change is told by the one it comes with: a rule that goes with its question, a question that goes with its list or its group. */
function saidWith({ kind, path }: Change, gone: ReadonlySet<string>, before: FormSchema, after: FormSchema): boolean {
  if (kind === 'rule.removed') return gone.has(ruleAt(path, before, after)?.target ?? '')
  if (kind !== 'field.removed') return false
  const own = path.slice(FIELD.length)
  return [...gone].some((other) => own.startsWith(`${other}.`) || own.startsWith(`${other}[].`))
}

function inWords(change: Change, before: FormSchema, after: FormSchema): ChangeSaid[] {
  const matters = change.severity !== 'compatible'
  const one = (said: string | undefined): ChangeSaid[] => [{ said: said ?? `${change.path}: ${change.detail}`, matters }]
  if (change.path.startsWith(FIELD)) return aboutField(change, change.path.slice(FIELD.length), before, after) ?? one(undefined)
  if (change.kind.startsWith('rule.')) return one(aboutRule(change, before, after))
  switch (change.kind) {
    case 'document.relabelled':
      return one(`The form is called “${after.title}” now. It was “${before.title}”.`)
    case 'document.identityChanged':
      return one(`The form’s id is “${after.id}” now. It was “${before.id}”, and what knows the form by that no longer finds it.`)
    case 'specVersion.changed':
      return one(`The form is written in version ${after.specVersion} of the format. It was ${before.specVersion}.`)
    case 'text.changed':
      return aboutText(change.path, before, after).map((said) => ({ said, matters }))
    case 'layout.changed':
      return one(aboutLayout(change.path.slice('layouts.'.length), before, after))
    default:
      return one(undefined)
  }
}

function aboutField({ kind, severity }: Change, path: string, before: FormSchema, after: FormSchema): ChangeSaid[] | undefined {
  // One that has gone stands under the path it had, and every other under the path it has: another question may have come to the first.
  const wasAt = kind === 'field.removed' ? path : cameFrom(before, after).get(path)
  const now = kind === 'field.removed' ? undefined : fieldAt(after, path)
  const was = wasAt === undefined ? undefined : fieldAt(before, wasAt)
  const name = nameAt(after, path)
  const wasName = nameAt(before, wasAt ?? path)
  const one = (said: string): ChangeSaid[] => [{ said, matters: severity !== 'compatible' }]
  switch (kind) {
    case 'field.added':
      if (now !== undefined && !asks(now)) return one(`New in the form, and no question: ${name}.`)
      return one(`New question: ${name}${now?.required === true ? ', which has to be answered' : ''}.`)
    case 'field.removed':
      return one(was !== undefined && !asks(was) ? `${wasName} is gone.` : `${wasName} is no longer asked. The answers given so far are kept.`)
    case 'field.renamed':
      return one(`${name} is stored under “${now?.key ?? path}” now, and its answers go with it.`)
    case 'field.typeChanged':
      return one(`${name} is another kind of question now: ${kindOf(now)}. It was: ${kindOf(was)}.`)
    case 'field.requiredRelaxed':
      return one(`${name} may be left empty.`)
    case 'field.requiredTightened':
      return one(`${name} has to be answered.`)
    case 'field.relabelled': {
      const [old, fresh] = [words(was?.label, before) ?? path, words(now?.label, after) ?? path]
      // The same words from another place in the document are the same words.
      if (old === fresh) return []
      return one(now?.type === 'static' ? `The text ${quoted(old)} reads ${quoted(fresh)} now.` : `${quoted(old)} is asked as ${quoted(fresh)}.`)
    }
    case 'field.optionRemoved':
      return one(`${name} no longer offers ${listed(optionsOnlyIn(was, now, before))}.`)
    case 'field.optionAdded':
      return one(`${name} also offers ${listed(optionsOnlyIn(now, was, after))}.`)
    case 'field.optionRelabelled':
      return renamedOptions(was, now, before, after).map(([old, fresh]) => ({ said: `In ${name}, ${quoted(old)} reads ${quoted(fresh)} now.`, matters: false }))
    case 'field.optionPictureChanged':
      return one(`${name} has another picture for an option.`)
    case 'field.constraintTightened':
    case 'field.constraintRelaxed':
      return limits(was, now, kind === 'field.constraintTightened').map((said) => ({ said: `${name}: ${said}.`, matters: severity !== 'compatible' }))
    case 'field.changed':
      return settings(was, now, after).map(({ said, matters }) => ({ said: `${name} ${said}.`, matters }))
    default:
      return undefined
  }
}

/** Whether somebody is asked for something there: not a text or a code to be scanned off the page, and not what a form carries along unseen. */
const asks = ({ type }: FieldDef): boolean => type !== 'static' && type !== 'hidden'

/**
 * Where each question of a version stood in the one before, by its path now: the comparison's own word for which is which. By its key or
 * by what it says it was renamed from, a question inside a renamed group was not found, nor one that was renamed for a second time.
 */
function cameFrom(before: FormSchema, after: FormSchema): Map<string, string> {
  const walk = (matches: readonly FieldMatch[], was: string, now: string): Array<[string, string]> =>
    matches.flatMap(({ before: old, after: fresh, within }) => {
      if (old === undefined || fresh === undefined) return []
      const inside = (field: FieldDef, scope: string): string => `${scope}${field.key}${field.type === 'repeater' ? '[].' : '.'}`
      return [[now + fresh.key, was + old.key], ...walk(within, inside(old, was), inside(fresh, now))]
    })
  return new Map(walk(matchFields(before.model.fields, after.model.fields), '', ''))
}

/** A question's kind by the name the builder offers it under. */
const kindOf = (field: FieldDef | undefined): string => paletteEntries().find(({ type }) => type === field?.type)?.title ?? field?.type ?? 'none'

/** What each kind of rule decides about its question. */
const DECIDES: Readonly<Record<string, string>> = {
  visible: 'when it is asked',
  required: 'when it has to be answered',
  disabled: 'when it is locked',
  computed: 'how it is worked out',
  suggest: 'what is suggested for it',
  validate: 'which answers are accepted',
  check: 'what your system says of the answer',
  offered: 'when an option is on offer',
  skip: 'when it is passed over',
}

const ruleAt = (path: string, before: FormSchema, after: FormSchema) =>
  [...(after.logic?.rules ?? []), ...(before.logic?.rules ?? [])].find(
    // The whole path, as the comparison writes it. A group and the rule it has may read like the beginning of a question in it.
    ({ target, kind, option }) => path === `logic.rules.${target}.${kind}${option === undefined ? '' : `.${option}`}`,
  )

function aboutRule({ kind, path }: Change, before: FormSchema, after: FormSchema): string | undefined {
  const rule = ruleAt(path, before, after)
  const decides = rule === undefined ? undefined : DECIDES[rule.kind]
  if (rule === undefined || decides === undefined) return undefined
  const name = nameAt(fieldAt(after, rule.target) === undefined ? before : after, rule.target)
  switch (kind) {
    case 'rule.added':
      return `${name} has a new rule: ${decides}.`
    case 'rule.changed':
      return `${name} has a changed rule: ${decides}.`
    case 'rule.removed':
      return `${name} loses a rule: ${decides}.`
    default:
      return undefined
  }
}

/** What reads otherwise in the translations, by the words themselves: most forms made from a template keep all of theirs there. */
function aboutText(path: string, before: FormSchema, after: FormSchema): string[] {
  if (path === 'i18n.defaultLocale')
    return [`What is not translated is shown in ${language(after.i18n?.defaultLocale)} now, and was in ${language(before.i18n?.defaultLocale)}.`]
  const locale = path.slice('i18n.messages.'.length)
  const [was, now] = [before.i18n?.messages[locale], after.i18n?.messages[locale]]
  if (was === undefined) return [`The form can be read in ${language(locale)}.`]
  if (now === undefined) return [`The form can no longer be read in ${language(locale)}.`]
  // In the language it is written in the words are the form's, and in another they are that one's.
  const inIt = locale === (after.i18n?.defaultLocale ?? locale) ? '' : `In ${language(locale)}, `
  const others = Object.keys(now).flatMap((key) =>
    was[key] === undefined || was[key] === now[key] ? [] : [`${inIt}${quoted(was[key])} reads ${quoted(now[key]!)} now.`],
  )
  if (inIt === '') return others
  // What is new or gone in the form's own language is told by the question it belongs to. A translation that comes later is told by nothing.
  const [more, less] = [Object.keys(now).filter((key) => was[key] === undefined).length, Object.keys(was).filter((key) => now[key] === undefined).length]
  const texts = (count: number): string => (count === 1 ? 'One text' : `${String(count)} texts`)
  return [
    ...others,
    ...(more === 0 ? [] : [`${texts(more)} more in ${language(locale)}.`]),
    ...(less === 0 ? [] : [`${texts(less)} fewer in ${language(locale)}.`]),
  ]
}

function aboutLayout(name: string, before: FormSchema, after: FormSchema): string {
  const has = (document: FormSchema): boolean => document.layouts?.some((layout) => layout.name === name) === true
  if (!has(before)) return `The questions have an arrangement of their own now, “${name}”.`
  if (!has(after)) return `The arrangement “${name}” is gone.`
  return `The questions are arranged another way.`
}

const FORMATS: Readonly<Record<string, string>> = { email: 'an email address', url: 'a web address', uuid: 'an identifier (UUID)' }

/** A limit, said as it is now and as it was. `undefined` is none. */
const LIMITS: Readonly<Record<string, (now: string | undefined, was: string | undefined) => string>> = {
  min: bound('the smallest number'),
  max: bound('the largest number'),
  step: bound('the step between numbers'),
  minLength: bound('the fewest characters'),
  maxLength: bound('the most characters'),
  minItems: bound('the fewest entries'),
  maxItems: bound('the most entries'),
  earliest: bound('the earliest'),
  latest: bound('the latest'),
  maxPoints: bound('the most points'),
  maxFileSize: (now, was) => bound('the largest file')(megabytes(now), megabytes(was)),
  format: (now, was) => (now === undefined ? `it no longer has to be ${FORMATS[was ?? ''] ?? was ?? ''}` : `it has to be ${FORMATS[now] ?? now}`),
  pattern: (now) => (now === undefined ? 'its answer no longer has to follow a pattern' : 'its answer has to follow another pattern'),
  mask: (now) => (now === undefined ? 'its box no longer has places to fill in' : 'its box has other places to fill in'),
  accept: () => 'it takes other kinds of file',
  optionsSource: () => 'it takes its options from another list',
}

function bound(name: string): (now: string | undefined, was: string | undefined) => string {
  return (now, was) =>
    now === undefined ? `${name} is no longer limited, and was ${was ?? ''}` : `${name} is ${now} now${was === undefined ? '' : `, and was ${was}`}`
}

const megabytes = (bytes: string | undefined): string | undefined =>
  bytes === undefined ? undefined : `${String(Math.round(Number(bytes) / 100_000) / 10)} MB`

/** Each limit that is another, of those that have become tighter or of those that have not. */
function limits(was: FieldDef | undefined, now: FieldDef | undefined, tighter: boolean): string[] {
  const [left, right] = [was, now] as ReadonlyArray<Readonly<Record<string, unknown>> | undefined>
  const plain = (value: unknown): string | undefined =>
    typeof value === 'string' || typeof value === 'number' ? String(value) : value === undefined ? undefined : JSON.stringify(value)
  const said = Object.entries(LIMITS).flatMap(([property, say]) => {
    const [a, b] = [plain(left?.[property]), plain(right?.[property])]
    if (a === b) return []
    const loosened = FLOORS.has(property)
      ? (one: string, other: string) => below(other, one)
      : (one: string, other: string) => CEILINGS.has(property) && below(one, other)
    return [{ said: say(b, a), relaxed: b === undefined || (a !== undefined && loosened(a, b)) }]
  })
  // The comparison tells the two apart and names both. One limit that it orders otherwise than this is said twice rather than never.
  const own = said.filter(({ relaxed }) => relaxed !== tighter)
  return (own.length === 0 ? said : own).map((limit) => limit.said)
}
const FLOORS: ReadonlySet<string> = new Set(['min', 'minLength', 'minItems', 'earliest'])
const CEILINGS: ReadonlySet<string> = new Set(['max', 'maxLength', 'maxItems', 'maxFileSize', 'maxPoints', 'latest'])

/** Of two numbers, or of two days or times as the format writes them, which are in order as they stand. */
const below = (one: string, other: string): boolean => (Number.isNaN(Number(one)) || Number.isNaN(Number(other)) ? one < other : Number(one) < Number(other))

/** Compared under a kind of its own. */
const TOLD: ReadonlySet<string> = new Set(['key', 'type', 'required', 'renamedFrom', 'label', 'options', 'fields', ...Object.keys(LIMITS)])

/** What else is set of a question, property by property. Hardly any of it can matter to an answer that has been given. */
function settings(was: FieldDef | undefined, now: FieldDef | undefined, after: FormSchema): ChangeSaid[] {
  const [left, right] = [was ?? {}, now ?? {}] as ReadonlyArray<Readonly<Record<string, unknown>>>
  const differing = [...new Set([...Object.keys(left!), ...Object.keys(right!)])].filter(
    (property) => !TOLD.has(property) && JSON.stringify(left![property]) !== JSON.stringify(right![property]),
  )
  const text = (property: string): string | undefined => words(right![property] as Text | undefined, after)
  const harmless = (said: string): ChangeSaid => ({ said, matters: false })
  return differing.map((property): ChangeSaid => {
    switch (property) {
      case 'description':
        return harmless(text(property) === undefined ? 'has no help text any more' : `has another help text: ${quoted(text(property)!)}`)
      case 'placeholder':
        return harmless(text(property) === undefined ? 'has no example in its box any more' : `has another example in its box: ${quoted(text(property)!)}`)
      case 'default':
        return harmless(right![property] === undefined ? 'starts empty' : 'starts with another answer')
      case 'widget':
      case 'grouping':
      case 'decimals':
      case 'columns':
      case 'rowsShown':
        return harmless('looks different')
      case 'shuffle':
        return harmless(right![property] === true ? 'shows its options in another order to each person' : 'shows its options in one order to everybody')
      case 'addLabel':
      case 'removeLabel':
        return harmless('has other words on its buttons')
      case 'autocomplete':
        return harmless('is filled in by the browser another way')
      case 'clearOnHide':
        return { said: right![property] === false ? 'keeps its answer while it is hidden' : 'loses its answer when it is hidden', matters: true }
      default:
        return { said: `is set up another way (${property})`, matters: true }
    }
  })
}

/** The options one has and the other has not, by what they say. */
function optionsOnlyIn(has: FieldDef | undefined, hasNot: FieldDef | undefined, document: FormSchema): string[] {
  const others = new Set((hasNot?.options ?? []).map(({ value }) => value))
  return (has?.options ?? []).filter(({ value }) => !others.has(value)).map(({ value, label }) => words(label, document) ?? value)
}

/** What each option said and says that says something else now. */
function renamedOptions(was: FieldDef | undefined, now: FieldDef | undefined, before: FormSchema, after: FormSchema): Array<[string, string]> {
  return (now?.options ?? []).flatMap(({ value, label }): Array<[string, string]> => {
    const previous = was?.options?.find((option) => option.value === value)
    const [old, fresh] = [words(previous?.label, before) ?? value, words(label, after) ?? value]
    return previous === undefined || old === fresh ? [] : [[old, fresh]]
  })
}

/** Words out of a form, no longer than a line has room for. */
const quoted = (said: string): string => `“${said.length > 80 ? `${said.slice(0, 79).trimEnd()}…` : said}”`

const listed = (names: readonly string[]): string => new Intl.ListFormat('en').format(names.map(quoted))

const words = (text: Text | undefined, document: FormSchema): string | undefined =>
  text === undefined ? undefined : resolveText(document, text, resolvedLocale(document, document.i18n?.defaultLocale ?? 'en'))

/** A language by its name. A form may call one as it likes, `de_CH` or `house style`, and that is no name the browser knows, or it throws. */
function language(locale: string | undefined): string {
  if (locale === undefined) return 'no language'
  try {
    return new Intl.DisplayNames('en', { type: 'language' }).of(locale) ?? locale
  } catch {
    return `“${locale}”`
  }
}

/** The fields on the way to a data path, the last of them the one it names: `g.child` in a group, `items[].name` in a list. */
function wayTo(document: FormSchema, path: string): FieldDef[] {
  const find = (fields: readonly FieldDef[], keys: readonly string[]): FieldDef[] => {
    for (const field of fields) {
      if (field.type === 'page') {
        // A page is no part of a path, and a `skip` rule names the page itself.
        if (field.key === keys[0] && keys.length === 1) return [field]
        const inside = find(field.fields ?? [], keys)
        if (inside.length > 0) return inside
      } else if (field.key === keys[0]) {
        const inside = keys.length === 1 ? [] : find(field.fields ?? [], keys.slice(1))
        return keys.length === 1 || inside.length > 0 ? [field, ...inside] : []
      }
    }
    return []
  }
  return find(document.model.fields, path.replaceAll('[]', '').split('.'))
}

const fieldAt = (document: FormSchema, path: string): FieldDef | undefined => wayTo(document, path).at(-1)

/** A question by its label, and by the list or the group it is in: two of them may each have a “Name”. */
function nameAt(document: FormSchema, path: string): string {
  const way = wayTo(document, path)
  const own = quoted(words(way.at(-1)?.label, document) ?? path)
  const round = way.at(-2)
  return round === undefined ? own : `${own} in ${quoted(words(round.label, document) ?? round.key)}`
}

/** What stands in the way of an answer, by its question and in the words a person who fills the form in would read. */
export function refusalInWords(document: FormSchema, path: string, code: string): string {
  // What the author has written for a rule comes first, there as here.
  const own = (document.logic?.rules ?? []).flatMap(({ target, code: named = 'invalid', message }): Array<[string, string]> =>
    target === path && message !== undefined ? [[named, words(message, document) ?? '']] : [],
  )
  return `${nameAt(document, path)}: ${errorSentence(text, fieldAt(document, path), code, Object.fromEntries(own))}`
}

const text = createFormText({ locale: 'en' })
