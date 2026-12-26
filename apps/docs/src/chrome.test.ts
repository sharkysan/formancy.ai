import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The way out of the documentation.
 *
 * Asked for: *"can I have the https://formancy.ai/docs/ with links to the top level
 * page and github? (and the icon)"*. Measured in the built page before anything
 * changed — the header held one thing, a text link reading "formancy.ai" that
 * pointed at `/docs/`:
 *
 * ```html
 * <a href="/docs/" class="site-title"><span>formancy.ai</span></a>
 * ```
 *
 * So the reference was a place with no exit. Somebody reading it could reach the
 * landing page, the playground or the repository by editing the address bar and no
 * other way, on the three pages of one site where a visitor is most likely to be
 * deciding whether to use the thing at all.
 *
 * None of this can be checked by rendering: the docs are built by Astro and these
 * tests run before any build. What they can do is hold the configuration to the
 * facts it has to agree with — the repository the manifests name, and a home link
 * that leaves `/docs/` — which is the part that goes wrong silently.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')

const config = (): string => readFileSync(join(repo, 'apps', 'docs', 'astro.config.mjs'), 'utf8')

/** What a component renders: everything after its frontmatter fence, so that prose about the markup is not read as the markup. */
const template = (name: string): string => {
  const component = readFileSync(join(here, 'components', name), 'utf8')
  return component.slice(component.indexOf('---', 3) + 3)
}

describe('the documentation has a way out of itself', () => {
  test('links to the repository the manifests name, rather than to a URL typed twice', () => {
    // Derived: the address comes from a published manifest, so a repository that
    // moved cannot leave the documentation pointing at where it was. The
    // manifest's `git+` prefix and `.git` suffix are the packaging form of the
    // same address.
    const manifest = JSON.parse(readFileSync(join(repo, 'packages', 'spec', 'package.json'), 'utf8')) as { repository?: { url?: string } }
    const url = (manifest.repository?.url ?? '').replace(/^git\+/, '').replace(/\.git$/, '')

    expect(url).toMatch(/^https:\/\/github\.com\//)
    expect(config()).toContain(url)
  })

  test('and the link home leaves the documentation, which the title alone did not', () => {
    // The whole defect in one assertion. Starlight points its own title at the
    // docs root, so a header link is not the same thing as a way out: this fails
    // if the home link ever becomes another path under `/docs`.
    // The TEMPLATE, which is everything after the frontmatter fence. Written
    // against the whole file this read the doc comment above it — which quotes
    // the markup being replaced, `<a href="/docs/">`, and so failed on prose
    // describing the defect rather than on the defect.
    const title = template('SiteTitle.astro')

    // Two plain facts about the template rather than a parse of it. The home link
    // is an expression — one origin in production, two servers in development —
    // so there is no literal to compare; what there is, is that nothing in the
    // markup points back inside the documentation.
    expect(title).toMatch(/href=/)
    expect(title).not.toContain('/docs')
  })

  test('and no link a component draws is prefetched, because the policy refuses what is outside', () => {
    // Every override here exists to lead out of `/docs/`, and Astro fetches a page of the same
    // origin once the pointer rests on its link, which the documentation's policy refuses: passing
    // over the way home logged an error each time (0283). Of every component, so that the next link
    // out cannot be added without it; the ones in the text are `markdown-plugins.test.ts`'s.
    const links = readdirSync(join(here, 'components'))
      .filter((name) => name.endsWith('.astro'))
      .flatMap((name) => (template(name).match(/<a\s[^>]*>/g) ?? []).map((tag) => ({ name, tag })))

    expect(links.map(({ name }) => name)).toEqual(expect.arrayContaining(['SiteTitle.astro', 'SocialIcons.astro']))
    expect(links.filter(({ tag }) => !tag.includes('data-astro-prefetch="false"'))).toEqual([])
  })

  test('and the playground is one of them, drawn before the icons Starlight still draws', () => {
    // The documentation described a builder it had no link to: the playground was reached by going
    // home first. `SocialIcons` is the one place Starlight renders both in the header and in a
    // phone's menu, and the icons stay its own, from `social` in the config, so an icon added
    // there still appears.
    const icons = template('SocialIcons.astro')

    expect(icons).toMatch(/Playground\s*<\/a>[\s\S]*<Default\s*\/>/)
    expect(config()).toMatch(/SocialIcons: '\.\/src\/components\/SocialIcons\.astro'/)
  })

  test('and it is wired in, because a component nothing renders is a file', () => {
    // Starlight only uses an override it is told about. Written without this, the
    // component existed, the test above passed on its source, and the built page
    // was unchanged.
    expect(config()).toContain('SiteTitle')
  })

  test('and it is in the site’s violet, which is typed once for each', () => {
    // The documentation takes the site's accent (0283), which is the light room's (0316), and types it, since its own theme sets the rest:
    // a room that changed its violet would leave the documentation in the old one, with every check of contrast still passing.
    const violet = (file: string, property: string): string[] =>
      [...readFileSync(join(repo, ...file.split('/')), 'utf8').matchAll(new RegExp(`${property}:\\s*(#[0-9a-f]{6});`, 'g'))].map((match) => match[1]!)
    const [client, ...others] = violet('packages/themes/room.css', '--client')

    expect(others).toEqual([])
    expect(violet('apps/docs/src/styles/docs.css', '--sl-color-accent')).toContain(client)
  })

  test('the mark travels with it, from the file the favicon already uses', () => {
    // One drawing, not two: the header logo and the tab icon are the same four
    // rectangles, and a second copy is one that gets updated alone.
    const logo = readFileSync(join(repo, 'apps', 'docs', 'src', 'assets', 'mark.svg'), 'utf8')
    const favicon = readFileSync(join(repo, 'apps', 'docs', 'public', 'favicon.svg'), 'utf8')

    const shapes = (svg: string): string[] => [...svg.matchAll(/<rect[^>]*>/g)].map((m) => m[0])
    expect(shapes(logo).length).toBeGreaterThan(0)
    expect(shapes(logo)).toEqual(shapes(favicon))
  })
})
