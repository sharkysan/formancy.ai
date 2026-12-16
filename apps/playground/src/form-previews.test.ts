import { describe, expect, test } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { RenderHookResult } from '@testing-library/react'
import { validateSchema } from '@formancy/spec/validate'
import type { FormSchema } from '@formancy/spec'
import type { FormEngine } from '@formancy/core'
import { STARTER_SCHEMA } from './starter.js'
import { DEMOS } from './demos.js'
import { VIEWERS } from './demo-capabilities.js'
import type { Viewer } from './demo-capabilities.js'
import { useFormPreviews } from './form-previews.js'
import type { FormPreviews } from './form-previews.js'

/*
 * How the form pane's previews are opened, held without the page: what a reopening carries, for
 * Read-only (0258) and for another viewer (0265), and what it must not carry into a later form.
 */

const valid = (document: unknown): FormSchema => {
  const result = validateSchema(document)
  if (!result.valid) throw new Error('a demo the playground opens is not a valid document')
  return result.schema
}

const STARTER = valid(STARTER_SCHEMA)
const WIZARD = valid(DEMOS.find(({ id }) => id === 'wizard')?.schema)

const viewer = (id: Viewer['id']): Viewer => {
  const found = VIEWERS.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`the playground offers no viewer "${id}"`)
  return found
}

interface Props {
  schema: FormSchema
  locale: string
}
type Previews = RenderHookResult<FormPreviews, Props>

const opened = (): Previews => renderHook(({ schema, locale }: Props) => useFormPreviews(schema, locale), { initialProps: { schema: STARTER, locale: 'en' } })

/** The React and the Angular engine, as the page hands them to the two previews. */
const engines = ({ result }: Previews): FormEngine[] => {
  const { built } = result.current
  if (built?.engine === undefined) throw new Error(`no engines: ${String(built?.engineError)}`)
  return [built.engine, built.angular]
}

/** What each engine holds at the given keys. */
const held = (previews: Previews, ...keys: string[]): unknown[][] =>
  engines(previews).map((engine) => keys.map((key) => (engine.value() as Record<string, unknown>)[key]))

/** Types into both previews, as a visitor filling in each would. */
const type = (previews: Previews, key: string, value: unknown): void => {
  act(() => {
    for (const engine of engines(previews)) engine.setValue([key], value)
  })
}

describe('the form previews', () => {
  // What a switch carries is for the pair of engines it opens. Kept for the document instead, the
  // Language switch's rebuild opened the answers held at the switch over what was typed since:
  // Ada came back where Grace had been written, and Hopper went. The Language switch empties a
  // form being filled in, as it did before there was a viewer to switch.
  test('carries nothing a viewer switch opened with into a form the Language switch opens later', () => {
    const previews = opened()
    type(previews, 'firstName', 'Ada')
    act(() => previews.result.current.viewAs(viewer('reviewer')))
    expect(held(previews, 'firstName')).toEqual([['Ada'], ['Ada']])
    type(previews, 'firstName', 'Grace')
    type(previews, 'lastName', 'Hopper')

    previews.rerender({ schema: STARTER, locale: 'de' })

    expect(held(previews, 'firstName', 'lastName')).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ])
    expect(previews.result.current.viewer.id).toBe('reviewer')
  })

  // A demo opened and the starter opened again is another form, to edit (0258). Kept by the
  // document's text, the answers carried at a switch came back with it.
  test('carries nothing a viewer switch opened with into the same document opened again', () => {
    const previews = opened()
    type(previews, 'firstName', 'Ada')
    act(() => previews.result.current.viewAs(viewer('reviewer')))
    type(previews, 'lastName', 'Lovelace')

    previews.rerender({ schema: WIZARD, locale: 'en' })
    previews.rerender({ schema: STARTER, locale: 'en' })

    expect(held(previews, 'firstName', 'lastName')).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ])
  })

  // Read-only and back to edit is the same reopening, and had the same fault before there was a
  // viewer: the answers carried on the way back to editing came back over what was typed since.
  test('carries nothing a read-only round trip opened with into a form the Language switch opens later', () => {
    const previews = opened()
    type(previews, 'firstName', 'Ada')
    act(() => previews.result.current.openReadOnly(true))
    act(() => previews.result.current.openReadOnly(false))
    type(previews, 'firstName', 'Grace')

    previews.rerender({ schema: STARTER, locale: 'de' })

    expect(held(previews, 'firstName')).toEqual([[undefined], [undefined]])
    expect(previews.result.current.readOnly).toBe(false)
  })

  // A record opened to be looked at is the same record in another language: nothing could be typed
  // into it, so what it was opened with is what it holds, and the Language switch keeps it, as it
  // did before. Dropping what a reopening carries on every language change would empty it and
  // offer it to edit.
  test('keeps a record opened read-only, read-only, when the Language switch opens it again', () => {
    const previews = opened()
    type(previews, 'firstName', 'Ada')
    act(() => previews.result.current.openReadOnly(true))

    previews.rerender({ schema: STARTER, locale: 'de' })

    expect(held(previews, 'firstName')).toEqual([['Ada'], ['Ada']])
    expect(engines(previews).map((engine) => engine.readOnly)).toEqual([true, true])
    expect(previews.result.current.readOnly).toBe(true)
  })

  // Read-only clears nothing (0258): a hidden answer is kept, where a form being filled in clears it
  // (0013). So a note a reviewer wrote survives a round trip through nobody in a record opened to be
  // looked at, and the engine still holds it while the note is hidden: what the Engine pane shows.
  // Pinned because 0265 and the starter say so, and a switch that opened editable engines on the way
  // would clear it.
  test('keeps a reviewer’s note through nobody in a record opened read-only, hidden but held', () => {
    const previews = opened()
    act(() => previews.result.current.viewAs(viewer('reviewer')))
    type(previews, 'internalNote', 'Check the address')
    act(() => previews.result.current.openReadOnly(true))

    act(() => previews.result.current.viewAs(viewer('nobody')))
    expect(engines(previews).map((engine) => engine.getFieldSnapshot(['internalNote']).visible)).toEqual([false, false])
    expect(held(previews, 'internalNote')).toEqual([['Check the address'], ['Check the address']])

    act(() => previews.result.current.viewAs(viewer('reviewer')))
    expect(engines(previews).map((engine) => engine.getFieldSnapshot(['internalNote']).visible)).toEqual([true, true])
    expect(held(previews, 'internalNote')).toEqual([['Check the address'], ['Check the address']])
    expect(previews.result.current.readOnly).toBe(true)
  })
})
