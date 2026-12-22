import { satteri } from '@astrojs/markdown-satteri'
import { describe, expect, test } from 'vitest'
import { linksOutOf, scrollingTables } from './markdown-plugins.js'

/**
 * What the documentation's build does to its Markdown besides what Starlight does (0283), asked of
 * the processor Astro renders the pages with rather than of the plugins by hand, so a Sätteri that
 * walks a page in another order, or wraps a node another way, fails here before it reaches a page.
 *
 * What only a browser sees — that a wrapper scrolls, takes the keyboard and hands the table over as
 * one — is `scripts/docs-browser-test.mjs`'s.
 */
async function rendered(markdown: string, frontmatter: Record<string, unknown> = {}): Promise<string> {
  const processor = satteri({ hastPlugins: [scrollingTables, linksOutOf({ site: 'https://formancy.ai', base: '/docs' })] })
  const renderer = await processor.createRenderer({})
  return (await renderer.render(markdown, { frontmatter })).code
}

const TABLE = '| Name | Meaning |\n| --- | --- |\n| `a` | one |\n'

/** The attributes of each wrapper, in the page's order. */
const wrappers = (html: string): string[] => [...html.matchAll(/<div ([^>]*class="table-scroll"[^>]*)>/g)].map((match) => match[1] ?? '')
const labels = (html: string): (string | undefined)[] => wrappers(html).map((attributes) => /aria-label="([^"]*)"/.exec(attributes)?.[1])

describe('a table in the documentation', () => {
  test('is held in a box the keyboard reaches, and says nothing of itself but that it is a table', async () => {
    // A role or a tabindex on the `<table>` replaces what it is: a screen reader then reads its
    // cells as one run of text, with no row and no column to move by.
    const html = await rendered(`## Environment\n\n${TABLE}`)

    expect(html).toMatch(/<div [^>]*class="table-scroll"[^>]*>\s*<table>/)
    expect(wrappers(html)).toHaveLength(1)
    expect(wrappers(html)[0]).toContain('role="group"')
    expect(wrappers(html)[0]).toContain('tabindex="0"')
    expect(html).not.toMatch(/<table [^>]*(?:role|tabindex)/)
  })

  test('is named by the heading over it, in the words the reader sees', async () => {
    // The nearest heading of any level, not the page's first: named by a chapter, the box says less
    // than the heading somebody just read. And its code and quotes are its text, not its markup.
    const html = await rendered(`## Two planes\n\nText.\n\n### The "\`!= null\`" guard\n\n${TABLE}`)

    expect(labels(html)).toEqual(['The “!= null” guard'])
  })

  test('is counted where a heading has more than one, so no two boxes answer to one name', async () => {
    const html = await rendered(`## Roles\n\n${TABLE}\nAnd:\n\n${TABLE}\n## After\n\n${TABLE}`)

    expect(labels(html)).toEqual(['Roles', 'Roles, table 2', 'After'])
  })

  test('is named by the page where no heading comes before it', async () => {
    // `start/compatibility` opens on its table: a box named by nothing is a stop the keyboard
    // makes with nothing said.
    expect(labels(await rendered(TABLE, { title: 'Compatibility' }))).toEqual(['Compatibility'])
  })

  test('is not named by a heading that says nothing', async () => {
    // A heading of an image alone, or an empty one, has no text: the box was named "", which a
    // screen reader treats as no name at all.
    expect(labels(await rendered(`##\n\n${TABLE}`, { title: 'Compatibility' }))).toEqual(['Compatibility'])
  })

  test('is refused where the page has neither, rather than drawn in a box with no name', async () => {
    await expect(rendered(TABLE)).rejects.toThrow(/no heading before it and the page no title/)
  })

  test('starts its page again at the next, so no page is named by the one built before it', async () => {
    // One plugin is handed to the processor for every page: state kept beside it, and not for each
    // page, named a page's first table by the last heading of another.
    const processor = satteri({ hastPlugins: [scrollingTables] })
    const renderer = await processor.createRenderer({})
    await renderer.render(`## Roles\n\n${TABLE}`, { frontmatter: {} })
    const next = await renderer.render(TABLE, { frontmatter: { title: 'Compatibility' } })

    expect(labels(next.code)).toEqual(['Compatibility'])
  })
})

describe('a link in the documentation', () => {
  test('is not prefetched where it leads to the rest of the site, which the policy refuses', async () => {
    // The documentation's policy admits files under `/docs/` alone, and Astro fetches whatever is on
    // the same origin once the pointer rests on it: six links in the text did it, not the header's only.
    const html = await rendered('[Playground](https://formancy.ai/playground/) and [home](https://formancy.ai/) and [bare](https://formancy.ai)')

    expect(html.match(/<a [^>]*>/g)).toEqual([
      '<a href="https://formancy.ai/playground/" data-astro-prefetch="false">',
      '<a href="https://formancy.ai/" data-astro-prefetch="false">',
      '<a href="https://formancy.ai" data-astro-prefetch="false">',
    ])
  })

  test('and is left alone where it leads inside the documentation or to another site', async () => {
    // Inside, the prefetch works and is wanted; another site's Astro never fetches. A host that only
    // starts with this one's name is another site.
    const html = await rendered(
      '[in](/docs/start/react/), [in, whole](https://formancy.ai/docs/start/react/), [out](https://github.com/sharkysan), [near](https://formancy.ai.example/)',
    )

    expect(html.match(/<a /g)).toHaveLength(4)
    expect(html).not.toContain('data-astro-prefetch')
  })
})
