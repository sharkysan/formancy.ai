import { describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import type { FormEngine, FormEngineOptions } from './engine-contract.js'

/**
 * A person changing an answer that a list from a source reads clears the answer chosen from that
 * list, as cascading selects do (0253).
 *
 * The list for the new answers is another list: a canton of Switzerland left standing under Germany
 * is the field's answer while the control offers Germany's cantons around it, and the person finds
 * out at submission, where a source reading the answers refuses it — or never, where the adapter
 * ignores them (0252). Only a person's write clears. A rule's, a value handed over and the server's
 * replay of it clear nothing, which is what keeps the replay judging what the browser sent.
 */
const FIXED_CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-12-12', random: () => 0.5 }

function formWith(fields: FieldDef[], rules: LogicRule[] = []): FormSchema {
  return { specVersion: '7', id: 'delivery', title: 'Delivery', model: { fields }, logic: { rules } }
}

function engineFor(schema: FormSchema, options?: Partial<FormEngineOptions>): FormEngine {
  return createFormEngine({ schema, capabilities: FIXED_CLOCK, ...options })
}

const COUNTRY: FieldDef = {
  key: 'country',
  type: 'select',
  options: [
    { value: 'CH', label: 'Switzerland' },
    { value: 'DE', label: 'Germany' },
  ],
}
const CANTON: FieldDef = { key: 'canton', type: 'select', optionsSource: 'cantons', optionsReads: ['country'] }
const TOWN: FieldDef = { key: 'town', type: 'select', optionsSource: 'towns', optionsReads: ['canton'] }
const NOTE: FieldDef = { key: 'note', type: 'text' }

/** Country, canton, town: each list narrowed by the answer before it. */
const cascade = formWith([COUNTRY, CANTON, TOWN, NOTE])

/** The answers chosen as a person chooses them, one after another. */
function chosen(schema: FormSchema, answers: ReadonlyArray<readonly [Array<string | number>, unknown]>): FormEngine {
  const engine = engineFor(schema)
  for (const [path, value] of answers) engine.setValue(path, value)
  return engine
}

/** The answers without the ids the engine gives rows (0218), which say nothing about what was cleared. */
const answers = (engine: FormEngine): unknown => JSON.parse(JSON.stringify(engine.value(), (key, held: unknown) => (key === '_id' ? undefined : held)))

const swiss = (): FormEngine =>
  chosen(cascade, [
    [['country'], 'CH'],
    [['canton'], 'ZH'],
    [['town'], 'Winterthur'],
  ])

describe('a person changing an answer a list reads', () => {
  test('clears the answer chosen from the list', () => {
    // Zürich stayed the canton under Germany: the list offered Germany's cantons around an answer
    // that was none of them, and the server refused it at submission, the first the person heard.
    const engine = chosen(formWith([COUNTRY, CANTON]), [
      [['country'], 'CH'],
      [['canton'], 'ZH'],
    ])

    engine.setValue(['country'], 'DE')

    expect(engine.value()).toEqual({ country: 'DE' })
    expect(engine.getFieldSnapshot(['canton']).value).toBeUndefined()
  })

  test('clears it when the answer read is in a group', () => {
    // A path into a group is written as the document writes it, `address.country`: a clearing that
    // compared top-level names would see the group's other fields change it too, or nothing at all.
    const schema = formWith([
      { key: 'address', type: 'group', fields: [COUNTRY, { key: 'street', type: 'text' }] },
      { ...CANTON, optionsReads: ['address.country'] },
    ])
    const engine = chosen(schema, [
      [['address', 'country'], 'CH'],
      [['canton'], 'ZH'],
    ])

    engine.setValue(['address', 'street'], 'Bahnhofstrasse 1')
    expect(engine.getFieldSnapshot(['canton']).value).toBe('ZH')

    engine.setValue(['address', 'country'], 'DE')
    expect(engine.value()).toEqual({ address: { country: 'DE', street: 'Bahnhofstrasse 1' } })
  })

  test('clears it only in the row whose answer changed', () => {
    // Each row's canton is narrowed by its own row's country (0252). Clearing every row's canton
    // when one row's country changed would take answers nobody's change made stale.
    const schema = formWith([{ key: 'sites', type: 'repeater', fields: [COUNTRY, { ...CANTON, optionsReads: ['sites[].country'] }] }])
    const engine = engineFor(schema, {
      initialValue: {
        sites: [
          { country: 'CH', canton: 'ZH' },
          { country: 'CH', canton: 'BE' },
        ],
      },
    })

    engine.setValue(['sites', 1, 'country'], 'DE')

    expect(answers(engine)).toEqual({ sites: [{ country: 'CH', canton: 'ZH' }, { country: 'DE' }] })
  })

  test('clears it in a row the write adds past the end of the list', () => {
    // A write to the second row of an empty list adds the row (0182), as a scenario's
    // `sites[1].country` does, and leaves no first row. A clearing that read every place in the
    // list met that gap as a row with no path and threw, so the write never happened.
    const schema = formWith([{ key: 'sites', type: 'repeater', fields: [COUNTRY, { ...CANTON, optionsReads: ['sites[].country'] }] }])
    const engine = engineFor(schema)

    engine.setValue(['sites', 1, 'country'], 'CH')
    engine.setValue(['sites', 1, 'canton'], 'ZH')
    expect(engine.getFieldSnapshot(['sites', 1, 'canton']).value).toBe('ZH')

    engine.setValue(['sites', 1, 'country'], 'DE')
    expect(engine.getFieldSnapshot(['sites', 1, 'canton']).value).toBeUndefined()
    expect(engine.getFieldSnapshot(['sites', 1, 'country']).value).toBe('DE')
  })

  test('clears it in every row when the answer read is outside the rows', () => {
    // A room list read by every row from one answer at the top is every row's list: a clearing
    // that looked only at the row written, or only at the first row, would leave the rest standing.
    const schema = formWith([COUNTRY, { key: 'sites', type: 'repeater', fields: [{ key: 'name', type: 'text' }, CANTON] }])
    const engine = engineFor(schema, {
      initialValue: {
        country: 'CH',
        sites: [
          { name: 'Head office', canton: 'ZH' },
          { name: 'Depot', canton: 'BE' },
        ],
      },
    })

    engine.setValue(['country'], 'DE')

    expect(answers(engine)).toEqual({ country: 'DE', sites: [{ name: 'Head office' }, { name: 'Depot' }] })
  })

  test('clears what was chosen from it in turn, whatever order the document declares them in', () => {
    // Clearing the canton changes what the town's list reads, so the town goes too, in the same
    // write. Once round the lists in document order clears a town declared before its canton
    // only on the next write, and a town of Zürich stays chosen under Germany until then.
    for (const schema of [cascade, formWith([TOWN, CANTON, COUNTRY, NOTE])]) {
      const engine = engineFor(schema)
      engine.setValue(['country'], 'CH')
      engine.setValue(['canton'], 'ZH')
      engine.setValue(['town'], 'Winterthur')

      engine.setValue(['country'], 'DE')

      expect(engine.value()).toEqual({ country: 'DE' })
    }
  })

  test('clears it from an answer emptied, and clears nothing more where nothing was chosen', () => {
    // Emptying the country is a change of what the list reads as much as another country is. A
    // canton emptied, which a control writes as null, has nothing to clear: taken out, the town's
    // list would read no canton where it read an empty one, and the town chosen under it would go
    // although nothing it reads had changed.
    const engine = swiss()

    engine.setValue(['country'], null)
    expect(engine.value()).toEqual({ country: null })

    engine.setValue(['canton'], null)
    engine.setValue(['town'], 'Winterthur')
    engine.setValue(['country'], 'DE')
    expect(engine.value()).toEqual({ country: 'DE', canton: null, town: 'Winterthur' })
  })

  test('clears a list of ticks, and from a change of the ticks it reads', () => {
    // A list of ticks holds answers from a list as a select holds one, and ticks read are an
    // answer as a country is: compared by what they hold, so a new list of the same ticks changes
    // nothing, and another tick does.
    const schema = formWith([
      {
        key: 'services',
        type: 'selectboxes',
        options: [
          { value: 'repair', label: 'Repair' },
          { value: 'install', label: 'Install' },
        ],
      },
      { key: 'slots', type: 'selectboxes', optionsSource: 'slots', optionsReads: ['services'] },
    ])
    const engine = chosen(schema, [
      [['services'], ['repair']],
      [['slots'], ['mon-am', 'tue-pm']],
    ])

    engine.setValue(['services'], ['repair'])
    expect(engine.getFieldSnapshot(['slots']).value).toEqual(['mon-am', 'tue-pm'])

    engine.setValue(['services'], ['repair', 'install'])
    expect(engine.value()).toEqual({ services: ['repair', 'install'] })
  })

  test('clears a list whose key begins with the key of the answer it reads', () => {
    // What the write holds is decided path segment by path segment. Compared as text, the write
    // to `country` held `countryRegion` as a write to a group holds its fields, and the region
    // chosen in Switzerland stayed under Germany.
    const engine = chosen(formWith([COUNTRY, { key: 'countryRegion', type: 'select', optionsSource: 'regions', optionsReads: ['country'] }]), [
      [['country'], 'CH'],
      [['countryRegion'], 'Romandie'],
    ])

    engine.setValue(['country'], 'DE')

    expect(engine.value()).toEqual({ country: 'DE' })
  })

  test('shows a required answer it cleared as unanswered, once the form has been validated', () => {
    // The clearing is visible: the control empties, and a field that must be answered says so,
    // as it would had the person emptied it, rather than looking answered until submission.
    const engine = chosen(formWith([COUNTRY, { ...CANTON, required: true }]), [
      [['country'], 'CH'],
      [['canton'], 'ZH'],
    ])
    expect(engine.validate().valid).toBe(true)

    engine.setValue(['country'], 'DE')

    expect(engine.getFieldSnapshot(['canton']).errors).toEqual(['required'])
  })
})

describe('a choice off the screen is cleared too', () => {
  // A stale choice is stale wherever it sits (0253). A clearing that left alone what a person cannot
  // see changing would keep Zürich under Germany on the next page, behind a rule that hides it, or
  // in a control a rule has locked, and the submission would carry it as the answer. So the
  // control is not always in front of the person when it empties: SAFETY-ANALYSIS B14's residual.

  test('on another page of the wizard', async () => {
    // The canton was chosen on the second page; the country changes back on the first. The
    // person sees the empty control when they next go forward, not as it happens.
    const engine = engineFor(
      formWith([
        { key: 'where', type: 'page', fields: [COUNTRY] },
        { key: 'which', type: 'page', fields: [CANTON] },
      ]),
    )
    const wizard = engine.wizard()!
    engine.setValue(['country'], 'CH')
    await wizard.next()
    engine.setValue(['canton'], 'ZH')
    wizard.back()

    engine.setValue(['country'], 'DE')

    expect(wizard.page()).toBe(0)
    expect(engine.value()).toEqual({ country: 'DE' })
  })

  test('hidden by a rule that keeps what it hides', () => {
    // `clearOnHide: false` keeps an answer for when the field is shown again. Shown again under
    // Germany, a canton kept from Switzerland is the stale choice this clearing exists to remove.
    const engine = engineFor(
      formWith(
        [COUNTRY, { key: 'delivered', type: 'checkbox' }, { ...CANTON, clearOnHide: false }],
        [{ target: 'canton', kind: 'visible', cel: 'delivered == true' }],
      ),
      { initialValue: { country: 'CH', delivered: false, canton: 'ZH' } },
    )
    expect(engine.getFieldSnapshot(['canton']).visible).toBe(false)

    engine.setValue(['country'], 'DE')

    expect(engine.value()).toEqual({ country: 'DE', delivered: false })
  })

  test('disabled by a rule, which leaves a required one unanswered until the rule enables it', () => {
    // A disabled field keeps its answer against everything but this. Left standing, Zürich under
    // Germany would be submitted from a control nobody can change; cleared, the form says the
    // canton is required, and nobody can answer it until the rule lets them.
    const engine = engineFor(
      formWith([COUNTRY, { key: 'locked', type: 'checkbox' }, { ...CANTON, required: true }], [{ target: 'canton', kind: 'disabled', cel: 'locked == true' }]),
      { initialValue: { country: 'CH', locked: true, canton: 'ZH' } },
    )
    expect(engine.getFieldSnapshot(['canton']).disabled).toBe(true)

    engine.setValue(['country'], 'DE')

    expect(engine.value()).toEqual({ country: 'DE', locked: true })
    expect(engine.validate().errors).toEqual({ canton: ['required'] })
    expect(engine.getFieldSnapshot(['canton']).disabled).toBe(true)
  })
})

describe('a write clears nothing', () => {
  test('that writes the answer read as it was', () => {
    // A control that writes back what it holds — on blur, on a re-render — would empty the canton
    // a person had just chosen, which they would see as the form losing their answer.
    const engine = swiss()

    engine.setValue(['country'], 'CH')
    engine.setValue(['note'], 'Leave it at the door.')

    expect(engine.value()).toEqual({ country: 'CH', canton: 'ZH', town: 'Winterthur', note: 'Leave it at the door.' })
  })

  test('that holds the answer chosen as well as the answer read', () => {
    // A group, a row, a list or the whole form written at once says what the canton is: a host
    // restoring a draft writes the country and the canton together, and clearing the canton the
    // write had just set would restore every draft without it.
    const nested = formWith([
      { key: 'address', type: 'group', fields: [COUNTRY, { ...CANTON, optionsReads: ['address.country'] }] },
      { key: 'sites', type: 'repeater', fields: [COUNTRY, { ...CANTON, optionsReads: ['sites[].country'] }] },
    ])
    const engine = engineFor(nested, { initialValue: { address: { country: 'CH', canton: 'ZH' }, sites: [{ country: 'CH', canton: 'ZH' }] } })

    engine.setValue(['address'], { country: 'DE', canton: 'BY' })
    engine.setValue(['sites', 0], { country: 'DE', canton: 'BY' })
    expect(answers(engine)).toEqual({ address: { country: 'DE', canton: 'BY' }, sites: [{ country: 'DE', canton: 'BY' }] })

    engine.setValue(['sites'], [{ country: 'CH', canton: 'BE' }])
    expect(answers(engine)).toEqual({ address: { country: 'DE', canton: 'BY' }, sites: [{ country: 'CH', canton: 'BE' }] })

    const whole = swiss()
    whole.setValue([], { country: 'DE', canton: 'BY', town: 'Munich' })
    expect(whole.value()).toEqual({ country: 'DE', canton: 'BY', town: 'Munich' })
  })

  test('that a rule makes to the answer read, computed or suggested', () => {
    // The server's replay computes every computed field from nothing as it opens, so a rule's
    // change that cleared would clear there what the browser sent, and the two would judge
    // different answers. A list that reads a rule's answer keeps its choice: 0253's cost.
    const computed = formWith(
      [{ key: 'postcode', type: 'text' }, { key: 'country', type: 'text' }, CANTON],
      [{ target: 'country', kind: 'computed', cel: "postcode == '8000' ? 'CH' : 'DE'" }],
    )
    const byRule = chosen(computed, [
      [['postcode'], '8000'],
      [['canton'], 'ZH'],
    ])
    byRule.setValue(['postcode'], '10115')
    expect(byRule.value()).toEqual({ postcode: '10115', country: 'DE', canton: 'ZH' })

    const suggested = formWith(
      [{ key: 'language', type: 'text' }, COUNTRY, CANTON],
      [{ target: 'country', kind: 'suggest', cel: "language == 'de' ? 'DE' : 'CH'" }],
    )
    const bySuggestion = chosen(suggested, [
      [['language'], 'fr'],
      [['canton'], 'GE'],
    ])
    bySuggestion.setValue(['language'], 'de')
    expect(bySuggestion.value()).toEqual({ language: 'de', country: 'DE', canton: 'GE' })
  })

  test('that opens the form, in the browser or on the server, whatever the pair holds', () => {
    // A draft, a prefill and the body the server replays are somebody's answers, judged as they
    // are: a replay that cleared a canton it thought stale would store another answer than the
    // browser sent, and a draft would open without the answer it was saved with.
    for (const mode of ['client', 'server'] as const) {
      const engine = engineFor(cascade, { initialValue: { country: 'DE', canton: 'ZH', town: 'Winterthur' }, mode })

      expect(engine.value()).toEqual({ country: 'DE', canton: 'ZH', town: 'Winterthur' })
    }
  })

  test('that adds, moves or removes a row', () => {
    // A row's canton travels with its country. A clearing that compared each place in the list
    // before and after would see a move or a removal change both, and empty answers nobody changed.
    const schema = formWith([{ key: 'sites', type: 'repeater', fields: [COUNTRY, { ...CANTON, optionsReads: ['sites[].country'] }] }])
    const engine = engineFor(schema, {
      initialValue: {
        sites: [
          { country: 'CH', canton: 'ZH' },
          { country: 'DE', canton: 'BY' },
          { country: 'CH', canton: 'BE' },
        ],
      },
    })

    engine.moveRow(['sites'], 0, 1)
    engine.removeRow(['sites'], 0)
    engine.addRow(['sites'])

    expect(answers(engine)).toEqual({ sites: [{ country: 'CH', canton: 'ZH' }, { country: 'CH', canton: 'BE' }, {}] })
  })
})

describe('the write and what it clears', () => {
  test('are one change: no listener sees the new answer beside the old choice, and the rules run once', () => {
    // As two changes, an autosave or a renderer woken between them would read Zürich under
    // Germany, and every rule would run over that state before running again over the cleared one.
    let passes = 0
    const engine = engineFor(formWith([COUNTRY, CANTON, NOTE], [{ target: 'note', kind: 'visible', cel: "country != 'XX'" }]), {
      capabilities: { ...FIXED_CLOCK, now: () => (passes++, FIXED_CLOCK.now()) },
    })
    engine.setValue(['country'], 'CH')
    engine.setValue(['canton'], 'ZH')
    const seen: unknown[] = []
    let cantonHeard = 0
    engine.subscribe(() => seen.push(engine.value()))
    engine.subscribeField(['canton'], () => (cantonHeard += 1))
    passes = 0

    engine.setValue(['country'], 'DE')

    expect(seen).not.toContainEqual({ country: 'DE', canton: 'ZH' })
    expect(seen.at(-1)).toEqual({ country: 'DE' })
    expect(cantonHeard).toBeGreaterThan(0)
    expect(passes).toBe(1)
  })
})
