<script setup lang="ts">
import type { ResolvedOption } from './resolved-options.js'

/**
 * What an option is called: its picture and its words, inside its label, so that pressing the picture chooses the option and its text joins the name.
 * The space between is part of it, and only there: without one a screen reader says "…in the sunCat", and one before a word alone sets it off from its box.
 * Lazy, since a long list of pictures is one nobody may scroll to.
 */
defineProps<{ option: ResolvedOption }>()
</script>

<template>
  <img
    v-if="option.image !== undefined"
    data-formancy-part="option-image"
    :src="option.image.src"
    :alt="option.image.alt"
    loading="lazy"
    decoding="async"
  />{{ option.image === undefined ? option.label : ` ${option.label}` }}
</template>
