import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The start page holds still while somebody plays with its plan, and every page of the site is laid out on one measure.
 *
 * The page's first form moved its headline by up to 131 pixels when a field came or went, and was reported for it. The plan says another
 * sentence with each press, on one line or on two, over the buttons somebody presses next.
 *
 * jsdom has no layout, so this cannot measure the jump: `scripts/site-layout-browser-test.mjs` does. What it can do is fail in a second
 * when the room the sentence is given goes away.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..', '..')
/*
 * Every sheet the site is drawn from, because the cascade does not care which file a rule is in: the shell's and the chrome's, which
 * every page has, the start page's two, and one for each other kind of page. A page left out of this list could take a literal for its
 * measure again with nothing to say so.
 */
const stylesheets = [
  'shell.css',
  'chrome.css',
  'start.css',
  'line-plan.css',
  'product-page.css',
  'angular-builder-page.css',
  'template-gallery.css',
  'notice.css',
].map((name) => ({
  name,
  css: readFileSync(join(repo, 'apps', 'site', 'src', name), 'utf8'),
}))

/**
 * Every rule in source order, innermost first: `@media` preludes fall out.
 *
 * A selector is what follows the last `}` **or `;`**: a statement at-rule ends in a
 * semicolon, and when `shell.css` began with `@import`s for its faces (0154) the text
 * before `:root` read as one long selector and every case below lost the tokens.
 */
function rulesFor(selector: string): Array<{ where: string; body: string }> {
  return stylesheets.flatMap(({ name, css }) =>
    [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]*)\{([^{}]*)\}/g)]
      .filter((match) => (match[1] ?? '').trim() === selector)
      .map((match) => ({ where: name, body: match[2] ?? '' })),
  )
}

/** What a property ends up as, the later rule winning, as the cascade has it. */
function settles(selector: string, property: string): string | undefined {
  const found = rulesFor(selector).flatMap(({ body }) =>
    [...body.matchAll(new RegExp(String.raw`(?:^|;)\s*` + property + String.raw`\s*:([^;]*)`, 'g'))].map((match) => (match[1] ?? '').trim()),
  )
  return found.at(-1)
}

describe('the start page holds still while the plan changes', () => {
  test('is reading the stylesheets at all', () => {
    // A guard on the guard: a selector that matched nothing would make every
    // assertion below vacuously true.
    expect(rulesFor('.band').length).toBeGreaterThan(0)
    expect(rulesFor('.plan-cell').length).toBeGreaterThan(1)
  })

  test('the sentence over the plan has the room of its longest, wide, in a middling window, on a phone and on a narrow one', () => {
    // Without it the plan and all that is under it go down a line at one press and up again at the next.
    const rooms = rulesFor('.band .plan-said').filter(({ body }) => /min-block-size/.test(body))
    // The middling window is where a sentence takes one line or two: it had no room of its own, and everything under it jumped at each press (0320).
    expect(rooms).toHaveLength(4)
  })
})

/**
 * One measure, and it grows with the screen.
 *
 * Reported as "the start page is still really small on wide screens", and
 * measured at 2560x1440 before the change: every section capped at **1760px**
 * and centred, so 392px of empty margin down each side — while the sticky bar
 * was full-bleed with an 80px gutter, putting its own contents 312px OUTSIDE the
 * column everything else lines up to. That mismatch is most of the effect: the
 * page does not read as a page with margins, it reads as a narrow card under a
 * wide header.
 *
 * Two things follow, and only the second is about width. The chrome uses the same
 * measure as the content, and the measure stops being a constant.
 *
 * jsdom has no layout, so none of this can be measured here. What it can do is
 * fail when the measure goes back to a constant or the bar stops sharing it,
 * which is the shape of the defect rather than its size.
 */
describe('the page uses a wide screen', () => {
  const shell = (): string | undefined => settles(':root', '--content')

  test('has one measure, declared once', () => {
    expect(shell()).toBeDefined()
  })

  test('and it grows with the viewport rather than being a constant', () => {
    // `max-width: 110rem` is a number chosen against the screens somebody had. A
    // viewport term is what makes it an answer for the screens they did not.
    expect(shell()).toMatch(/vw/)
  })

  test('and stays bounded, because a line of prose is not improved by 2500px', () => {
    // The bound is the reason paragraphs keep their own `--measure` and only the
    // demos and card grids take the extra room. Without an upper limit this would
    // be a stylesheet that trades one complaint for the opposite one.
    expect(shell()).toMatch(/clamp\(|min\(/)
  })

  test('the bands of the start page start and end where that measure does, and not at a literal', () => {
    // A band is as wide as the screen, for its ground, and its content is on the measure: said as a padding, as the bar's is. The measure is
    // `--content`, which every page's content is laid out in: it was `--shell`, read by the landing page alone, until the other pages'
    // `<main>` took it too, and the two names then meant one thing (0281).
    expect(settles(':root', '--shell')).toBeUndefined()
    expect(settles('.band', 'padding-inline')).toBe('var(--content-edge)')
  })

  test('and so does every other page, so going from page to page does not move the content', () => {
    // A product page's content was 76rem wide and the Angular page's 64rem, so the content
    // moved sideways under a bar that did not, and the templates page's last band sat a gutter
    // inside every band above it (0281). A page that needs a narrower measure keeps it inside.
    for (const main of ['.product-page main', '.ng-page main', '.template-page main', '.notice-page main']) {
      expect(settles(main, 'max-width'), main).toBe('var(--content)')
      expect(settles(main, 'margin-inline'), main).toBe('auto')
    }
  })

  test('and the sticky bar lines its contents up with them', () => {
    // Full-bleed background, content on the measure: the bar keeps its blur across
    // the whole width while its logo and its links sit where the headline below
    // them starts. Expressed as a padding rather than an inner wrapper, so the
    // background does not need a second element to survive. It padded to the
    // shell's box and not to the content in it, a gutter further in, so the
    // wordmark sat a gutter to the left of every heading under it (0281).
    expect(settles('.bar', 'padding-inline')).toBe('var(--content-edge)')
    const edge = settles(':root', '--content-edge')
    expect(edge).toMatch(/var\(--content\)/)
    expect(edge).toMatch(/var\(--gutter\)/)
  })
})
