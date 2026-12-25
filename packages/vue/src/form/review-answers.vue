<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { answersToReview } from '@formancy/core/words'
import { useFormEngine, useFormText } from '../context.js'
import { usePartId } from '../part-id.js'

/**
 * The answers in words under their questions, one left unanswered as such, each with a way back that says which question it is for (0204, 0214). Focus goes to the heading
 * as it opens, so a screen reader says where the person now is. What sends the form is given inside.
 */
const emit = defineEmits<{ change: [field: string] }>()
const engine = useFormEngine()
const text = useFormText()
const headingId = usePartId()('review')
const heading = useTemplateRef<HTMLElement>('heading')
const answers = computed(() => answersToReview(engine, text))
onMounted(() => heading.value?.focus())
</script>

<template>
  <section data-formancy-part="review" :aria-labelledby="headingId">
    <h2 :id="headingId" ref="heading" tabindex="-1" data-formancy-part="review-heading">{{ text('review.heading') }}</h2>
    <p v-if="answers.length === 0" data-formancy-part="review-empty">{{ text('review.empty') }}</p>
    <dl v-else data-formancy-part="review-answers">
      <div v-for="answer in answers" :key="answer.path" data-formancy-part="review-answer">
        <dt>{{ answer.label }}</dt>
        <dd :data-formancy-part="answer.answered ? undefined : 'review-unanswered'">{{ answer.said }}</dd>
        <dd>
          <button type="button" @click="emit('change', answer.field)">
            {{ text('review.change') }} <span data-formancy-part="visually-hidden">{{ answer.label }}</span>
          </button>
        </dd>
      </div>
    </dl>
    <slot />
  </section>
</template>
