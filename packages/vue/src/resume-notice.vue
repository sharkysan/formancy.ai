<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { questionsToName } from '@formancy/core'
import type { ResumeMigration } from '@formancy/core'
import { useFormText } from './context.js'
import { useFocusWhen } from './use-focus-when.js'

/**
 * What somebody is told who comes back to a draft of a form that has changed since (0293). Nothing where it came back as it was: a form that opens by saying that nothing
 * happened teaches people to put the notice away unread. It takes focus, which is how it is announced.
 */
const props = defineProps<{
  /** Left out or undefined when the draft came back unchanged. */
  migration?: ResumeMigration | undefined
  /** The host's own words for a question, by its path. The server sends the form's. */
  labels?: Readonly<Record<string, string>> | undefined
}>()
const text = useFormText()
const region = useTemplateRef<HTMLElement>('region')
const setAside = computed(() => (props.migration === undefined ? [] : questionsToName(props.migration, props.labels)))
useFocusWhen(region, () => props.migration)
</script>

<template>
  <div
    v-if="migration !== undefined"
    ref="region"
    role="region"
    :aria-label="text('resume.heading')"
    data-formancy-part="resume-notice"
    :data-state="migration.severity"
    tabindex="-1"
  >
    <h2 data-formancy-part="resume-notice-heading">{{ text('resume.heading') }}</h2>
    <!-- Three whole sentences, and not one with a hole in it, which a translator could not turn round. -->
    <p v-if="migration.severity === 'breaking'">
      {{ text('resume.breaking.kept') }} <strong>{{ text('resume.breaking.cannotSubmit') }}</strong> {{ text('resume.breaking.restart') }}
    </p>
    <template v-else>
      <p>{{ setAside.length === 0 ? text('resume.changed') : text('resume.setAside', { count: setAside.length }) }}</p>
      <ul v-if="setAside.length > 0" data-formancy-part="resume-notice-list">
        <li v-for="{ path, label } in setAside" :key="path">{{ label }}</li>
      </ul>
    </template>
  </div>
</template>
