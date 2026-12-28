import { describe, expect, test } from 'vitest'
import * as fc from 'fast-check'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { instancePaths } from './computed-targets.js'
import { createFormEngine } from './engine.js'
import type { FormEngine } from './engine-contract.js'
import { parsePath } from './path.js'
import type { Path } from './path.js'
import { setAt } from './value.js'

/**
 * The server's replay of what the browser hands over judges as the browser did, by the roads a
 * browser can take.
 *
 * The browser reaches its answers one at a time — set, change, walk past a page, add a row,
 * remove it — and keeps state between passes: what is hidden, which pages are walked past, which
 * rows exist. The server builds an engine once, in server mode, from exactly what `value()` handed
 * over. If the two disagree about the verdict, an error, a page, what is stored or what a field
 * shows, the person was judged by one form and the response by another — hazard A2, which the one
 * engine build (0006) answers only for the same road. Four defects in two weeks were that
 * disagreement by another road: a skipped page that hid with a rule's switch, a computed rule
 * ordered by top-level names, a skipped page's answers left out of what was judged (0246), and a
 * rule reading an answer a hiding cleared in the same pass, which these walks found (0247).
 *
 * So the road is chosen at random. Each walk applies what a person could do — an answer to a
 * field that is shown, enabled and theirs to give, a row added or removed where the buttons
 * allow — then the replay is built from `value()` and every reading compared. A failure prints
 * the seed to run it again and a walk shrunk from the one that broke it.
 */

const capabilities = { now: () => 0, today: () => '2026-11-27', random: () => 0.5 }

const page = (key: string, fields: unknown[]): unknown => ({ key, type: 'page', label: key, fields })
const form = (id: string, fields: unknown[], rules: unknown[]): FormSchema =>
  ({ specVersion: '5', id, title: id, model: { fields }, logic: { rules } }) as FormSchema
/** The options of every list the walks choose from by the document's own options. */
const CHOICES = [
  { value: 'CH', label: 'Switzerland' },
  { value: 'DE', label: 'Germany' },
]

/** Each form holds one road the engine has got wrong, or one next to it; one with `drafts` is walked from a draft too, as well as from a new form. */
const forms: ReadonlyArray<{ name: string; schema: FormSchema; drafts?: true }> = [
  {
    name: 'a visa page walked past, a field shown and a fee computed by what it holds',
    schema: form(
      'visa',
      [
        page('p1', [
          { key: 'needsVisa', type: 'checkbox', label: 'Visa?' },
          { key: 'agreed', type: 'checkbox', label: 'Agreed' },
          { key: 'receipt', type: 'text', label: 'Receipt', required: true },
          { key: 'fee', type: 'number', label: 'Fee' },
        ]),
        page('p2', [
          { key: 'passport', type: 'text', label: 'Passport', required: true },
          { key: 'visaType', type: 'text', label: 'Visa type', default: 'tourist' },
        ]),
      ],
      [
        { target: 'p2', kind: 'skip', cel: 'needsVisa != true' },
        { target: 'visaType', kind: 'visible', cel: 'agreed == true' },
        { target: 'receipt', kind: 'visible', cel: "passport == 'X123'" },
        { target: 'fee', kind: 'computed', cel: "passport == 'X123' ? 60.0 : 0.0" },
      ],
    ),
  },
  {
    name: 'a question required when a page walked past holds no answer',
    schema: form(
      'insurance',
      [
        page('p1', [{ key: 'insured', type: 'checkbox', label: 'Insured?' }]),
        page('p2', [{ key: 'policy', type: 'text', label: 'Policy number' }]),
        page('p3', [{ key: 'selfPay', type: 'checkbox', label: 'I will pay myself' }]),
      ],
      [
        { target: 'p2', kind: 'skip', cel: 'insured != true' },
        { target: 'selfPay', kind: 'required', cel: 'policy == null' },
      ],
    ),
  },
  {
    name: 'a chain of skips, and a skip reading its own page',
    schema: form(
      'chain',
      [
        page('p1', [{ key: 'go', type: 'checkbox', label: 'Go' }]),
        page('p2', [{ key: 'x', type: 'checkbox', label: 'X' }]),
        page('p3', [
          { key: 'y', type: 'text', label: 'Y', required: true },
          { key: 'done', type: 'checkbox', label: 'Done', required: true },
        ]),
      ],
      [
        { target: 'p2', kind: 'skip', cel: 'go != true' },
        { target: 'p3', kind: 'skip', cel: 'x != true || done == true' },
      ],
    ),
  },
  {
    name: 'a payment page walked past by the total computed on it',
    schema: form(
      'pay',
      [
        page('p1', [{ key: 'qty', type: 'number', label: 'Tickets' }]),
        page('p2', [
          { key: 'total', type: 'number', label: 'Total due' },
          { key: 'card', type: 'text', label: 'Card number', required: true },
        ]),
      ],
      [
        { target: 'total', kind: 'computed', cel: 'qty * 10.0' },
        { target: 'p2', kind: 'skip', cel: 'total == 0.0' },
      ],
    ),
  },
  {
    name: 'a group a rule computes into and reads back',
    schema: form(
      'address',
      [
        {
          key: 'addr',
          type: 'group',
          label: 'Address',
          fields: [
            { key: 'city', type: 'text', label: 'City' },
            { key: 'zip', type: 'text', label: 'Postcode' },
            { key: 'line', type: 'text', label: 'Line' },
          ],
        },
        { key: 'confirm', type: 'checkbox', label: 'Confirm' },
      ],
      [
        { target: 'addr.line', kind: 'computed', cel: "'in ' + addr.city" },
        { target: 'addr.zip', kind: 'visible', cel: "addr.city == 'Bern'" },
        { target: 'confirm', kind: 'required', cel: "addr.line == 'in Bern'" },
        { target: 'addr.zip', kind: 'disabled', cel: 'confirm == true' },
      ],
    ),
  },
  {
    name: 'rows of a list in a group, computed row by row and read by position',
    schema: form(
      'order',
      [
        {
          key: 'order',
          type: 'group',
          label: 'Order',
          fields: [
            {
              key: 'lines',
              type: 'repeater',
              label: 'Lines',
              minItems: 1,
              maxItems: 3,
              fields: [
                { key: 'qty', type: 'number', label: 'Quantity', default: 1 },
                { key: 'twice', type: 'number', label: 'Twice' },
                { key: 'note', type: 'text', label: 'Note', required: true },
              ],
            },
          ],
        },
        { key: 'first', type: 'number', label: 'First' },
      ],
      [
        { target: 'order.lines[].twice', kind: 'computed', cel: 'item.qty * 2.0' },
        { target: 'order.lines[].note', kind: 'visible', cel: 'item.qty > 2.0' },
        { target: 'first', kind: 'computed', cel: 'order.lines[0].twice * 1.0' },
      ],
    ),
  },
  {
    name: 'answers a rule hides, one kept and one cleared, and a default shown again',
    schema: form(
      'details',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes', default: 'none', clearOnHide: true },
        { key: 'reference', type: 'text', label: 'Reference', clearOnHide: false },
        { key: 'extra', type: 'text', label: 'Extra', required: true },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'reference', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'extra', kind: 'visible', cel: "reference == 'X123'" },
      ],
    ),
  },
  {
    // Text and ticks, chosen when a computed rule reading a number a hiding empties reached A3's
    // residual, which the walks then left out (below). The default is filled each time the notes
    // are shown again, and the pass that filled it runs again for the rules reading it.
    name: 'answers a hiding clears and a default refills, read by rules that show, hide, compute and require by them',
    schema: form(
      'cleared',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes', default: 'X123' },
        { key: 'extra', type: 'text', label: 'Extra', required: true },
        { key: 'more', type: 'text', label: 'More', required: true },
        { key: 'reason', type: 'text', label: 'Reason', required: true },
        { key: 'fee', type: 'number', label: 'Fee' },
        { key: 'confirm', type: 'checkbox', label: 'Confirm' },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'extra', kind: 'visible', cel: "notes == 'X123'" },
        { target: 'more', kind: 'visible', cel: "extra == 'Bern'" },
        { target: 'reason', kind: 'visible', cel: "notes != 'X123'" },
        { target: 'fee', kind: 'computed', cel: "notes == 'X123' ? 60.0 : 0.0" },
        { target: 'fee', kind: 'visible', cel: 'fee > 0.0' },
        { target: 'confirm', kind: 'required', cel: "notes != 'X123'" },
      ],
    ),
  },
  {
    // A list with a minimum that a rule hides, read while hidden by the rule that shows the reason.
    // Topped up before any rule ran, the replay read rows the browser never had (0248).
    name: 'a list a rule hides, given its first rows when it is shown and read while it is hidden',
    schema: form(
      'kids',
      [
        { key: 'hasKids', type: 'checkbox', label: 'Has children' },
        { key: 'kids', type: 'repeater', label: 'Children', minItems: 1, maxItems: 2, fields: [{ key: 'name', type: 'text', label: 'Name' }] },
        { key: 'reason', type: 'text', label: 'Reason', required: true },
      ],
      [
        { target: 'kids', kind: 'visible', cel: 'hasKids == true' },
        { target: 'reason', kind: 'visible', cel: 'size(kids) == 0' },
      ],
    ),
  },
  {
    // A suggestion owned by the browser's new form and by nothing in the replay, which agrees only
    // because what the browser suggested is sent as an answer (0249): typed over, emptied, hidden
    // and cleared, shown again and filled again, and read while hidden by a fee and a hiding.
    name: 'a field suggested from another, typed over, hidden and shown again, and read by the rules',
    schema: {
      ...form(
        'suggested',
        [
          { key: 'source', type: 'text', label: 'Source' },
          { key: 'show', type: 'checkbox', label: 'Show' },
          { key: 'copy', type: 'text', label: 'Copy', required: true },
          { key: 'fee', type: 'number', label: 'Fee' },
          { key: 'extra', type: 'text', label: 'Extra', required: true },
        ],
        [
          { target: 'copy', kind: 'suggest', cel: 'source' },
          { target: 'copy', kind: 'visible', cel: 'show == true' },
          { target: 'fee', kind: 'computed', cel: "copy == 'X123' ? 60.0 : 0.0" },
          { target: 'extra', kind: 'visible', cel: "copy == 'Bern'" },
        ],
      ),
      specVersion: '7',
    },
  },
  {
    // Two suggestions reading each other (0250), and not one quantity in two units: worked out again
    // from the other, either field comes out otherwise than the browser left it, so a replay that
    // owned either would store another value than the browser sent. In the browser one of the two is
    // the rule's at a time and typing either takes the other back; in the replay neither is, which
    // agrees only because both are sent as answers. A rate moves the later while it is the rule's, a
    // hiding of its group clears it and showing the group fills it again, a fee reads both and a
    // requirement the earlier. Walked from a new form and from a draft, which owns neither.
    name: 'two numbers suggested from each other, neither the inverse of the other, one in a group hidden and shown again, read by a fee and a requirement',
    drafts: true,
    schema: {
      ...form(
        'paired',
        [
          { key: 'show', type: 'checkbox', label: 'Show' },
          { key: 'rate', type: 'number', label: 'Rate' },
          { key: 'a', type: 'number', label: 'A' },
          { key: 'g', type: 'group', label: 'G', fields: [{ key: 'b', type: 'number', label: 'B', required: true }] },
          { key: 'fee', type: 'number', label: 'Fee' },
          { key: 'note', type: 'text', label: 'Note' },
        ],
        [
          { target: 'g.b', kind: 'suggest', cel: '(a == null ? 0.0 : a) * 3.0 + (rate == null ? 0.0 : rate)' },
          { target: 'a', kind: 'suggest', cel: 'has(g.b) ? g.b * 2.0 : 0.0' },
          { target: 'g', kind: 'visible', cel: 'show == true' },
          { target: 'fee', kind: 'computed', cel: '(a == null ? 0.0 : a) + (has(g.b) ? g.b : 0.0)' },
          { target: 'note', kind: 'required', cel: 'a > 10.0' },
        ],
      ),
      specVersion: '7',
    },
  },
  {
    // A group hidden as the form opens, holding a default and a suggestion, which the first pass
    // writes before its rules hide the group and its computed rules read before the hiding clears
    // it; read cleared, an absent group is `{}`, and every rule reading into it errs. A fee read
    // from both, a total from a quantity a person can empty, and a receipt required by the fee.
    // Against an engine whose computed rule keeps what it last wrote when it errs, the browser
    // stored a fee and required a receipt the replay did not (0251).
    name: 'a group hidden as the form opens, its default and suggestion read by rules that err once it is cleared',
    drafts: true,
    schema: {
      ...form(
        'opens-hidden',
        [
          { key: 'show', type: 'checkbox', label: 'Show' },
          {
            key: 'g',
            type: 'group',
            label: 'G',
            fields: [
              { key: 'code', type: 'text', label: 'Code', default: 'X123' },
              { key: 'copy', type: 'text', label: 'Copy' },
              { key: 'qty', type: 'number', label: 'Qty' },
            ],
          },
          { key: 'fee', type: 'number', label: 'Fee' },
          { key: 'total', type: 'number', label: 'Total' },
          { key: 'receipt', type: 'text', label: 'Receipt' },
        ],
        [
          { target: 'g.copy', kind: 'suggest', cel: "'Bern'" },
          { target: 'g', kind: 'visible', cel: 'show == true' },
          { target: 'fee', kind: 'computed', cel: "g.code == 'X123' ? 60.0 : (g.copy == 'Bern' ? 30.0 : 0.0)" },
          { target: 'total', kind: 'computed', cel: 'g.qty * 10.0' },
          { target: 'receipt', kind: 'required', cel: 'fee > 0.0' },
        ],
      ),
      specVersion: '7',
    },
  },
  {
    // A person's change of the country clears the canton chosen from the list it narrows, and the
    // town chosen from the canton's, in the browser alone (0253): the replay never writes as a
    // person and clears nothing, which agrees only because what the browser cleared is not sent.
    // A canton hidden and cleared by a rule, a fee and a requirement read from it, and a stop read
    // from a region a rule computes, which a rule's change does not clear on either side; against
    // an engine whose rules' writes cleared as a person's do, the replay, computing the region from
    // nothing as it opens, cleared a stop the browser sent. Walked from drafts too, whose pairs
    // need not match, and which neither side clears.
    name: 'a canton, a town and a stop chosen from lists the answers before them narrow, one computed, hidden and read by rules',
    drafts: true,
    schema: {
      ...form(
        'cascade',
        [
          { key: 'show', type: 'checkbox', label: 'Show' },
          { key: 'country', type: 'select', label: 'Country', options: CHOICES },
          { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons', optionsReads: ['country'], required: true },
          { key: 'town', type: 'select', label: 'Town', optionsSource: 'towns', optionsReads: ['canton'] },
          { key: 'region', type: 'text', label: 'Region' },
          { key: 'stop', type: 'select', label: 'Stop', optionsSource: 'stops', optionsReads: ['region', 'country'] },
          { key: 'fee', type: 'number', label: 'Fee' },
          { key: 'receipt', type: 'text', label: 'Receipt' },
        ],
        [
          { target: 'canton', kind: 'visible', cel: 'show == true' },
          { target: 'region', kind: 'computed', cel: "country == 'CH' ? 'Alps' : 'Plain'" },
          { target: 'fee', kind: 'computed', cel: "canton == 'ZH' ? 60.0 : 0.0" },
          { target: 'receipt', kind: 'required', cel: "town == 'ZH'" },
        ],
      ),
      specVersion: '7',
    },
  },
  {
    // In rows: a canton read from its own row's country and from a zone outside the rows, which
    // clears it in every row, and ticks read from the row's own ticks. A row added, moved by its
    // removal or emptied changes what a row reads without a person writing it, and clears nothing.
    name: 'rows whose lists read their own row and an answer outside the rows, ticks among them',
    schema: {
      ...form(
        'sites',
        [
          { key: 'zone', type: 'select', label: 'Zone', options: CHOICES },
          {
            key: 'sites',
            type: 'repeater',
            label: 'Sites',
            minItems: 1,
            maxItems: 3,
            fields: [
              { key: 'country', type: 'select', label: 'Country', options: CHOICES },
              { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons', optionsReads: ['sites[].country', 'zone'] },
              { key: 'services', type: 'selectboxes', label: 'Services', options: CHOICES },
              { key: 'slots', type: 'selectboxes', label: 'Slots', optionsSource: 'slots', optionsReads: ['sites[].services'] },
            ],
          },
        ],
        [],
      ),
      specVersion: '7',
    },
  },
]

/**
 * The answers a walk gives, by type: a few, chosen to meet the conditions above. An emptied number
 * among them, which a control writes as `null`: a computed rule reading one cannot be evaluated, and
 * until 0251 kept in the browser what it last wrote while the replay computed nothing. The walks
 * left it out as SAFETY-ANALYSIS A3's accepted residual; given it, the payment page, the list in a
 * group and the pair failed against that engine within their first walks, the first on the verdict.
 */
const answers: Partial<Record<FieldDef['type'], readonly unknown[]>> = {
  checkbox: [true, false],
  text: ['', 'X123', 'Bern'],
  number: [0, 2, 3, null],
  // A value no list offers among them, and an emptied list, which a control writes as null: an
  // answer a list reads changed to either clears what was chosen from it, and an emptied choice is
  // nothing to clear (0253).
  select: ['CH', 'DE', 'ZH', null],
  selectboxes: [[], ['CH'], ['CH', 'DE']],
}

interface Leaf {
  /** The field's path, or a row member's path inside its row. */
  readonly path: Path
  /** The list a row member belongs to. */
  readonly row?: Path
  readonly pool: readonly unknown[]
}

/** Every field a person can answer, a row's members under the list's path, and every list. Throws on a type it has no answers for, so a form cannot gain a field the walks quietly leave alone. */
function walkable(fields: readonly FieldDef[], parent: Path = [], row?: Path): { leaves: Leaf[]; lists: Path[] } {
  const leaves: Leaf[] = []
  const lists: Path[] = []
  for (const def of fields) {
    if (def.type === 'page' || def.type === 'group') {
      const inner = walkable(def.fields ?? [], def.type === 'group' ? [...parent, def.key] : parent, row)
      leaves.push(...inner.leaves)
      lists.push(...inner.lists)
    } else if (def.type === 'repeater') {
      lists.push([...parent, def.key])
      leaves.push(...walkable(def.fields ?? [], [], [...parent, def.key]).leaves)
    } else {
      const pool = answers[def.type]
      if (pool === undefined) throw new Error(`No answers for a ${def.type}: give the walks some before a form holds one.`)
      leaves.push({ path: [...parent, def.key], ...(row === undefined ? {} : { row }), pool })
    }
  }
  return { leaves, lists }
}

/** A step a person could take, in words a failure prints: a field's path and the answer, a list's path. */
type Step = { answer: string; value: unknown; row: number } | { add: string } | { remove: string; row: number }

const rowOf = fc.integer({ min: 0, max: 2 })

/** Walks over one form: answers to its fields and, where it has a list, rows added and removed. */
function walksOf(walk: { leaves: Leaf[]; lists: Path[] }): fc.Arbitrary<Step[]> {
  const wire = (path: Path): string => path.join('.')
  const answer = fc.oneof(
    ...walk.leaves.map((leaf) =>
      fc.record({
        answer: fc.constant(wire(leaf.row === undefined ? leaf.path : [...leaf.row, '[]', ...leaf.path])),
        value: fc.constantFrom(...leaf.pool),
        row: rowOf,
      }),
    ),
  )
  const lists = walk.lists.map(wire)
  const step: fc.Arbitrary<Step> =
    lists.length === 0
      ? answer
      : fc.oneof(
          { weight: 6, arbitrary: answer },
          { weight: 1, arbitrary: fc.record({ add: fc.constantFrom(...lists) }) },
          { weight: 1, arbitrary: fc.record({ remove: fc.constantFrom(...lists), row: rowOf }) },
        )
  // `size: 'max'` because fast-check's default size keeps an array to ten, well short of the
  // roads the forms are named for.
  return fc.array(step, { minLength: 1, maxLength: 30, size: 'max' })
}

/**
 * A draft to start a walk from: some answers from each field's pool, none for a field a computed rule
 * writes, which a browser would not send as an answer. Rows are not drafted.
 */
function draftsOf(walk: { leaves: Leaf[] }, schema: FormSchema): fc.Arbitrary<Record<string, unknown>> {
  const computed = new Set((schema.logic?.rules ?? []).filter((rule) => rule.kind === 'computed').map((rule) => rule.target))
  const leaves = walk.leaves.filter((leaf) => leaf.row === undefined && !computed.has(leaf.path.join('.')))
  return fc.tuple(...leaves.map((leaf) => fc.option(fc.constantFrom(...leaf.pool), { nil: undefined }))).map((values) => {
    const draft: Record<string, unknown> = {}
    leaves.forEach((leaf, index) => {
      if (values[index] === undefined) return
      let holder = draft
      for (const key of leaf.path.slice(0, -1)) holder = (holder[key as string] ??= {}) as Record<string, unknown>
      holder[leaf.path.at(-1) as string] = values[index]
    })
    return draft
  })
}

/** What a person could do now, or nothing: a field hidden, disabled or computed takes no answer, a row no button offers is not added. */
function take(engine: FormEngine, walk: { leaves: Leaf[]; lists: Path[] }, step: Step): void {
  const listAt = (wire: string): Path => walk.lists.find((list) => list.join('.') === wire)!
  if ('answer' in step) {
    const leaf = walk.leaves.find((each) => (each.row === undefined ? each.path : [...each.row, '[]', ...each.path]).join('.') === step.answer)!
    if (leaf.row !== undefined && step.row >= engine.rowCount(leaf.row)) return
    const path = leaf.row === undefined ? leaf.path : [...leaf.row, step.row, ...leaf.path]
    const snapshot = engine.getFieldSnapshot(path)
    if (!snapshot.visible || snapshot.disabled || snapshot.readOnly) return
    engine.setValue(path, step.value)
    return
  }
  const list = listAt('add' in step ? step.add : step.remove)
  if (!engine.getFieldSnapshot(list).visible) return
  if ('add' in step) {
    if (engine.canAddRow(list)) engine.addRow(list)
  } else if (step.row < engine.rowCount(list) && engine.canRemoveRow(list)) {
    engine.removeRow(list, step.row)
  }
}

/** Everything the two must agree on, read after a submit, so every field has been validated. */
function readings(engine: FormEngine): { accepted: boolean; errors: unknown; skipped: boolean[]; stored: unknown; fields: Record<string, Reading> } {
  const outcome = engine.submit()
  return {
    accepted: outcome.ok,
    errors: outcome.errors,
    skipped: engine.pages().map((each) => each.skipped),
    stored: engine.submission(),
    fields: Object.fromEntries(
      engine.fieldPaths().map((wire) => {
        const { value, visible, required, disabled } = engine.getFieldSnapshot(parsePath(wire))
        return [wire, { value, visible, required, disabled }]
      }),
    ),
  }
}

interface Reading {
  readonly value: unknown
  readonly visible: boolean
  readonly required: boolean
  readonly disabled: boolean
}

/** A value as text with every object's keys in one order: the two engines write keys in different orders. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, held: unknown) =>
    held !== null && typeof held === 'object' && !Array.isArray(held) ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => a.localeCompare(b))) : held,
  ) ?? 'undefined'

/**
 * Where the two disagree, as lines a failure prints. None is allowed. Until 0251 SAFETY-ANALYSIS A3
 * named one disagreement by design — a computed rule whose inputs are emptied kept in the browser
 * what it last wrote, while the replay computed nothing — and the walks were kept from reaching it
 * rather than allowed it, since allowing it let a computed field a pass behind in the browser, which
 * is a defect, through as the same thing (#358's, measured 2026-11-27). A computed rule that cannot
 * be worked out now holds nothing on either side, so the walks empty numbers too.
 */
function disagreements(
  browser: ReturnType<typeof readings>,
  replay: ReturnType<typeof readings>,
  sides: readonly [string, string] = ['browser', 'replay'],
): string[] {
  const lines: string[] = []
  const differ = (what: string, a: unknown, b: unknown): void => {
    if (canonical(a) !== canonical(b)) lines.push(`${what}: ${sides[0]} ${canonical(a)}, ${sides[1]} ${canonical(b)}`)
  }
  differ('accepted', browser.accepted, replay.accepted)
  differ('errors', browser.errors, replay.errors)
  differ('skipped pages', browser.skipped, replay.skipped)
  differ('stored', browser.stored, replay.stored)
  differ('fields shown', Object.keys(browser.fields), Object.keys(replay.fields))
  for (const [wire, seen] of Object.entries(browser.fields)) {
    const other = replay.fields[wire]
    if (other === undefined) continue
    differ(wire, seen, other)
  }
  return lines
}

describe('the replay of what the browser hands over, by random roads', () => {
  for (const { name, schema, drafts } of forms) {
    test(
      name,
      async () => {
        const walk = walkable(schema.model.fields)
        const start = drafts === true ? fc.option(draftsOf(walk, schema), { nil: undefined }) : fc.constant(undefined)
        await fc.assert(
          fc.property(walksOf(walk), start, (road, draft) => {
            const browser = createFormEngine({ schema, capabilities, ...(draft === undefined ? {} : { initialValue: draft }) })
            for (const step of road) take(browser, walk, step)
            // What reaches the server is a JSON body, not the browser's own object.
            const sent = JSON.parse(JSON.stringify(browser.value())) as unknown
            const replay = createFormEngine({ schema, initialValue: sent, capabilities, mode: 'server' })

            expect(disagreements(readings(browser), readings(replay))).toEqual([])
          }),
          { numRuns: 300 },
        )
        // Under coverage the slowest form took 25 seconds on a slow day of the machine CI runs on.
      },
      60_000,
    )
  }
})

/** A value with every row's `_id` taken out, at any depth. */
const withoutRowIds = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(withoutRowIds)
    : value !== null && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).flatMap(([key, held]) => (key === '_id' ? [] : [[key, withoutRowIds(held)]])))
      : value

/**
 * A body whose rows carry no `_id` is judged as the same body with them.
 *
 * The browser sends rows with ids, but a client of the HTTP API need not, and the engine gives a
 * row without one an id as it opens (`rows.adopt`). That write reaches the store's listener, which
 * runs a pass before the engine's own first one, so such a body is settled one pass further than
 * the browser's. A pass over answers the last one settled changes nothing, which is what this holds:
 * if the adopting pass ever filled a default, topped up a list or decided a rule the first pass then
 * did not undo, the same answers would be judged one way with ids and another without, and which one
 * would depend on a detail of the client nobody reads as an answer. Measured 2026-12-13: every form
 * above agreed at 1,000 runs, bodies with answers left out among them, and three of them failed
 * within a few runs against an adoption that kept a row's id and dropped its answers.
 */
describe('a body whose rows carry no ids replays as the same body with them', () => {
  for (const { name, schema, drafts } of forms) {
    test(
      name,
      async () => {
        const walk = walkable(schema.model.fields)
        const start = drafts === true ? fc.option(draftsOf(walk, schema), { nil: undefined }) : fc.constant(undefined)
        await fc.assert(
          fc.property(walksOf(walk), start, fc.nat(), (road, draft, leftOut) => {
            const browser = createFormEngine({ schema, capabilities, ...(draft === undefined ? {} : { initialValue: draft }) })
            for (const step of road) take(browser, walk, step)
            // A client of the API need not send all a browser does: each top-level answer is left out
            // where its bit is set, so a body can lack a default, a list's first rows or a hidden answer.
            const sent = JSON.parse(JSON.stringify(browser.value())) as Record<string, unknown>
            const body = Object.fromEntries(Object.entries(sent).filter((_, index) => Math.floor(leftOut / 2 ** index) % 2 === 0))
            const withIds = createFormEngine({ schema, initialValue: body, capabilities, mode: 'server' })
            const withNone = createFormEngine({ schema, initialValue: withoutRowIds(body), capabilities, mode: 'server' })

            // The ids themselves differ, minted on one side and sent on the other, so both readings lose them.
            const read = (engine: FormEngine) => withoutRowIds(readings(engine)) as ReturnType<typeof readings>
            expect(disagreements(read(withIds), read(withNone), ['with ids', 'without'])).toEqual([])
          }),
          { numRuns: 100 },
        )
      },
      60_000,
    )
  }
})

/** Every list's rows in `value`, at any depth, as the lists that hold them, in one order. */
function listsOf(value: unknown): Array<Array<Record<string, unknown>>> {
  if (Array.isArray(value)) {
    const rows = value.filter((held): held is Record<string, unknown> => held !== null && typeof held === 'object' && !Array.isArray(held))
    return [...(rows.length === 0 ? [] : [rows]), ...value.flatMap(listsOf)]
  }
  return value !== null && typeof value === 'object' ? Object.values(value).flatMap(listsOf) : []
}

/** `value` with each row's `_id`, counted in one order at any depth, kept where `kept` has its bit set. */
function withSomeRowIds(value: unknown, kept: number): unknown {
  let row = 0
  const walk = (held: unknown, isRow: boolean): unknown => {
    if (Array.isArray(held)) return held.map((each) => walk(each, true))
    if (held === null || typeof held !== 'object') return held
    const keep = !isRow || Math.floor(kept / 2 ** row++) % 2 === 1
    return Object.fromEntries(Object.entries(held).flatMap(([key, inner]) => (key === '_id' && !keep ? [] : [[key, walk(inner, false)]])))
  }
  return walk(value, false)
}

/**
 * A stored record opened read-only holds what was stored, and nothing else but an id for a row
 * stored without one (0258).
 *
 * The record is what a browser hands over at the end of a walk, as a client of the API might send
 * it — answers left out, a computed one among them, rows with their ids or without — and, where a
 * rule computes a field, a value of its type the rule may not make of the answers now: a record
 * stored under a rule since changed, or worked out on another day. Rows carry their ids, none, or
 * some and not others. A view that ran the computed
 * rules again showed what they make of the answers today instead, and filled a computed field the
 * record left out; a host saving what the form held after showing it stored that. Against that
 * view this failed on 2026-12-13 for every form here with a computed rule, nine of them; the five
 * without one hold either way. `read-only-form.test.ts` holds the viewer's clock and a hidden
 * branch, which no form here reaches by name.
 */
describe('a record opened read-only holds what was stored', () => {
  for (const { name, schema, drafts } of forms) {
    test(
      name,
      async () => {
        const walk = walkable(schema.model.fields)
        const start = drafts === true ? fc.option(draftsOf(walk, schema), { nil: undefined }) : fc.constant(undefined)
        const wireOf = (leaf: Leaf): string => (leaf.row === undefined ? leaf.path.join('.') : `${leaf.row.join('.')}[].${leaf.path.join('.')}`)
        // Each field a rule computes, with a value of its own type the rule may not make of the answers.
        const computedLeaves = (schema.logic?.rules ?? [])
          .filter((rule) => rule.kind === 'computed')
          .map((rule) => walk.leaves.find((leaf) => wireOf(leaf) === rule.target)!)
        const stale = fc.tuple(...computedLeaves.map((leaf) => fc.option(fc.constantFrom(...leaf.pool), { nil: undefined })))
        await fc.assert(
          fc.property(
            walksOf(walk),
            start,
            fc.nat(),
            fc.oneof(fc.constant(0), fc.constant(2 ** 31 - 1), fc.nat()),
            stale,
            (road, draft, leftOut, kept, staleValues) => {
              const browser = createFormEngine({ schema, capabilities, ...(draft === undefined ? {} : { initialValue: draft }) })
              for (const step of road) take(browser, walk, step)
              const sent = JSON.parse(JSON.stringify(browser.value())) as Record<string, unknown>
              let body: unknown = Object.fromEntries(Object.entries(sent).filter((_, index) => Math.floor(leftOut / 2 ** index) % 2 === 0))
              computedLeaves.forEach((leaf, index) => {
                if (staleValues[index] === undefined) return
                for (const path of instancePaths(body, wireOf(leaf))) body = setAt(body, path, staleValues[index])
              })
              // Every row's id, none, or some rows' and not others', as a client of the API might send them.
              body = withSomeRowIds(body, kept)

              const held = createFormEngine({ schema, initialValue: body, capabilities, readOnly: true }).value()

              // The body, every id it was handed where it was handed, and one minted for each row without,
              // none of them the same as another in its list.
              expect(withoutRowIds(held)).toEqual(withoutRowIds(body))
              const handed = listsOf(body)
                .flat()
                .map((row) => row._id)
              listsOf(held)
                .flat()
                .forEach((row, index) => {
                  expect(typeof row._id).toBe('string')
                  if (handed[index] !== undefined) expect(row._id).toBe(handed[index])
                })
              for (const rows of listsOf(held)) expect(new Set(rows.map((row) => row._id)).size).toBe(rows.length)
            },
          ),
          { numRuns: 100 },
        )
      },
      60_000,
    )
  }
})

/**
 * A rule reading an answer that a hiding clears in the same pass (0247), the road the walks above
 * found on 2026-11-27. The rules of a pass read the answers as the pass began, and a `visible`
 * rule's clear reaches the store, not what the pass reads; so the pass runs again over the answer
 * cleared, as it does over a default filled or a list topped up. Without that, whatever the cleared
 * answer decided stayed decided in the browser while the replay started without it — both ways
 * round, and in one of them the server refused what the browser sent, with an error on a field the
 * browser did not show.
 */
describe('a rule reading an answer a hiding clears in the same pass', () => {
  const replayOf = (schema: FormSchema, browser: FormEngine): FormEngine =>
    createFormEngine({ schema, initialValue: JSON.parse(JSON.stringify(browser.value())) as unknown, capabilities, mode: 'server' })

  /** Ticks the box, gives the answer it shows, then unticks it, which hides the answer and clears it. */
  const clearedBy = (schema: FormSchema): FormEngine => {
    const browser = createFormEngine({ schema, capabilities })
    browser.setValue(['hasDetails'], true)
    browser.setValue(['notes'], 'X123')
    browser.setValue(['hasDetails'], false)
    return browser
  }

  test('a field the cleared answer showed is hidden with it, so the browser does not refuse what the server accepts', () => {
    const schema = form(
      'details',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes' },
        { key: 'extra', type: 'text', label: 'Extra', required: true },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'extra', kind: 'visible', cel: "notes == 'X123'" },
      ],
    )
    const browser = clearedBy(schema)
    const replay = replayOf(schema, browser)

    expect(browser.value()).toEqual({ hasDetails: false })
    expect(browser.getFieldSnapshot(['extra']).visible).toBe(false)
    expect(browser.submit().ok).toBe(true)
    expect(replay.getFieldSnapshot(['extra']).visible).toBe(false)
    expect(replay.submit().ok).toBe(true)
  })

  test('a value computed from the cleared answer is computed without it, so the browser shows what the server stores', () => {
    const schema = form(
      'fee',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes' },
        { key: 'fee', type: 'number', label: 'Fee' },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'fee', kind: 'computed', cel: "notes == 'X123' ? 60.0 : 0.0" },
      ],
    )
    const browser = clearedBy(schema)
    const replay = replayOf(schema, browser)

    expect(browser.value()).toEqual({ hasDetails: false, fee: 0 })
    expect(replay.value()).toEqual({ hasDetails: false, fee: 0 })
  })

  test('a field the cleared answer hid is shown again, so the browser refuses what the server would, on a field it shows', () => {
    // The direction that cost the person: the browser accepted and sent, and the server answered
    // with an error on a field the browser did not show, so there was nothing for them to answer.
    const schema = form(
      'withdrawn',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes' },
        { key: 'extra', type: 'text', label: 'Extra', required: true },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'extra', kind: 'visible', cel: "notes != 'X123'" },
      ],
    )
    const browser = clearedBy(schema)
    const replay = replayOf(schema, browser)

    expect(browser.getFieldSnapshot(['extra']).visible).toBe(true)
    expect(browser.submit()).toMatchObject({ ok: false, errors: { extra: ['required'] } })
    expect(replay.submit()).toMatchObject({ ok: false, errors: { extra: ['required'] } })
  })

  test('a field the cleared answer made optional is required again, so the browser refuses it empty as the server does', () => {
    // The same direction, on a field the browser did show: the person could answer it once the
    // server said so, which is why A2 told the two apart.
    const schema = form(
      'optional',
      [
        { key: 'hasDetails', type: 'checkbox', label: 'Add details' },
        { key: 'notes', type: 'text', label: 'Notes' },
        { key: 'extra', type: 'text', label: 'Extra' },
      ],
      [
        { target: 'notes', kind: 'visible', cel: 'hasDetails == true' },
        { target: 'extra', kind: 'required', cel: "notes != 'X123'" },
      ],
    )
    const browser = clearedBy(schema)
    const replay = replayOf(schema, browser)

    expect(browser.getFieldSnapshot(['extra'])).toMatchObject({ visible: true, required: true })
    expect(browser.submit()).toMatchObject({ ok: false, errors: { extra: ['required'] } })
    expect(replay.submit()).toMatchObject({ ok: false, errors: { extra: ['required'] } })
  })
})
