import type { FieldDef, LogicRule } from '@formancy/spec'
import { modelDataPaths, resolveText } from '@formancy/spec'
import { captureCapabilities, compile, evaluate } from '@formancy/expressions'
import type { Capabilities, DeclaredType, ExpressionKind, Program, VariableDeclarations } from '@formancy/expressions'
import { computedOrder } from './computed-order.js'
import type { FormEngine, FormEngineOptions } from './engine-contract.js'
import { fieldIds } from './ids.js'
import type { BuiltInErrorCode, ValidationReport } from './error-codes.js'
import type { FieldSnapshot } from './snapshot.js'
import { createInteractionState } from './interaction.js'
import { modelViolations, storedShapeViolations } from './model-validators.js'
import { unanswered } from './answered.js'
import { formatPath, parsePath, templateWire, topSegment, withinAny } from './path.js'
import { relatedWires } from './related-wires.js'
import { buildFieldProps } from './props.js'
import type { Path } from './path.js'
import { createValueStore } from './store.js'
import { computedTargets, staticTargets, withinTarget, withoutValuesAt } from './computed-targets.js'
import { computedWriter } from './computed-value.js'
import { filled, putBack, refusedDefault, reopened } from './defaults.js'
import { getAt, setAt } from './value.js'
import { refusedRule } from './rule-refusal.js'
import { ruleMessages } from './rule-messages.js'
import { optionOrders } from './option-order.js'
import { createRows, pruneStale, repeaterViolations } from './rows.js'
import type { FieldNode } from './rows.js'
import { createSkips } from './skips.js'
import { createSuggestions } from './suggestions.js'
import { createPersonsWrite } from './persons-write.js'
import { bagType, readNullListAsNoRows, topLevelDataFields } from './top-level-fields.js'
import { createWizard } from './wizard.js'
import type { Wizard } from './wizard.js'

interface CompiledRule {
  rule: LogicRule
  program: Program
  /** Top-level rules: the target path. Row rules: unused (built per row). */
  targetPath: Path
  /** Present when the target is row-scoped (`items[].total`). */
  row?: { repeater: FieldNode; memberPath: Path; templateWire: string }
}

const NO_ERRORS: readonly string[] = Object.freeze([])

/** Variables every row-scoped rule sees on top of the form's fields. */
const ROW_VARIABLES: Record<string, DeclaredType> = { item: 'map', index: 'int' }

/*
 * The engine assembly for spec version 0.
 *
 * The schema walk fixes the data shape: a `group` scopes its children into a
 * nested object, a `repeater` into rows — but a `page` scopes NOTHING. Pages
 * are presentation; if they scoped data, moving a field to another wizard step
 * would be a data migration for every existing submission.
 *
 * Logic rules are compiled ONCE, when the engine is built: parse, type-check,
 * kind policy and the computed-dependency cycle check all happen here, so a
 * form that can loop or read a ghost field never reaches a user. Evaluation
 * failures on half-filled forms, by contrast, are normal control flow and fail
 * OPEN for metadata (a broken visibility rule shows the field rather than
 * silently swallowing data) and CLOSED for validation.
 *
 * A rule targeting `items[].total` is row-scoped: it runs once per row, with
 * two extra variables in scope — `item`, the row, and `index`, its position.
 *
 * Snapshots are identity-stable: a field's snapshot object is replaced only
 * when its value, visibility, requiredness, touched state or errors actually
 * change, which is what lets useSyncExternalStore and OnPush change detection
 * work with no memoisation on the consumer's side.
 *
 * A block comment rather than JSDoc, with one line of that below for the declaration a host
 * reads in an editor.
 */
/** An engine over a validated document: its answers, its rules compiled once, and a snapshot per field. */
export function createFormEngine(options: FormEngineOptions): FormEngine {
  const { schema } = options

  // Validated now, not when a field is first rendered and the argument is gone.
  const elementNamespace = options.formId ?? schema.id
  fieldIds(elementNamespace, [])

  // ---------------------------------------------------------------- the walk

  const staticNodes: FieldNode[] = []
  const repeaters: FieldNode[] = []
  const pageDefs: Array<{ key: string; def: FieldDef; parent: Path }> = []
  /** Groups by wire, for what a rule hiding one does to the answers in it. */
  const groupDefs = new Map<string, FieldDef>()
  let pageCount = 0

  function walk(defs: readonly FieldDef[], parent: Path, page: number): void {
    for (const def of defs) {
      if (def.type === 'page') {
        pageDefs.push({ key: def.key, def, parent })
        walk(def.fields ?? [], parent, pageCount++)
      } else if (def.type === 'group') {
        groupDefs.set(formatPath([...parent, def.key]), def)
        walk(def.fields ?? [], [...parent, def.key], page)
      } else if (def.type === 'repeater') {
        const path = [...parent, def.key]
        repeaters.push({ path, wire: formatPath(path), def, page })
      } else {
        const path = [...parent, def.key]
        staticNodes.push({ path, wire: formatPath(path), def, page })
      }
    }
  }
  walk(schema.model.fields, [], 0)

  const byWire = new Map(staticNodes.map((node) => [node.wire, node]))
  const repeaterByWire = new Map(repeaters.map((node) => [node.wire, node]))

  /** Template fields of one row, instantiated at that row's paths. A page
   *  inside a template cannot start a wizard step, so it scopes nothing and
   *  keeps the repeater's page; nested repeaters are rejected by
   *  validateSchema and skipped defensively here. */
  function walkTemplate(defs: readonly FieldDef[], parent: Path, page: number, out: FieldNode[]): void {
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

  /** Every field that exists RIGHT NOW: static fields plus one template
   *  instantiation per existing row — and, for what is validated, touched and listed
   *  as an error, each repeater itself just before its rows, since it has bounds,
   *  requiredness and rules of its own (0184). */
  function activeNodes(withRepeaters = false): FieldNode[] {
    const nodes = [...staticNodes]
    for (const repeater of repeaters) {
      if (withRepeaters) nodes.push(repeater)
      const count = rows.count(repeater)
      for (let row = 0; row < count; row++) {
        walkTemplate(repeater.def.fields ?? [], [...repeater.path, row], repeater.page, nodes)
      }
    }
    return nodes
  }

  /** Resolve any path — static or inside a repeater row — to its definition. */
  function resolveNode(path: Path): FieldNode | undefined {
    const wire = formatPath(path)
    const hit = byWire.get(wire)
    if (hit) return hit

    for (const repeater of repeaters) {
      if (path.length <= repeater.path.length + 1) continue
      if (!repeater.path.every((segment, i) => path[i] === segment)) continue
      if (typeof path[repeater.path.length] !== 'number') continue

      const def = resolveTemplate(repeater.def.fields ?? [], path.slice(repeater.path.length + 1))
      if (def) return { path, wire, def, page: repeater.page }
    }
    return undefined
  }

  function resolveTemplate(defs: readonly FieldDef[], rest: Path): FieldDef | undefined {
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

  /** The repeater an instance path lives in, if any. */
  function repeaterOf(path: Path): FieldNode | undefined {
    for (const repeater of repeaters) {
      if (path.length <= repeater.path.length) continue
      if (typeof path[repeater.path.length] !== 'number') continue
      if (repeater.path.every((segment, i) => path[i] === segment)) return repeater
    }
    return undefined
  }

  // -------------------------------------------------- logic rule compilation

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
  const checkRules = allRules.filter((rule) => rule.kind === 'check')
  const skipRules = allRules.filter((rule) => rule.kind === 'skip')
  const capabilitySource = options.capabilities
  const checks = options.checks

  // Fixed for the engine's lifetime: a snapshot's identity is supposed to change
  // only when that field's state changes, and a locale that could move under it
  // would make every cached snapshot silently wrong. Switching language means
  // building a new engine.
  const locale = options.locale ?? schema.i18n?.defaultLocale ?? ''
  // What each field's rules say for their codes, in that language, by the rules' own target (0198).
  const messagesOf = ruleMessages(allRules, (text) => resolveText(schema, text, locale))
  const orders = optionOrders(schema.model, capabilitySource)

  if (rules.length > 0 && capabilitySource === undefined) {
    throw new Error(
      `Schema "${schema.id}" has logic rules, so createFormEngine needs a capabilities source: ` +
        `now()/today()/random() are injected, never ambient, or the server could not replay a submission.`,
    )
  }

  const topLevel = topLevelDataFields(schema.model.fields)
  const declarations: VariableDeclarations = Object.fromEntries(topLevel.map((def) => [def.key, bagType(def)]))
  // A call a later version added is not there below it, so a published rule fails as on its version's readers (0255).
  const specVersion = Number(schema.specVersion)

  if (rules.some((rule) => rule.target.includes('[]'))) {
    for (const reserved of Object.keys(ROW_VARIABLES)) {
      if (reserved in declarations) {
        throw new Error(`A top-level field is named "${reserved}", which row-scoped rules reserve for the current row. Rename the field.`)
      }
    }
  }

  /** For saying what to write instead when a rule is refused. */
  const fieldsByKey = new Map(topLevel.map((def) => [def.key, def]))

  const compiledRules: CompiledRule[] = rules.map((rule) => {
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
  /** Computed and suggest rules in dependency order, so one settled pass suffices, and the pairs of suggestions in it (0250). */
  const { order: computedInOrder, pairs } = computedOrder(
    compiledRules.filter((entry) => entry.rule.kind === 'computed' || entry.rule.kind === 'suggest'),
    (entry) => ({ target: entry.rule.target, references: entry.program.references, suggests: entry.rule.kind === 'suggest' }),
    modelDataPaths(schema.model),
  )

  const metaRules = compiledRules.filter((entry) => entry.rule.kind === 'visible' || entry.rule.kind === 'required' || entry.rule.kind === 'disabled')
  // A rule that does not run on this side is dropped at compile time rather
  // than skipped at evaluation time, so it costs nothing per keystroke.
  const mode = options.mode ?? 'client'
  // The side a rule must be marked for in order NOT to run here.
  const otherSide = mode === 'client' ? 'server' : 'client'
  const validateRules = compiledRules.filter((entry) => entry.rule.kind === 'validate' && (entry.rule.runsOn ?? 'both') !== otherSide)
  const validateByTemplateWire = new Map<string, CompiledRule[]>()
  for (const entry of validateRules) {
    const key = entry.row ? entry.row.templateWire : entry.rule.target
    const list = validateByTemplateWire.get(key)
    if (list) list.push(entry)
    else validateByTemplateWire.set(key, [entry])
  }

  // ------------------------------------------------------------------- state

  /** The fields only a computed rule writes: nothing handed in stands in for them (0181), but in a record opened read-only (0258). */
  const computed = computedTargets(allRules)
  /** Those, and the fields that collect nothing: nothing handed in or set lands on either. */
  const unwritable = new Set([...computed, ...staticTargets(schema.model)])
  const refusal = refusedDefault(schema.model, computed)
  if (refusal !== undefined) throw new Error(refusal)
  // A new form starts with its defaults, anything handed in as handed (0197); a read-only one is never new and, computing nothing, holds what was stored (0258).
  const readOnly = Boolean(options.readOnly)
  if (readOnly && mode === 'server') throw new Error('A form opened read-only cannot run on the server: a replay must clear what a hiding clears')
  const initialValue = readOnly ? (options.initialValue ?? {}) : options.initialValue
  const store = createValueStore(readOnly ? initialValue : withoutValuesAt(initialValue ?? filled(schema.model.fields, {}), unwritable))
  const interaction = createInteractionState()
  const rows = createRows(store, interaction, { written: (repeater) => withinTarget(computed, repeater.wire), readOnly })
  const errorsByWire = new Map<string, string[]>()
  const serverErrorsByWire = new Map<string, string[]>()
  const skips = createSkips({ rules: skipRules, pages: pageDefs, declarations, specVersion, fields: fieldsByKey })

  /** Absence means visible, enabled, and not expression-required. Row-scoped
   *  entries use instance wires (`items[0].discount`). */
  const hiddenWires = new Set<string>()
  const disabledWires = new Set<string>()
  const requiredWires = new Set<string>()
  /** What a `visible` rule hides and its hiding clears. A hidden branch carries no data (A4): what a pass computes there its rules read, and it keeps none (0247). */
  const clearedWires = new Set<string>()
  /** Which fields a suggestion still writes: in a new form, those nobody has written (0249). */
  const suggestions = createSuggestions({ rules: allRules, model: schema.model, fresh: initialValue === undefined, cleared: clearedWires, pairs })
  const personsWrite = createPersonsWrite(schema.model, store, suggestions)
  // Inherited: what a rule hides or disables, it hides or disables whole — a group with
  // the fields in it, a repeater with its rows (0184). A page walked past hides too, on its own.
  const hiddenAt = (path: Path): boolean => withinAny(hiddenWires, path) || skips.hides(path)
  const disabledAt = (path: Path): boolean => withinAny(disabledWires, path)

  const snapshotCache = new Map<string, FieldSnapshot>()
  const fieldListeners = new Map<string, Set<() => void>>()
  const engineListeners = new Set<() => void>()

  /** Bumped on every invalidation; caches key off it. */
  let stateVersion = 0

  function invalidate(wires: Iterable<string>): void {
    let any = false
    for (const wire of wires) {
      any = true
      snapshotCache.delete(wire)
      const listeners = fieldListeners.get(wire)
      if (listeners) for (const listener of [...listeners]) listener()
    }
    if (any) {
      stateVersion++
      for (const listener of [...engineListeners]) listener()
    }
  }

  /** A repeater's wire is related like a field's: a row list is what a repeater's UI renders. */
  const valueRelated = (written: ReadonlySet<string>): string[] => relatedWires([...activeNodes(), ...repeaters], written)

  // ------------------------------------------------------------ rule running

  let applyingRules = false
  /** A value handed over — a draft, a prefill, the replay — as handed, while it first settles: it has no default filled (0197). */
  let handed: unknown = initialValue !== undefined && store.root()
  const keptAside = new Map<Path, unknown>() // What a hiding clears of it as it settles, as it was handed, to put back (0248).
  /** Errors track edits LIVE only after the first validation: a pristine form
   *  must not shout while the user types their first answer, but a corrected
   *  field must not keep wearing yesterday's error either. */
  let validatedOnce = false

  /** A rule's write is read back whole at its top-level name, as the bag reads it: a group in one piece, a null list as no rows. */
  const readBack = (top: string): unknown => readNullListAsNoRows(fieldsByKey.get(top)!, store.get([top]))

  /** One value bag per pass: every declared top-level name present, read as the root's own
   *  (0185), with null standing in for an empty leaf so expressions bind rather than throw. */
  function buildBag(): Record<string, unknown> {
    return Object.fromEntries(topLevel.map(({ key }) => [key, readBack(key)]))
  }

  /** A row bag follows the same convention as the top-level bag: every leaf
   *  the template declares is PRESENT, with null standing in for the answer a
   *  person has not typed yet — CEL errors on a missing map key, and a
   *  fail-closed validate rule must not misfire on an untouched field. */
  function rowBag(bag: Record<string, unknown>, repeater: FieldNode, row: unknown, index: number): Record<string, unknown> {
    const members: FieldNode[] = []
    walkTemplate(repeater.def.fields ?? [], [], repeater.page, members)
    let item: unknown = row !== null && typeof row === 'object' ? row : {}
    for (const member of members) {
      if (getAt(item, member.path) === undefined) item = setAt(item, member.path, null)
    }
    return { ...bag, item, index }
  }

  /** Instance wire for one row of a row-scoped rule. */
  function instanceWire(entry: CompiledRule, index: number): string {
    return `${entry.row!.repeater.wire}[${index}].${formatPath(entry.row!.memberPath)}`
  }

  /** A computed result as its field stores it, or `undefined` when it does not fit (0189). */
  const storable = computedWriter(schema.model)

  function instancePath(entry: CompiledRule, index: number): Path {
    return [...entry.row!.repeater.path, index, ...entry.row!.memberPath]
  }

  /** Where the rules run: a row rule once a row, so a chain down the rows settles; on the server once, since the rows are the client's to choose (0247). */
  const runs = (): number => compiledRules.reduce((sum, entry) => sum + (entry.row === undefined || mode === 'server' ? 1 : rows.count(entry.row.repeater)), 0)

  /**
   * A pass of every rule, over the answers as the pass began. One that changed them — an answer cleared as a field was hidden, a
   * default filled or a list topped up as one was shown, or one a host or a moved row put where a hiding cleared, which the pass
   * reads and removes — runs again (0247). A chain settles a link a pass, so a pass again for each place the rules run in settles
   * every form whose rules do not reach, through each other, what they change themselves; one that does stops there instead.
   */
  function applyRules(pass = 0): void {
    if (compiledRules.length === 0 || applyingRules) return
    applyingRules = true
    let again = [...clearedWires].some((wire) => store.get(parsePath(wire)) !== undefined)
    try {
      const capabilities: Capabilities = captureCapabilities(capabilitySource!)
      const bag = buildBag()
      const metaChanged: string[] = []
      const shown: string[] = []

      store.transact(() => {
        for (const entry of readOnly ? [] : computedInOrder) {
          if (!suggestions.writes(entry.rule)) continue
          if (entry.row === undefined) {
            const outcome = evaluate(entry.program, bag, { capabilities })
            // Not worked out, or not a value its field holds: a computed value is removed, as the replay holds none, and read back as a write is, or the rest of the pass reads it still there (0251). A suggestion keeps its last (0249), and none is the rule's in a row.
            const stored = outcome.ok ? storable(entry.rule.target, outcome.value) : undefined
            if (stored !== undefined) store.set(entry.targetPath, stored.value)
            else if (entry.rule.kind === 'computed') store.remove(entry.targetPath)
            bag[topSegment(entry.rule.target)] = readBack(topSegment(entry.rule.target))
            continue
          }

          const { repeater } = entry.row
          rows.of(repeater).forEach((row, index) => {
            const outcome = evaluate(entry.program, rowBag(bag, repeater, row, index), { capabilities })
            const stored = outcome.ok ? storable(entry.rule.target, outcome.value) : undefined
            if (stored !== undefined) store.set(instancePath(entry, index), stored.value)
            else store.remove(instancePath(entry, index))
          })
          bag[topSegment(repeater.wire)] = readBack(topSegment(repeater.wire))
        }

        const applyMeta = (entry: CompiledRule, wire: string, path: Path, ok: boolean, value: unknown): void => {
          if (entry.rule.kind === 'visible') {
            // Fail OPEN: a broken visibility rule shows the field. Hiding on
            // error would silently drop whatever the user typed into it.
            const visible = ok ? value === true : true
            const wasHidden = hiddenWires.has(wire)
            if (visible === wasHidden) {
              // A group's and a repeater's own `clearOnHide` too, which a lookup that knew
              // only leaf fields never read: their answers were cleared whatever it said.
              const def = resolveNode(path)?.def ?? repeaterByWire.get(wire)?.def ?? groupDefs.get(wire)
              metaChanged.push(wire)
              if (visible) {
                hiddenWires.delete(wire)
                const reopens = clearedWires.delete(wire) && !handed
                shown.push(wire)
                if (!handed) again = reopened(store, def, path) || again
                if (reopens) again = suggestions.shown(wire) || again
              } else {
                hiddenWires.add(wire)
                if (def?.clearOnHide !== false && !readOnly) {
                  clearedWires.add(wire)
                  if (store.get(path) !== undefined) again = true
                  if (getAt(handed, path) !== undefined) keptAside.set(path, getAt(handed, path))
                  store.remove(path)
                }
              }
            }
          } else {
            const set = entry.rule.kind === 'required' ? requiredWires : disabledWires
            const active = ok && value === true
            if (active !== set.has(wire)) {
              if (active) set.add(wire)
              else set.delete(wire)
              metaChanged.push(wire)
            }
          }
        }

        for (const entry of metaRules) {
          if (entry.row === undefined) {
            const outcome = evaluate(entry.program, bag, { capabilities })
            applyMeta(entry, entry.rule.target, entry.targetPath, outcome.ok, outcome.ok ? outcome.value : undefined)
            continue
          }
          rows.of(entry.row.repeater).forEach((row, index) => {
            const outcome = evaluate(entry.program, rowBag(bag, entry.row!.repeater, row, index), { capabilities })
            applyMeta(entry, instanceWire(entry, index), instancePath(entry, index), outcome.ok, outcome.ok ? outcome.value : undefined)
          })
        }

        // A repeater shown again opens as it opened the first time, with its minimum, not with the
        // rows its hiding cleared (0023); and the rows a rule wrote are given ids to be drawn by (0218).
        for (const repeater of repeaters) {
          rows.adopt(repeater)
          const under = shown.some((wire) => repeater.wire === wire || repeater.wire.startsWith(`${wire}.`))
          if (under && !handed && !withinAny(hiddenWires, repeater.path)) again = rows.topUp(repeater) || again
        }

        metaChanged.push(...pruneStale([hiddenWires, clearedWires, disabledWires, requiredWires], rows, repeaterByWire))
        for (const wire of clearedWires) if (store.get(parsePath(wire)) !== undefined) store.remove(parsePath(wire))
      })

      invalidate(withContents(metaChanged))
    } finally {
      applyingRules = false
    }
    if (again && pass < runs()) applyRules(pass + 1)
  }

  /** A container's change is its contents' too: hiding a group hides every field in it. */
  function withContents(wires: readonly string[]): Set<string> {
    return new Set(wires.length === 0 ? [] : [...wires, ...valueRelated(new Set(wires))])
  }

  // ----------------------------------------------------------------- skipping

  /** Which pages the answers walk past, recomputed whenever anything the expressions read changes (`skips.ts`). */
  function applySkips(): string[] {
    return skips.any ? skips.apply(buildBag(), captureCapabilities(capabilitySource!)) : []
  }

  // ------------------------------------------------------------------ checks

  /**
   * Validators the deployment answers, and the three ways this goes wrong.
   *
   * **A stale answer wins.** Somebody types an address, the check goes out, they
   * correct it, and the first answer lands second and marks the corrected address
   * taken. Every call carries a generation, and a verdict whose generation is not
   * the current one is dropped. Debouncing narrows that window; only a token
   * closes it.
   *
   * **Submit outruns the verdict.** `settle()` resolves when nothing is in
   * flight, so a host can await it before submitting rather than sending a form
   * whose verdict was not in.
   *
   * **The field says nothing while it waits.** `checking` is on the snapshot, so a
   * control can say so rather than looking finished.
   *
   * A check that cannot be answered — no checker supplied, or one that throws —
   * fails the field CLOSED, like every other thing here that cannot get an
   * answer: an accepted bogus value is undetectable afterwards and a refusal is
   * retryable.
   */
  const checkErrorsByWire = new Map<string, string[]>()
  const checkingWires = new Set<string>()
  const checkGeneration = new Map<string, number>()
  let inFlight = 0
  let idleWaiters: Array<() => void> = []

  /** The check rules that apply on this side. */
  const activeChecks = checkRules.filter((rule) => {
    const runsOn = rule.runsOn ?? 'server'
    return runsOn === 'both' || runsOn === mode
  })

  const checksByTarget = new Map<string, typeof activeChecks>()
  for (const rule of activeChecks) {
    const held = checksByTarget.get(rule.target) ?? []
    held.push(rule)
    checksByTarget.set(rule.target, held)
  }

  function settleWaiters(): void {
    if (inFlight > 0) return
    const waiting = idleWaiters
    idleWaiters = []
    for (const resolve of waiting) resolve()
  }

  function runChecksFor(wire: string): void {
    const rules = checksByTarget.get(wire)
    if (rules === undefined || rules.length === 0) return

    const node = resolveNode(parsePath(wire))
    if (!node) return
    const value = store.get(node.path)

    // Emptiness is `required`'s question, not a check's, and asking a deployment
    // whether nothing is taken is asking it nothing.
    const empty = value === undefined || value === null || value === ''
    const generation = (checkGeneration.get(wire) ?? 0) + 1
    checkGeneration.set(wire, generation)

    if (empty) {
      checkErrorsByWire.delete(wire)
      checkingWires.delete(wire)
      invalidate([wire])
      return
    }

    checkingWires.add(wire)
    checkErrorsByWire.delete(wire)
    invalidate([wire])

    for (const rule of rules) {
      const checker = checks !== undefined && Object.hasOwn(checks, rule.check ?? '') ? checks[rule.check ?? ''] : undefined
      inFlight += 1
      const settled = (codes: string[] | undefined): void => {
        inFlight -= 1
        // The generation is the whole mechanism: a verdict about a value nobody
        // holds any more is not a verdict about this field.
        if (checkGeneration.get(wire) === generation) {
          if (codes !== undefined && codes.length > 0) {
            checkErrorsByWire.set(wire, [...(checkErrorsByWire.get(wire) ?? []), ...codes])
          }
          if (inFlight === 0) checkingWires.delete(wire)
          invalidate([wire])
        }
        settleWaiters()
      }

      if (checker === undefined) {
        // Named and absent from the deployment's own checks, `toString` among them (0185): the
        // document asks for one this deployment has not supplied, and fails closed as `optionsSource` does.
        settled(['check_unavailable' satisfies BuiltInErrorCode])
        continue
      }

      // Called synchronously, not off a microtask. Deferring it delays the moment
      // the deployment learns there is a question, which for a debounced checker
      // is the moment its own timer starts — and it made `checking` true before
      // anything had actually been asked.
      let answer: Promise<string | undefined> | string | undefined
      try {
        answer = checker({ check: rule.check ?? '', path: wire, value, data: store.root() })
      } catch {
        settled(['check_unavailable' satisfies BuiltInErrorCode])
        continue
      }
      void Promise.resolve(answer)
        .then((verdict) => {
          settled(verdict === undefined ? undefined : [verdict])
        })
        .catch(() => {
          settled(['check_unavailable' satisfies BuiltInErrorCode])
        })
    }
  }

  store.subscribe((written) => {
    const related = valueRelated(written)
    // A new value invalidates the server's old verdict about the old value.
    for (const wire of related) serverErrorsByWire.delete(wire)
    invalidate(related)
    // And it invalidates every check about it, which is what the generation
    // inside `runChecksFor` enforces for answers already in flight.
    for (const wire of related) runChecksFor(wire)
    // Which pages are live can change with any answer, and the fields on a page
    // that has just been walked past have to stop being validated in the same
    // turn — not on the next one, when somebody has already pressed Submit.
    const pagesChanged = applySkips()
    if (pagesChanged.length > 0) {
      invalidate(withContents(pagesChanged))
      wizardInstance?.refresh()
    }
    applyRules()
    if (validatedOnce && !applyingRules) runValidation()
  })
  interaction.subscribe((changed) => invalidate(changed))

  // -------------------------------------------------------------- validation

  /** What the model says about one answer, or about a repeater's rows as a whole. */
  function modelCodes(node: FieldNode, value: unknown): string[] {
    const required = node.def.required === true || requiredWires.has(node.wire)
    if (node.def.type === 'repeater') return repeaterViolations(node.def, value, required)
    const codes: string[] = required && unanswered(node.def, value) ? ['required' satisfies BuiltInErrorCode] : []
    return [...codes, ...modelViolations(node.def, value)]
  }

  function runValidation(): ValidationReport {
    validatedOnce = true
    const report: Record<string, string[]> = Object.fromEntries(storedShapeViolations(schema.model.fields, store.root(), hiddenAt))
    const changedWires: string[] = []
    const capabilities = capabilitySource === undefined ? undefined : captureCapabilities(capabilitySource)
    const bag = compiledRules.length > 0 ? buildBag() : undefined

    for (const node of activeNodes(true)) {
      // A hidden field is not part of the conversation: not validated,
      // required or otherwise — nor is anything inside a hidden group or a
      // hidden repeater. The server applies the same reading.
      if (hiddenAt(node.path)) {
        if (errorsByWire.has(node.wire)) {
          errorsByWire.delete(node.wire)
          changedWires.push(node.wire)
        }
        continue
      }

      const value = store.get(node.path)
      const codes = modelCodes(node, value)

      // A rule aimed at the repeater itself reads the form's bag, as a field's does.
      const checks = validateByTemplateWire.get(templateWire(node.wire))
      if (checks !== undefined && bag !== undefined && capabilities !== undefined) {
        const repeater = repeaterOf(node.path)
        const evaluationBag =
          repeater === undefined
            ? bag
            : rowBag(bag, repeater, rows.of(repeater)[node.path[repeater.path.length] as number], node.path[repeater.path.length] as number)
        for (const entry of checks) {
          const outcome = evaluate(entry.program, evaluationBag, { capabilities })
          // Fail CLOSED: a validate rule that cannot evaluate cannot vouch for
          // the value; the author sees the broken rule instead of bad data.
          if (!outcome.ok) codes.push(entry.rule.code ?? ('invalid' satisfies BuiltInErrorCode))
          else if (outcome.value === false) codes.push(entry.rule.code ?? ('invalid' satisfies BuiltInErrorCode))
          else if (typeof outcome.value === 'string' && outcome.value !== '') codes.push(outcome.value)
        }
      }

      if (codes.length > 0) report[node.wire] = codes

      const previous = errorsByWire.get(node.wire) ?? []
      if (previous.length !== codes.length || previous.some((code, i) => code !== codes[i])) {
        if (codes.length > 0) errorsByWire.set(node.wire, codes)
        else errorsByWire.delete(node.wire)
        changedWires.push(node.wire)
      }
    }

    invalidate(changedWires)
    return { valid: Object.keys(report).length === 0, errors: report }
  }

  // ------------------------------------------------------------------ wizard

  let wizardInstance: Wizard | undefined

  function validateOnePage(pageIndex: number): boolean {
    const pageNodes = activeNodes(true).filter((node) => node.page === pageIndex)
    // Pressing next must SHOW the page's problems, so the page gets touched
    // whether or not it validates; later pages stay pristine.
    interaction.touchMany(pageNodes.map((node) => node.path))
    const report = runValidation()
    return pageNodes.every((node) => !report.errors[node.wire])
  }

  function requireRepeater(path: Path): FieldNode {
    const repeater = repeaterByWire.get(formatPath(path))
    if (!repeater) throw new Error(`"${formatPath(path)}" is not a repeater`)
    return repeater
  }

  let visibleErrorsCache: ReadonlyArray<{ path: string; codes: readonly string[] }> | undefined
  let visibleErrorsCacheVersion = -1

  // minItems is the engine's to honour, not a renderer's mount effect (0023); a row is adopted first, so a seeded one takes no id in use.
  store.transact(() => {
    for (const repeater of repeaters) rows.adopt(repeater)
    for (const repeater of repeaters) rows.topUp(repeater, true)
  })
  // The first pass: initial visibility and computed values, before anyone asks.
  applyRules()
  // A list that pass hides holds what it was handed; an answer a list read long cost is given back; a list then shown is topped up (0248).
  putBack(store, rows.untopped, (path) => withinAny(hiddenWires, path) && store.get(path) !== undefined)
  putBack(store, keptAside, (path) => !withinAny(hiddenWires, path) && store.get(path) === undefined)
  for (const repeater of repeaters) if (!withinAny(hiddenWires, repeater.path)) rows.topUp(repeater)
  handed = false
  // Which pages are live, before anybody has typed: a form that opens on a page
  // the answers already walk past would open on an empty step.
  applySkips()

  return {
    readOnly,
    schema: () => schema,
    fieldPaths: () => activeNodes().map((node) => node.wire),
    repeaterPaths: () => repeaters.map((node) => node.wire),
    repeaters: () => repeaters.map((node) => ({ wire: node.wire, def: node.def })),
    pages: () =>
      // The `skipped` flag rather than a filtered list: the stepper needs to
      // leave a page out AND `page()` is an absolute index, so a filtered list
      // would put the two out of step with each other.
      pageDefs.map(({ key, def }, index) => ({ key, def, skipped: skips.isSkipped(index) })),
    value: () => store.root(),
    submission: () => skips.strip(store.root()),

    rowCount: (path) => rows.count(requireRepeater(path)),
    addRow: (path) => rows.add(requireRepeater(path)),
    canAddRow: (path) => rows.canAdd(requireRepeater(path)),
    rowId: (path, index) => rows.id(requireRepeater(path), index),
    removeRow: (path, index) => rows.remove(requireRepeater(path), index),
    canRemoveRow: (path) => rows.canRemove(requireRepeater(path)),
    moveRow: (path, from, to) => rows.move(requireRepeater(path), from, to),

    pageOf(path) {
      const node = resolveNode(path) ?? repeaterByWire.get(formatPath(path))
      if (!node) throw new Error(`Unknown field "${formatPath(path)}"`)
      return node.page
    },

    getFieldSnapshot(path) {
      const wire = formatPath(path)
      const cached = snapshotCache.get(wire)
      if (cached) return cached

      // A repeater answers too: its bounds and its rules give it errors of its own (0184).
      const node = resolveNode(path) ?? repeaterByWire.get(wire)
      if (!node) throw new Error(`Unknown field "${wire}"`)

      const required = node.def.required === true || requiredWires.has(wire)
      const disabled = disabledAt(node.path)
      const touched = interaction.isTouched(node.path)
      const errors = Object.freeze([
        ...(errorsByWire.get(wire) ?? NO_ERRORS),
        ...(serverErrorsByWire.get(wire) ?? NO_ERRORS),
        ...(checkErrorsByWire.get(wire) ?? NO_ERRORS),
      ])
      const ids = fieldIds(elementNamespace, node.path)
      const snapshot: FieldSnapshot = Object.freeze({
        checking: checkingWires.has(wire),
        value: store.get(node.path),
        type: node.def.type,
        label: resolveText(schema, node.def.label, locale),
        description: resolveText(schema, node.def.description, locale),
        messages: messagesOf(templateWire(wire)),
        optionOrder: orders.get(templateWire(wire)),
        def: node.def,
        required,
        visible: !hiddenAt(node.path),
        disabled,
        readOnly: readOnly || withinTarget(computed, wire),
        computed: withinTarget(computed, wire),
        touched,
        errors,
        ids,
        props: buildFieldProps({
          wire,
          ids,
          required,
          disabled,
          touched,
          errors,
          def: node.def,
          readOnly: readOnly || withinTarget(computed, wire),
          checking: checkingWires.has(wire),
        }),
      })
      snapshotCache.set(wire, snapshot)
      return snapshot
    },

    setValue: (path, value) => {
      if (!readOnly && !withinTarget(unwritable, formatPath(path))) personsWrite(path, value)
    },
    touch: readOnly ? () => undefined : (path) => interaction.touch(path),

    subscribeField(path, listener) {
      const wire = formatPath(path)
      let listeners = fieldListeners.get(wire)
      if (!listeners) fieldListeners.set(wire, (listeners = new Set()))
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    subscribe(listener) {
      engineListeners.add(listener)
      return () => engineListeners.delete(listener)
    },

    visibleErrors() {
      if (visibleErrorsCache !== undefined && visibleErrorsCacheVersion === stateVersion) {
        return visibleErrorsCache
      }
      const list: Array<{ path: string; codes: readonly string[] }> = []
      for (const node of activeNodes(true)) {
        if (!interaction.isTouched(node.path)) continue
        const codes = [...(errorsByWire.get(node.wire) ?? NO_ERRORS), ...(serverErrorsByWire.get(node.wire) ?? NO_ERRORS)]
        if (codes.length > 0) list.push(Object.freeze({ path: node.wire, codes: Object.freeze(codes) }))
      }
      visibleErrorsCache = Object.freeze(list)
      visibleErrorsCacheVersion = stateVersion
      return visibleErrorsCache
    },

    settle() {
      // Resolves immediately when nothing is in flight, so a host may await it
      // unconditionally rather than asking whether this form has checks at all.
      if (inFlight === 0) return Promise.resolve()
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve)
      })
    },
    validate: runValidation,

    wizard() {
      if (pageCount === 0) return undefined
      wizardInstance ??= createWizard({
        pageCount,
        validatePage: readOnly ? () => true : validateOnePage,
        // Absolute page indices throughout: a skipped page is walked past rather
        // than removed, so `page()` still means the same thing it always did and
        // `pageOf(field)` still compares against it.
        isLive: (index) => !skips.isSkipped(index),
      })
      return wizardInstance
    },

    applyServerErrors(errors) {
      const changed: string[] = []
      for (const [wire, codes] of Object.entries(errors)) {
        serverErrorsByWire.set(wire, [...codes])
        changed.push(wire)
      }
      invalidate(changed)
    },

    firstInvalid() {
      for (const node of activeNodes(true)) {
        if (errorsByWire.has(node.wire) || serverErrorsByWire.has(node.wire)) return node.wire
      }
      return null
    },

    locale() {
      return locale
    },

    text(value) {
      return resolveText(schema, value, locale)
    },

    submit() {
      if (readOnly) throw new Error('A read-only form offers no submit')
      interaction.touchMany(activeNodes(true).map((node) => node.path))
      const report = runValidation()
      return { ok: report.valid, errors: report.errors }
    },
  }
}
