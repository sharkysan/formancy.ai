import { defineComponent, h, nextTick, ref } from 'vue'
import { describe, expect, test } from 'vitest'
import { FormancyForm, FormancyProvider } from './index.js'
import { draw, engineOf } from './test-setup.js'

/**
 * What a host draws under a field follows the host, however the host writes the slot (0233).
 *
 * Vue changes a component's slots in place, and what is drawn far below is not told. A slot that is there from the start
 * and reads the host's state inside follows by itself, which is the one way that hides the fault.
 */
const said = (host: HTMLElement): string[] => [...host.querySelectorAll('[data-formancy-part="field-addition"]')].map((part) => part.textContent?.trim() ?? '')

const Given = defineComponent({
  props: { value: { type: String, required: true } },
  setup:
    (props, { slots }) =>
    () =>
      slots['default']?.({ value: props.value }),
})

const WAYS: Record<string, string> = {
  'read inside': `<FormancyForm><template #field-addition="{ path }">{{ path }} {{ word }}</template></FormancyForm>`,
  'under a v-if': `<FormancyForm><template v-if="word !== 'one'" #field-addition="{ path }">{{ path }} {{ word }}</template></FormancyForm>`,
  'in a v-for': `<FormancyForm><template v-for="item in [word]" :key="item" #field-addition="{ path }">{{ path }} {{ item }}</template></FormancyForm>`,
  'in the slot of another': `<Given :value="word" v-slot="{ value }"><FormancyForm><template #field-addition="{ path }">{{ path }} {{ value }}</template></FormancyForm></Given>`,
}

describe('what a host draws under a field', () => {
  test.each(Object.entries(WAYS))('follows the host: %s', async (_way, form) => {
    const word = ref('one')
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    const { host } = await draw({
      components: { FormancyForm, FormancyProvider, Given },
      setup: () => ({ engine, word }),
      template: `<FormancyProvider :engine="engine">${form}</FormancyProvider>`,
    })
    word.value = 'two'
    await nextTick()
    expect(said(host)).toEqual(['a two'])
  })

  test('and one written as a function that reads the state outside', async () => {
    const word = ref('one')
    const engine = engineOf([{ key: 'a', type: 'text', label: 'A' }])
    const { host } = await draw({
      render: () => {
        const now = word.value
        return h(FormancyProvider, { engine }, () => h(FormancyForm, null, { 'field-addition': ({ path }: { path: string }) => h('span', `${path} ${now}`) }))
      },
    })
    word.value = 'two'
    await nextTick()
    expect(said(host)).toEqual(['a two'])
  })

  // An element round nothing is a gap a theme draws, under every field a host has nothing for.
  test('is not there at all for a field the host has nothing for', async () => {
    const engine = engineOf([
      { key: 'a', type: 'text', label: 'A' },
      { key: 'b', type: 'text', label: 'B' },
    ])
    const { host } = await draw({
      components: { FormancyForm, FormancyProvider },
      setup: () => ({ engine }),
      template: `<FormancyProvider :engine="engine"><FormancyForm><template #field-addition="{ path }"><em v-if="path === 'b'">help</em></template></FormancyForm></FormancyProvider>`,
    })
    expect(said(host)).toEqual(['help'])
  })
})
