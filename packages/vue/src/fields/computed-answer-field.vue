<script setup lang="ts">
import { computed } from 'vue'
import { answerInWords } from '@formancy/core/words'
import { useFormEngine, useFormText } from '../context.js'
import { useField } from '../use-field.js'
import { useSourcedOptions } from '../use-sourced-options.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'

/**
 * A field that is read and not operated, where its own control has no read-only state: its answer in words, in a read-only box (0216, 0258).
 *
 * A computed value is the engine's. A tick box, a list, a matrix or a signature drawn as itself took a change the engine refused. `readonly`, never disabled,
 * as a computed number's box is: it stays where the Tab key goes and is not greyed out. A choice from a source is said by the source's name for what is stored,
 * asked for once and never searched, since nobody can open a list here.
 */
const props = defineProps<FieldComponentProps>()
const engine = useFormEngine()
const text = useFormText()
const { field } = useField(() => props.path)
const asked = computed(() => ({ ...field.value, disabled: true }))
const { options, remote } = useSourcedOptions({ path: () => props.path, field: asked }, '')
const said = computed(() => {
  const { def, value } = field.value
  return answerInWords(engine.schema(), remote.value === null ? def : { ...def, options: [...options.value] }, value, text, engine.locale())
})
</script>

<template>
  <FieldShell :path :field :label>
    <input type="text" readonly v-bind="field.props.control" :value="said" />
  </FieldShell>
</template>
