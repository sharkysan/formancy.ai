import { createApp, createSSRApp, defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test, vi } from 'vitest'
import { FIELD_TYPES, WIDGETS_BY_FIELD_TYPE } from '@formancy/spec'
import type { FieldDef, FieldType, FieldWidget, FormSchema } from '@formancy/spec'
import { FormancyForm, FormancyProvider, TypedTemporalInput, optionsSourcesKey, uploaderKey, useAnswers } from './index.js'
import type { OptionsRequest } from './index.js'
import { draw, engineOf } from './test-setup.js'

/**
 * What a Vue application does with a form that the shared cases, which draw one form on an empty page, do not: change a prop while it
 * is drawn, put one form in another's slot, bind a box with `v-model`, draw it on a server.
 */
const form = (engine: ReturnType<typeof engineOf>, props: Record<string, unknown> = {}, slots = {}) =>
  h(FormancyProvider, { engine }, () => h(FormancyForm, props, slots))

describe('another arrangement while the form is drawn', () => {
  const layouts: FormSchema['layouts'] = [
    { name: 'web', nodes: ['passport', 'photo'].map((path) => ({ kind: 'field' as const, path })) },
    { name: 'print', nodes: ['photo', 'passport'].map((path) => ({ kind: 'field' as const, path })) },
  ]
  const file = (name: string) => ({ id: name, name, size: 1, contentType: 'application/pdf', storageKey: name })

  test('leaves each field what it knew of itself, and gives it to no other', async () => {
    // Told apart by their place, the second field took over the first one's state: a file just removed from the passport was offered
    // back under the photo, and a press put it into the wrong answer.
    const layout = ref('web')
    const engine = engineOf(
      [
        { key: 'passport', type: 'file', label: 'Passport' },
        { key: 'photo', type: 'file', label: 'Photo' },
      ],
      { layouts },
      { passport: [file('pass.pdf')] },
    )
    const { app } = await draw({ render: () => form(engine, { layout: layout.value }) })
    app.provide(uploaderKey, () => new Promise(() => undefined))
    fireEvent.click(screen.getByRole('button', { name: 'Remove pass.pdf' }))
    await nextTick()

    layout.value = 'print'
    await nextTick()
    for (const undo of screen.queryAllByRole('button', { name: /pass\.pdf/ })) fireEvent.click(undo)
    expect((engine.value() as Record<string, unknown>)['photo'] ?? []).toEqual([])
  })
})

describe('a form in the slot of another', () => {
  test('is drawn in its arrangement, though the one round it has pages', async () => {
    // Which fields a page shows was asked of the outer form, about a field it does not have.
    const outer = engineOf([{ key: 'one', type: 'page', fields: [{ key: 'a', type: 'text', label: 'Outer' }] }])
    const inner = engineOf([{ key: 'b', type: 'text', label: 'Inner' }], { id: 'inner', layouts: [{ name: 'web', nodes: [{ kind: 'field', path: 'b' }] }] })
    await draw({ render: () => form(outer, {}, { 'field-addition': () => form(inner, { layout: 'web' }) }) })

    expect(screen.getByRole('textbox', { name: 'Outer' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Inner' })).toBeTruthy()
  })
})

describe('the box for a time, bound with v-model', () => {
  test('holds what is typed, is emptied, and takes a time again', async () => {
    // It said `null` for an empty box and could not be handed one, so the binding a Vue host writes ended with the first box somebody
    // emptied: an error, and no more keys taken.
    const at = ref<string | null>('08:15')
    await draw({
      components: { TypedTemporalInput },
      setup: () => ({ at }),
      template: `<TypedTemporalInput v-model="at" type="time" :precision="0" aria-label="At" />`,
    })
    const box = screen.getByLabelText<HTMLInputElement>('At')

    fireEvent.input(box, { target: { value: '' } })
    await nextTick()
    expect([at.value, box.value]).toEqual([null, ''])

    fireEvent.input(box, { target: { value: '091500' } })
    await nextTick()
    expect([at.value, box.value]).toEqual(['09:15:00', '09:15:00'])

    at.value = '10:00:00'
    await nextTick()
    expect(box.value).toBe('10:00:00')
  })
})

describe('all the answers', () => {
  test('are a ref, for a total or a draft that saves itself', async () => {
    // `engine.value()` in a template is asked once and never again, since nothing tells Vue that it is another.
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    const Said = defineComponent({ setup: () => ({ answers: useAnswers() }), template: `<output>{{ JSON.stringify(answers) }}</output>` })
    await draw({ render: () => h(FormancyProvider, { engine }, () => h(Said)) })
    engine.setValue(['a'], 'Ada')
    await nextTick()
    expect(screen.getByRole('status').textContent).toBe('{"a":"Ada"}')
  })
})

describe('a refused submit on a form with pages', () => {
  test('brings the focus to the question on another page, though nothing else is new', async () => {
    // The second page's answer makes the first page wrong. Sent for the second time, nothing was drawn again but the page, and the
    // focus was looked for before it: it stayed on the page itself, and whoever hears it was told nothing.
    const engine = engineOf(
      [
        { key: 'one', type: 'page', fields: [{ key: 'reason', type: 'text', label: 'Reason' }] },
        { key: 'two', type: 'page', fields: [{ key: 'late', type: 'checkbox', label: 'Late' }] },
      ],
      { logic: { rules: [{ target: 'reason', kind: 'required', cel: 'late == true' }] } },
    )
    engine.setValue(['late'], true)
    engine.submit()
    engine.wizard()?.goTo(1)
    await draw({ render: () => form(engine) })

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Reason' }))
  })
})

describe('a key in one row of many', () => {
  test('draws that row’s field again and not the buttons of the others', async () => {
    // Handed the whole state of their list, which is another object with every key, each row's buttons were drawn again for each.
    let drawn = 0
    const rows = Array.from({ length: 20 }, (_, index) => ({ _id: String(index) }))
    const engine = engineOf([{ key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'name', type: 'text', label: 'Name' }] }], {}, { items: rows })
    const app = createApp({ render: () => form(engine) })
    app.mixin({ updated: () => (drawn += 1) })
    app.mount(document.body.appendChild(document.createElement('div')))
    drawn = 0
    engine.setValue(['items', 3, 'name'], 'A')
    await nextTick()
    app.unmount()
    expect(drawn).toBeGreaterThan(0)
    expect(drawn).toBeLessThan(20)
  })
})

describe('a form drawn on a server', () => {
  const server = (engine: ReturnType<typeof engineOf>, provide: (app: ReturnType<typeof createSSRApp>) => void = () => undefined): Promise<string> => {
    const app = createSSRApp({ render: () => form(engine) })
    provide(app)
    return renderToString(app)
  }

  test('marks the option that is chosen', async () => {
    // Set as the list's value, which only a browser knows, the page came with every answered list empty.
    const country = { key: 'country', type: 'select', label: 'Country', options: ['at', 'ch'].map((value) => ({ value, label: value })) } as const
    const html = await server(engineOf([country], {}, { country: 'ch' }))
    expect(html).toMatch(/<option[^>]*value="ch"[^>]* selected/)
    expect(html).not.toMatch(/<option[^>]*value="at"[^>]* selected/)
  })

  test('writes no style into the page, which a policy without unsafe-inline refuses for good', async () => {
    // Refused as the page is read and never set again, a signature scrolled the page while somebody signed.
    const html = await server(
      engineOf([
        { key: 'mark', type: 'signature', label: 'Mark' },
        {
          key: 'items',
          type: 'repeater',
          label: 'Items',
          minItems: 1,
          widget: 'datagrid',
          columns: [{ field: 'name', width: 3 }],
          fields: [{ key: 'name', type: 'text', label: 'Name' }],
        },
      ]),
    )
    expect(html).toContain('datagrid')
    expect(html).not.toContain('style=')
  })

  test('is taken over in the browser as it is, with every type of field in it, and answers there', async () => {
    // Drawn otherwise, the browser throws the server's page away and draws its own, and what somebody had begun to type goes with it.
    const options = ['a', 'b'].map((value) => ({ value, label: value.toUpperCase() }))
    const special: Partial<Record<FieldType, Partial<FieldDef>>> = {
      number: { min: 0, max: 5 },
      select: { options },
      radio: { options },
      selectboxes: { options },
      ranking: { options },
      matrix: { rows: options, options },
      repeater: { minItems: 2, widget: 'datagrid', columns: [{ field: 'x', width: 2 }], fields: [{ key: 'x', type: 'text', label: 'X' }] },
      group: { fields: [{ key: 'x', type: 'text', label: 'X' }] },
    }
    const fields = FIELD_TYPES.filter((type) => type !== 'page').flatMap((type) =>
      [undefined, ...((WIDGETS_BY_FIELD_TYPE as Partial<Record<FieldType, readonly FieldWidget[]>>)[type] ?? [])].map(
        (widget, index) =>
          ({
            key: `${type}${String(index)}`,
            type,
            label: `${type} ${String(index)}`,
            ...special[type],
            ...(widget === undefined ? {} : { widget }),
          }),
      ),
    )
    const said: string[] = []
    const heard = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')].map((spy) =>
      spy.mockImplementation((...words: unknown[]) => void said.push(words.join(' '))),
    )
    const host = document.body.appendChild(document.createElement('div'))
    host.innerHTML = await server(engineOf(fields))
    const ids = [...host.querySelectorAll('[id]')].map(({ id }) => id)
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'text 0' })

    const engine = engineOf(fields)
    const app = createSSRApp({ render: () => form(engine) })
    app.mount(host)
    await nextTick()
    fireEvent.input(box, { target: { value: 'Ada' } })
    for (const spy of heard) spy.mockRestore()

    expect(ids.length).toBeGreaterThan(50)
    expect([...host.querySelectorAll('[id]')].map(({ id }) => id)).toEqual(ids)
    expect(box.isConnected).toBe(true)
    expect((engine.value() as Record<string, unknown>)['text0']).toBe('Ada')
    expect(said).toEqual([])
    app.unmount()
    host.remove()
  })

  test('asks no source, whose answer it could not wait for', async () => {
    const asked = shallowRef<OptionsRequest[]>([])
    const engine = engineOf([{ key: 'who', type: 'select', label: 'Who', optionsSource: 'people' }], {}, { who: '1' })
    await server(engine, (app) =>
      app.provide(optionsSourcesKey, {
        people: {
          resolve: (request) => {
            asked.value = [...asked.value, request]
            return Promise.resolve([])
          },
        },
      }),
    )
    expect(asked.value).toEqual([])
  })
})
