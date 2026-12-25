import { describe, expect, test, vi } from 'vitest'
import { compile } from '@formancy/expressions'
import type * as Expressions from '@formancy/expressions'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import type { FormEngine } from './engine-contract.js'
import { GraphCycleError } from './graph.js'
import { parsePath } from './path.js'
import type { Path } from './path.js'
import { preparationFor, prepareForm } from './prepared-form.js'

/**
 * A document's rules compiled once, and shared by every engine built from it (0260).
 *
 * Every `createFormEngine` compiled every rule of its document again, so a host building many
 * engines over one document — a server validating a batch of submissions, a list of records each
 * calculated, a review screen per record — paid the compilation once per engine.
 */
const CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

// `compile` counted, and still compiling: the count is the claim, and a stub would let an engine
// that compiled nothing pass it.
vi.mock('@formancy/expressions', async (importOriginal) => {
  const actual = await importOriginal<typeof Expressions>()
  return { ...actual, compile: vi.fn(actual.compile) }
})

/** A computed field at the top and one in every row. */
const order: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'price', type: 'number' },
      { key: 'qty', type: 'number' },
      { key: 'total', type: 'number' },
      {
        key: 'items',
        type: 'repeater',
        fields: [
          { key: 'amount', type: 'number' },
          { key: 'lineTotal', type: 'number' },
        ],
      },
    ],
  },
  logic: {
    rules: [
      { target: 'total', kind: 'computed', cel: 'price * qty' },
      { target: 'items[].lineTotal', kind: 'computed', cel: 'item.amount * 2.0' },
    ],
  },
}

/** Litres and cubic metres, each suggested from the other: the one loop the order allows (0250). */
const pair: FormSchema = {
  specVersion: '7',
  id: 'pair',
  title: 'Pair',
  model: {
    fields: [
      { key: 'litres', type: 'number' },
      { key: 'cubic', type: 'number' },
    ],
  },
  logic: {
    rules: [
      { target: 'cubic', kind: 'suggest', cel: 'litres / 1000.0' },
      { target: 'litres', kind: 'suggest', cel: 'cubic * 1000.0' },
    ],
  },
}

/** A rule of every kind that is an expression, a skip and a row rule among them, and one that runs only on the server. */
const everyKind: FormSchema = {
  specVersion: '7',
  id: 'every-kind',
  title: 'Every kind',
  model: {
    fields: [
      {
        key: 'first',
        type: 'page',
        fields: [
          { key: 'price', type: 'number' },
          { key: 'qty', type: 'number' },
          { key: 'total', type: 'number' },
          { key: 'note', type: 'text' },
          {
            key: 'status',
            type: 'select',
            options: [
              { value: 'draft', label: 'Draft' },
              { value: 'rejected', label: 'Rejected' },
            ],
          },
          {
            key: 'items',
            type: 'repeater',
            fields: [
              { key: 'amount', type: 'number' },
              { key: 'lineTotal', type: 'number' },
            ],
          },
        ],
      },
      { key: 'second', type: 'page', fields: [{ key: 'remark', type: 'text' }] },
    ],
  },
  logic: {
    rules: [
      { target: 'total', kind: 'computed', cel: 'price * qty' },
      { target: 'items[].lineTotal', kind: 'computed', cel: 'item.amount * 2.0' },
      { target: 'note', kind: 'suggest', cel: "'none'" },
      { target: 'remark', kind: 'required', cel: 'qty == null' },
      { target: 'price', kind: 'validate', cel: 'price == null || price >= 0.0', code: 'negative', runsOn: 'server' },
      { target: 'second', kind: 'skip', cel: 'qty == null' },
      { target: 'status', kind: 'offered', option: 'rejected', cel: 'qty != null' },
    ],
  },
}

/** What a renderer and a host read of an engine: every field's and every list's snapshot, the pages, and the answers. */
function seen(engine: FormEngine): unknown {
  const snapshots = Object.fromEntries([...engine.fieldPaths(), ...engine.repeaterPaths()].map((wire) => [wire, engine.getFieldSnapshot(parsePath(wire))]))
  return { snapshots, pages: engine.pages(), value: engine.value() }
}

/** What a call threw, as the message a host would read. */
function refusal(build: () => unknown): string | undefined {
  try {
    build()
    return undefined
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/** The refusal of a prepared form an engine may not be built from, whichever way it is wrong. */
const NOT_ITS_OWN = /a prepared form prepareForm did not make from this schema object/

describe('an engine built from a prepared form is the engine that prepares its own', () => {
  test.each<[string, FormSchema, unknown, Array<[Path, unknown]>, object]>([
    [
      'the computed order',
      order,
      { items: [{ amount: 1 }] },
      [
        [['price'], 2],
        [['qty'], 3],
        [['items', 0, 'amount'], 4],
        [['total'], 999],
      ],
      { value: { price: 2, qty: 3, total: 6, items: [{ amount: 4, lineTotal: 8 }] } },
    ],
    [
      'the suggested pair',
      pair,
      undefined,
      [
        [['litres'], 5000],
        [['cubic'], 7],
        [['litres'], 1000],
      ],
      { value: { litres: 1000, cubic: 1 } },
    ],
    [
      'a rule of every kind, the page walked past, then not, then again',
      everyKind,
      undefined,
      [
        [['price'], 4],
        [['qty'], null],
        [['qty'], 2],
        [['items'], [{ amount: 5 }]],
        [['qty'], null],
      ],
      {
        value: { price: 4, note: 'none', items: [{ amount: 5, lineTotal: 10 }] },
        pages: [
          { key: 'first', skipped: false },
          { key: 'second', skipped: true },
        ],
        snapshots: { total: { value: undefined }, remark: { required: true, visible: false }, status: { withdrawn: ['rejected'] } },
      },
    ],
  ])('%s, over the same writes, after another engine has used it', (_, schema, initialValue, writes, settled) => {
    // What the rules compute is held by every engine test there is, since every engine prepares
    // its document; this holds that sharing a prepared form changes nothing. One holding anything
    // of an engine's — an answer, a pass's state, a list sorted in place — would hand it to the
    // next engine built from it: a batch would store what the record before it computed, and a page
    // would be walked past, or not, against what the form showed.
    const options = { schema, capabilities: CLOCK, ...(initialValue === undefined ? {} : { initialValue }) }
    const prepared = prepareForm(schema)
    const used = createFormEngine({ ...options, prepared })
    for (const [path, value] of writes) used.setValue(path, value)
    used.validate()

    const own = createFormEngine(options)
    const shared = createFormEngine({ ...options, prepared })
    expect(seen(shared)).toEqual(seen(own))
    for (const [path, value] of writes) {
      own.setValue(path, value)
      shared.setValue(path, value)
      expect(seen(shared)).toEqual(seen(own))
    }
    // And both computed something, so the agreement is not two engines that ran no rules.
    expect(seen(shared)).toMatchObject(settled)
  })
})

describe('a prepared form is compiled once', () => {
  test('fifty engines from one prepared form compile each rule once, not fifty times', () => {
    // The cost this removes, counted: an engine that compiled its own rules beside the prepared form
    // it was handed would build every engine right, and a batch would go on paying the compilation
    // per engine. The skip is in it because a page's rule is compiled too, and was compiled per engine.
    vi.mocked(compile).mockClear()

    const prepared = prepareForm(everyKind)
    for (let record = 0; record < 50; record++) {
      createFormEngine({ schema: everyKind, prepared, capabilities: CLOCK, initialValue: { price: record } })
    }

    const compiled = vi.mocked(compile).mock.calls.map(([source]) => source)
    expect(compiled.sort()).toEqual((everyKind.logic?.rules ?? []).map((rule) => rule.cel).sort())
  })
})

describe('a prepared form belongs to the schema object it was made from', () => {
  test('an edited copy of the document is refused', () => {
    // A host that keeps the prepared form when the document changes would run the old rules against
    // the new fields: an engine that opens, and computes what the previous version said.
    const edited: FormSchema = { ...order, logic: { rules: [{ target: 'total', kind: 'computed', cel: 'price + qty' }] } }

    expect(() => createFormEngine({ schema: edited, prepared: prepareForm(order), capabilities: CLOCK })).toThrow(NOT_ITS_OWN)
  })

  test('and so is a copy equal in every property', () => {
    // Identity, not content. A comparison by content would accept this copy and walk the whole
    // document for every engine to do it, and it is no safer: a document edited in place after it
    // was prepared compares equal to itself either way.
    const copy = JSON.parse(JSON.stringify(order)) as FormSchema

    expect(copy).toEqual(order)
    expect(() => createFormEngine({ schema: copy, prepared: prepareForm(order), capabilities: CLOCK })).toThrow(NOT_ITS_OWN)
  })

  test('a lookalike prepareForm did not make is refused, by the compiler and when it runs', () => {
    // `{ schema }` written by hand carries no compiled rules. A structural type would accept it, and
    // the engine would fail with a TypeError that names nothing the host did. The directive holds
    // the type's brand: without it, `{ schema }` compiles and the directive is unused (TS2578). The
    // refusal at run time is for a JavaScript host, or one that casts, which the compiler cannot stop.
    // @ts-expect-error -- a PreparedForm is branded, so only prepareForm makes one
    expect(() => createFormEngine({ schema: order, prepared: { schema: order }, capabilities: CLOCK })).toThrow(NOT_ITS_OWN)
  })

  test('its schema cannot be swapped once it is prepared', () => {
    // The identity check reads `prepared.schema`: a prepared form whose schema was reassigned to the
    // next document would pass it, and carry the first document's rules into the second.
    const prepared = prepareForm(order)

    expect(Reflect.set(prepared, 'schema', pair)).toBe(false)
    expect(prepared.schema).toBe(order)
  })

  test('a document edited in place after it was prepared runs the rules it was prepared with', () => {
    // The cost the identity check does not cover, pinned so the record's statement of it stays true:
    // the same object passes, whatever was written into it since. A host that edits a document in
    // place prepares it again; one that keeps the old prepared form computes the old rule.
    const document = JSON.parse(JSON.stringify(order)) as FormSchema
    const prepared = prepareForm(document)
    document.logic!.rules[0]!.cel = 'price + qty'
    const answers = { initialValue: { price: 2, qty: 3 }, capabilities: CLOCK }

    expect(createFormEngine({ schema: document, prepared, ...answers }).value()).toMatchObject({ total: 6 })
    expect(createFormEngine({ schema: document, ...answers }).value()).toMatchObject({ total: 5 })
  })
})

describe('prepareForm refuses what createFormEngine refuses, in the same words', () => {
  const fields = order.model.fields
  const refused: Record<string, FormSchema> = {
    'a rule that does not compile': { ...order, logic: { rules: [{ target: 'total', kind: 'computed', cel: 'prise * qty' }] } },
    'a cycle': {
      ...order,
      logic: {
        rules: [
          { target: 'total', kind: 'computed', cel: 'qty * 2.0' },
          { target: 'qty', kind: 'computed', cel: 'total / 2.0' },
        ],
      },
    },
    'a row rule that does not compile': { ...order, logic: { rules: [{ target: 'items[].lineTotal', kind: 'computed', cel: 'prise * 2.0' }] } },
    'a row rule on a field that is not a repeater': { ...order, logic: { rules: [{ target: 'price[].x', kind: 'computed', cel: '1.0' }] } },
    'a top-level field a row rule reserves': {
      ...order,
      model: { fields: [...fields, { key: 'item', type: 'text' }] },
      logic: { rules: [{ target: 'items[].lineTotal', kind: 'computed', cel: 'item.amount * 2.0' }] },
    },
    // With a rule beside it that compiles: a document whose only rule is a skip was never asked for
    // capabilities before this change, and is the subject of skip.test.ts.
    'a skip that does not compile': {
      ...order,
      model: { fields: [{ key: 'only', type: 'page', fields }] },
      logic: {
        rules: [
          { target: 'total', kind: 'computed', cel: 'price * qty' },
          { target: 'only', kind: 'skip', cel: 'prise == null' },
        ],
      },
    },
    'a call the version the document declares does not have': {
      ...order,
      specVersion: '6',
      logic: { rules: [{ target: 'total', kind: 'visible', cel: 'roundSignificant(dec("1.25"), 2) > dec("1")' }] },
    },
  }

  test.each(Object.entries(refused))('%s', (_, schema) => {
    // A host that prepares a document before it builds any engine learns there what is wrong with
    // it. A refusal that differed from the engine's would name another problem, or none, and the
    // document would fail later, on the first engine.
    const fromEngine = refusal(() => createFormEngine({ schema, capabilities: CLOCK }))

    expect(fromEngine).toBeDefined()
    expect(refusal(() => prepareForm(schema))).toBe(fromEngine)
  })

  test('a cycle is the GraphCycleError the engine throws', () => {
    // Hosts catch the cycle by its class to show the trace; a plain Error from prepareForm would
    // fall through their handler.
    expect(() => prepareForm(refused['a cycle']!)).toThrow(GraphCycleError)
  })

  /** A field shown in a shuffled order, which needs `random()` and so a capabilities source. */
  const shuffled: FieldDef = { key: 'size', type: 'radio', shuffle: true, options: [{ value: 's', label: 'S' }] }
  const withShuffle = (schema: FormSchema): FormSchema => ({ ...schema, model: { fields: [...schema.model.fields, shuffled] } })

  test.each(
    Object.entries(refused).flatMap(([name, schema]) => [
      [`${name}, without a capabilities source`, schema],
      [`${name}, with a shuffled field and without a capabilities source`, withShuffle(schema)],
    ]),
  )('%s, is refused for what preparing it refuses', (_, schema) => {
    // The order moved here: an engine prepares its document before it asks for the capabilities its
    // rules or a shuffled field need, as prepareForm, which is handed none, must. A host building an
    // engine without them is told what is wrong with the document, in prepareForm's words, rather
    // than to supply a capabilities source for a document no engine can open; an engine asking first
    // would say the opposite of what preparing the same document says.
    const fromEngine = refusal(() => createFormEngine({ schema }))

    expect(fromEngine).toBeDefined()
    expect(fromEngine).not.toMatch(/capabilities source/)
    expect(fromEngine).toBe(refusal(() => prepareForm(schema)))
  })

  /** A skip that does not compile, with something else the engine refuses as it is built. */
  const skipping = refused['a skip that does not compile']!
  test.each<[string, FormSchema, object]>([
    [
      'a default its field refuses',
      { ...skipping, model: { fields: [{ key: 'only', type: 'page', fields: [...fields, { key: 'count', type: 'number', min: 1, default: 0 }] }] } },
      { capabilities: CLOCK },
    ],
    ['a form opened read-only on the server', skipping, { capabilities: CLOCK, readOnly: true, mode: 'server' }],
  ])('a skip that does not compile, beside %s, is refused for the skip', (_, schema, options) => {
    // The order moved here too, for a skip alone: skips were compiled after the engine had refused a
    // default and a read-only form on the server, and they now compile with the other rules, which
    // already came before both. A skip that cannot compile is the document's problem, said in
    // prepareForm's words whatever the engine is handed.
    const fromEngine = refusal(() => createFormEngine({ schema, ...options }))

    expect(fromEngine).toMatch(/Rule on "only" \(skip\)/)
    expect(fromEngine).toBe(refusal(() => prepareForm(schema)))
  })

  test.each<[string, FormSchema, object, RegExp]>([
    [
      'a form id the ids refuse, beside a rule that does not compile',
      refused['a rule that does not compile']!,
      { formId: 'two words', capabilities: CLOCK },
      /whitespace/,
    ],
    [
      'a default its field refuses, beside a rule that does not compile',
      { ...refused['a rule that does not compile']!, model: { fields: [...fields, { key: 'count', type: 'number', min: 1, default: 0 }] } },
      { capabilities: CLOCK },
      /prise/,
    ],
    [
      'a form opened read-only on the server, with a rule that does not compile',
      refused['a rule that does not compile']!,
      { capabilities: CLOCK, readOnly: true, mode: 'server' },
      /prise/,
    ],
  ])('and nothing else moved: %s', (_, schema, options, first) => {
    // What the order did not change, pinned so that the record's account of what moved stays the
    // whole account: a form id is still refused before the document is read, as the argument it is,
    // and a rule that is not a skip was already refused before a default or the server's refusal of
    // a read-only form.
    expect(refusal(() => createFormEngine({ schema, ...options }))).toMatch(first)
  })
})

describe('what a prepared form shares, and what stays with each engine', () => {
  test('two engines from one prepared form keep their own answers and their own side', () => {
    // A prepared form holding a value or a mode would hand one record's answers, or one side's
    // rules, to the next engine built from it; one document is filled on the client and replayed on
    // the server.
    const prepared = prepareForm(everyKind)
    const client = createFormEngine({ schema: everyKind, prepared, capabilities: CLOCK })
    const server = createFormEngine({ schema: everyKind, prepared, capabilities: CLOCK, mode: 'server' })

    client.setValue(['price'], -1)
    client.setValue(['qty'], 2)
    server.setValue(['price'], -1)

    expect(client.value()).toMatchObject({ price: -1, qty: 2, total: -2 })
    expect(server.value()).not.toHaveProperty('qty')
    expect(client.validate().errors['price']).toBeUndefined()
    expect(server.validate().errors['price']).toEqual(['negative'])
  })

  test('two engines from one prepared form withdraw options by their own answers', () => {
    // What an offered rule decided, held by the prepared form, would withdraw an option from one
    // record because of another record's answers, and keep it on offer where the rule says not to.
    const prepared = prepareForm(everyKind)
    const one = createFormEngine({ schema: everyKind, prepared, capabilities: CLOCK })
    const two = createFormEngine({ schema: everyKind, prepared, capabilities: CLOCK })

    one.setValue(['qty'], 2)

    expect(one.getFieldSnapshot(['status']).withdrawn).toEqual([])
    expect(two.getFieldSnapshot(['status']).withdrawn).toEqual(['rejected'])
  })

  test('a form opened read-only and one opened to edit share one prepared form, built in either order', () => {
    // A read-only engine runs no computed rule (0258), at run time and not by leaving the rule out
    // of what it compiled: a prepared form made, or first used, for a view and missing the computed
    // rules would hand the editable engine after it a total nobody works out, and one made for
    // editing would make the view work the stored total out again.
    const prepared = prepareForm(order)
    const stored = { price: 2, qty: 3, total: 99 }
    const viewer = () => createFormEngine({ schema: order, prepared, capabilities: CLOCK, readOnly: true, initialValue: stored })
    const editor = () => createFormEngine({ schema: order, prepared, capabilities: CLOCK, initialValue: stored })

    expect(viewer().value()).toMatchObject({ total: 99 })
    expect(editor().value()).toMatchObject({ total: 6 })
    expect(viewer().value()).toMatchObject({ total: 99 })
  })

  test('an engine from a prepared form still asks for its own capabilities', () => {
    // The capabilities are the engine's: a prepared form that answered for them would let an engine
    // read a clock nobody injected, and the server could not replay what it computed.
    expect(() => createFormEngine({ schema: order, prepared: prepareForm(order) })).toThrow(/needs capabilities with now\(\)/)
  })

  test.each([
    ['a rule of every kind', everyKind],
    ['a pair', pair],
  ])('what it shares is frozen, so an engine writing into it throws rather than changing the rest: %s', (_, schema) => {
    // Many engines read one preparation. A write into it — a list sorted in place, a node given a
    // property — would change every other engine built from it, silently; frozen, it throws at the
    // write. Read from the preparation itself, so a list added to it later is held to this too. The
    // maps are read-only by type, which is as far as freezing reaches for a Map.
    const preparation = preparationFor(schema, prepareForm(schema))
    const owned = Object.entries(preparation).filter(([, value]) => !(value instanceof Map))
    const entries = owned.flatMap(([name, value]) =>
      Array.isArray(value) ? value.map((entry: unknown, index) => [`${name}[${String(index)}]`, entry] as const) : [],
    )

    expect(Object.isFrozen(preparation)).toBe(true)
    expect(entries.length).toBeGreaterThan(0)
    for (const [name, value] of [...owned, ...entries]) expect([name, Object.isFrozen(value)]).toEqual([name, true])
  })
})
