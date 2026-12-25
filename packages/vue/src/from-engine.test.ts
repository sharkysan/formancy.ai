import { computed, defineComponent, h, nextTick, reactive, ref, shallowRef } from 'vue'
import { describe, expect, test } from 'vitest'
import type { FormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider, useField, useFormEngine, useRepeater } from './index.js'
import { draw, engineOf } from './test-setup.js'

/** Runs `setup` below a provider and hands back what it made. */
async function under<Made>(engine: FormEngine, setup: () => Made): Promise<Made> {
  let made: Made | undefined
  const Inside = defineComponent({
    setup: () => {
      made = setup()
      return () => null
    },
  })
  await draw({ render: () => h(FormancyProvider, { engine }, () => h(Inside)) })
  return made as Made
}

describe('what the engine says, as a ref', () => {
  test('is the new answer straight after it is set, and calls nobody for another field', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B' },
    ])
    let asked = 0
    const { a, b } = await under(engine, () => {
      const { field } = useField('b')
      const counted = computed(() => {
        asked += 1
        return field.value.value
      })
      return { a: useField('a'), b: counted }
    })
    expect(b.value).toBeUndefined()
    a.setValue('x')
    expect(a.field.value.value).toBe('x')
    expect(b.value).toBeUndefined()
    expect(asked).toBe(1)
  })

  // Handed to Vue's error handler instead, it left whoever asked with `undefined` and no reason.
  test('is refused to the caller for a path no field has', async () => {
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    await under(engine, () => {
      expect(() => useField('typo')).toThrow()
      return undefined
    })
  })

  test('is the other path’s once the path is another', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B' },
    ])
    const path = ref('a')
    const { field, setValue } = await under(engine, () => useField(path))
    setValue('of a')
    path.value = 'b'
    expect(field.value.value).toBeUndefined()
    setValue('of b')
    expect(field.value.value).toBe('of b')
    expect(engine.value()).toEqual({ a: 'of a', b: 'of b' })
  })

  // Asked for its rows in the engine's own call, a list that had just gone threw into the engine in the middle of telling
  // the others, and what was being set was set for half of them.
  test('throws nothing into the engine once what it asks about has gone', async () => {
    const engine = engineOf([
      { key: 'rows', type: 'repeater', label: 'Rows', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
      { key: 'b', type: 'text', label: 'B' },
    ])
    engine.addRow(['rows'])
    const { rows, field } = await under(engine, () => ({ rows: useRepeater('rows').rows, field: useField('rows[0].name').field }))
    expect(field.value.label).toBe('Name')
    expect(() => engine.removeRow(['rows'], 0)).not.toThrow()
    expect(() => engine.setValue(['b'], 'x')).not.toThrow()
    expect(rows.value.ids).toEqual([])
  })
})

describe('the engine a host hands over', () => {
  // `ref(createFormEngine(…))` is what people write. Vue's wrapping of it is another object, for which the uploads begun on the
  // engine itself are not there.
  test('is the engine itself, wherever the host keeps it', async () => {
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    for (const kept of [ref(engine).value, reactive({ engine }).engine]) {
      expect(await under(kept, useFormEngine)).toBe(engine)
    }
  })

  test('can be another, whose form is drawn anew', async () => {
    const engine = shallowRef(engineOf([{ key: 'a', type: 'text', label: 'A' }]))
    const { host } = await draw({ render: () => h(FormancyProvider, { engine: engine.value }, () => h(FormancyForm)) })
    const before = host.querySelector('input')
    engine.value = engineOf([{ key: 'b', type: 'text', label: 'B' }])
    await nextTick()
    expect(host.querySelector('label')?.textContent).toBe('B')
    expect(host.querySelector('input')).not.toBe(before)
  })

  test('is read in words a host loads late', async () => {
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    const words = shallowRef<Record<string, Record<string, string>> | undefined>(undefined)
    const { host } = await draw({ render: () => h(FormancyProvider, { engine, words: words.value }, () => h(FormancyForm)) })
    expect(host.querySelector('button')?.textContent).toBe('Submit')
    words.value = { en: { 'form.submit': 'Send' } }
    await nextTick()
    expect(host.querySelector('button')?.textContent).toBe('Send')
  })
})
