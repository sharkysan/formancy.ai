<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { LAYOUT_LEAF_KINDS, layoutChildren } from '@formancy/spec'
import type { LayoutNode } from '@formancy/spec'
import { useFormEngine, useFormText } from '../context.js'
import { usePartId } from '../part-id.js'
import LayoutNodes from './layout-nodes.vue'
import { useShownNodes } from './shown.js'

/**
 * Parts of a form behind tabs. The strip is one place for the Tab key, with the arrows between the tabs. A panel is hidden by its attribute and not taken out: what is in it
 * is still part of the form, checked and sent. Somebody who is taken to a field behind a tab says so as they arrive, and the tab opens (0213).
 */
const props = defineProps<{ node: Extract<LayoutNode, { kind: 'tabs' }>; at: readonly number[] }>()
const engine = useFormEngine()
const text = useFormText()
const partId = usePartId()
const here = computed(() => props.at.join('.'))
const shownOf = useShownNodes()

// A tab over an empty panel is a heading over nothing, so only those with anything to show.
const tabs = computed(() =>
  shownOf(props.node.children).map(({ node, index }, position) => ({
    index,
    name: (node.kind === 'field' ? undefined : engine.text(node.label)) ?? text('tabs.unnamed', { position: position + 1 }),
    nodes: LAYOUT_LEAF_KINDS.has(node.kind) ? [node] : layoutChildren(node),
    tab: partId(`layout:${here.value}:tab:${String(position)}`),
    panel: partId(`layout:${here.value}:panel:${String(position)}`),
  })),
)
const chosen = ref(0)
// Another page can have fewer tabs than the one that was open.
const open = computed(() => Math.min(chosen.value, tabs.value.length - 1))

const press = (event: KeyboardEvent): void => {
  const last = tabs.value.length - 1
  const to = { ArrowRight: Math.min(open.value + 1, last), ArrowLeft: Math.max(open.value - 1, 0), Home: 0, End: last }[event.key]
  if (to === undefined) return
  event.preventDefault()
  chosen.value = to
  void nextTick(() => document.getElementById(tabs.value[to]?.tab ?? '')?.focus())
}
</script>

<template>
  <div data-formancy-part="layout-tabs" :data-formancy-layout-path="here">
    <div role="tablist" :aria-label="engine.text(node.label)" data-formancy-part="tablist" @keydown="press">
      <button
        v-for="({ index, name, tab, panel }, position) in tabs"
        :id="tab"
        :key="index"
        type="button"
        role="tab"
        :aria-controls="panel"
        :aria-selected="position === open"
        :tabindex="position === open ? 0 : -1"
        data-formancy-part="tab"
        @click="chosen = position"
      >
        {{ name }}
      </button>
    </div>
    <div
      v-for="({ index, nodes, tab, panel }, position) in tabs"
      :id="panel"
      :key="index"
      role="tabpanel"
      :aria-labelledby="tab"
      data-formancy-part="tabpanel"
      :hidden="position !== open"
      @formancy-reveal="chosen = position"
    >
      <LayoutNodes :nodes :at="[...at, index]" />
    </div>
  </div>
</template>
