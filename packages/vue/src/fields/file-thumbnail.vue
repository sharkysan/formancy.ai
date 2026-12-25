<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { thumbnailSize } from '@formancy/core'

/**
 * A picture of an image picked in this session, drawn from its bytes.
 *
 * On a canvas, and no `<img>` on an object URL: that is subject to the page's `img-src`, and a strict policy without `blob:` shows a broken image. Decoding the
 * bytes and drawing them takes no address at all. A file stored before this page has no bytes in the browser, and gets no picture. Decorative — the name beside it is
 * what is read out.
 */
const props = defineProps<{ source: File | undefined }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const image = computed(() =>
  props.source !== undefined && props.source.type.startsWith('image/') && typeof createImageBitmap === 'function' ? props.source : undefined,
)

watch(
  image,
  (source, _before, onCleanup) => {
    if (source === undefined) return
    let current = true
    onCleanup(() => (current = false))
    createImageBitmap(source).then(
      (bitmap) => {
        const target = canvas.value
        if (current && target !== null) {
          // The core's size, which every binding draws at.
          const { width, height } = thumbnailSize(bitmap.width, bitmap.height)
          target.width = width
          target.height = height
          target.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
        }
        bitmap.close()
      },
      // An image the browser cannot decode gets no picture; its name is still there.
      () => undefined,
    )
  },
  { immediate: true, flush: 'post' },
)
</script>

<template>
  <canvas v-if="image !== undefined" ref="canvas" data-formancy-part="file-thumbnail" aria-hidden="true" width="0" height="0" />
</template>
