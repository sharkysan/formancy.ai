<script setup lang="ts">
import { computed } from 'vue'
import { layoutChildren } from '@formancy/spec'
import type { LayoutNode } from '@formancy/spec'
import { useFormEngine } from '../context.js'
import { usePartId } from '../part-id.js'
import CodeNode from './code-node.vue'
import LayoutNodes from './layout-nodes.vue'
import LayoutTabs from './layout-tabs.vue'
import PlacedPath from './placed-path.vue'

/** One node of an arrangement. A builder finds it on the page by `data-formancy-layout-path`. */
const props = defineProps<{ node: LayoutNode; at: readonly number[] }>()
const engine = useFormEngine()
const partId = usePartId()
const here = computed(() => props.at.join('.'))
// In the engine's locale: in the document's default, a German form had German fields under English headings (0107).
const label = computed(() => ('label' in props.node ? engine.text(props.node.label) : undefined))
const heading = computed(() => partId(`layout:${here.value}`))
</script>

<template>
  <!-- Another field in this place is another control: by its place alone it would take over what the one before knew of itself, a file just removed among it. -->
  <PlacedPath v-if="node.kind === 'field'" :key="node.path" :path="node.path" />
  <CodeNode v-else-if="node.kind === 'qrcode'" :node :at />
  <LayoutTabs v-else-if="node.kind === 'tabs'" :node :at />
  <!-- How two fields stand is nothing to a screen reader: "group" round every pair of them is noise. -->
  <div v-else-if="node.kind === 'row'" data-formancy-part="layout-row" :data-formancy-layout-path="here" :data-columns="node.children.length">
    <LayoutNodes :nodes="node.children" :at />
  </div>
  <div v-else-if="node.kind === 'column'" data-formancy-part="layout-column" :data-formancy-layout-path="here">
    <LayoutNodes :nodes="node.children" :at />
  </div>
  <!-- A table of fields or a section: with a name a real group that says so, and without one a box. -->
  <div
    v-else
    :data-formancy-part="node.kind === 'table' ? 'layout-table' : 'layout-section'"
    :data-formancy-layout-path="here"
    :data-columns="node.kind === 'table' ? node.columns : undefined"
    :role="label === undefined ? undefined : 'group'"
    :aria-labelledby="label === undefined ? undefined : heading"
  >
    <p v-if="label !== undefined" :id="heading" data-formancy-part="layout-section-heading">{{ label }}</p>
    <LayoutNodes :nodes="layoutChildren(node)" :at />
  </div>
</template>
