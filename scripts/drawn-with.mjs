/**
 * The renderers whose forms are measured under every theme: the playground draws one form at a time (0308), so a check opens it once
 * for each.
 *
 * Not Vue. `vue-beside-browser-test.mjs` holds each part of its form to where React's stands, how large it is and what it is painted
 * in, in every theme, at rest. The states a theme paints are attributes the shared cases hold every renderer to.
 */
export const RENDERERS = ['React', 'Angular']

/** Opens the playground on the form that `renderer` draws, and waits until it is drawn. */
export async function openDrawnWith(page, url, renderer) {
  const address = new URL(url)
  address.searchParams.set('with', renderer.toLowerCase())
  await page.goto(address.href, { waitUntil: 'load' })
  await page
    .getByRole('form', { name: renderer, exact: true })
    .and(page.locator(':not([data-state])'))
    .locator('[data-formancy-part="field"]')
    .first()
    .waitFor({ timeout: 30_000 })
}
