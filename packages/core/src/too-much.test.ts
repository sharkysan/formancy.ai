import { describe, expect, test, vi } from 'vitest'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { createFormEngine } from './index.js'

/**
 * What a rule could not work out because there was too much to look at is not taken as if the rule had said no.
 *
 * A `required` that fails asks for nothing, and a computed value that fails is not there: right for a rule its author got wrong, and nobody
 * answers for it. How much there is to look at is up to whoever fills the form in. With a long enough note, or enough rows, they would
 * decide which of the rules hold.
 */
// Several of these spend a budget of a million steps, each of them counted once more where coverage is measured: ten seconds on CI's machine.
vi.setConfig({ testTimeout: 60_000 })

const field = (key: string, type = 'text'): FieldDef => ({ key, type, label: key }) as FieldDef
const form = (fields: FieldDef[], rules: LogicRule[]): FormSchema => ({ specVersion: '7', id: 'much', title: 'Much', model: { fields }, logic: { rules } })
const sent = (schema: FormSchema, initialValue: unknown, mode: 'client' | 'server' = 'server') =>
  createFormEngine({ schema, mode, capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 }, initialValue }).submit()

describe('too much for a rule', () => {
  const noted = form([field('note'), field('reason')], [{ target: 'reason', kind: 'required', cel: 'note != null && note != ""' }])

  test('an answer longer than any rule is handed: the question it would decide on is refused, in a browser as on the server', () => {
    const long = { note: 'x'.repeat(20_000) }
    for (const mode of ['client', 'server'] as const) expect(sent(noted, long, mode)).toEqual({ ok: false, errors: { reason: ['too_much'] } })
    // What it says of an ordinary one is what it says.
    expect(sent(noted, { note: 'x' })).toEqual({ ok: false, errors: { reason: ['required'] } })
    expect(sent(noted, { note: 'x', reason: 'y' })).toEqual({ ok: true, errors: {} })
    expect(sent(noted, {})).toEqual({ ok: true, errors: {} })
  })

  test('a value worked out from it, and so whatever is decided by the value', () => {
    const chained = form(
      [field('note'), field('long', 'checkbox'), field('reason')],
      [
        { target: 'long', kind: 'computed', cel: 'note != null && note.size() > 10' },
        { target: 'reason', kind: 'required', cel: 'long == true' },
      ],
    )
    expect(sent(chained, { note: 'x'.repeat(20_000) })).toEqual({ ok: false, errors: { long: ['too_much'] } })
    expect(sent(chained, { note: 'short' })).toEqual({ ok: true, errors: {} })
  })

  test('rows that use up what all the rules have together, for a rule that has nothing to do with them', () => {
    const listed = form(
      [{ key: 'items', type: 'repeater', label: 'Items', fields: [field('a', 'number'), field('b')] }, field('agreed', 'checkbox'), field('reason')],
      [
        { target: 'items[].b', kind: 'disabled', cel: 'items.filter(x, x.a == item.a).size() > 1' },
        { target: 'reason', kind: 'required', cel: 'agreed != true' },
      ],
    )
    const items = (count: number) => Array.from({ length: count }, (_, a) => ({ a }))
    expect(sent(listed, { items: items(1_000) })).toEqual({ ok: false, errors: { reason: ['too_much'] } })
    expect(sent(listed, { items: items(50) })).toEqual({ ok: false, errors: { reason: ['required'] } })
    expect(sent(listed, { items: items(50), agreed: true })).toEqual({ ok: true, errors: {} })
  })

  test('a rule that runs on one side alone takes nothing from the ones that run on both, or the two sides would not agree', () => {
    // It spends on the server what the browser still has, and the server refuses for want of it what the browser has let through.
    const both = form(
      [
        { key: 'items', type: 'repeater', label: 'Items', fields: [field('a', 'number'), field('b')] },
        { key: 'others', type: 'repeater', label: 'Others', fields: [field('c', 'number')] },
      ],
      [
        { target: 'items[].a', kind: 'validate', cel: 'items.filter(x, x.a == item.a).size() <= 1', code: 'twice', runsOn: 'server' },
        { target: 'others[].c', kind: 'validate', cel: '!items.exists(x, x.a == item.c)', code: 'among' },
      ],
    )
    const value = { items: Array.from({ length: 280 }, (_, a) => ({ a })), others: Array.from({ length: 60 }, (_, at) => ({ c: 1_000 + at })) }
    for (const mode of ['client', 'server'] as const) expect(sent(both, value, mode)).toEqual({ ok: true, errors: {} })
  })

  test('is what a check of an answer says as well, and not that the answer is wrong', () => {
    const checked = form([field('note'), field('code')], [{ target: 'code', kind: 'validate', cel: 'note == null || note != code', code: 'same' }])
    expect(sent(checked, { note: 'x'.repeat(20_000), code: 'y' })).toEqual({ ok: false, errors: { code: ['too_much'] } })
    expect(sent(checked, { note: 'y', code: 'y' })).toEqual({ ok: false, errors: { code: ['same'] } })
  })

  describe('is said though the place of the rule is not shown, and at the first that is', () => {
    // A helper nobody sees, a page nobody comes to: what hangs on it was decided without it, and there was no place to say so.
    const LONG = 'x'.repeat(20_000)
    const helper = (hide: LogicRule[], where: (def: FieldDef) => FieldDef = (def) => def): FormSchema =>
      form(
        [field('note'), where(field('long', 'checkbox')), field('reason')],
        [{ target: 'long', kind: 'computed', cel: 'note != null && note.size() > 10' }, { target: 'reason', kind: 'required', cel: 'long == true' }, ...hide],
      )
    const inGroup = form(
      [field('note'), { key: 'aside', type: 'group', label: 'Aside', fields: [field('long', 'checkbox')] }, field('reason')],
      [
        { target: 'aside.long', kind: 'computed', cel: 'note != null && note.size() > 10' },
        { target: 'reason', kind: 'required', cel: 'aside.long == true' },
        { target: 'aside', kind: 'visible', cel: 'false' },
      ],
    )
    const page = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'page', label: key, fields })
    const pages = form(
      [page('one', field('note')), page('two', field('long', 'checkbox')), page('three', { ...field('reason'), required: true })],
      [
        { target: 'long', kind: 'computed', cel: 'note != null && note.size() > 10' },
        { target: 'two', kind: 'skip', cel: 'true' },
        { target: 'three', kind: 'skip', cel: 'long != true' },
      ],
    )
    const skipping = form([page('one', field('note')), page('two', field('reason'))], [{ target: 'two', kind: 'skip', cel: 'note != null && note != ""' }])
    const shown = form([field('note'), field('discount', 'number')], [{ target: 'discount', kind: 'visible', cel: 'note == null || note.size() < 10' }])

    test.each([
      ['a computed value that a rule hides', helper([{ target: 'long', kind: 'visible', cel: 'false' }]), 'note'],
      ['one in a group that a rule hides', inGroup, 'note'],
      ['one on a page the answers walk past, read by the next page’s rule', pages, 'note'],
      ['the rule of a page itself', skipping, 'note'],
      ['a rule that shows a field, at the field, which it might have hidden', shown, 'discount'],
    ] as const)('%s', (_what, schema, place) => {
      expect(sent(schema, { note: LONG, discount: 5 })).toMatchObject({ ok: false, errors: { [place]: ['too_much'] } })
      expect(sent(schema, { note: LONG, discount: 5 }, 'client')).toMatchObject({ ok: false, errors: { [place]: ['too_much'] } })
      expect(sent(schema, { note: 'short' }).errors).toEqual({})
    })
  })

  test('keeps nobody on a page: whoever is told on the first can go to the one where the long answer is', async () => {
    const page = (key: string, ...fields: FieldDef[]): FieldDef => ({ key, type: 'page', label: key, fields })
    const paged = form(
      [page('one', field('name')), page('two', field('note')), page('three', field('reason'))],
      [
        { target: 'three', kind: 'skip', cel: 'note != null && note != ""' },
        { target: 'name', kind: 'required', cel: 'note != null && note != ""' },
      ],
    )
    const engine = createFormEngine({
      schema: paged,
      capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
      initialValue: { note: 'x'.repeat(20_000) },
    })
    expect(engine.submit().errors).toEqual({ name: ['too_much'] })
    expect(await engine.wizard()?.next()).toBe(true)
    engine.setValue(['note'], 'short')
    engine.setValue(['name'], 'Ada')
    expect(engine.submit()).toEqual({ ok: true, errors: {} })
  })

  test('is not said where nothing is asked and nobody would read it: at a text of the form, or a field that is kept out of sight', () => {
    const intro = [{ key: 'intro', type: 'static', label: 'Welcome' }, field('source', 'hidden')] as unknown as FieldDef[]
    const schema = form(
      [...intro, field('note'), { key: 'aside', type: 'group', label: 'Aside', fields: [field('a')] }],
      [
        // Shown for want of a limit, with nothing in it to be seen: the group has no place to say it.
        { target: 'aside', kind: 'visible', cel: 'note == null || note == ""' },
        { target: 'aside.a', kind: 'visible', cel: 'false' },
      ],
    )
    expect(sent(schema, { note: 'x'.repeat(20_000) })).toEqual({ ok: false, errors: { note: ['too_much'] } })
    expect(sent(schema, { note: 'x' })).toEqual({ ok: true, errors: {} })
  })

  test('refuses the response even where the form has no question anybody sees', () => {
    // A host fills in such a form for somebody. With no place to say it at, the refusal itself was lost, and the response went through.
    const unseen = (rules: LogicRule[]) => form([field('note', 'hidden'), field('reason', 'hidden')], rules)
    const needed: LogicRule = { target: 'reason', kind: 'required', cel: 'note != null && note != ""' }
    expect(sent(unseen([needed]), { note: 'x'.repeat(20_000) })).toEqual({ ok: false, errors: { note: ['too_much'] } })
    // Nor where every page is walked past: what is on one is still there for the rules to read.
    const page = (key: string, inside: FieldDef): FieldDef => ({ key, type: 'page', label: key, fields: [inside] })
    const past: LogicRule[] = ['one', 'two'].map((target) => ({ target, kind: 'skip', cel: 'true' }))
    const paged = form([page('one', field('note')), page('two', field('reason'))], [needed, ...past])
    expect(sent(paged, { note: 'x'.repeat(20_000) })).toEqual({ ok: false, errors: { note: ['too_much'] } })
    expect(sent(paged, { note: 'x' })).toEqual({ ok: true, errors: {} })
  })

  test('and a rule that fails for a reason of its own is as it was', () => {
    // Its author's to mend, and nothing that whoever fills the form in can do anything about.
    const wrong = form([field('note'), field('reason')], [{ target: 'reason', kind: 'required', cel: 'int(note) > 1' }])
    expect(sent(wrong, { note: 'no number' })).toEqual({ ok: true, errors: {} })
  })
})
