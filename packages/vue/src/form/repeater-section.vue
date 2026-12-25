<script setup lang="ts">
import { computed, inject, nextTick, useTemplateRef } from 'vue'
import { useFormEngine, useFormText } from '../context.js'
import ErrorText from '../fields/error-text.vue'
import FieldDescription from '../fields/field-description.vue'
import { FORM_OPTIONS } from '../fields/registry.js'
import RequiredHint from '../fields/required-hint.vue'
import { focusRow } from '../focus-row.js'
import type { RowFocus } from '../focus-row.js'
import { useField } from '../use-field.js'
import { useRepeater } from '../use-repeater.js'
import FieldSlot from './field-slot.vue'
import RowButtons from './row-buttons.vue'
import RowGrid from './row-grid.vue'

const props = defineProps<{ wire: string }>()
const engine = useFormEngine()
const text = useFormText()
const options = inject(FORM_OPTIONS, {})
const { rows, addRow, removeRow, moveRow } = useRepeater(() => props.wire)
// The repeater's own state, as a field has one: whether it is shown, disabled or required, and its errors — the bounds' and the rules' aimed at it (0184).
const { field } = useField(() => props.wire)
const def = computed(() => engine.repeaters().find((candidate) => candidate.wire === props.wire)?.def)
const label = computed(() => engine.text(def.value?.label) ?? options.labels?.[props.wire] ?? props.wire)
const invalid = computed(() => field.value.touched && field.value.errors.length > 0)

// Each row's fields, found once for all of them, and again with the rows, since nothing tells Vue that the engine has more of them.
const leaves = computed(() => {
  const paths = engine.fieldPaths()
  return rows.value.ids.map((_id, index) => paths.filter((leaf) => leaf.startsWith(`${props.wire}[${String(index)}]`)))
})

// Where focus goes once a row a person added, removed or moved is drawn: the button pressed may have gone with its row, or with the room for another (0219).
const fieldset = useTemplateRef<HTMLFieldSetElement>('fieldset')
const addButton = useTemplateRef<HTMLButtonElement>('add-button')
const change = (rowsChange: () => void, target: RowFocus): void => {
  rowsChange()
  void nextTick(() => (fieldset.value === null ? undefined : focusRow(fieldset.value, target, addButton.value)))
}
const add = (): void => change(addRow, { row: rows.value.ids.length, parts: [] })
const remove = (index: number): void => {
  const count = rows.value.ids.length
  change(() => removeRow(index), count === 1 ? 'add' : { row: Math.min(index, count - 2), parts: [] })
}
const move = (from: number, to: number): void => change(() => moveRow(from, to), { row: to, parts: to < from ? ['row-up', 'row-down'] : ['row-down', 'row-up'] })
</script>

<template>
  <!--
    Out of the document while hidden, as a field is: its rows are not validated then, and its add button would take answers to a question that
    was withdrawn. The repeater's own path stands beside its rows', and its own id, so the error summary's link and a failed submit land here.
  -->
  <fieldset
    v-if="field.visible"
    :id="field.props.control.id"
    ref="fieldset"
    data-formancy-part="repeater"
    :data-formancy-field-path="wire"
    :data-state="invalid ? 'invalid' : 'valid'"
    :aria-describedby="field.props.control['aria-describedby']"
  >
    <legend data-formancy-part="repeater-legend">{{ label }}</legend>
    <RequiredHint :field />
    <FieldDescription :field />
    <!-- `columns` without the widget does nothing: a list that became a grid because somebody gave a width would be a surprise (0066). -->
    <RowGrid v-if="def?.widget === 'datagrid'" v-slot="{ index }" :wire :def :rows>
      <RowButtons :disabled="field.disabled" :read-only="field.readOnly" :def :label :index :rows @remove="remove(index)" @move="(to) => move(index, to)" />
    </RowGrid>
    <!-- Keyed by identity, not position: removing a row renumbers every row after it, and an index would give each the boxes of another. -->
    <template v-else>
      <div v-for="(id, index) in rows.ids" :key="id" data-formancy-part="row">
        <FieldSlot v-for="leaf in leaves[index]" :key="leaf" :path="leaf" />
        <RowButtons :disabled="field.disabled" :read-only="field.readOnly" :def :label :index :rows @remove="remove(index)" @move="(to) => move(index, to)" />
      </div>
    </template>
    <ErrorText v-if="invalid" :field />
    <!--
      Where the add button was, once the repeater is full: a region drawn before it fills, so a screen reader hears it as it fills (0220). Not on one a
      rule computes, which nobody adds to.
    -->
    <p v-if="def?.maxItems !== undefined && !field.readOnly" role="status" data-formancy-part="repeater-status">
      {{ rows.canAdd ? '' : text('repeater.full', { max: def.maxItems }) }}
    </p>
    <button v-if="rows.canAdd" ref="add-button" type="button" :disabled="field.disabled" @click="add">
      {{ def?.addLabel ?? text('repeater.add', { label }) }}
    </button>
  </fieldset>
</template>
