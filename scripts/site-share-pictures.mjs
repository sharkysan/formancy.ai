/**
 * Takes the pictures of the site that stand elsewhere: the README's two, `docs/images/readme/hero.png` and `themes.png`, and the share cards,
 * `apps/site/public/og.png` and one for each paid module's page.
 *
 * From the built site, served as `docs/images/README.md` says. Run it again whenever the start page, its form's themes or a card looks
 * different:
 *
 *   node scripts/site-share-pictures.mjs http://localhost:4399
 */
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const [, , origin = 'http://localhost:4399'] = process.argv
const MODULES = ['data', 'report', 'health']

const browser = await chromium.launch()
try {
  /** A page at rest: its faces and pictures there, nothing moving, and no focus or pointer on it. */
  const open = async (path, viewport, scale) => {
    const page = await browser.newPage({ viewport, deviceScaleFactor: scale, locale: 'en-US', reducedMotion: 'reduce' })
    await page.goto(`${origin}${path}`, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    return page
  }
  const keep = async (file, bytes) => {
    await writeFile(join(ROOT, file), bytes)
    console.log(file, `${String(Math.round(bytes.length / 1024))} kB`)
  }

  // The plan with a total somebody changed: what formancy does, in one picture.
  const hero = await open('/', { width: 1240, height: 900 }, 2)
  await hero.getByRole('button', { name: 'Changes the total' }).click()
  await hero.evaluate(() => document.activeElement?.blur())
  await hero.mouse.move(0, 0)
  // In the page's own measure, whatever the press has scrolled it to.
  await hero.evaluate(() => scrollTo(0, 0))
  const plan = await hero.locator('.line-plan').boundingBox()
  const clip = { x: Math.floor(plan.x) - 32, y: Math.floor(plan.y) - 20, width: Math.ceil(plan.width) + 64, height: Math.ceil(plan.height) + 48 }
  await hero.addStyleTag({ content: '#rules > :not(.line-plan),.bar{visibility:hidden}' })
  await keep('docs/images/readme/hero.png', await hero.screenshot({ clip, fullPage: true }))
  await hero.close()

  // One form with one set of answers in each theme the page offers it in, beside each other.
  const dressed = await open('/', { width: 1240, height: 1100 }, 2)
  const form = dressed.getByRole('form', { name: 'Conference ticket' })
  await form.getByRole('textbox', { name: 'Name' }).fill('Mara Lindqvist')
  await form.getByRole('textbox', { name: 'Email' }).fill('mara@example.com')
  await form.getByRole('radio', { name: 'With workshops' }).check()
  await form.getByRole('combobox', { name: 'Workshop' }).selectOption({ label: 'Accessible forms' })
  await dressed.addStyleTag({ content: '.bar{display:none!important}.dressed-sheet{inline-size:420px;border-radius:0!important}' })
  const themes = dressed.getByRole('group', { name: 'Theme' }).getByRole('button')
  const shots = []
  for (let at = 0; at < (await themes.count()); at += 1) {
    const theme = themes.nth(at)
    await theme.click()
    await dressed.evaluate(() => document.activeElement?.blur())
    await dressed.mouse.move(0, 0)
    const ground = await form.evaluate((sheet) => getComputedStyle(sheet).backgroundColor)
    // Whole pixels inside of the sheet: it stands between two, and a row of what is behind it came along.
    const box = await form.boundingBox()
    const inside = { x: Math.ceil(box.x) + 1, y: Math.ceil(box.y) + 1, width: Math.floor(box.width) - 3, height: Math.floor(box.height) - 3 }
    shots.push({ name: await theme.textContent(), ground, png: (await dressed.screenshot({ clip: inside })).toString('base64') })
  }
  await dressed.close()
  const table = await browser.newPage({ viewport: { width: 1840, height: 1200 } })
  await table.setContent(
    `<style>body{margin:0;background:#e9e8f1;font:600 26px 'IBM Plex Sans',Arial,sans-serif;color:#1c1929}main{display:inline-grid;grid-template-columns:repeat(${String(shots.length)},auto);gap:14px 28px;padding:28px}figure{display:contents}figcaption{grid-row:2;text-align:center}div{grid-row:1;border-radius:14px;overflow:hidden}img{display:block;width:420px}</style><main>${shots.map(({ name, ground, png }) => `<figure><div style="background:${ground}"><img src="data:image/png;base64,${png}"></div><figcaption>${String(name)}</figcaption></figure>`).join('')}</main>`,
  )
  await table.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
  await keep('docs/images/readme/themes.png', await table.locator('main').screenshot())
  await table.close()

  for (const [path, file] of [['/', 'og.png'], ...MODULES.map((id) => [`/products/${id}/`, `products/${id}/og.png`])]) {
    const card = await open(`${path}?og`, { width: 1200, height: 630 }, 1)
    await keep(`apps/site/public/${file}`, await card.locator('#og-card').screenshot())
    await card.close()
  }
} finally {
  await browser.close()
}
