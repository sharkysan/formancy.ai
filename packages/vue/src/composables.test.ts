import { defineComponent, h, nextTick } from 'vue'
import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { ErrorSummary, FormancyForm, FormancyProvider, useField, useGoToField, useRepeater, useSubmit, useWizard } from './index.js'
import { draw, engineOf } from './test-setup.js'

/**
 * What a host that draws a form of its own is given: a field, a list of rows, the pages, the way to a question and the one that sends.
 *
 * The forms here are the host's, written as templates, since that is where a binding that is no ref, or that has to be unwrapped twice, is found out.
 */
describe('one field', () => {
  test('is read and written by a box of the host’s own, from either side', async () => {
    const engine = engineOf([{ key: 'name', type: 'text', label: 'Name' }])
    const Box = defineComponent({
      setup: () => useField('name'),
      template: `<label v-bind="field.props.label">Name</label><input v-bind="field.props.control" :value="field.value ?? ''" @input="setValue($event.target.value)" @blur="touch">`,
    })
    await draw({ components: { Box, FormancyProvider }, setup: () => ({ engine }), template: `<FormancyProvider :engine="engine"><Box /></FormancyProvider>` })

    const box = screen.getByLabelText<HTMLInputElement>('Name')
    fireEvent.input(box, { target: { value: 'Ada' } })
    expect(engine.value()).toEqual({ name: 'Ada' })
    fireEvent.blur(box)
    expect(engine.getFieldSnapshot(['name']).touched).toBe(true)

    // A calculation, a draft: whatever sets it, the box shows it.
    engine.setValue(['name'], 'Grace')
    await nextTick()
    expect(box.value).toBe('Grace')
  })

  // Every key in a form of forty questions would draw forty.
  test('does not draw another one again when somebody types in it', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B' },
    ])
    const drawn = { a: 0, b: 0 }
    const Counted = defineComponent({
      props: { path: { type: String as () => 'a' | 'b', required: true } },
      setup(props) {
        const { field } = useField(() => props.path)
        return () => {
          drawn[props.path] += 1
          return h('p', String(field.value.value))
        }
      },
    })
    await draw({ render: () => h(FormancyProvider, { engine }, () => [h(Counted, { path: 'a' }), h(Counted, { path: 'b' })]) })
    engine.setValue(['a'], 'x')
    await nextTick()
    expect(drawn).toEqual({ a: 2, b: 1 })
  })

  test('says what is missing where there is no form round it', async () => {
    await expect(draw({ setup: () => useField('name'), render: () => null })).rejects.toThrow(/FormancyProvider/)
  })
})

describe('a list of rows', () => {
  test('is as long as it is, whoever changes it', async () => {
    const engine = engineOf(
      [{ key: 'items', type: 'repeater', label: 'Items', maxItems: 2, fields: [{ key: 'name', type: 'text', label: 'Name' }] }],
      {},
      { items: [{}] },
    )
    const Rows = defineComponent({
      setup: () => useRepeater('items'),
      template: `<p data-rows>{{ rows.ids.length }}</p><button v-if="rows.canAdd" @click="addRow()">more</button><button @click="removeRow(0)">less</button>`,
    })
    const { host } = await draw({
      components: { FormancyProvider, Rows },
      setup: () => ({ engine }),
      template: `<FormancyProvider :engine="engine"><Rows /></FormancyProvider>`,
    })
    const count = (): string | undefined => host.querySelector('[data-rows]')?.textContent ?? undefined
    expect(count()).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: 'more' }))
    await nextTick()
    expect(count()).toBe('2')
    // At its maximum there is no more to offer.
    expect(screen.queryByRole('button', { name: 'more' })).toBeNull()

    engine.removeRow(['items'], 0)
    await nextTick()
    expect(count()).toBe('1')
  })
})

const PAGES = [
  { key: 'who', type: 'page', label: 'Who', fields: [{ key: 'name', type: 'text', label: 'Name', required: true }] },
  { key: 'what', type: 'page', label: 'What', fields: [{ key: 'note', type: 'text', label: 'Note', required: true }] },
] as const

describe('the pages', () => {
  const Steps = defineComponent({
    setup: () => useWizard(),
    template: `<p data-at>{{ position.page }} of {{ position.pageCount }}</p><button :disabled="!position.canGoNext" @click="next()">on</button><button :disabled="!position.canGoBack" @click="back()">back</button>`,
  })
  const at = (host: HTMLElement): string | null | undefined => host.querySelector('[data-at]')?.textContent

  test('go on once the one somebody is on is in order, and back always', async () => {
    const engine = engineOf(PAGES as never)
    const { host } = await draw({
      components: { FormancyProvider, Steps },
      setup: () => ({ engine }),
      template: `<FormancyProvider :engine="engine"><Steps /></FormancyProvider>`,
    })
    const press = async (name: string): Promise<void> => {
      fireEvent.click(screen.getByRole('button', { name }))
      // The page is checked first, which is a promise.
      await new Promise((resolve) => setTimeout(resolve, 0))
    }

    await press('on')
    expect(at(host)).toBe('0 of 2')
    engine.setValue(['name'], 'Ada')
    await press('on')
    expect(at(host)).toBe('1 of 2')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'on' }).disabled).toBe(true)
    await press('back')
    expect(at(host)).toBe('0 of 2')
  })

  // A stepper of one step over a form without pages is a mistake of the host's, and is said at once.
  test('are refused to a form that has none', async () => {
    const engine = engineOf([{ key: 'name', type: 'text', label: 'Name' }])
    await expect(draw({ render: () => h(FormancyProvider, { engine }, () => h(Steps)) })).rejects.toThrow(/schema with pages/)
  })
})

describe('the way to a question', () => {
  const Go = defineComponent({
    props: { path: { type: String, required: true } },
    setup(props) {
      const go = useGoToField()
      return () => h('button', { onClick: () => go(props.path) }, 'go')
    },
  })
  const goTo = async (engine: ReturnType<typeof engineOf>, path: string): Promise<void> => {
    await draw({ render: () => h(FormancyProvider, { engine }, () => [h(Go, { path }), h(FormancyForm)]) })
    fireEvent.click(screen.getByRole('button', { name: 'go' }))
    await nextTick()
    await nextTick()
  }

  test('leads to another page first', async () => {
    const engine = engineOf(PAGES as never, {}, { name: 'Ada' })
    await goTo(engine, 'note')
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Note' }))
  })

  // A fieldset takes no focus, so the link to a group did nothing.
  test('to a group leads to the first of its options', async () => {
    const options = [
      { value: 'y', label: 'Yes' },
      { value: 'n', label: 'No' },
    ]
    await goTo(engineOf([{ key: 'ok', type: 'radio', label: 'OK?', options }]), 'ok')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Yes' }))
  })

  test('to one in a row leads to that row', async () => {
    const rows = { key: 'items', type: 'repeater', label: 'Items', fields: [{ key: 'name', type: 'text', label: 'Name' }] } as const
    await goTo(engineOf([rows as never], {}, { items: [{ name: 'a' }, { name: 'b' }] }), 'items[1].name')
    expect(document.activeElement).toHaveProperty('value', 'b')
  })
})

describe('what sends the form', () => {
  const Send = defineComponent({ setup: () => ({ send: useSubmit() }), template: `<button @click="send()">send</button>` })

  test('takes whoever pressed it to the first thing that is wrong', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B', required: true },
    ])
    await draw({ render: () => h(FormancyProvider, { engine }, () => [h(FormancyForm), h(Send)]) })
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'B' }))
  })

  test('and to its page, from a button of the host’s own as from ours', async () => {
    // Pressed on the last page, which is right, it did nothing anybody could see: only our own button knew to change the page.
    const page = (key: string, required: boolean) => ({
      key,
      type: 'page' as const,
      label: key,
      fields: [{ key: `${key}_name`, type: 'text' as const, label: `Name ${key}`, required }],
    })
    const engine = engineOf([page('one', true), page('two', false)])
    engine.wizard()?.goTo(1)
    await draw({ render: () => h(FormancyProvider, { engine }, () => [h(FormancyForm, { hideSubmit: true }), h(Send)]) })
    expect(screen.queryByRole('textbox', { name: 'Name one' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name one' }))
  })

  // A host may draw the summary only once a submit was refused, over errors that are there already.
  test('and to a summary that comes with the errors in it', async () => {
    const engine = engineOf([{ key: 'b', type: 'text', label: 'B', required: true }])
    engine.submit()
    await draw({ render: () => h(FormancyProvider, { engine }, () => h(ErrorSummary)) })
    expect(document.activeElement?.getAttribute('data-formancy-part')).toBe('error-summary')
  })

  // The summary was not drawn yet when it was looked for, so the first field took the focus from it.
  test('and to the summary of all of them where the host has one', async () => {
    const engine = engineOf([{ key: 'b', type: 'text', label: 'B', required: true }])
    await draw({ render: () => h(FormancyProvider, { engine }, () => [h(ErrorSummary), h(FormancyForm), h(Send)]) })
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    await new Promise((resolve) => setTimeout(resolve))
    expect(document.activeElement?.getAttribute('data-formancy-part')).toBe('error-summary')
  })
})
