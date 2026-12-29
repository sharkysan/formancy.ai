<script setup lang="ts">
import { computed } from 'vue'
import { useFormEngine, useFormText } from '../context.js'
import type { SubmitOutcome } from '../fields/registry.js'
import { useWizard } from '../use-wizard.js'
import FieldList from './field-list.vue'
import FormEnd from './form-end.vue'

/** A form with pages, one at a time: the steps, the page somebody is on, and the buttons that move between them. */
defineProps<{ layout?: string | undefined; review: boolean; hideSubmit: boolean; submitLabel?: string | undefined }>()
const emit = defineEmits<{ submit: [outcome: SubmitOutcome]; review: [] }>()
const engine = useFormEngine()
const text = useFormText()
const { position, next, back, goTo } = useWizard()

// Those the answers do not walk past, each with its place in the form, which is what the position counts. A step that Next never reaches reads as a broken button.
const steps = computed(() => {
  void position.value
  return engine
    .pages()
    .map((page, index) => ({ key: page.key, index, skipped: page.skipped, label: engine.text(page.def.label) ?? page.key }))
    .filter(({ skipped }) => !skipped)
})
const description = computed(() => engine.text(engine.pages()[position.value.page]?.def.description))
</script>

<template>
  <nav data-formancy-part="stepper" :aria-label="text('form.progress')">
    <ol>
      <li v-for="step in steps" :key="step.key" :aria-current="step.index === position.page ? 'step' : undefined">{{ step.label }}</li>
    </ol>
  </nav>
  <p v-if="description !== undefined" data-formancy-part="description">{{ description }}</p>
  <!-- Each page is drawn anew: which arrangement's nodes have anything to show is another question on every one. -->
  <FieldList :key="position.page" :page="position.page" :layout />
  <div data-formancy-part="wizard-nav">
    <button v-if="position.canGoBack" type="button" @click="back">{{ text('form.back') }}</button>
    <button v-if="position.canGoNext" type="submit" @click.prevent="next">{{ text('form.next') }}</button>
    <FormEnd v-else :review :hide-submit :submit-label="submitLabel" @submit="(outcome) => emit('submit', outcome)" @failed="goTo" @review="emit('review')" />
  </div>
</template>
