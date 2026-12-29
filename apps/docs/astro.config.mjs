// @ts-check
import { satteri } from '@astrojs/markdown-satteri'
import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import { linksOutOf, scrollingTables } from './src/markdown-plugins.ts'

const site = 'https://formancy.ai'
const base = '/docs'

export default defineConfig({
  // Where these pages actually live. formancy.ai is one static deployment: the
  // landing page at `/`, the playground at `/playground/`, these at `/docs/`.
  // Without `base` every link Starlight generates points at the landing page's
  // root, and without `site` the sitemap is silently skipped.
  site,
  base,
  // Every table in a box that scrolls, and no link out of these pages prefetched (0283). The build
  // is run with `--force`: Astro keeps the pages it rendered in `node_modules/.astro`, and a change to
  // `expressiveCode` below left them as they were, so a check read the pages from before it.
  markdown: { processor: satteri({ hastPlugins: [scrollingTables, linksOutOf({ site, base })] }) },
  integrations: [
    starlight({
      title: 'formancy.ai',
      favicon: '/favicon.svg',
      // The header's only link used to be Starlight's own title, which points at
      // the docs root -- so on a one-origin deployment it went to the page you
      // were already on. These pages are a third of formancy.ai and had no way
      // back to the other two, or to the repository, on exactly the pages where
      // somebody is still deciding whether to use any of it.
      // `SocialIcons` adds the playground, before the icons below.
      components: { SiteTitle: './src/components/SiteTitle.astro', SocialIcons: './src/components/SocialIcons.astro' },
      // The site's accent and faces, and what a table and twice the text size need (0283).
      customCss: ['./src/styles/docs.css'],
      // An example is read whole rather than scrolled line by line, its wrapped lines two columns in
      // from their first, so that a command broken in two is not read as two commands. One whose
      // columns only line up unwrapped says `wrap=false` in its fence.
      expressiveCode: { defaultProps: { wrap: true, preserveIndent: true, hangingIndent: 2 } },
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/sharkysan/formancy.ai',
        },
      ],
      // Starlight writes the title, description and URL for each page; the
      // preview image is the landing page's, so a shared docs link looks like
      // the rest of formancy.ai rather than a bare text card.
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://formancy.ai/og.png' } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: 'https://formancy.ai/og.png' } },
        { tag: 'meta', attrs: { name: 'twitter:site', content: '@formancyai' } },
      ],
      description:
        'A visual form builder for Angular and React. Conditional fields, validation and your own styling. Open source, with an optional self-hosted backend.',
      sidebar: [
        {
          label: 'Start here',
          items: [
            { label: 'What is formancy?', slug: 'index' },
            { label: 'Quickstart: React', slug: 'start/react' },
            { label: 'Quickstart: Angular', slug: 'start/angular' },
            { label: 'Quickstart: Vue', slug: 'start/vue' },
            { label: 'Quickstart: self-hosting', slug: 'start/self-hosting' },
            { label: 'Quickstart: coding agents', slug: 'start/agents' },
            { label: 'Starter templates', slug: 'start/templates' },
            { label: 'Compatibility', slug: 'start/compatibility' },
          ],
        },
        {
          label: 'Concepts',
          items: [
            { label: 'The schema', slug: 'concepts/schema' },
            { label: 'Logic and expressions', slug: 'concepts/logic' },
            { label: 'Versioning', slug: 'concepts/versioning' },
            { label: 'Drafts', slug: 'concepts/drafts' },
            { label: 'Files', slug: 'concepts/files' },
            { label: 'Rich text', slug: 'concepts/rich-text' },
            { label: 'Scanning', slug: 'concepts/scanning' },
            { label: 'Lists from a source', slug: 'concepts/options-sources' },
            { label: 'Typed submissions', slug: 'concepts/typed-submissions' },
            { label: 'Conformance', slug: 'concepts/conformance' },
          ],
        },
        {
          label: 'Reference',
          items: [{ label: 'Spec reference', slug: 'reference/spec' }],
        },
        {
          label: 'Project',
          items: [{ label: 'Roadmap and status', slug: 'project/roadmap' }],
        },
      ],
    }),
  ],
})
