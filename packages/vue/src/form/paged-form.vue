<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { useFormEngine, useFormText } from '../context.js'
import { focusPage } from '../focus-control.js'
import type { SubmitOutcome } from '../fields/registry.js'
import { useWizard } from '../use-wizard.js'
import EnterButton from './enter-button.vue'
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

const stepper = useTemplateRef<HTMLElement>('stepper')
const buttons = useTemplateRef<HTMLElement>('buttons')
// Whoever pressed Enter in a box goes on typing on the next page: theirs went with its page.
const goOn = async (inBox: boolean): Promise<void> => {
  if (!(await next()) || !inBox) return
  await nextTick()
  if (stepper.value !== null && buttons.value !== null) await focusPage(stepper.value, buttons.value)
}
</script>

<template>
  <nav ref="stepper" data-formancy-part="stepper" :aria-label="text('form.progress')">
    <ol>
      <li v-for="step in steps" :key="step.key" :aria-current="step.index === position.page ? 'step' : undefined">{{ step.label }}</li>
    </ol>
  </nav>
  <p v-if="description !== undefined" data-formancy-part="description">{{ description }}</p>
  <!-- Each page is drawn anew: which arrangement's nodes have anything to show is another question on every one. -->
  <FieldList :key="position.page" :page="position.page" :layout />
  <div ref="buttons" data-formancy-part="wizard-nav">
    <button v-if="position.canGoBack" type="button" @click="back">{{ text('form.back') }}</button>
    <EnterButton v-if="position.canGoNext" @press="goOn">{{ text('form.next') }}</EnterButton>
    <FormEnd v-else :review :hide-submit :submit-label="submitLabel" @submit="(outcome) => emit('submit', outcome)" @failed="goTo" @review="emit('review')" />
  </div>
</template>
