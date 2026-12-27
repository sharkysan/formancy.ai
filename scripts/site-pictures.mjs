/**
 * Takes the start page's pictures of the admin, `apps/site/src/pictures/`: a question of the page's form that is dragged beside another, `dragging.webp`,
 * and let go of, `dragged.webp`, and the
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

  // With an arrangement, which is what one drags about: each question on a line of its own.
  const nodes = TICKET.model.fields.map(({ key }) => ({ kind: 'field', path: key }))
  await send('/forms', { path: TICKET.id, schema: { ...TICKET, layouts: [{ name: 'web', nodes }] } })

  const page = await browser.newPage({ viewport: { width: 1240, height: 780 }, deviceScaleFactor: 2, locale: 'en-US', reducedMotion: 'reduce' })
  page.setDefaultTimeout(15_000)
  await page.goto(`${origin}/admin/`)
  await page.getByLabel(/email/i).fill(WHO.email)
  await page.getByLabel(/password/i).fill(WHO.password)
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.locator('.wb-nav li button', { hasText: TICKET.title }).click()
  const still = async () => {
    await page.evaluate(() => {
      document.activeElement?.blur()
      return document.fonts.ready
    })
    await page.mouse.move(0, 0)
  }

  // Email, dragged to the side of Name. What is seen is what the builder draws: the question that is held, and the mark of where it will land. The
  // pointer is drawn in, since a browser without a window has none.
  // In a window wide enough for two questions beside each other in the preview, which stands them one under the other in a narrow one.
  await page.setViewportSize({ width: 2100, height: 900 })
  await page.getByRole('button', { name: 'Arrange the form' }).click()
  const surface = page.locator('[data-formancy-part="arrange-surface"]')
  const question = (key) => surface.locator(`[data-formancy-field-path="${key}"]`)
  await question('email').waitFor()
  await still()
  const [from, to] = await Promise.all([question('email'), question('name')].map((each) => each.boundingBox()))
  const clip = { x: to.x - 28, y: to.y - 28, width: to.width + 56, height: 252 }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 })
  const at = { x: to.x + to.width - 14, y: to.y + to.height / 2 }
  await page.mouse.move(at.x, at.y, { steps: 6 })
  await surface.locator('[data-drop="wrap-end"]').waitFor()
  await page.evaluate(({ x, y }) => {
    const pointer = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    pointer.id = 'drawn-pointer'
    pointer.setAttribute('viewBox', '0 0 24 24')
    pointer.style.cssText = `position:fixed;left:${String(x)}px;top:${String(y)}px;width:26px;height:26px;z-index:99`
    pointer.innerHTML = '<path d="M4 2v17l4.6-4.3 3 6.8 3-1.3-3-6.7h6.4z" fill="#1c1929" stroke="#fff" stroke-width="1.5"/>'
    document.body.append(pointer)
  }, at)
  const dragging = await page.screenshot({ clip })
  await page.evaluate(() => document.getElementById('drawn-pointer')?.remove())
  await page.mouse.up()
  await surface.locator('[data-formancy-part="layout-row"]').waitFor()
  await still()
  const dragged = await page.screenshot({ clip })
  await page.setViewportSize({ width: 1240, height: 780 })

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
  await keep('dragging.webp', dragging)
  await keep('dragged.webp', dragged)
  await keep('publishing.webp', await page.screenshot({ clip: { x: 0, y: 0, width: 1240, height: 620 } }))

  // For a phone, on which the whole window is a stamp: the question alone.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await keep('publishing-narrow.webp', await asked.screenshot())
} finally {
  await browser.close()
  await app.close()
}
