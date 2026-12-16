import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { modelDataPaths } from '@formancy/spec'
import { compile } from '@formancy/expressions'
import type { DeclaredType, ExpressionKind, Program, VariableDeclarations } from '@formancy/expressions'
import { computedOrder } from './computed-order.js'
import { formatPath, parsePath } from './path.js'
import type { Path } from './path.js'
import { refusedRule } from './rule-refusal.js'
import type { FieldNode } from './rows.js'
import { bagType, topLevelDataFields } from './top-level-fields.js'

/**
 * A document with its rules compiled, which any number of engines can be built from
 * ([0260](../../../docs/decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).
 *
 * For a host that builds many engines over one document — a server validating a batch of
 * submissions, a list of records each calculated, a review screen per record: it calls
 * `prepareForm` once and hands the result to every `createFormEngine` over that document, which
 * then compiles nothing. An engine handed none prepares its own, so there is one path either way.
 *
 * **What is shared is the document's alone:** the fields its walk finds and its rules compiled and
 * ordered — no answers, no capabilities, no locale, no side and no read-only flag. Those stay with
 * each engine, with the `runsOn` filter, the option orders, the messages and the suggestions, so
 * one prepared form serves the client and the server, a form opened read-only and one opened to edit.
 *
 * **Sharing a compiled program is safe** because evaluation is synchronous. A program's runtime
 * keeps one mutable slot, for the pass it is evaluating (`cel.ts` in `@formancy/expressions`); it
 * is set for the duration of one call and cleared after it, and the capabilities a pass reads are
 * values captured before it, so no host code runs inside one. Any number of engines in one realm
 * can take turns with one program; only an evaluation re-entering another of the same program would
 * collide, which nothing here does.
 *
 * **Opaque**, and frozen: a host reads `schema` and nothing else, so what is compiled can change
 * shape without that being a break; and `schema` cannot be reassigned, which would carry one
 * document's rules into an engine over another past the identity check.
 *
 * **Nominal**: `{ schema }` written by hand has the one property a host can read, and is a compile
 * error rather than a refusal when the engine is built, because only `prepareForm` holds the brand.
 * The refusal stays, for a host in JavaScript or one that casts.
 */
export interface PreparedForm {
  /** The document it was prepared from: an engine is built from this object and no other. */
  readonly schema: FormSchema
  /** A type and never a property: nothing at run time carries it, so it costs no bytes. */
  readonly [made]: true
}

/** The brand only `prepareForm` gives, by the one cast it makes. */
declare const made: unique symbol

/** A rule that is an expression, compiled. */
export interface CompiledRule {
  readonly rule: LogicRule
  readonly program: Program
  /** Top-level rules: the target path. Row rules: unused (built per row). */
  readonly targetPath: Path
  /** Present when the target is row-scoped (`items[].total`). */
  readonly row?: { readonly repeater: FieldNode; readonly memberPath: Path; readonly templateWire: string }
}

/** What an engine reads of a prepared form: the document's walk, and its rules compiled and ordered. */
export interface Preparation {
  readonly staticNodes: readonly FieldNode[]
  readonly repeaters: readonly FieldNode[]
  readonly repeaterByWire: ReadonlyMap<string, FieldNode>
  /** Each page by absolute index: its key, its definition, and the data path it stands at. */
  readonly pageDefs: ReadonlyArray<{ readonly key: string; readonly def: FieldDef; readonly parent: Path }>
  /** Groups by wire, for what a rule hiding one does to the answers in it. */
  readonly groupDefs: ReadonlyMap<string, FieldDef>
  /** The data fields at the top of the value by key, in document order: what a pass binds, and what a refusal names. */
  readonly fieldsByKey: ReadonlyMap<string, FieldDef>
  /** Every rule that is an expression, compiled; skips apart, since a page is not a data path. */
  readonly compiledRules: readonly CompiledRule[]
  /** The computed and suggest rules in dependency order, so one settled pass suffices. */
  readonly computedInOrder: readonly CompiledRule[]
  /** The pairs of suggestions reading each other among them, earlier field first (0250). */
  readonly pairs: ReadonlyArray<readonly [string, string]>
  /** Each `skip` compiled, with the index of the page it walks past, or -1 when no page has its key. */
  readonly skips: ReadonlyArray<{ readonly program: Program; readonly index: number }>
  /**
   * Whether a rule or a skip calls `hasRole`, read from each compiled program's own calls rather
   * than from its source, so a spelling nobody thought of is still found (0261). A fact of the
   * document; whether the host can answer it is asked of each engine (`capability-check.ts`).
   */
  readonly readsRoles: boolean
}

/**
 * Beside each prepared form rather than on it, which is what keeps it opaque: nothing but this
 * module can reach what an engine reads, and a lookalike a host wrote by hand is found out.
 */
const preparations = new WeakMap<PreparedForm, Preparation>()

/** Variables every row-scoped rule sees on top of the form's fields. */
const ROW_VARIABLES: Record<string, DeclaredType> = { item: 'map', index: 'int' }

/**
 * Compiles every expression rule and skip of `schema` once, with the refusals `createFormEngine`
 * makes of them, in its words: an engine handed no prepared form calls this.
 *
 * Logic rules are compiled ONCE: parse, type-check, kind policy and the cycle check all happen
 * here, so a form that can loop or read a ghost field never reaches a user.
 */
export function prepareForm(schema: FormSchema): PreparedForm {
  const staticNodes: FieldNode[] = []
  const repeaters: FieldNode[] = []
  const pageDefs: Array<{ key: string; def: FieldDef; parent: Path }> = []
  const groupDefs = new Map<string, FieldDef>()

  /*
   * The schema walk fixes the data shape: a `group` scopes its children into a nested object, a
   * `repeater` into rows — but a `page` scopes NOTHING. Pages are presentation; if they scoped
   * data, moving a field to another wizard step would be a data migration for every existing
   * submission.
   */
  function walk(defs: readonly FieldDef[], parent: Path, page: number): void {
    for (const def of defs) {
      if (def.type === 'page') {
        pageDefs.push({ key: def.key, def, parent })
        walk(def.fields ?? [], parent, pageDefs.length - 1)
      } else if (def.type === 'group') {
        groupDefs.set(formatPath([...parent, def.key]), def)
        walk(def.fields ?? [], [...parent, def.key], page)
      } else {
        const path = [...parent, def.key]
        ;(def.type === 'repeater' ? repeaters : staticNodes).push({ path, wire: formatPath(path), def, page })
      }
    }
  }
  walk(schema.model.fields, [], 0)

  const repeaterByWire = new Map(repeaters.map((node) => [node.wire, node]))

  const allRules = schema.logic?.rules ?? []
  /**
   * The rules that ARE an expression.
   *
   * A `check` is not one: it names a validator the deployment answers, so there is
   * nothing to compile, nothing to derive a dependency from, and nothing for the
   * graph to recompute. Separating them here rather than skipping them at each use
   * is what keeps the compile step from having to ask, and what made the type
   * checker point at every place that had assumed a rule has an expression.
   */
  const rules = allRules.filter(
    // A predicate rather than a plain filter, so the compile step below reads
    // `rule.cel` as a string and `rule.kind` as an expression kind without a cast.
    // The schema guarantees both: a rule that is not a check requires `cel`.
    //
    // A `skip` leaves too, and for a different reason from a check: it HAS an
    // expression, and its target is a page's key rather than a data path, so
    // every walk here that resolves a target would resolve it to nothing.
    (rule): rule is LogicRule & { cel: string; kind: ExpressionKind } => rule.kind !== 'check' && rule.kind !== 'skip' && rule.cel !== undefined,
  )

  /** For binding a pass, declaring each field to the expressions, and saying what to write instead when a rule is refused. */
  const fieldsByKey = new Map(topLevelDataFields(schema.model.fields).map((def) => [def.key, def]))
  const declarations: VariableDeclarations = Object.fromEntries(Array.from(fieldsByKey, ([key, def]) => [key, bagType(def)]))
  // A call a later version added is not there below it, so a published rule fails as on its version's readers (0255).
  const specVersion = Number(schema.specVersion)

  if (rules.some((rule) => rule.target.includes('[]'))) {
    for (const reserved of Object.keys(ROW_VARIABLES)) {
      if (reserved in declarations) {
        throw new Error(`A top-level field is named "${reserved}", which row-scoped rules reserve for the current row. Rename the field.`)
      }
    }
  }

  const compiledRules = rules.map((rule): CompiledRule => {
    const marker = rule.target.indexOf('[]')

    if (marker === -1) {
      const outcome = compile(rule.cel, { kind: rule.kind, variables: declarations, specVersion })
      if (!outcome.ok) throw new Error(refusedRule(rule, outcome.error, fieldsByKey))
      return { rule, program: outcome.program, targetPath: parsePath(rule.target) }
    }

    const repeater = repeaterByWire.get(rule.target.slice(0, marker))
    if (!repeater) {
      throw new Error(`Rule on "${rule.target}": "${rule.target.slice(0, marker)}" is not a repeater.`)
    }
    const memberWire = rule.target.slice(marker + '[].'.length)
    const outcome = compile(rule.cel, { kind: rule.kind, variables: { ...declarations, ...ROW_VARIABLES }, specVersion })
    if (!outcome.ok) throw new Error(refusedRule(rule, outcome.error, fieldsByKey))
    return {
      rule,
      program: outcome.program,
      targetPath: parsePath(memberWire),
      row: { repeater, memberPath: parsePath(memberWire), templateWire: rule.target },
    }
  })

  // The cycle gate. Only computed and suggest rules WRITE, so only they can loop — and the graph is known
  // before any evaluation, so a form that can loop is refused here, the cycle named, never
  // persisted and never shipped to a user. What a rule depends on is `computed-order.ts`'s (0240, 0249).
  const { order: computedInOrder, pairs } = computedOrder(
    compiledRules.filter((entry) => entry.rule.kind === 'computed' || entry.rule.kind === 'suggest'),
    (entry) => ({ target: entry.rule.target, references: entry.program.references, suggests: entry.rule.kind === 'suggest' }),
    modelDataPaths(schema.model),
  )

  const skips = allRules
    .filter((rule) => rule.kind === 'skip')
    .map((rule) => {
      // `visible` rather than a policy of its own: the question is the same shape, the result is
      // the same boolean, and giving it a second policy would be a second list of allowed
      // functions for somebody to forget to keep level.
      const outcome = compile(rule.cel ?? '', { kind: 'visible', variables: declarations, specVersion })
      if (!outcome.ok) throw new Error(refusedRule(rule, outcome.error, fieldsByKey))
      return { program: outcome.program, index: pageDefs.findIndex((page) => page.key === rule.target) }
    })

  const readsRoles = [...compiledRules, ...skips].some(({ program }) => program.calls.some(({ name }) => name === 'hasRole'))
  const preparation: Preparation = {
    staticNodes,
    repeaters,
    repeaterByWire,
    pageDefs,
    groupDefs,
    fieldsByKey,
    compiledRules,
    computedInOrder,
    pairs,
    skips,
    readsRoles,
  }
  // Frozen, and each list in it with every entry, because every engine built from it reads it: a write
  // by one would be a write into all. Each list, so one added later is frozen too; a Map is read-only
  // by type alone, and what an entry holds — a rule, a program, a path — is not frozen.
  for (const shared of Object.values(preparation)) if (Array.isArray(shared)) Object.freeze(shared).forEach(Object.freeze)
  const prepared = Object.freeze({ schema }) as PreparedForm
  preparations.set(prepared, Object.freeze(preparation))
  return prepared
}

/**
 * What an engine over `schema` reads: `prepared`'s, or a preparation made now when none is given.
 *
 * `prepared` must have been made from this very object. **Compared by identity, never by
 * content:** a comparison by content walks the whole document once per engine, which is the cost a
 * prepared form exists to remove, and it is no safer — a document edited in place after it was
 * prepared compares equal to itself either way. When the document changes, the host prepares it
 * again; the old prepared form is its to drop.
 */
export function preparationFor(schema: FormSchema, prepared: PreparedForm = prepareForm(schema)): Preparation {
  const preparation = preparations.get(prepared)
  if (preparation === undefined || prepared.schema !== schema) {
    throw new Error(
      `createFormEngine was handed a prepared form prepareForm did not make from this schema object, "${schema.id}", compared by identity: ` +
        'pass prepared.schema, or prepare this one.',
    )
  }
  return preparation
}

/**
 * The fields of one row of a repeater, at that row's paths: the walk `prepareForm` makes of the
 * document, made of a row's template. A page inside a template cannot start a wizard step, so it
 * scopes nothing and keeps the repeater's page; nested repeaters are refused by `validateSchema`
 * and skipped defensively here.
 */
export function walkTemplate(defs: readonly FieldDef[], parent: Path, page: number, out: FieldNode[]): void {
  for (const def of defs) {
    if (def.type === 'page') {
      walkTemplate(def.fields ?? [], parent, page, out)
    } else if (def.type === 'group') {
      walkTemplate(def.fields ?? [], [...parent, def.key], page, out)
    } else if (def.type !== 'repeater') {
      const path = [...parent, def.key]
      out.push({ path, wire: formatPath(path), def, page })
    }
  }
}

/** The definition at `rest`, a path inside one row of a repeater's template, or undefined for none. */
export function resolveTemplate(defs: readonly FieldDef[], rest: Path): FieldDef | undefined {
  const head = rest[0]
  if (head === undefined) return undefined
  for (const def of defs) {
    if (def.type === 'page') {
      const found = resolveTemplate(def.fields ?? [], rest)
      if (found) return found
    } else if (def.key === head) {
      if (def.type === 'group') return resolveTemplate(def.fields ?? [], rest.slice(1))
      return rest.length === 1 && def.type !== 'repeater' ? def : undefined
    }
  }
  return undefined
}
