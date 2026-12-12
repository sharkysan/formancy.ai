// Generates src/content/docs/reference/spec.md from the spec package's JSON
// Schema. The schema is the single source of truth: every property in
// packages/spec/formancy.schema.json carries an author-facing title and
// description, and this script only arranges them into a page. Run via the
// predev/prebuild scripts in package.json, or directly:
//
//   node scripts/generate-spec-reference.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCHEMA_URL = new URL('../../../packages/spec/formancy.schema.json', import.meta.url)
const OUTPUT_URL = new URL('../src/content/docs/reference/spec.md', import.meta.url)

const schema = JSON.parse(readFileSync(SCHEMA_URL, 'utf8'))
const defs = schema.$defs ?? {}

/** Resolve a local `$ref` into its definition, or return the node unchanged. */
function deref(node) {
  if (node !== null && typeof node === 'object' && typeof node.$ref === 'string') {
    const name = node.$ref.replace('#/$defs/', '')
    const resolved = defs[name]
    if (resolved === undefined) throw new Error(`Unresolvable $ref: ${node.$ref}`)
    return { node: resolved, refName: name }
  }
  return { node, refName: undefined }
}

/** A short human label for what a property holds. */
function typeLabel(rawNode) {
  const { node, refName } = deref(rawNode)
  if (node.const !== undefined) return `the constant \`${JSON.stringify(node.const)}\``
  if (refName !== undefined) return `${node.title ?? refName} (see below)`
  if (Array.isArray(node.oneOf) && node.oneOf.every((branch) => branch.const !== undefined)) {
    return `one of ${node.oneOf.map((branch) => `\`${JSON.stringify(branch.const)}\``).join(', ')}`
  }
  if (Array.isArray(node.enum)) {
    return `one of ${node.enum.map((value) => '`' + JSON.stringify(value) + '`').join(', ')}`
  }
  if (node.type === 'array') {
    const items = node.items === undefined ? undefined : deref(node.items).node
    return items?.title !== undefined ? `array of ${items.title}` : 'array'
  }
  return node.type ?? 'value'
}

/** The constraint facts a property carries, as short fragments. */
function constraints(rawNode) {
  const { node } = deref(rawNode)
  const facts = []
  if (node.default !== undefined) facts.push(`default \`${JSON.stringify(node.default)}\``)
  if (node.minLength !== undefined) facts.push(`min length ${node.minLength}`)
  if (node.maxLength !== undefined) facts.push(`max length ${node.maxLength}`)
  if (node.minimum !== undefined) facts.push(`minimum ${node.minimum}`)
  if (node.maximum !== undefined) facts.push(`maximum ${node.maximum}`)
  const items = (count) => `${count} item${count === 1 ? '' : 's'}`
  // The ceiling and the no-repeats rule refuse a document as surely as the floor does, and a
  // reference that shows only the floor says nine `optionsReads` entries are fine.
  if (node.minItems !== undefined && node.minItems === node.maxItems) facts.push(`exactly ${items(node.minItems)}`)
  else {
    if (node.minItems !== undefined) facts.push(`at least ${items(node.minItems)}`)
    if (node.maxItems !== undefined) facts.push(`at most ${items(node.maxItems)}`)
  }
  if (node.uniqueItems === true) facts.push('no item twice')
  if (node.pattern !== undefined) facts.push(`pattern \`${node.pattern}\``)
  return facts
}

/** One property as a definition-style block. */
function renderProperty(name, rawNode, requiredNames) {
  const { node } = deref(rawNode)
  // A property may carry its own title and description NEXT TO a $ref
  // (`renamedFrom` describes the rename, not the key format); its own words win.
  const title = rawNode.title ?? node.title
  const description = rawNode.description ?? node.description
  const lines = []
  const required = requiredNames.includes(name) ? 'required' : 'optional'
  const facts = [required, typeLabel(rawNode), ...constraints(rawNode)]
  lines.push(`#### \`${name}\``)
  lines.push('')
  lines.push(facts.join(' · '))
  lines.push('')
  if (title !== undefined && title !== name) lines.push(`**${title}.** ${description ?? ''}`.trim())
  else if (description !== undefined) lines.push(description)
  const examples = rawNode.examples ?? node.examples
  if (Array.isArray(examples) && examples.length > 0) {
    lines.push('')
    lines.push(`Examples: ${examples.map((example) => `\`${JSON.stringify(example)}\``).join(', ')}`)
  }

  // An array of objects documented only by the array's own description tells a
  // reader that `columns` exists and nothing about what a column contains — which
  // is where the guidance actually is: that a width is a ratio rather than a CSS
  // length, that zero is refused, that a heading does not rename the question.
  const items = deref(node.items ?? {}).node
  if (items.properties !== undefined) {
    const itemRequired = items.required ?? []
    lines.push('')
    lines.push('Each item:')
    lines.push('')
    for (const [itemName, itemChild] of Object.entries(items.properties)) {
      const { node: resolved } = deref(itemChild)
      const itemTitle = itemChild.title ?? resolved.title ?? itemName
      const itemDescription = itemChild.description ?? resolved.description ?? ''
      const need = itemRequired.includes(itemName) ? 'required' : 'optional'
      lines.push(`- \`${itemName}\` — ${need} · **${itemTitle}.** ${itemDescription}`.trimEnd())
    }
  }

  lines.push('')
  return lines.join('\n')
}

function renderProperties(node, heading = '####') {
  const requiredNames = node.required ?? []
  return Object.entries(node.properties ?? {})
    .map(([name, child]) => renderProperty(name, child, requiredNames).replaceAll('#### ', `${heading} `))
    .join('\n')
}

/** A oneOf of constants (field types, rule kinds, formats) as a value list. */
function renderConstants(oneOf) {
  return oneOf.map((branch) => `- \`"${branch.const}"\` — **${branch.title}.** ${branch.description ?? ''}`.trim()).join('\n')
}

const out = []

// Read from the schema rather than typed here. The page called itself "Spec
// reference (v1)" and said it documented the schema for spec version 1 long after
// the schema had grown version 2 constructs — selectboxes, file, richtext, widget —
// so its title contradicted the body of its own page.
const specVersions = schema.properties.specVersion.enum ?? []
const newestSpec = specVersions[specVersions.length - 1]

out.push(`---
title: Spec reference (v${newestSpec})
description: Every property of a formancy form document, generated from the JSON Schema in packages/spec.
---

:::note[This page is generated]
Generated from \`packages/spec/formancy.schema.json\` by \`apps/docs/scripts/generate-spec-reference.mjs\`. The schema is
the source of truth — edit it, not this page.
:::

:::note
This page describes spec version ${newestSpec}. Earlier versions are **frozen**: a
document that validates against one keeps validating. A newer version only adds, and
a reader of an older one refuses a document it cannot fully understand rather than
dropping an answer from it. See [Versioning](/docs/concepts/versioning/) for how that
relates to package versions.
:::
`)

// ------------------------------------------------------------- the document
out.push(`## The form document\n`)
out.push(`${schema.description}\n`)
out.push(renderProperties(schema, '###'))

// ---------------------------------------------------------------- the field
const field = defs.field
out.push(`## Fields\n`)
out.push(`${field.description}\n`)
out.push(`### Properties every field has\n`)
out.push(renderProperties(field))

// Field types, from the fieldType oneOf branches.
const fieldType = defs.fieldType
out.push(`### Field types\n`)
out.push(`${fieldType.description}\n`)
out.push(renderConstants(fieldType.oneOf))
out.push('')

// Per-type conditional properties, from the field's allOf if/then blocks.
out.push(`### Per-type properties\n`)
out.push(`Some properties only exist on some types. The schema states these as conditional blocks; they are listed here per type.\n`)
for (const block of field.allOf ?? []) {
  const condition = block.if?.properties?.type
  const types = condition?.enum ?? (condition?.const !== undefined ? [condition.const] : [])
  let label = types.map((type) => `\`${type}\``).join(', ')

  // A block may be gated on the WIDGET rather than the type: `columns` exists only
  // on a repeater arranged as a grid. Reading only `type` gave those blocks an empty
  // heading -- a `####` with nothing after it, published, which is how this was
  // found. There is no sensible fallback to a type name here, because the whole
  // point of such a block is that the type alone does not decide it.
  if (label === '') {
    const widget = block.if?.properties?.widget
    const widgets = widget?.enum ?? (widget?.const !== undefined ? [widget.const] : [])
    if (widgets.length > 0) {
      label = `With \`widget: ${widgets.map((name) => `"${name}"`).join(' | ')}\``
    }
  }

  // Still nothing to call it: a gate on something this page has no vocabulary for.
  // Skipping silently would hide a property from the reference, so say so loudly
  // rather than publishing a heading nobody can interpret.
  if (label === '' && block.then?.properties !== undefined) {
    throw new Error(
      `A conditional block in formancy.schema.json is gated on something other than ` +
        `type or widget, so this page cannot label it: ${JSON.stringify(block.if)}. ` +
        `Teach generate-spec-reference.mjs about it.`,
    )
  }

  const { node: thenNode, refName } = deref(block.then ?? {})
  if (refName === 'containerField') {
    // The container/leaf split: containers get `fields`, everything else is a leaf.
    const leaf = deref(block.else ?? {}).node
    out.push(`#### Containers: ${label}\n`)
    out.push(`${thenNode.description}\n`)
    out.push(renderProperties(thenNode, '#####'))
    if (leaf?.description !== undefined) {
      out.push(`Every other type is an answer field: ${leaf.description.charAt(0).toLowerCase()}${leaf.description.slice(1)}\n`)
    }
    continue
  }

  if (thenNode.properties === undefined) continue
  out.push(`#### ${label}\n`)
  out.push(renderProperties(thenNode, '#####'))

  // A conditional property may itself be a closed list (text/textarea `format`).
  for (const [name, child] of Object.entries(thenNode.properties)) {
    const resolved = deref(child).node
    if (Array.isArray(resolved.oneOf) && resolved.oneOf.every((branch) => branch.const !== undefined)) {
      out.push(`Values of \`${name}\`:\n`)
      out.push(renderConstants(resolved.oneOf))
      out.push('')
    }
  }
}

// ----------------------------------------------------------------- the logic
const logicRule = defs.logicRule
out.push(`## Logic rules\n`)
out.push(`${defs.logic.properties.rules.description}\n`)
out.push(`### Properties of a rule\n`)
out.push(`${logicRule.description}\n`)
out.push(renderProperties(logicRule))
out.push(`### Rule kinds\n`)
out.push(renderConstants(deref(logicRule.properties.kind).node.oneOf))
out.push('')

/**
 * One branch of a rule's conditional block, in words.
 *
 * A branch says three kinds of thing and only one of them is a property: what it
 * requires, what it forbids (`"cel": false` is a boolean schema meaning "not
 * here"), and what it overrides. The third is the one this page existed without:
 * a `check` falls back to `runsOn: "server"` while the shared property declares
 * `"both"`, and a JSON Schema `default` is one value where there are two.
 */
function renderRuleBranch(node) {
  const lines = []
  const required = node.required ?? []
  if (required.length > 0) {
    lines.push(`Requires ${required.map((name) => `\`${name}\``).join(', ')}.`)
  }
  const entries = Object.entries(node.properties ?? {})
  const forbidden = entries.filter(([, child]) => child === false).map(([name]) => `\`${name}\``)
  if (forbidden.length > 0) {
    lines.push(`${forbidden.join(', ')} ${forbidden.length === 1 ? 'is' : 'are'} not allowed here.`)
  }
  const overrides = entries.filter(([, child]) => child !== true && child !== false)
  if (overrides.length > 0) {
    lines.push('')
    lines.push(renderProperties({ properties: Object.fromEntries(overrides), required }, '#####'))
  }
  lines.push('')
  return lines.join('\n')
}

// Per-kind properties, from the rule's allOf if/then block.
//
// This page did not read `logicRule.allOf` at all, so everything the schema says
// per kind was published nowhere: which kinds carry `cel` and which carry
// `check`, and the `runsOn` a check falls back to. Found by writing a demo whose
// check never ran, then looking for where the reference said so. It did not.
const ruleBlocks = logicRule.allOf ?? []
if (ruleBlocks.length > 0) {
  out.push(`### Per-kind properties\n`)
  out.push(`Some of a rule's properties depend on its kind. The schema states these as a ` + `conditional block; they are listed here per kind.\n`)
}
for (const block of ruleBlocks) {
  const condition = block.if?.properties?.kind
  const kinds = condition?.enum ?? (condition?.const !== undefined ? [condition.const] : [])

  // Gated on something this page has no vocabulary for. Skipping silently would
  // hide a rule's own requirements from the reference -- which is what happened
  // while this block was not read at all -- so say so rather than publish a
  // heading nobody can interpret.
  if (kinds.length === 0) {
    throw new Error(
      `A conditional block on logicRule in formancy.schema.json is gated on ` +
        `something other than kind, so this page cannot label it: ` +
        `${JSON.stringify(block.if)}. Teach generate-spec-reference.mjs about it.`,
    )
  }

  out.push(`#### ${kinds.map((kind) => `\`${kind}\``).join(', ')}\n`)
  out.push(renderRuleBranch(block.then ?? {}))
  if (block.else !== undefined) {
    out.push(`#### Every other kind\n`)
    out.push(renderRuleBranch(block.else))
  }
}

// ----------------------------------------------------- the named definitions
const rendered = new Set(['field', 'fieldType', 'logic', 'logicRule', 'leafField', 'containerField'])
out.push(`## Named definitions\n`)
out.push(`The remaining definitions the properties above refer to.\n`)
for (const [name, def] of Object.entries(defs)) {
  if (rendered.has(name)) continue
  out.push(`### ${def.title ?? name}\n`)
  const facts = constraints(def)
  if (facts.length > 0) out.push(`${facts.join(' · ')}\n`)
  if (def.description !== undefined) out.push(`${def.description}\n`)
  if (def.properties !== undefined) out.push(renderProperties(def, '####'))
  // A definition that is a choice between object SHAPES (a layout node is
  // either a placement or a container) needs each shape spelled out; a choice
  // between constants is handled by renderConstants elsewhere.
  if (Array.isArray(def.oneOf) && def.oneOf.some((branch) => branch.properties !== undefined)) {
    for (const branch of def.oneOf) {
      if (branch.properties === undefined) continue
      out.push(`#### ${branch.title ?? 'Variant'}
`)
      if (branch.description !== undefined)
        out.push(`${branch.description}
`)
      out.push(renderProperties(branch, '#####'))
    }
  }
  if (Array.isArray(def.examples) && def.examples.length > 0) {
    out.push(`Examples: ${def.examples.map((example) => `\`${JSON.stringify(example)}\``).join(', ')}\n`)
  }
}

const markdown = out.join('\n').replaceAll(/\n{3,}/g, '\n\n')
mkdirSync(dirname(fileURLToPath(OUTPUT_URL)), { recursive: true })
writeFileSync(OUTPUT_URL, markdown)
console.log(`spec reference: wrote ${fileURLToPath(OUTPUT_URL)} from ${fileURLToPath(SCHEMA_URL)}`)
