<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useFormText } from '../context.js'
import { useField } from '../use-field.js'
import FieldShell from './field-shell.vue'
import type { FieldComponentProps } from './registry.js'
import { vCss } from '../css.js'

type Point = [number, number]
type Stroke = Point[]

/**
 * Sign here: draw a mark, or type your name. Both are the feature: typing is how most people sign most things, and the only route a keyboard has. The last one used is
 * the answer, and never both.
 *
 * Drawn as SVG and stored as points, which scale, compare and mean something to a reader that is no browser (0083). Nothing says when each was drawn: that is what makes a
 * signature biometric.
 */
const props = defineProps<FieldComponentProps>()
const text = useFormText()
const { field, setValue, touch } = useField(() => props.path)
const surface = useTemplateRef<SVGSVGElement>('surface')
const answer = computed(() => (typeof field.value.value === 'object' && field.value.value !== null ? field.value.value : {}) as { drawn?: Stroke[]; typed?: string })
const drawn = computed(() => answer.value.drawn ?? [])
const box = computed(() => field.value.def.box ?? [600, 200])

/** The stroke somebody is drawing, and those finished before it. The answer has this one in it already, so read from there each move added it again. */
let stroke: Stroke | undefined
let before: Stroke[] = []

/**
 * A place on the screen in the field's own measure: whole numbers, since what the answer is worth must not hang on how a browser rounded, and inside the box, since a hand
 * that went over the edge has signed all the same. What is not laid out measures nought, and is taken as it is.
 */
const pointOf = ({ clientX, clientY }: PointerEvent): Point => {
  const { left = 0, top = 0, width = 0, height = 0 } = surface.value?.getBoundingClientRect() ?? {}
  const [wide = 600, high = 200] = box.value
  const x = (clientX - left) * (width === 0 ? 1 : wide / width)
  const y = (clientY - top) * (height === 0 ? 1 : high / height)
  return [Math.max(0, Math.min(wide, Math.round(x))), Math.max(0, Math.min(high, Math.round(y)))]
}
/** Nothing drawn is no answer. As an empty mark it would satisfy a required signature. */
const commit = (strokes: Stroke[]): void => setValue(strokes.length === 0 ? null : { drawn: strokes })

// A surface is no control, so nothing but these keeps it from taking a stroke while the field is disabled (0210).
const begin = (event: PointerEvent): void => {
  if (field.value.disabled) return
  before = drawn.value
  stroke = [pointOf(event)]
  surface.value?.setPointerCapture?.(event.pointerId)
}
const draw = (event: PointerEvent): void => {
  if (stroke === undefined || field.value.disabled) return
  stroke = [...stroke, pointOf(event)]
  commit([...before, stroke])
}
// Leaving the surface ends a stroke too, and comes again after the pen was lifted, when there is none to end: it threw away the stroke just drawn.
const end = (): void => {
  const finished = stroke
  stroke = undefined
  // One point is a tap, and no signature.
  if (finished !== undefined && finished.length < 2) commit(before)
}
const clear = (): void => {
  stroke = undefined
  before = []
  setValue(null)
}
/** For a browser that does not honour `touch-action`. Where it is honoured the event cannot be cancelled, and Chrome complains of the attempt. */
const keepStill = (event: TouchEvent): void => {
  if (event.cancelable) event.preventDefault()
}
const type = (event: Event): void => {
  const typed = (event.target as HTMLInputElement).value
  setValue(typed === '' ? null : { typed })
}
const lineOf = (points: Stroke): string => points.map(([x, y], step) => `${step === 0 ? 'M' : 'L'}${String(x)} ${String(y)}`).join(' ')
</script>

<template>
  <FieldShell :path :field :label>
    <div data-formancy-part="signature">
      <!--
        A graphic with a name and no control: what takes input is the box and the button beside it. `touch-action` is the control's and no theme's, since without it the page
        scrolls while somebody signs.
      -->
      <svg
        ref="surface"
        data-formancy-part="signature-surface"
        v-css="{ 'touch-action': 'none' }"
        :viewBox="`0 0 ${box[0]} ${box[1]}`"
        role="img"
        :aria-label="label"
        :aria-disabled="field.disabled ? true : undefined"
        @pointerdown="begin"
        @pointermove="draw"
        @pointerup="end"
        @pointerleave="end"
        @touchstart="keepStill"
        @touchmove="keepStill"
      >
        <path v-for="(points, at) in drawn" :key="at" data-formancy-part="signature-stroke" :d="lineOf(points)" fill="none" />
      </svg>
      <!--
        The field's control, the one part of a signature a keyboard can use, so a summary's link and a refused submit land here (0186). The field's name comes first in its
        own: `aria-label` outranks the label, and a name without it fails WCAG 2.5.3.
      -->
      <input
        v-bind="field.props.control"
        data-formancy-part="signature-typed"
        type="text"
        :value="answer.typed ?? ''"
        :aria-label="text('signature.typed', { label })"
        @input="type"
        @blur="touch"
      />
      <button data-formancy-part="signature-clear" type="button" :disabled="field.disabled" @click="clear">{{ text('signature.clear') }}</button>
    </div>
  </FieldShell>
</template>
