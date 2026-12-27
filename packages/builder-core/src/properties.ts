import schema from '@formancy/spec/schema.json' with { type: 'json' }
import { showsOptionImages } from '@formancy/spec'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { createBuilderText } from './messages.js'
import type { BuilderText } from './messages.js'
import { locate } from './navigate.js'
import type { Refusal } from './session.js'

/**
 * What the property panel offers for a field, read out of the spec's own JSON
 * Schema.
 *
 * Generated rather than written down, because a hand-written panel per field
 * type rots within two releases: somebody adds a property to the spec, nobody
 * remembers the panel, and the builder quietly cannot set it. The schema
 * already says which properties belong to which type — that is what its
 * `allOf` / `if` / `then` branches are — so reading them is both less code and
 * the only version that cannot drift.
 *
 * `setProperty` is the other half: how one edited property reaches the field. The precision of a
 * time or a date and time is the exception, which `reprecision.ts` carries along with its bounds,
 * its default and its rules.
 */

export type PropertyKind = 'string' | 'number' | 'boolean' | 'enum' | 'options' | 'columns' | 'strings'

export interface EditableProperty {
  name: string
  /** The schema's own title, so the builder and the reference agree. */
  title: string
  description: string
  kind: PropertyKind
  /** For `enum`: the values the schema allows. */
  choices?: string[]
  default?: unknown
  minimum?: number
  maximum?: number
  /**
   * Whether a bare NUMBER is also a legal value here, alongside text.
   *
   * `span` is the case: `anyOf: [{ type: "integer" }, { const: "all" }]`. It is not a
   * number property — a number box could not express `all`, which is the value an
   * author almost always wants — and it is not an enum either. So it is a text box
   * that has to hand over `2` rather than `"2"`, and the schema is what says so.
   *
   * Measured before this existed: `setLayoutNodeProperty(..., 'span', '2')` is refused
   * and `..., 2` is accepted, so typing a numeric span did nothing at all and nothing
   * said why. Pinned in `packages/builder-core/src/layout.test.ts`.
   */
  numericAlternative?: boolean
  /**
   * For `options`: whether each option may carry a picture. Decided here, from the
   * field's type and widget, by the rule the validator applies — so a builder offers a
   * picture exactly where the document may have one, and never on a dropdown or a tag
   * picker, which would draw nothing (0126).
   */
  pictures?: boolean
  /**
   * For `options`: whether a choice may be one that is chosen alone — "None of these". Only on
   * a list of ticks, where the document may carry the flag (0199).
   */
  exclusive?: boolean
  /**
   * For `options`: whether a choice may keep its place when the options are shuffled — where
   * they can be: a radio group, a list of ticks and a ranking (0200).
   */
  keepPlace?: boolean
  /**
   * For `options`: which list it is — a field's choices, or a matrix's rows, which have the
   * same shape and need their own words: an editor headed "Choices" over the rows, adding
   * "New choice", would name the wrong thing (0139).
   */
  list?: 'options' | 'rows'
}

/**
 * Properties the panel deliberately does not offer.
 *
 * `key` is a rename: it carries `renamedFrom` semantics and has its own
 * command, and typing over it in a text box is how answers get orphaned.
 * `fields` is structure, which the tree edits. `type` would be a different
 * field. `renamedFrom` is written by the session, never by a person.
 */
const NOT_OURS = new Set(['key', 'type', 'fields', 'renamedFrom'])

/** The types whose options may be shuffled, which the schema's `shuffle` branch names (0200). */
const SHUFFLED_TYPES = new Set(['radio', 'selectboxes', 'ranking'])

interface JsonSchemaNode {
  title?: string
  description?: string
  type?: string
  default?: unknown
  minimum?: number
  maximum?: number
  enum?: unknown[]
  oneOf?: JsonSchemaNode[]
  const?: unknown
  $ref?: string
  items?: JsonSchemaNode
  properties?: Record<string, JsonSchemaNode>
  if?: { properties?: Record<string, JsonSchemaNode> }
  then?: JsonSchemaNode
  else?: JsonSchemaNode
  allOf?: JsonSchemaNode[]
  anyOf?: JsonSchemaNode[]
}

const root = schema as unknown as JsonSchemaNode & { $defs: Record<string, JsonSchemaNode> }

function deref(node: JsonSchemaNode | undefined): JsonSchemaNode | undefined {
  if (node?.$ref === undefined) return node
  return root.$defs[node.$ref.replace('#/$defs/', '')]
}

/** Whether an `if` branch's type condition matches this field type. */
function matches(condition: JsonSchemaNode | undefined, type: string): boolean {
  if (condition === undefined) return false
  if (condition.const !== undefined) return condition.const === type
  if (Array.isArray(condition.enum)) return condition.enum.includes(type)
  return false
}

/** The allowed values of a closed list, however the schema spells it. */
function choicesOf(node: JsonSchemaNode): string[] | undefined {
  if (Array.isArray(node.enum)) return node.enum.map(String)
  if (Array.isArray(node.oneOf) && node.oneOf.every((branch) => branch.const !== undefined)) {
    return node.oneOf.map((branch) => String(branch.const))
  }
  return undefined
}

/** Which value/label list a property is, read from what its items are. */
function listOf(node: JsonSchemaNode, name: string): 'options' | 'rows' | undefined {
  const items = (node.items as { $ref?: string } | undefined)?.$ref
  if (items === '#/$defs/matrixRow') return 'rows'
  if (name === 'options' || items === '#/$defs/fieldOption') return 'options'
  return undefined
}

function kindOf(node: JsonSchemaNode, name: string): PropertyKind {
  // Options are a list of value/label pairs and need their own editor; the
  // generic renderer would produce a textarea full of JSON. So are a matrix's rows,
  // which arrived as a text box while this asked for the name `options` (0139).
  if (listOf(node, name) !== undefined) return 'options'
  // A datagrid's columns are the same shape of problem: an array of objects, one of
  // which names a sibling field. Found missing by the guard in properties.test.ts
  // rather than by anybody using the builder.
  if (name === 'columns' && node.type === 'array') return 'columns'
  if (choicesOf(node) !== undefined) return 'enum'
  if (node.type === 'boolean') return 'boolean'
  if (node.type === 'number' || node.type === 'integer') return 'number'
  // A plain list of strings — a file field's `accept`, and the data paths of a sourced field's
  // `optionsReads`, whose items are a named definition and so read through it. Read from the
  // schema rather than from the property's name, so the next one the spec grows gets an editor
  // without anybody remembering to add it here.
  if (node.type === 'array' && deref(node.items)?.type === 'string') return 'strings'
  return 'string'
}

function describe(name: string, raw: JsonSchemaNode): EditableProperty {
  // A property may carry its own title next to a $ref — `label` does, pointing
  // at the shared Text definition — and its own words win.
  const resolved = deref(raw) ?? raw
  const choices = choicesOf(resolved)
  const list = listOf(resolved, name)

  return {
    name,
    title: raw.title ?? resolved.title ?? name,
    description: raw.description ?? resolved.description ?? '',
    kind: kindOf(resolved, name),
    ...(list === undefined ? {} : { list }),
    ...(choices === undefined ? {} : { choices }),
    ...(raw.default === undefined ? {} : { default: raw.default }),
    ...(resolved.minimum === undefined ? {} : { minimum: resolved.minimum }),
    ...(resolved.maximum === undefined ? {} : { maximum: resolved.maximum }),
    ...(allowsANumber(resolved) ? { numericAlternative: true } : {}),
  }
}

/**
 * Whether one of a property's alternative branches is a plain number.
 *
 * Read from the schema rather than from the property's name, so the next property the
 * format writes as "a number or a word" is handled without anybody remembering.
 */
function allowsANumber(node: JsonSchemaNode): boolean {
  if (node.type === 'number' || node.type === 'integer') return false
  const branches = [...(node.anyOf ?? []), ...(node.oneOf ?? [])]
  return branches.some((branch) => branch.type === 'number' || branch.type === 'integer')
}

/**
 * Every property the panel should offer for a field, in the order the schema
 * declares them: the ones all fields share, then the ones this type adds, then the
 * ones its WIDGET adds.
 *
 * The widget is the second half and it was missing. Some branches are conditioned on
 * `type` and some on `widget` — `columns` is `if: { widget: { const: "datagrid" } }`
 * — so a walk that matched only the type silently skipped them, and the builder could
 * not configure a datagrid's columns at all. Found by the coverage guard in
 * properties.test.ts rather than by anybody using it.
 */
export function editablePropertiesFor(type: string, widget?: string, text: BuilderText = createBuilderText()): EditableProperty[] {
  const field = root.$defs['field']
  if (field === undefined) return []

  const collected = new Map<string, EditableProperty>()

  const take = (properties: Record<string, JsonSchemaNode> | undefined): void => {
    for (const [name, node] of Object.entries(properties ?? {})) {
      if (NOT_OURS.has(name) || collected.has(name)) continue
      collected.set(name, describe(name, node))
    }
  }

  take(field.properties)

  for (const branch of field.allOf ?? []) {
    const condition = branch.if?.properties
    // A branch conditions on the type or on the widget, and the schema uses both.
    const applies = condition?.['widget'] === undefined ? matches(condition?.['type'], type) : widget !== undefined && matches(condition['widget'], widget)
    const taken = applies ? branch.then : branch.else
    take(deref(taken)?.properties)
  }

  const pictures = showsOptionImages({ type, widget } as Pick<FieldDef, 'type' | 'widget'>)
  return [...collected.values()].map((property) =>
    inLanguage(
      // A row never carries a picture; a choice may, where the field draws one.
      property.kind === 'options'
        ? {
            ...property,
            pictures: property.list === 'options' && pictures,
            exclusive: property.list === 'options' && type === 'selectboxes',
            keepPlace: property.list === 'options' && SHUFFLED_TYPES.has(type),
          }
        : property,
      text,
    ),
  )
}

/**
 * What the panel offers for one field: what its type has, without `required` on a group or a page. Neither is a question, so it asks for nothing (0323). Where one has it
 * all the same, it is offered, since it could not be taken away otherwise.
 */
export function propertiesOffered(def: Pick<FieldDef, 'type' | 'widget' | 'required'>, text?: BuilderText): EditableProperty[] {
  const asksNothing = (def.type === 'group' || def.type === 'page') && def.required !== true
  return editablePropertiesFor(def.type, def.widget, text).filter(({ name }) => name !== 'required' || !asksNothing)
}

/**
 * Properties a LAYOUT node deliberately does not offer.
 *
 * `kind` is what the node IS — changing it in a text box would turn a table into a
 * section without moving its children, which the arrangement's own commands do
 * properly. `children` is structure, which the arrangement tree edits. `path` names
 * the answer a field node places, and a node pointed at a different answer is a
 * different placement, with the one-place-per-field rule to enforce; the tree moves
 * and adds placements, and that is where a path is chosen.
 */
const NOT_OURS_IN_A_LAYOUT = new Set(['kind', 'children', 'path'])

/** The branches of the layout node union, each with the kinds it covers. */
function layoutBranches(): Array<{ kinds: string[]; properties: Record<string, JsonSchemaNode> }> {
  const union = root.$defs['layoutNode']
  const branches = union?.oneOf ?? union?.anyOf ?? []
  return branches.map((branch) => {
    const resolved = deref(branch) ?? branch
    const properties = resolved.properties ?? {}
    const kind = properties['kind']
    const kinds = typeof kind?.const === 'string' ? [kind.const] : (kind?.enum ?? []).filter((name): name is string => typeof name === 'string')
    return { kinds, properties }
  })
}

/**
 * Every property the panel should offer for a layout node of this kind.
 *
 * Generated from the same JSON Schema the field panel reads, for the same reason: a
 * hand-written panel per node kind rots the moment somebody adds a property to the
 * format. `span` arrived that way and had no editor at all
 * ([0074](../../../docs/decisions/0074-a-table-child-may-span.md)) — a property the
 * format validated, the renderers honoured, and the builder could not set.
 */
export function editableLayoutPropertiesFor(kind: string, text: BuilderText = createBuilderText()): EditableProperty[] {
  const collected = new Map<string, EditableProperty>()

  for (const branch of layoutBranches()) {
    if (!branch.kinds.includes(kind)) continue
    for (const [name, node] of Object.entries(branch.properties)) {
      if (NOT_OURS_IN_A_LAYOUT.has(name) || collected.has(name)) continue
      collected.set(name, describe(name, node))
    }
  }

  return [...collected.values()].map((property) => inLanguage(property, text))
}

/** Every layout kind the format has, derived rather than listed. */
export function layoutKinds(): string[] {
  return [...new Set(layoutBranches().flatMap((branch) => branch.kinds))]
}

/**
 * A property's title and description in the builder's language. The English is
 * the schema's, and stays the key: the reference documentation reads the same
 * words from the same place (0121).
 */
function inLanguage(property: EditableProperty, text: BuilderText): EditableProperty {
  return {
    ...property,
    title: text.schema(property.title),
    description: property.description === '' ? '' : text.schema(property.description),
  }
}

/** Set one property of the field at `keyPath` on a working copy, or remove it when `value` is undefined. */
export function setProperty(draft: FormSchema, keyPath: readonly string[], property: string, value: unknown, text: BuilderText): Refusal | undefined {
  const found = locate(draft, keyPath)
  if (found === undefined) return { ok: false, path: '/model/fields', message: text('refuse.noField', { path: keyPath.join('.') }) }
  const field = found.siblings[found.index]! as unknown as Record<string, unknown>
  // A JSON round trip, as the session copies a document: it is JSON by definition.
  if (value === undefined) delete field[property]
  else field[property] = JSON.parse(JSON.stringify(value)) as unknown
  return undefined
}
