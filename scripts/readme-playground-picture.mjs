import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { openDrawnWith } from './drawn-with.mjs'

/**
 * Takes `docs/images/readme/playground.png` again, from the composed site, served as `docs/images/README.md` says:
 *
 *     node scripts/readme-playground-picture.mjs http://localhost:4399/playground/
 *
 * The playground whole, with Vue chosen over the form and a few answers in it: the country is Switzerland, so the canton a rule asks
 * for is there. Another renderer than the one the page opens with, or the switch would look like a heading.
 */
const [, , address] = process.argv
if (address === undefined) throw new Error('Give the address the playground is served at, such as http://localhost:4399/playground/')

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'en-US', reducedMotion: 'reduce' })
  await openDrawnWith(page, address, 'Vue')
  const form = page.getByRole('form', { name: 'Vue' })
  await form.getByRole('textbox', { name: 'First name' }).fill('Mara')
  await form.getByRole('textbox', { name: 'Last name' }).fill('Lindqvist')
  await form.getByRole('textbox', { name: 'Email' }).fill('mara@example.com')
  await form.getByRole('combobox', { name: 'Country' }).selectOption('CH')
  await form.getByRole('textbox', { name: 'Canton' }).fill('Zürich')
  // No ring round a box somebody has just left, and the faces the page is set in.
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  await page.screenshot({ path: fileURLToPath(new URL('../docs/images/readme/playground.png', import.meta.url)) })
} finally {
  await browser.close()
}
