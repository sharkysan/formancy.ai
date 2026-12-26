/**
 * Takes the start page's pictures of the admin, `apps/site/src/pictures/`: the form of the page's plan being built, `building.webp`, and the
 * admin asking before it publishes, `publishing.webp` and, for a phone, `publishing-narrow.webp`.
 *
 * The admin as the server serves it, over a store in memory: a form that is out, thirty responses to it of which ten leave the telephone
 * number out, and the number made one that has to be answered. What the picture says is what the server worked out. Run it after
 * `pnpm build` and whenever that part of the admin looks different:
 *
 *   node scripts/site-pictures.mjs
 */
import { randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createMemoryStorage } from '../packages/server-core/dist/index.mjs'
import { createApp } from '../packages/server/dist/index.mjs'
import { TICKET } from '../apps/site/src/ticket.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const WHO = { email: 'admin@example.com', password: randomBytes(12).toString('hex') }

const visit = {
  specVersion: '7',
  id: 'home-visit',
  title: 'Home visit',
  model: {
    fields: [
      { key: 'name', type: 'text', label: 'Name', required: true },
      { key: 'phone', type: 'text', label: 'Telephone', maxLength: 20 },
      { key: 'town', type: 'select', label: 'Town', options: ['Bern', 'Basel'].map((label) => ({ value: label.toLowerCase(), label })) },
      { key: 'note', type: 'textarea', label: 'Note for us' },
    ],
  },
}

const app = await createApp(createMemoryStorage(), {
  authSecret: randomBytes(24).toString('hex'),
  bootstrapAdmin: WHO,
  adminDirectory: join(ROOT, 'apps', 'admin', 'dist'),
})
const origin = await app.listen({ port: 0, host: '127.0.0.1' })
const browser = await chromium.launch()
try {
  const { token } = (await app.inject({ method: 'POST', url: '/auth/login', payload: WHO })).json()
  const headers = { authorization: `Bearer ${token}` }
  const send = async (url, payload, more = {}) => {
    const answer = await app.inject({ method: 'POST', url, headers: { ...headers, ...more }, payload })
    if (answer.statusCode >= 300) throw new Error(`POST ${url} answered ${String(answer.statusCode)}: ${answer.body.slice(0, 400)}`)
    return answer.json()
  }
  const { schemaHash } = await send('/forms', { path: visit.id, schema: visit })
  for (let at = 0; at < 30; at += 1) {
    const phone = at % 3 === 0 ? {} : { phone: `044 555 01 ${String(10 + at)}` }
    await send(
      `/f/${visit.id}/submissions`,
      { name: `Person ${String(at + 1)}`, town: at % 4 === 0 ? 'basel' : 'bern', ...phone },
      { 'x-formancy-schema-hash': schemaHash },
    )
  }

  await send('/forms', { path: TICKET.id, schema: TICKET })

  const page = await browser.newPage({ viewport: { width: 1240, height: 780 }, deviceScaleFactor: 2, locale: 'en-US', reducedMotion: 'reduce' })
  page.setDefaultTimeout(15_000)
  await page.goto(`${origin}/admin/`)
  await page.getByLabel(/email/i).fill(WHO.email)
  await page.getByLabel(/password/i).fill(WHO.password)
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.locator('.wb-nav li button', { hasText: TICKET.title }).click()
  await page.getByRole('treeitem', { name: 'Workshop' }).click()
  const still = async () => {
    await page.evaluate(() => {
      document.activeElement?.blur()
      return document.fonts.ready
    })
    await page.mouse.move(0, 0)
  }
  await still()
  // Without the list of forms at the side: what is shown is one form being built. And on a phone its fields and what they make alone.
  const building = await page.screenshot({ clip: { x: 288, y: 0, width: 940, height: 640 } })
  const buildingNarrow = await page.screenshot({ clip: { x: 290, y: 124, width: 586, height: 490 } })

  await page.locator('.wb-nav li button', { hasText: visit.title }).click()
  await page.getByRole('treeitem', { name: 'Telephone' }).click()
  await page.getByRole('checkbox', { name: 'Required' }).first().check()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  const asked = page.getByRole('region', { name: 'Publish version 2?' })
  await asked.getByText('10 of the 30 responses').waitFor()
  await still()

  // As WebP, which the browser writes, on a page of its own: the admin's policy lets it fetch nothing from an address of data.
  const writer = await browser.newPage()
  const keep = async (name, shot) => {
    const bytes = await writer.evaluate(async (png) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const canvas = new OffscreenCanvas(picture.width, picture.height)
      canvas.getContext('2d').drawImage(picture, 0, 0)
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })
      return [...new Uint8Array(await blob.arrayBuffer())]
    }, shot.toString('base64'))
    await writeFile(join(ROOT, 'apps', 'site', 'src', 'pictures', name), Buffer.from(bytes))
    console.log(name, `${String(Math.round(bytes.length / 1024))} kB`)
  }
  await keep('building.webp', building)
  await keep('building-narrow.webp', buildingNarrow)
  await keep('publishing.webp', await page.screenshot({ clip: { x: 0, y: 0, width: 1240, height: 620 } }))

  // For a phone, on which the whole window is a stamp: the question alone.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await keep('publishing-narrow.webp', await asked.screenshot())
} finally {
  await browser.close()
  await app.close()
}
