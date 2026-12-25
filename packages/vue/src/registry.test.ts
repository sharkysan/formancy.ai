import { defineComponent, h, nextTick } from 'vue'
import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { FormancyForm, FormancyProvider, useField } from './index.js'
import { draw, engineOf } from './test-setup.js'

/** A design system's own controls in place of the built-in ones: by the type of a field, or by its path, which comes first. */
const Marked = (mark: string) =>
  defineComponent({
    props: { path: { type: String, required: true }, label: { type: String, required: true } },
    setup(props) {
      const { field, setValue } = useField(() => props.path)
      return () =>
        h('label', [
          `${mark}: ${props.label}`,
          h('input', {
            ...field.value.props.control,
            value: field.value.value ?? '',
            onInput: (event: Event) => setValue((event.target as HTMLInputElement).value),
          }),
        ])
    },
  })

describe('a control of the host’s own', () => {
  test('draws every field of its type, and leaves the others', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'textarea', label: 'B' },
    ])
    await draw({ render: () => h(FormancyProvider, { engine }, () => h(FormancyForm, { registry: { byType: { text: Marked('ours') } } })) })

    fireEvent.input(screen.getByLabelText(/^ours: A/), { target: { value: 'x' } })
    expect(engine.value()).toEqual({ a: 'x' })
    expect(screen.getByRole('textbox', { name: 'B' }).localName).toBe('textarea')
  })

  test('for one path comes before the one for its type', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B' },
    ])
    const registry = { byType: { text: Marked('type') }, byPath: { b: Marked('path') } }
    await draw({ render: () => h(FormancyProvider, { engine }, () => h(FormancyForm, { registry })) })
    expect(screen.getByLabelText(/^type: A/)).toBeTruthy()
    expect(screen.getByLabelText(/^path: B/)).toBeTruthy()
  })

  // A component that declares only what it uses is an ordinary one, and Vue puts what it does not declare on its root.
  test('may leave its label undeclared', async () => {
    const Plain = defineComponent({ inheritAttrs: false, props: { path: { type: String, required: true } }, template: `<output>{{ path }}</output>` })
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    await draw({ render: () => h(FormancyProvider, { engine }, () => h(FormancyForm, { registry: { byPath: { a: Plain } } })) })
    await nextTick()
    expect(document.querySelector('output')?.textContent).toBe('a')
  })
})
