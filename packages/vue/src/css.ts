import type { ObjectDirective } from 'vue'

type Css = Readonly<Record<string, string>> | undefined

const set = (element: HTMLElement | SVGElement, css: Css): void => {
  for (const [property, value] of Object.entries(css ?? {})) element.style.setProperty(property, value)
}

/**
 * `v-css="{ 'touch-action': 'none' }"`: a style that a control needs, set once it is on the page and never written into it.
 *
 * `:style` on a server is a `style` attribute, which a policy without `unsafe-inline` refuses as the page is read. Vue takes the attribute for
 * said and does not set it again, so the style was gone for good, and a signature scrolled the page while somebody signed.
 */
export const vCss: ObjectDirective<HTMLElement | SVGElement, Css> = {
  mounted: (element, { value }) => set(element, value),
  updated: (element, { value, oldValue }) => {
    for (const property of Object.keys(oldValue ?? {})) if (value?.[property] === undefined) element.style.removeProperty(property)
    set(element, value)
  },
  getSSRProps: () => ({}),
}
