<script setup lang="ts">
import { computed } from 'vue'
import type { PlacedGroup } from '@formancy/core'
import { useFormEngine } from '../context.js'
import { usePartId } from '../part-id.js'
import FieldSlot from './field-slot.vue'
import RepeaterSection from './repeater-section.vue'

/**
 * A group that an arrangement places whole: its fields under its name, the way a named section is drawn — a real group when it has a name, a box when it has none. What
 * it holds and in which order is `@formancy/core`'s, for every renderer (0151).
 */
const props = defineProps<{ path: string; group: PlacedGroup }>()
const engine = useFormEngine()
const partId = usePartId()
const label = computed(() => engine.text(props.group.def.label))
// A group's help describes all of it, so the group names it (0194).
const description = computed(() => engine.text(props.group.def.description))
const heading = computed(() => partId(`${props.path}:heading`))
</script>

<template>
  <div
    data-formancy-part="group"
    :data-formancy-field-path="path"
    :role="label === undefined ? undefined : 'group'"
    :aria-labelledby="label === undefined ? undefined : heading"
    :aria-describedby="description === undefined ? undefined : `${heading}-description`"
  >
    <p v-if="label !== undefined" :id="heading" data-formancy-part="group-heading">{{ label }}</p>
    <p v-if="description !== undefined" :id="`${heading}-description`" data-formancy-part="description">{{ description }}</p>
    <FieldSlot v-for="wire in group.fields" :key="wire" :path="wire" />
    <RepeaterSection v-for="wire in group.repeaters" :key="wire" :wire />
  </div>
</template>
