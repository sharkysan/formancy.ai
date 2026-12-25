<script setup lang="ts">
import { computed, inject } from 'vue'
import { datagridColumns } from '@formancy/spec'
import type { FieldDef } from '@formancy/spec'
import { useFormEngine } from '../context.js'
import { FORM_OPTIONS } from '../fields/registry.js'
import type { RepeaterRows } from '../use-repeater.js'
import FieldSlot from './field-slot.vue'
import { vCss } from '../css.js'

/**
 * The rows of a repeater as a grid: a strip of headings, and in each row a cell to a column.
 *
 * No role in here, by decision (0065). `grid` would take the arrow keys, which the controls in the cells have a use for, and a heading names nothing: each control keeps its
 * own label, so a theme can drop the headings on a phone and change what nobody hears.
 */
const props = defineProps<{ wire: string; def: FieldDef; rows: RepeaterRows }>()
const engine = useFormEngine()
const options = inject(FORM_OPTIONS, {})

const declared = computed(() => props.def.columns ?? [])
const columns = computed(() =>
  datagridColumns(props.def, declared.value).map(({ key, child, column }) => ({
    key,
    align: column?.align,
    width: column?.width,
    heading:
      engine.text(column?.header) ??
      engine.text(child?.label) ??
      options.labels?.[`${props.wire}[].${key}`] ??
      options.labels?.[`${props.wire}[0].${key}`] ??
      key,
  })),
)
// As one property that lays nothing out by itself, so that a theme's rule for a narrow window wins. Only where an author gave a width, so the theme's own is used otherwise.
const tracks = computed(() =>
  declared.value.some(({ width }) => width !== undefined)
    ? columns.value.map(({ width }) => (width === undefined ? '1fr' : `${String(width)}fr`)).join(' ')
    : undefined,
)
// Those the engine has, and not those a column would have: a document nobody checked draws an empty cell. Asked again with the rows, since nothing tells
// Vue that the engine has more of them.
const paths = computed(() => (void props.rows, new Set(engine.fieldPaths())))
</script>

<template>
  <div data-formancy-part="datagrid" :data-columns="columns.length" v-css="tracks === undefined ? undefined : { '--fm-datagrid-columns': tracks }">
    <div v-if="rows.ids.length > 0" data-formancy-part="datagrid-head">
      <span v-for="{ key, align, heading } in columns" :key data-formancy-part="datagrid-heading" :data-align="align">{{ heading }}</span>
    </div>
    <div v-for="(id, index) in rows.ids" :key="id" data-formancy-part="datagrid-row">
      <!-- A cell with nothing in it is drawn all the same: a rule that hides one answer must not move the rest of its row out of line. -->
      <div v-for="{ key, align } in columns" :key data-formancy-part="datagrid-cell" :data-align="align">
        <FieldSlot v-if="paths.has(`${wire}[${index}].${key}`)" :key="index" :path="`${wire}[${index}].${key}`" />
      </div>
      <!-- One cell for all of a row's buttons, of which the first and the last row have fewer. -->
      <div data-formancy-part="datagrid-actions"><slot :index /></div>
    </div>
  </div>
</template>
