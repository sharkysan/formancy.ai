/**
 * The admin as somebody meets it: opened from the server it talks to, signed in to and used (0291).
 *
 * The gate's other pages are formancy.ai's and need no server. This one needs one, so it starts the
 * server's own app over a store in memory, with the admin that `pnpm build` made, and goes the way
 * of a first hour: `/admin`, a login, a form published, the JSON editor, a response, its CSV.
 *
 * Three things only a browser says. That the page's policy refuses nothing the admin needs: Monaco
 * writes its own styles and starts workers from `blob:` addresses, and a policy that stops one
 * draws an editor that is merely wrong. That no other host is asked for anything (0154). And that
 * what needs the session has it: the CSV was a link, which carries none, and every press was a 401
 * that the admin's own tests never saw, since they asked only that there be a link.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const WHO = { email: 'admin@example.com', password: 'only-for-this-run-0291' }

export async function checkAdmin(browser, check) {
  console.log('\nthe admin, served by the server — 1440×900')
  const { createApp } = await import('../packages/server/dist/index.mjs')
  const { createMemoryStorage } = await import('../packages/server-core/dist/index.mjs')
  const app = await createApp(createMemoryStorage(), {
    authSecret: 'a-signing-key-for-this-run-alone-0291',
    bootstrapAdmin: WHO,
    adminDirectory: join(ROOT, 'apps', 'admin', 'dist'),
  })
  const origin = await app.listen({ port: 0, host: '127.0.0.1' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)

  const elsewhere = new Set()
  const refused = []
  const broken = []
  page.on('request', (request) => {
    const { protocol, origin: asked } = new URL(request.url())
    if (protocol.startsWith('http') && asked !== origin) elsewhere.add(asked)
  })
  // Chromium says a refusal on the console, a worker's included.
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) refused.push(message.text().slice(0, 200))
  })
  page.on('pageerror', (error) => broken.push(error.message))

  /** One step of the hour, whose failure is a sentence rather than the end of the run. */
  const step = async (name, go) => {
    try {
      check(name, (await go()) ?? null)
    } catch (error) {
      check(name, String(error?.message ?? error).split('\n')[0])
    }
  }

  /** Why somebody does not see it, or `null`: outside the window, or under something else. */
  const unseen = (locator) =>
    locator.evaluate((element) => {
      const { top, bottom, left, right } = element.getBoundingClientRect()
      const { innerWidth, innerHeight } = window
      if (top < 0 || bottom > innerHeight || left < 0 || right > innerWidth) {
        return `“${element.textContent}” stands from ${String(Math.round(top))} to ${String(Math.round(bottom))} px in a window of ${String(innerHeight)}`
      }
      const there = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
      return element.contains(there) ? null : `“${element.textContent}” is under something else`
    })

  try {
    await step('opens at /admin, typed without its slash', async () => {
      await page.goto(`${origin}/admin`)
      await page.getByLabel(/email/i).waitFor()
      return new URL(page.url()).pathname === '/admin/' ? null : `it stands at ${page.url()}`
    })
    await step('signs in', async () => {
      await page.getByLabel(/email/i).fill(WHO.email)
      await page.getByLabel(/password/i).fill(WHO.password)
      await page.getByRole('button', { name: /sign in/i }).click()
      await page.getByText('No form open').waitFor()
    })
    await step('publishes a form', async () => {
      await page.getByRole('button', { name: 'New form' }).click()
      await page.getByLabel('What is it called?').fill('contact')
      await page.keyboard.press('Enter')
      await page.getByRole('button', { name: 'Publish', exact: true }).click()
      await page.locator('.wb-published[data-published="true"]').waitFor()
    })
    await step('and says so where it is seen, on a small laptop and on a phone', async () => {
      // It stood at the end of the structure, under the keys, outside every one of these windows (0301).
      const said = page.getByText('Version 1 is published.')
      const out = []
      for (const [width, height] of [
        [1440, 900],
        [1280, 640],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        const problem = await unseen(said)
        if (problem !== null) out.push(`${String(width)}×${String(height)}: ${problem}`)
      }
      await page.setViewportSize({ width: 1440, height: 900 })
      return out.length === 0 ? null : out.join('; ')
    })
    await step('says what the next version would change before it is one, where that is seen', async () => {
      // Each of the windows has less room than the last, and the sentences and their button come between the bar and the form (0306).
      const form = page.locator('.wb-main:not([hidden])')
      await form.getByRole('treeitem').first().click()
      await form.getByRole('checkbox', { name: 'Required' }).first().click()
      await form.getByRole('button', { name: 'Publish', exact: true }).click()
      const asked = form.getByRole('region', { name: 'Publish version 2?' })
      await asked.waitFor()
      const out = []
      for (const [width, height] of [
        [1440, 900],
        [1280, 640],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        for (const part of [asked.getByRole('heading'), asked.getByRole('listitem').first(), asked.getByRole('button', { name: 'Publish version 2' })]) {
          await part.scrollIntoViewIfNeeded()
          const problem = await unseen(part)
          if (problem !== null) out.push(`${String(width)}×${String(height)}: ${problem}`)
        }
      }
      await page.setViewportSize({ width: 1440, height: 900 })
      await asked.getByRole('button', { name: 'Publish version 2' }).click()
      await form.getByText('Version 2 is published.').waitFor()
      return out.length === 0 ? null : out.join('; ')
    })
    await step('begins one from a template, in German, and on a phone puts whoever did it at its head', async () => {
      // The page they were on is a list of templates several windows long, and the browser stayed as far down.
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole('button', { name: 'New form', exact: true }).click()
      await page.getByRole('radio', { name: /^Expense claim/ }).check()
      await page.getByLabel('In which language?').selectOption('Deutsch')
      await page.getByRole('button', { name: 'Create', exact: true }).click()
      await page.getByRole('complementary', { name: 'Before you publish' }).waitFor()
      await page.waitForFunction(() => document.activeElement?.localName === 'h2')
      const top = await page.evaluate(() => document.activeElement.getBoundingClientRect().top)
      await page.setViewportSize({ width: 1440, height: 900 })
      if (top < 0 || top > 844) return `its name stands ${String(Math.round(top))} px from the top of a window of 844`
      await page.getByRole('button', { name: 'Publish', exact: true }).click()
      await page.locator('.wb-main:not([hidden]) .wb-published[data-published="true"]').waitFor()
    })
    await step('draws the JSON editor, with its colours, which its worker and its styles bring', async () => {
      await page.getByRole('button', { name: 'JSON', exact: true }).click()
      await page.locator('.monaco-editor .view-line').first().waitFor()
      // The editor draws its text at once and colours it when its language has loaded.
      await page.waitForFunction(
        () => new Set([...document.querySelectorAll('.monaco-editor .view-line span span')].map((run) => getComputedStyle(run).color)).size > 2,
      )
    })
    await step('is no longer than its window, however long the form', async () => {
      // A preview hides the labels of a grid's cells and of an editor's buttons from sight, and puts them
      // somewhere all the same. Against the page rather than the pane, they made it four windows long.
      const { token } = (await app.inject({ method: 'POST', url: '/auth/login', payload: WHO })).json()
      const cells = (grid) => [1, 2, 3].map((at) => ({ key: `cell${String(grid)}${String(at)}`, type: 'text', label: `Cell ${String(at)}` }))
      const parts = Array.from({ length: 6 }, (_, at) => [
        { key: `words${String(at)}`, type: 'richtext', label: 'Words' },
        { key: `rows${String(at)}`, type: 'repeater', widget: 'datagrid', label: 'Rows', minItems: 3, fields: cells(at) },
      ]).flat()
      const questions = Array.from({ length: 30 }, (_, at) => ({ key: `question${String(at)}`, type: 'text', label: `Question ${String(at)}` }))
      const options = ['one', 'two', 'none'].map((value) => ({
        value,
        label: value,
        keepPlace: value === 'none',
        ...(value === 'none' ? { exclusive: true } : {}),
      }))
      const choices = { key: 'choices', type: 'selectboxes', label: 'Choices', shuffle: true, options }
      const schema = { specVersion: '7', id: 'long', title: 'Long', model: { fields: [choices, ...parts, ...questions] } }
      const published = await app.inject({ method: 'POST', url: '/forms', headers: { authorization: `Bearer ${token}` }, payload: { path: 'long', schema } })
      if (published.statusCode >= 300) return `the form was not published: ${published.body.slice(0, 200)}`
      await page.reload()
      await page.locator('.wb-nav li button', { hasText: 'Long' }).click()

      const tall = []
      for (const tab of ['Build', 'JSON', 'Try it']) {
        await page.getByRole('button', { name: tab, exact: true }).click()
        await page.locator('.wb-sheet [data-formancy-part="field"]').first().waitFor()
        const [content, room] = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight])
        if (content > room) tall.push(`${tab}: ${String(content)} px in a window of ${String(room)}`)
      }
      return tall.length === 0 ? null : tall.join('; ')
    })
    await step('draws a long tree above its button, and a field’s choices inside their pane', async () => {
      // The tree gave way to the pane's height and its rows did not, so they were drawn over the button and
      // the keys. And the words beside a tick set the width of a column the boxes to type in stand next to.
      await page.getByRole('button', { name: 'Build', exact: true }).click()
      await page.getByRole('treeitem', { name: 'Choices', exact: true }).click()
      await page.locator('[data-formancy-part="option-row"]').first().waitFor()
      const { rows, last, add, content, pane } = await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('[data-formancy-part="builder-node"]')]
        const body = document.querySelector('[data-formancy-part="property-panel"]').closest('.wb-body')
        return {
          rows: nodes.length,
          last: Math.round(nodes.at(-1).getBoundingClientRect().bottom),
          add: Math.round(document.querySelector('[data-formancy-part="tree-add"]').getBoundingClientRect().top),
          content: body.scrollWidth,
          pane: body.clientWidth,
        }
      })
      await page.locator('.wb-nav li button', { hasText: 'contact' }).click()
      if (rows < 40) return `there are only ${String(rows)} rows, which may fit`
      if (last > add) return `the last row ends at ${String(last)} px, and the button starts at ${String(add)}`
      return content > pane ? `the properties are ${String(content)} px wide in a pane of ${String(pane)}` : null
    })
    await step('shows the button that sends a form to whoever tabs to it, and asks before it signs out in a place of its own', async () => {
      // The line that says "Saves two seconds after…" sticks to the end of the pane, and lay over the button. The
      // question lay over the name of the admin in every window under 64rem.
      await page.locator('.wb-nav li button', { hasText: 'Long' }).click()
      await page.getByRole('button', { name: 'Try it', exact: true }).click()
      const send = page.locator('.wb-main:not([hidden])').getByRole('button', { name: /^(submit|send)/i })
      // Where it begins to show, right at the end of the pane: a browser that sees it there scrolls no further.
      await send.evaluate((button) => {
        const pane = button.closest('.wb-fill')
        pane.scrollTop += button.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom
        const stops = [...pane.querySelectorAll(':is(input, button, select, textarea):not(:disabled)')].filter(({ tabIndex }) => tabIndex >= 0)
        stops[stops.indexOf(button) - 1].focus({ preventScroll: true })
      })
      await page.keyboard.press('Tab')
      const { button, line } = await page.evaluate(() => ({
        button: document.activeElement.getBoundingClientRect().bottom,
        line: document.querySelector('.wb-main:not([hidden]) .wb-fill-said').getBoundingClientRect().top,
      }))
      const tabbed = await send.evaluate((button) => button === document.activeElement)
      await page.locator('.wb-nav li button', { hasText: 'contact' }).click()
      if (!tabbed) return 'the button was not the next thing to tab to'
      const covered = button > line ? `the button ends at ${String(Math.round(button))} px, and the line begins at ${String(Math.round(line))}` : null

      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole('button', { name: 'Build', exact: true }).click()
      await page.getByRole('treeitem').first().press('Delete')
      await page.getByText('with changes not published').waitFor()
      await page.getByRole('button', { name: 'Sign out', exact: true }).click()
      const over = await page.evaluate(() => {
        const asked = document.querySelector('.wb-ask').getBoundingClientRect()
        const name = document.querySelector('.wb-brand').getBoundingClientRect()
        return asked.top < name.bottom && asked.bottom > name.top
      })
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Undo', exact: true }).click()
      await page.setViewportSize({ width: 1440, height: 900 })
      return covered ?? (over ? 'the question lies over the name of the admin' : null)
    })
    await step('takes a response, says so where it is seen on a phone, and lists it', async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole('button', { name: 'Try it', exact: true }).click()
      await page
        .getByLabel(/^Email/)
        .first()
        .fill('ada@example.com')
      const kept = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/submissions'))
      await page
        .getByRole('button', { name: /^(submit|send)/i })
        .first()
        .click()
      if ((await kept).status() !== 201) return `the server answered ${String((await kept).status())}`
      const hidden = await unseen(page.getByRole('heading', { name: 'Sent', exact: true }))
      await page.setViewportSize({ width: 1440, height: 900 })
      if (hidden !== null) return hidden
      await page.getByRole('button', { name: 'Responses', exact: true }).click()
      await page.getByText('ada@example.com').first().waitFor()
    })
    await step('and an answer can be read on a phone, in a line and without going sideways', async () => {
      // It stood in the third column of a table, twelve pixels wide, one letter under the other.
      await page.setViewportSize({ width: 390, height: 844 })
      const { lines, across } = await page
        .locator('dd', { hasText: 'ada@example.com' })
        .first()
        .evaluate((element) => {
          const words = document.createRange()
          words.selectNodeContents(element)
          // Of the pane, which keeps what is too wide for it to itself: the page is never wider for it.
          const pane = element.closest('.wb-page')
          return { lines: words.getClientRects().length, across: pane.scrollWidth - pane.clientWidth }
        })
      // And where the two stand beside each other, a question of one long word ends before its answer begins.
      await page.setViewportSize({ width: 600, height: 844 })
      const over = await page.evaluate(() => {
        const [question, answer] = document.querySelector('.wb-answers dl > div').children
        const was = question.textContent
        question.textContent = 'Rechtsschutzversicherungsgesellschaft'
        const words = document.createRange()
        words.selectNodeContents(question)
        const beyond = words.getBoundingClientRect().right - answer.getBoundingClientRect().left
        question.textContent = was
        return Math.ceil(beyond)
      })
      await page.setViewportSize({ width: 1440, height: 900 })
      if (over > 0) return `a long question stands ${String(over)} px over its answer`
      if (lines !== 1) return `the address takes ${String(lines)} lines`
      return across > 0 ? `the responses are ${String(across)} px wider than their pane` : null
    })
    await step('saves the answers as CSV', async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download CSV/ }).click()])
      const chunks = []
      for await (const chunk of await download.createReadStream()) chunks.push(chunk)
      const csv = Buffer.concat(chunks).toString('utf8')
      return csv.includes('ada@example.com') ? null : `the file reads ${JSON.stringify(csv.slice(0, 80))}`
    })

    await step('has nothing of a form in sight once the session has run out, and has it back with the next', async () => {
      // The sign-in stands where the admin was, and what was open is kept under it. An attribute hides that, and
      // a stylesheet that gives the same element a `display` shows it again, which only a browser says (0297).
      const over = (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"unauthorized"}' })
      await page.route('**/versions*', over)
      await page.getByRole('button', { name: 'History', exact: true }).click()
      await page.getByText('What you were working on is still here').waitFor()
      await page.unroute('**/versions*', over)
      if (await page.locator('.wb-nav').isVisible()) return 'the admin stands under the sign-in'
      await page.waitForFunction(() => document.activeElement?.id === 'admin-email', undefined, { timeout: 3_000 })
      await page.getByLabel(/email/i).fill(WHO.email)
      await page.getByLabel(/password/i).fill(WHO.password)
      await page.getByRole('button', { name: /sign in/i }).click()
      await page.getByRole('navigation', { name: 'contact' }).waitFor()
      return (await page.getByRole('button', { name: 'History', exact: true }).getAttribute('aria-current')) === 'page' ? null : 'it came back somewhere else'
    })
    await step('carries the licence of everything it is built of', async () => {
      const { dependencies } = JSON.parse(readFileSync(join(ROOT, 'apps', 'admin', 'package.json'), 'utf8'))
      const text = async (name) => {
        const answer = await fetch(`${origin}/admin/${name}`)
        return answer.ok ? answer.text() : ''
      }
      const scripts = await text('licences.txt')
      const faces = await text('licences-of-the-faces.txt')
      const missing = Object.keys(dependencies)
        // Ours is the repository's, and Monaco is copied whole, with its own beside it.
        .filter((name) => !name.startsWith('@formancy/') && name !== 'monaco-editor')
        .filter((name) => !`${scripts}\n${faces}`.includes(name))
      if (!/Permission is hereby granted/.test(scripts) || !/SIL OPEN FONT LICENSE/i.test(faces)) return 'the texts are not there'
      return missing.length === 0 ? null : `nothing about ${missing.join(', ')}`
    })

    check('and asked no other host for anything', elsewhere.size === 0 ? null : [...elsewhere].join(', '))
    check('its policy refused nothing the admin needs', refused.length === 0 ? null : [...new Set(refused)].slice(0, 3).join(' | '))
    check('and no script failed', broken.length === 0 ? null : broken.slice(0, 3).join(' | '))

    // The policy is what stands between a form's own words and the session. That it was heard to
    // refuse nothing says little unless it would be heard refusing something.
    const ran = await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.ranInline = true'
      document.body.append(script)
      return window.ranInline === true
    })
    await page.waitForTimeout(100)
    check('a script written into the page does not run', ran ? 'it ran' : null)
    check('and its refusal is heard here', refused.length > 0 ? null : 'nothing was said of it')
  } finally {
    await context.close()
    await app.close()
  }
}
