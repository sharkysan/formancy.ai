import type { SatteriProcessorOptions } from '@astrojs/markdown-satteri'

/**
 * What the documentation's build does to its Markdown besides what Starlight does (0283).
 *
 * Written for Sätteri, the processor Astro renders Markdown with. A plugin of the unified pipeline,
 * which `markdown.rehypePlugins` takes, would bring that whole pipeline back for two small steps.
 */
type HastPlugin = NonNullable<SatteriProcessorOptions['hastPlugins']>[number]

/**
 * Holds every table in a box that scrolls it, that the keyboard reaches, and that says by its name
 * which table it is: `styles/docs.css` draws the box and puts the table back to `display: table`.
 *
 * The box and never the `<table>`, which Starlight scrolls by `display: block`: a role or a tabindex
 * on it replaces the one thing it says of itself, that its cells are rows and columns.
 *
 * A group and not a region, which is a landmark. The self-hosting page alone has four tables beside
 * six asides, a landmark each, and a table under each heading would add as many again to the list a
 * screen reader moves by, every one repeating the heading it already moves by.
 *
 * Of tables written in Markdown: one written as HTML never reaches a plugin as an element, and no
 * page has one. A function, so each page starts with nothing of the last one's.
 */
export const scrollingTables: HastPlugin = () => {
  let heading: string | undefined
  const named = new Map<string, number>()

  return {
    name: 'formancy-scrolling-tables',
    element: {
      // One filter for both, so they are met in the order the page has them.
      filter: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table'],
      visit(node, ctx) {
        if (node.tagName !== 'table') {
          heading = ctx.textContent(node).trim()
          return
        }
        const title: unknown = ctx.data.astro?.frontmatter['title']
        // A heading with no text names nothing, and the page still does.
        const over = heading || (typeof title === 'string' ? title : '')
        if (over === '') {
          throw new Error(
            `${ctx.fileURL?.pathname ?? 'a page'} has a table with no heading before it and the page no title, so nothing names the box it scrolls in`,
          )
        }
        const count = (named.get(over) ?? 0) + 1
        named.set(over, count)
        ctx.wrapNode(node, {
          type: 'element',
          tagName: 'div',
          properties: {
            class: 'table-scroll',
            role: 'group',
            tabindex: '0',
            'aria-label': count === 1 ? over : `${over}, table ${String(count)}`,
          },
          children: [],
        })
      },
    },
  }
}

/**
 * Keeps Astro from prefetching a link that leaves the documentation for the rest of the site.
 *
 * Astro fetches a page on the same origin once the pointer rests on its link, and the
 * documentation is served under a policy that admits files under its own path alone (0234), so each
 * such pass was a refusal in the console. `site` and `base` are Astro's own settings.
 *
 * Whole addresses only, since those are how a page here leads out: `build-web.mjs` refuses a link that
 * begins with `/` and leaves `/docs/`. An `<a>` written as HTML in a page would pass both, and no page
 * has one.
 */
export const linksOutOf = ({ site, base }: { site: string; base: string }): HastPlugin => ({
  name: 'formancy-links-out',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      const href = node.properties['href']
      if (typeof href !== 'string' || !URL.canParse(href)) return
      const to = new URL(href)
      if (to.origin !== new URL(site).origin || to.pathname === base || to.pathname.startsWith(`${base}/`)) return
      ctx.setProperty(node, 'data-astro-prefetch', 'false')
    },
  },
})
