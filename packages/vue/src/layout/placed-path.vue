<script setup lang="ts">
import { computed } from 'vue'
import { placedGroup } from '@formancy/core'
import { useFormEngine } from '../context.js'
import FieldSlot from '../form/field-slot.vue'
import GroupSection from '../form/group-section.vue'
import RepeaterSection from '../form/repeater-section.vue'

/** What stands at a path that an arrangement places: a field, a list of rows, or a group with all it holds. */
const props = defineProps<{ path: string }>()
const engine = useFormEngine()
const isRepeater = computed(() => engine.repeaterPaths().includes(props.path))
const group = computed(() => placedGroup(engine, props.path))
</script>

<template>
  <RepeaterSection v-if="isRepeater" :wire="path" />
  <GroupSection v-else-if="group !== undefined" :path :group />
  <FieldSlot v-else :path />
</template>
