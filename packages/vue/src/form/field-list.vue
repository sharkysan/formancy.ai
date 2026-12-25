<script setup lang="ts">
import { computed, provide } from 'vue'
import { parsePath, placedPage } from '@formancy/core'
import { useFormEngine } from '../context.js'
import LayoutNodes from '../layout/layout-nodes.vue'
import { SHOWS } from '../layout/shown.js'
import FieldSlot from './field-slot.vue'
import RepeaterSection from './repeater-section.vue'

/** The fields: in the arrangement that is asked for and that the document has, or in the order of the model. On a paged form, those of one page. */
const props = defineProps<{ page?: number; layout?: string | undefined }>()
const engine = useFormEngine()

// A name the document does not have is a mistake in the host, and no reason to draw an empty form.
const arrangement = computed(() => (props.layout === undefined ? undefined : engine.schema().layouts?.find(({ name }) => name === props.layout)))
// Said where there are no pages as well: a form in the slot of one that has some would ask that one.
provide(SHOWS, (path) => props.page === undefined || placedPage(engine, path) === props.page)

const inPage = (wire: string): boolean => props.page === undefined || engine.pageOf(parsePath(wire)) === props.page
const repeaters = computed(() => engine.repeaterPaths().filter(inPage))
// A row's fields are drawn in their repeater's own section, never in the flat list: a row needs its buttons and its place among the others.
const leaves = computed(() => engine.fieldPaths().filter((wire) => !engine.repeaterPaths().some((repeater) => wire.startsWith(`${repeater}[`)) && inPage(wire)))
</script>

<template>
  <LayoutNodes v-if="arrangement !== undefined" :nodes="arrangement.nodes" :at="[]" />
  <template v-else>
    <FieldSlot v-for="wire in leaves" :key="wire" :path="wire" />
    <RepeaterSection v-for="wire in repeaters" :key="wire" :wire />
  </template>
</template>
