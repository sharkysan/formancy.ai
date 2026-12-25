import { Comment, Fragment, Text, defineComponent, h, inject } from 'vue'
import type { InjectionKey, VNode } from 'vue'

/** What a host draws for one field, by the field's path: a slot's function. */
type ForField = (at: { path: string }) => VNode[]

export interface HostContent {
  'field-addition'?: ForField | undefined
  'field-beside'?: ForField | undefined
}

/** The host's slots travel by injection: every place a field is drawn — the form, a layout, a group, a row — would otherwise pass them on. */
export const HOST_CONTENT: InjectionKey<HostContent> = Symbol('formancy-host-content')

/** Whether a slot drew nothing at all for a path, as `v-if` with no `v-else` does: a comment, or a list of them. */
function isNothing(drawn: readonly unknown[]): boolean {
  return drawn.every((node) => {
    const { type, children } = node as VNode
    if (type === Comment) return true
    if (type === Text) return typeof children === 'string' && children.trim() === ''
    return type === Fragment && Array.isArray(children) && isNothing(children)
  })
}

const contentOf = (host: HostContent | undefined, name: keyof HostContent, path: string): VNode[] | undefined => {
  const drawn = host?.[name]?.({ path })
  return drawn === undefined || isNothing(drawn) ? undefined : drawn
}

/**
 * The host's content for one field, as the last thing in the field's wrapper (0233): after its label, description, control
 * and error, so what the field says of itself stays together.
 *
 * It adds no role, no name and no id, and no control is described by it: the content is the host's, with links and buttons
 * named by the host, and read as a control's description it would be flattened into one string. Nothing is drawn, not even
 * the wrapper, where the host gives nothing, so a form drawn without additions is drawn as it was.
 *
 * Written as functions and not as templates, because a template cannot ask what a slot has drawn.
 */
export const FieldAddition = /* @__PURE__ */ defineComponent({
  name: 'FieldAddition',
  props: { path: { type: String, required: true } },
  setup(props) {
    const host = inject(HOST_CONTENT, undefined)
    return () => {
      const content = contentOf(host, 'field-addition', props.path)
      return content === undefined ? null : h('div', { 'data-formancy-part': 'field-addition' }, content)
    }
  },
})

/**
 * A field's box and the host's content after it, on one line a theme lays out (0237): the box first, so the keyboard
 * reaches the host's content right after the control and before the next field.
 *
 * Only the box goes in: a field's status, count and error stay rows of the field, under the line. Where the host gives
 * nothing nothing is wrapped, so a form drawn without content beside its fields is drawn as it was; where it gives a
 * component that draws nothing, the place beside is left empty, which a theme's `:empty` can see.
 */
export const FieldControlRow = /* @__PURE__ */ defineComponent({
  name: 'FieldControlRow',
  props: { path: { type: String, required: true } },
  setup(props, { slots }) {
    const host = inject(HOST_CONTENT, undefined)
    return () => {
      const box = slots['default']?.() ?? []
      const content = contentOf(host, 'field-beside', props.path)
      if (content === undefined) return box
      return h('div', { 'data-formancy-part': 'field-control-row' }, [...box, h('div', { 'data-formancy-part': 'field-beside' }, content)])
    }
  },
})
