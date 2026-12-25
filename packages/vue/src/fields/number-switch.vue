<script setup lang="ts">
import { computed } from 'vue'
import { useField } from '../use-field.js'
import NumberField from './number-field.vue'
import RatingField from './rating-field.vue'
import type { FieldComponentProps } from './registry.js'
import { scaleOf } from './scale.js'
import SliderField from './slider-field.vue'

/** A number is a box, or a scale where the author asked for one and gave it both its ends. Neither changes what is stored (0104). */
const props = defineProps<FieldComponentProps>()
const { field } = useField(() => props.path)
const scale = computed(() => scaleOf(field.value.def))
</script>

<template>
  <RatingField v-if="scale !== undefined && field.def.widget === 'rating'" :path :label :scale />
  <SliderField v-else-if="scale !== undefined && field.def.widget === 'slider'" :path :label :scale />
  <NumberField v-else :path :label />
</template>
