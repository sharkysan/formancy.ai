<script setup lang="ts">
import { FormancyForm, FormancyProvider } from '@formancy/vue'

/**
 * What the checker has to refuse, never drawn. A declaration that cannot be read in this project makes every component
 * `any`, and then all of the project type-checks, with nothing said: that is what a comment expecting an error finds out.
 */
</script>

<template>
  <!-- @vue-expect-error a form is drawn over an engine -->
  <FormancyProvider />
  <!-- @vue-expect-error it is asked for a review, or not -->
  <FormancyForm :review="'yes'" />
  <FormancyForm>
    <template #field-addition="{ path }">
      <!-- @vue-expect-error a path is a string -->
      {{ path.notThere() }}
    </template>
  </FormancyForm>
</template>
