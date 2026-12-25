import { defineComponent, h } from 'vue'
import type { VNode } from 'vue'
import { parseRichText } from '@formancy/spec'
import type { RichBlock, RichInline } from '@formancy/spec'

const inline = (node: RichInline): VNode | string => {
  switch (node.kind) {
    case 'text':
      return node.text
    case 'strong':
      return h('strong', node.children.map(inline))
    case 'emphasis':
      return h('em', node.children.map(inline))
    case 'link':
      // `rel`, because the address was written by whoever filled the form in, and the page that shows it is usually an administrator's. The parser has refused anything but
      // http, https and mailto already.
      return h('a', { href: node.href, rel: 'noreferrer noopener nofollow ugc' }, node.children.map(inline))
  }
}

const block = (node: RichBlock): VNode =>
  node.kind === 'paragraph'
    ? h('p', node.children.map(inline))
    : h(
        node.ordered ? 'ol' : 'ul',
        node.items.map((item) => h('li', item.map(inline))),
      )

/**
 * Formatted text as it was written, made of elements and never of markup: nothing in it is put into the page as HTML.
 *
 * Written as functions and not as a template, because what it draws is a tree of itself.
 */
export const RichText = /* @__PURE__ */ defineComponent({
  name: 'RichText',
  props: { source: { type: String, required: true } },
  setup: (props) => () => {
    const blocks = parseRichText(props.source)
    return blocks.length === 0 ? null : h('div', { 'data-formancy-part': 'richtext' }, blocks.map(block))
  },
})
