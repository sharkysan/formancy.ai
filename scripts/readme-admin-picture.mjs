/**
 * Takes `docs/images/readme/builder.png`, the README's picture of the admin.
 *
 * The admin as the server serves it, over a store in memory, with a form worth a picture in it: a
 * group, a repeater arranged as a grid, two dates, a computed total, and three examples that hold.
 * Run it after `pnpm build` and whenever the admin looks different:
 *
 *   node scripts/readme-admin-picture.mjs
 *
 * The recipe it replaces asked for a database, a server and a form published by hand, and the
 * picture stood for two months of an admin that no longer looked so.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createMemoryStorage } from '../packages/server-core/dist/index.mjs'
import { createApp } from '../packages/server/dist/index.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const WHO = { email: 'admin@example.com', password: 'only-for-this-picture' }

const text = (key, label, more = {}) => ({ key, type: 'text', label, ...more })
const place = (path, span) => ({ kind: 'field', path, ...(span === undefined ? {} : { span }) })

const conference = {
  specVersion: '7',
  id: 'conference-2027',
  title: 'The Next Chapter 2027 — registration',
  model: {
    fields: [
      {
        key: 'attendee',
        type: 'group',
        label: 'Who is coming',
        fields: [
          text('first', 'First name', { required: true }),
          text('last', 'Last name', { required: true }),
          text('email', 'Work email', { required: true }),
          text('company', 'Company'),
        ],
      },
      {
        key: 'pass',
        type: 'radio',
        label: 'Your pass',
        required: true,
        options: [
          { value: 'conference', label: 'Conference' },
          { value: 'workshops', label: 'Conference and workshops' },
        ],
      },
      {
        key: 'workshops',
        type: 'selectboxes',
        label: 'Workshops',
        options: [
          { value: 'a11y', label: 'Accessible forms' },
          { value: 'rules', label: 'Rules that hold' },
        ],
      },
      { key: 'arriving', type: 'date', label: 'Arriving', earliest: '2027-05-03' },
      { key: 'departing', type: 'date', label: 'Departing', earliest: '2027-05-03' },
      text('diet', 'Dietary needs'),
      { key: 'total', type: 'number', label: 'Total, CHF' },
      {
        key: 'colleagues',
        type: 'repeater',
        widget: 'datagrid',
        label: 'Colleagues on the same invoice',
        addLabel: 'Add colleague',
        fields: [text('name', 'Name'), text('seat', 'Seat')],
      },
      { key: 'notes', type: 'textarea', label: 'Anything we should know' },
      { key: 'order', type: 'file', label: 'Purchase order' },
    ],
  },
  logic: {
    rules: [
      { target: 'workshops', kind: 'visible', cel: 'pass == "workshops"' },
      { target: 'total', kind: 'computed', cel: 'pass == "workshops" ? 790 : (pass == "conference" ? 490 : 0)' },
    ],
  },
  layouts: [
    {
      name: 'web',
      nodes: [
        {
          kind: 'table',
          columns: 2,
          children: [
            place('attendee.first'),
            place('attendee.last'),
            place('attendee.email'),
            place('attendee.company'),
            place('pass', 'all'),
            place('workshops', 'all'),
            place('arriving'),
            place('departing'),
            place('diet'),
            place('total'),
            place('colleagues', 'all'),
            place('notes', 'all'),
            place('order', 'all'),
          ],
        },
      ],
    },
  ],
}

const somebody = { 'attendee.first': 'Mara', 'attendee.last': 'Lindqvist', 'attendee.email': 'mara@example.com' }
const examples = {
  scenarios: [
    { name: 'the conference pass costs 490', changes: { ...somebody, pass: 'conference' }, valid: true, values: { total: 490 }, visible: { workshops: false } },
    {
      name: 'the workshop pass shows the workshops, and costs 790',
      changes: { ...somebody, pass: 'workshops' },
      valid: true,
      values: { total: 790 },
      visible: { workshops: true },
    },
    {
      name: 'a work email is required',
      changes: { 'attendee.first': 'Mara', 'attendee.last': 'Lindqvist', pass: 'conference' },
      valid: false,
      errors: { 'attendee.email': ['required'] },
    },
  ],
}
const simple = (id, title) => ({ specVersion: '7', id, title, model: { fields: [text('name', 'Name')] } })

const app = await createApp(createMemoryStorage(), {
  authSecret: 'a-signing-key-for-this-picture-alone',
  bootstrapAdmin: WHO,
  adminDirectory: join(ROOT, 'apps', 'admin', 'dist'),
})
const origin = await app.listen({ port: 0, host: '127.0.0.1' })
const browser = await chromium.launch()
try {
  const { token } = (await app.inject({ method: 'POST', url: '/auth/login', payload: WHO })).json()
  const headers = { authorization: `Bearer ${token}` }
  const send = async (method, url, payload) => {
    const answer = await app.inject({ method, url, headers, payload })
    if (answer.statusCode >= 300) throw new Error(`${method} ${url} answered ${String(answer.statusCode)}: ${answer.body.slice(0, 400)}`)
  }
  for (const schema of [simple('event', 'Event registration'), simple('job', 'Job application'), simple('support', 'Support request'), conference]) {
    await send('POST', '/forms', { path: schema.id, schema })
  }
  await send('PUT', `/f/${conference.id}/examples`, examples)

  // `en-US`, because a date field is the platform's own and draws the browser's format.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US', reducedMotion: 'reduce' })
  page.setDefaultTimeout(15_000)
  await page.goto(`${origin}/admin/`)
  await page.getByLabel(/email/i).fill(WHO.email)
  await page.getByLabel(/password/i).fill(WHO.password)
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.locator('.wb-nav li button', { hasText: conference.title }).click()
  await page.getByText('All 3 scenarios hold.').waitFor()
  await page.getByRole('treeitem', { name: 'Work email' }).click()

  const sheet = page.locator('.wb-sheet')
  for (const [label, answer] of [
    [/^First name/, 'Mara'],
    [/^Last name/, 'Lindqvist'],
    [/^Work email/, 'mara@example.com'],
    [/^Company/, 'Lindqvist & Partner'],
  ]) {
    await sheet.getByLabel(label).first().fill(answer)
  }
  await sheet.getByLabel('Conference', { exact: true }).check()
  await sheet.getByRole('button', { name: /Add colleague/ }).click()
  await sheet.getByRole('textbox', { name: /Name/ }).last().fill('Jonas Berg')
  await sheet.getByRole('textbox', { name: /Seat/ }).last().fill('A12')
  await page.evaluate(() => {
    document.activeElement?.blur()
    document.querySelector('.wb-canvas .wb-body')?.scrollTo(0, 0)
    return document.fonts.ready
  })
  await page.mouse.move(0, 0)
  await page.screenshot({ path: join(ROOT, 'docs', 'images', 'readme', 'builder.png') })
  console.log('docs/images/readme/builder.png')
} finally {
  await browser.close()
  await app.close()
}
