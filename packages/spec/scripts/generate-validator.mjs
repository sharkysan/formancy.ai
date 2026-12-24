// Regenerates src/generated/document-validator.js from formancy.schema.json.
//
// The validator is compiled HERE, at authoring time, because compiling at
// runtime means ajv reaching for runtime code generation - which throws under
// the strict no-unsafe-eval CSP the product documents, in the browser-embedded
// builder, the one consumer that must call validateSchema.
//
// Run after any change to formancy.schema.json:
//   node scripts/generate-validator.mjs
// The csp.test.ts sync test fails if this is forgotten (schema-hash stamp).
import { readFileSync, writeFileSync } from 'node:fs'
import { Ajv2020 } from 'ajv/dist/2020.js'
import standaloneCode from 'ajv/dist/standalone/index.js'
// The package's own canonical hash, from the built dist: the stamp below must
// be byte-identical to what schemaHash() computes in the sync test.
import { schemaHash } from '../dist/index.mjs'

const schemaUrl = new URL('../formancy.schema.json', import.meta.url)
const outUrl = new URL('../src/generated/document-validator.js', import.meta.url)

const schema = JSON.parse(readFileSync(schemaUrl, 'utf8'))

/**
 * The format as it is compiled: the documents it accepts are the published schema's, found with less work.
 *
 * A layout node is one of five things, told apart by `kind`, and the schema says so with `oneOf`, which
 * documents each to a reader and to an editor. ajv tries every branch of one, and three of the branches
 * hold nodes themselves, so each level of an arrangement was checked three times over by the one
 * around it: 17 levels, 792 bytes, took 68 seconds. Written as `field` is, each branch behind an `if` on
 * its kind, one branch is checked. A document is refused by the one exactly when it is by the other as long as each
 * branch requires a `kind` no other branch takes, and that is looked at here.
 */
function kindByKind(node) {
  const { oneOf, title, description, ...rest } = node
  // Anything else beside the branches would hold for every node, and would be lost in what is written below.
  if (!Array.isArray(oneOf) || Object.keys(rest).length > 0) {
    throw new Error(`a layout node says more than its kinds now (${Object.keys(rest).join(', ') || 'no oneOf'}) - carry that over here first`)
  }
  const kinds = oneOf.map((branch) => {
    const { const: only, enum: several = [only] } = branch.properties?.kind ?? {}
    if (!branch.required?.includes('kind') || several.includes(undefined)) {
      throw new Error('a layout node is no longer told by its kind alone - compile it as the schema writes it, or find what tells it')
    }
    return several
  })
  if (new Set(kinds.flat()).size !== kinds.flat().length) throw new Error('two layout nodes share a kind')
  return {
    title,
    description,
    type: 'object',
    required: ['kind'],
    properties: { kind: { enum: kinds.flat() } },
    allOf: oneOf.map((branch, at) => ({ if: { type: 'object', required: ['kind'], properties: { kind: { enum: kinds[at] } } }, then: branch })),
  }
}

/**
 * Says beside the `$ref` of a list whose items may not repeat what type they are, where the definition
 * says it. ajv looks no further than beside it, and compares every pair of items it cannot tell to be
 * text: 24,000 paths took six seconds.
 */
function sayWhatRepeats(part) {
  if (part === null || typeof part !== 'object') return
  if (part.uniqueItems === true && part.items?.$ref !== undefined && part.items.type === undefined) {
    const { type } = schema.$defs[part.items.$ref.replace('#/$defs/', '')]
    if (type !== undefined) part.items = { type, ...part.items }
  }
  Object.values(part).forEach(sayWhatRepeats)
}

const compiled = structuredClone(schema)
compiled.$defs.layoutNode = kindByKind(compiled.$defs.layoutNode)
sayWhatRepeats(compiled)

const ajv = new Ajv2020({ allErrors: true, strict: true, code: { source: true, esm: true } })
const validate = ajv.compile(compiled)

let code = standaloneCode(ajv, validate)

// ajv's esm mode fixes the EXPORT style but still emits require() for its
// runtime helpers (e.g. ucs2length). A require inside an ESM module makes
// bundlers inject a node:module createRequire shim - dead code in a browser,
// and exactly what this file exists to avoid. Hoist them into real imports,
// through an interop helper because the helpers are CJS with __esModule:
// under a bundler the default import is already the function, under plain
// node it is the exports object.
const imports = new Map()
code = code.replace(/require\("([^"]+)"\)\.default/g, (_match, specifier) => {
  let name = imports.get(specifier)
  if (!name) {
    name = `__runtime${imports.size}`
    imports.set(specifier, name)
  }
  return `_interopDefault(${name})`
})
if (/require\(/.test(code)) {
  throw new Error('generated validator still contains require() - hoisting missed a pattern')
}

// ajv joins the errors of a part it calls out to with `vErrors.concat(part.errors)`, which copies
// everything found so far for every field that is wrong: 256 KB of `{}` for fields, which a server
// accepts as a request, took 24 seconds to refuse. Appended in place instead. The list is the
// running function's own from its first error on, and the part has already let go of its: each
// call starts a new one.
const joined = /\bvErrors\.concat\(([\w.]+)\)/g
if (!joined.test(code)) {
  throw new Error('generated validator joins its errors some other way now - look at how before changing this')
}
code = code.replace(joined, '_append(vErrors,$1)')
if (/\.concat\(/.test(code)) {
  throw new Error('generated validator still copies its errors - the pattern above missed one')
}

// It remembers the texts of a list that may not repeat in an object, where `__proto__` cannot be written:
// one named twice was not seen, once such a list says it holds text (see sayWhatRepeats).
const remembered = /\b(indices\d+)\s*=\s*\{\}/g
if (!remembered.test(code)) {
  throw new Error('generated validator remembers the items of a list some other way now - check that __proto__ named twice is refused')
}
code = code.replace(remembered, '$1=Object.create(null)')

const importLines = [...imports]
  // require() tolerates extensionless CJS paths; ESM import does not, and ajv
  // has no exports map to translate. Make the extension explicit.
  .map(([specifier, name]) => [specifier.endsWith('.js') ? specifier : `${specifier}.js`, name])
  .map(([specifier, name]) => `import ${name} from ${JSON.stringify(specifier)};`)
  .join('')
const interop = 'const _interopDefault = (m) => (m && m.__esModule && m.default !== undefined ? m.default : m);'
const append = 'const _append = (all, more) => { for (const error of more) all.push(error); return all; };'
code = code.replace('"use strict";', `"use strict";${importLines}${interop}${append}`)

const header = `// GENERATED by scripts/generate-validator.mjs from formancy.schema.json.
// Do not edit; regenerate instead. Precompiled so validateSchema never invokes
// ajv's runtime compiler in the browser - see csp.test.ts for what that buys.
// schema-hash: ${schemaHash(schema)}
/* eslint-disable */
`

writeFileSync(outUrl, header + code)
console.log('wrote', outUrl.pathname)
