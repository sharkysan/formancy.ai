import { describe, expect, test } from 'vitest'
import { unreferencedPaths } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { CONTAINER_FIELD_TYPES, CURRENT_SPEC_VERSION, FIELD_TYPES, FIELD_WIDGETS } from '@formancy/spec'
import type { FieldDef, FieldType } from '@formancy/spec'
import { compileGroup } from '@formancy/builder-core'
import type { ConditionGroup } from '@formancy/builder-core'
import { createFormEngine } from '@formancy/core'
import type { CapabilitySource } from '@formancy/core'
import { STARTER_SCHEMA } from './starter.js'
import { VIEWERS } from './demo-capabilities.js'

/**
 * A fixed day, so what the demo suggests does not depend on when the test runs, and nobody viewing,
 * as the playground opens: the starter asks who is filling it in, and an engine over it needs roles.
 */
const SOME_DAY = { now: () => Date.parse('2026-12-12T09:00:00Z'), today: () => '2026-12-12', random: () => 0.5, roles: () => [] }

describe('the starter schema', () => {
  test('validates against the spec — the demo must never open on an error screen', () => {
    const result = validateSchema(STARTER_SCHEMA)
    expect(result).toMatchObject({ valid: true })
  })

  /**
   * The demo's own claim, enforced.
   *
   * The intro used to say "every field type the spec defines" while the
   * document declared `specVersion: '1'` — so `selectboxes`, `file` and
   * `richtext` were not in it and could not be, and the builder correctly
   * refused to add one. The form advertised everything and the palette said
   * no. Nothing failed: the demo simply did not contain what it said it did,
   * and only somebody going looking for a rich text field would find out.
   */
  const typesUsed = (fields: readonly FieldDef[]): Set<FieldType> => {
    const seen = new Set<FieldType>()
    const walk = (list: readonly FieldDef[]): void => {
      for (const field of list) {
        seen.add(field.type)
        if (field.fields !== undefined) walk(field.fields)
      }
    }
    walk(fields)
    return seen
  }

  /**
   * Widgets the demo does not show yet, and why.
   *
   * A list rather than a silence, on the same reasoning as the deliberately-unstyled
   * parts in `apps/docs/src/themes.test.ts`: an exception nobody records is an
   * exception nobody removes. Putting a widget in the demo before its control exists
   * would be worse than leaving it out — the document would be valid, the renderer
   * would fall back to the default control, and a visitor could not tell which they
   * were looking at. That is the documented-but-inert failure this repository has
   * shipped once already.
   *
   * Delete an entry when its control lands. The test below fails on a name that is no
   * longer a widget at all, so the list cannot rot in the other direction.
   */
  const NOT_DEMONSTRATED_YET: Readonly<Record<string, string>> = {
    // Empty, and it has been every entry in turn: `toggle`, then `scanner`, then
    // `typeahead`, and `datagrid` last. Kept rather than deleted, because the next
    // widget to be named before its control exists needs somewhere honest to sit.
  }

  test('demonstrates every widget, or says why not', () => {
    // A widget the playground does not show is a widget nobody sees working, which is
    // the whole reason the demo exists.
    const widgetsUsed = new Set<string>()
    const walk = (fields: readonly FieldDef[]): void => {
      for (const field of fields) {
        if (typeof field.widget === 'string') widgetsUsed.add(field.widget)
        if (field.fields !== undefined) walk(field.fields)
      }
    }
    walk(STARTER_SCHEMA.model.fields)

    const missing = FIELD_WIDGETS.filter((widget) => !widgetsUsed.has(widget) && NOT_DEMONSTRATED_YET[widget] === undefined)
    expect(missing).toEqual([])

    // A guard on the guard: an empty widget list would pass forever.
    expect(FIELD_WIDGETS.length).toBeGreaterThan(0)
  })

  test('the not-yet-demonstrated list names only real widgets', () => {
    // So the list cannot outlive the widget it excuses.
    const real = new Set<string>(FIELD_WIDGETS)
    expect(Object.keys(NOT_DEMONSTRATED_YET).filter((widget) => !real.has(widget))).toEqual([])
  })

  test('places every field it declares, in every layout it offers', () => {
    // The bug this exists for, reported by somebody looking at the running playground:
    // two temporal fields were added to the model and to the message catalogue and NOT
    // to the layout, so the form rendered without them and nothing failed. A field
    // missing from the one layout a form uses is invisible to everyone filling it in —
    // which is why `unreferencedPaths` was written, and it had no caller anywhere.
    //
    // A layout is allowed to leave fields out in general: a print layout that omits the
    // consent checkbox is doing its job. The demo is not that case — it exists to show
    // every field — so here the rule is total.
    // A `hidden` field is the one legitimate exception, and the guard found it on its
    // first run: `source` travels with the submission and is never shown, and
    // `DEFAULT_COMPONENTS.hidden` is null in both renderers, so there is nothing to
    // place. Excluded by TYPE rather than by name, so the next hidden field needs no
    // edit here and a non-hidden field can never be waved through.
    const hidden = new Set((STARTER_SCHEMA.model.fields as readonly FieldDef[]).filter((field) => field.type === 'hidden').map((field) => field.key))
    const gaps = (STARTER_SCHEMA.layouts ?? []).flatMap((layout) => {
      const missing = unreferencedPaths(STARTER_SCHEMA, layout.name) ?? []
      return missing.filter((path) => !hidden.has(path)).map((path) => `${layout.name} does not place ${path}`)
    })

    expect(gaps).toEqual([])

    // A guard on the guard: no layouts at all would make the above vacuous, and this
    // form HAVING a layout is the whole reason the bug was possible.
    expect((STARTER_SCHEMA.layouts ?? []).length).toBeGreaterThan(0)
  })

  test('contains every field type it claims to', () => {
    const seen = typesUsed(STARTER_SCHEMA.model.fields)

    // `group` and `page` are the two that nest a form inside a form: a page
    // turns this into a wizard and a group changes the shape of the data.
    // The intro says "except the two that nest", so those two are the
    // exclusions and there are no others.
    const nesting: readonly FieldType[] = ['group', 'page']
    const expected = FIELD_TYPES.filter((type) => !nesting.includes(type))

    expect([...seen].sort()).toEqual([...expected].sort())
  })

  test('declares the version its newest construct needs, whatever that is', () => {
    // Not cosmetic. A document may not contain a construct from a later version
    // than the one it declares, and `validateSchema` refuses one by name — which
    // is what once made three field types unreachable in the builder.
    //
    // Against the constant rather than a literal. This said `'2'` and had to be
    // corrected when `signature` arrived, which is a test that has to be edited
    // every time the thing it guards is extended — the shape that teaches people
    // to edit it without reading it.
    expect(STARTER_SCHEMA.specVersion).toBe(CURRENT_SPEC_VERSION)
  })

  test('uses the layout kinds version 2 added, not only the version 1 ones', () => {
    const kinds = new Set<string>()
    const walk = (nodes: readonly { kind: string; children?: readonly unknown[] }[]): void => {
      for (const node of nodes) {
        kinds.add(node.kind)
        if (node.children !== undefined) {
          walk(node.children as readonly { kind: string; children?: readonly unknown[] }[])
        }
      }
    }
    walk(STARTER_SCHEMA.layouts[0]!.nodes)

    expect(kinds).toContain('tabs')
    expect(kinds).toContain('table')
  })

  test('every container type the spec has is either used or deliberately absent', () => {
    // A guard on the guard: if the spec grows a container type, the exclusion
    // list above stops being a complete account of what is missing and this
    // says so rather than letting the claim quietly rot.
    expect(CONTAINER_FIELD_TYPES).toEqual(['group', 'page', 'repeater'])
  })

  test('a rule the condition editor wrote says what its metadata compiles to', () => {
    // The CEL is what runs and the `editor` metadata is what the logic panel reopens
    // from and recompiles. A starter rule whose CEL was edited by hand and whose
    // metadata was not would show one condition in the Rules tab and evaluate another.
    const written = (STARTER_SCHEMA.logic?.rules ?? []).filter((rule) => rule.editor !== undefined)

    expect(written.length).toBeGreaterThan(0)
    for (const rule of written) {
      expect(rule.cel, rule.target).toBe(compileGroup(rule.editor as ConditionGroup))
    }
  })

  test('demonstrates money worked exactly: a line total holds the cents a person would write (0255)', () => {
    // In doubles, 3 × 19.90 is 59.699999999999996: the field shows 59.70 and the answer sent holds
    // the noise. The demo is what an author copies, so its line total is worked in decimals and
    // rounded to the cent, the mode written out.
    const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY, initialValue: { items: [{ qty: 3, unitPrice: 19.9 }] } })

    expect(engine.getFieldSnapshot(['items', 0, 'lineTotal']).value).toBe(59.7)
    expect(STARTER_SCHEMA.logic?.rules.find(({ target }) => target === 'items[].lineTotal')?.cel).toContain('"half-away-from-zero"')
  })

  test('demonstrates a rule on a field in a repeater row, written by the editor', () => {
    // The builder writes one since 0129; a demo with none would leave the claim in prose.
    const inRow = (STARTER_SCHEMA.logic?.rules ?? []).filter((rule) => rule.target.includes('[]') && rule.editor !== undefined)

    expect(inRow.length).toBeGreaterThan(0)
  })

  /** The demo's suggestions, and of them the pairs: two number fields each filled by typing the other (0250), found by typing rather than by reading the expressions. */
  const suggested = (STARTER_SCHEMA.logic?.rules ?? []).filter((rule) => rule.kind === 'suggest')
  const fills = (typed: string, filled: string): boolean => {
    const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY })
    engine.setValue([typed], 2)
    return typeof engine.getFieldSnapshot([filled]).value === 'number'
  }
  const numbers = suggested.filter(({ target }) => STARTER_SCHEMA.model.fields.find(({ key }) => key === target)?.type === 'number').map(({ target }) => target)
  const pairs = numbers.flatMap((one, at) => numbers.slice(at + 1).flatMap((other) => (fills(one, other) && fills(other, one) ? [[one, other] as const] : [])))

  test('demonstrates a suggestion, on a field a person may then answer for themselves (0249)', () => {
    // A suggest rule in the format and none in the demo is the documented-but-inert failure: a
    // visitor could read that a field can be filled until somebody answers it and never see one.
    // Opened with nothing handed in, the field holds the suggestion; typed into, it holds the answer.
    const single = suggested.filter(({ target }) => !pairs.flat().includes(target))
    expect(single.length).toBeGreaterThan(0)

    for (const { target } of single) {
      const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY })
      const field = engine.getFieldSnapshot([target])
      expect(field.value, target).toEqual(expect.any(String))
      expect(field.readOnly, target).toBe(false)

      engine.setValue([target], '2027-01-04')
      engine.setValue(['country'], 'CH')
      expect(engine.getFieldSnapshot([target]).value, target).toBe('2027-01-04')
    }
  })

  test('demonstrates a pair, two fields each filled from the other whichever is typed, and really converting (0250)', () => {
    // The same failure for a pair: the format allows two suggestions reading each other, and a
    // visitor could not see one. Typed one way, the other is worked out; typed back with three times
    // that, the first is three times what it was, so the two rules are one conversion and its
    // inverse rather than two figures that merely change.
    expect(pairs.length).toBeGreaterThan(0)

    for (const [one, other] of pairs) {
      const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY })
      engine.setValue([one], 2)
      const converted = engine.getFieldSnapshot([other]).value as number
      expect(converted, other).not.toBe(2)

      engine.setValue([other], converted * 3)
      expect(engine.getFieldSnapshot([one]).value, one).toBe(6)
      engine.setValue([one], 1)
      expect(engine.getFieldSnapshot([other]).value, other).toBe(converted / 2)
    }
  })

  test('a pair it demonstrates empties one field when the other is emptied, rather than keep a stale conversion', () => {
    // A rule over an empty field writes nothing, so a plain pair keeps the last conversion beside an
    // emptied field and sends it as an answer (0250). The demo is what an author copies, so it shows
    // the guard that empties the other, `dyn(null)` for nothing, in both of its rules.
    expect(pairs.length).toBeGreaterThan(0)

    for (const [one, other] of pairs) {
      for (const [typed, emptied] of [
        [one, other],
        [other, one],
      ] as const) {
        const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY })
        engine.setValue([typed], 2)
        engine.setValue([typed], null)
        expect(engine.getFieldSnapshot([emptied]).value ?? null, `${emptied} after ${typed} was emptied`).toBeNull()
      }
    }
  })

  test('demonstrates an option a rule withdraws, which a visitor can flip and which leaves a chosen value alone (0262)', () => {
    // An offered rule in the format and none in the demo is the documented-but-inert failure. Held to
    // what it does rather than read off the expression: each rule's option is withdrawn for one of the
    // countries a visitor can pick and offered for the other, and a value chosen while it was on offer
    // stays chosen once it is withdrawn.
    const offered = (STARTER_SCHEMA.logic?.rules ?? []).filter((rule) => rule.kind === 'offered')
    expect(offered.length).toBeGreaterThan(0)

    for (const { target, option } of offered) {
      const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities: SOME_DAY })
      const withdrawnBy = (country: string): boolean => {
        engine.setValue(['country'], country)
        return engine.getFieldSnapshot([target]).withdrawn.includes(option ?? '')
      }
      expect([withdrawnBy('CH'), withdrawnBy('DE')], target).toEqual([false, true])

      engine.setValue(['country'], 'CH')
      engine.setValue([target], option)
      engine.setValue(['country'], 'DE')
      expect(engine.getFieldSnapshot([target]).value, target).toBe(option)
    }
  })

  test('demonstrates a rule asking who is filling it in, which every viewer the playground offers sees differently (0261)', () => {
    // A hasRole rule in the format and none in the demo is the documented-but-inert failure, and so is
    // one the playground's Viewing as switch cannot flip: a rule asking for "admin" beside a switch
    // offering a reviewer shows every visitor the same form. Held to what each viewer the page offers
    // is shown on opening, field by field, rather than read off an expression, and with each viewer's
    // own capabilities, the ones the page builds its engines with.
    const opened = (capabilities: CapabilitySource): string => {
      const engine = createFormEngine({ schema: STARTER_SCHEMA, capabilities })
      const shown = STARTER_SCHEMA.model.fields.map(({ key }) => {
        const { visible, required, disabled, withdrawn } = engine.getFieldSnapshot([key])
        return { key, visible, required, disabled, withdrawn }
      })
      return JSON.stringify(shown)
    }

    expect(VIEWERS.length, 'a switch with one viewer switches nothing').toBeGreaterThan(1)
    expect(VIEWERS[0].capabilities.roles?.(), 'the playground opens as somebody holding a role').toEqual([])
    const forms = VIEWERS.map(({ capabilities }) => opened(capabilities))
    expect(new Set(forms).size, 'two viewers the playground offers are shown the same form').toBe(VIEWERS.length)
  })
})
