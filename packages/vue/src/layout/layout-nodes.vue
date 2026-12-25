<script setup lang="ts">
import type { LayoutNode } from '@formancy/spec'
import LayoutNodeView from './layout-node.vue'
import { useShownNodes } from './shown.js'
import { vCss } from '../css.js'

/**
 * The nodes of one container, in the order they are written.
 *
 * A node that spans gets a cell to span with, and one that does not stands in the container as it is, so an arrangement without a span is drawn without one. The width is
 * said twice, since a selector can match an attribute and only a property can be counted with.
 */
defineProps<{ nodes: readonly LayoutNode[]; at: readonly number[] }>()
const shown = useShownNodes()
</script>

<template>
  <template v-for="{ node, index } in shown(nodes)" :key="index">
    <LayoutNodeView v-if="node.span === undefined" :node :at="[...at, index]" />
    <div v-else data-formancy-part="layout-cell" :data-span="node.span" v-css="node.span === 'all' ? undefined : { '--fm-span': String(node.span) }">
      <LayoutNodeView :node :at="[...at, index]" />
    </div>
  </template>
</template>
