/**
 * The documentation, read as its readers read it: on a phone, at twice the text size, by keyboard,
 * in either theme (0283). Until 2026-12-22 the gate opened it for its policy, its requests and its
 * search, and asked nothing about how a page is laid out, so a table that ran off a phone with
 * nothing to say so, and a column 0 pixels wide at 200% text, passed every check.
 *
 * Asked of four pages: the home page, the one with the most tables, the one with the widest code,
 * and the generated reference, which is the longest. Each fact here is one jsdom cannot represent,
 * because it is layout, colour, or what Chromium hands assistive technology. What the source alone
 * can say is `apps/docs/src/chrome.test.ts`'s and `markdown-plugins.test.ts`'s.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SITE_ORIGIN, headersAt, headersFor, inlineOf } from './site-headers.mjs'
import { COUNTED, FOCUS, INK, STATE, installReader } from './seen-in-pixels.mjs'

const HOME = '/docs/'
const TABLES = '/docs/start/self-hosting/'
const CODE = '/docs/concepts/schema/'
const SPEC = '/docs/reference/spec/'
const PAGES = [HOME, TABLES, CODE, SPEC]

/**
 * The widths each page is laid out at, at the browser's text size and at twice it. 320 is the width
 * WCAG 1.4.10 asks a page to reflow to; 801 and 1153 are a pixel past Starlight's two breakpoints,
 * 50rem and 72rem, where a sidebar has just taken its place beside the text and the room left for
 * the text is least.
 */
const WIDTHS = [320, 375, 768, 801, 1153, 1280]

/** The widths a sidebar stands beside the text at, from Starlight's first breakpoint. */
const SIDEBAR_FROM = 800

/**
 * The least the text's column may be with the root font at 200% beside a sidebar, in pixels. Measured
 * on 2026-12-22: 137 at 801, and 0 at 1153 and at 1280, with the sidebar's width in rem; 437, 457 and
 * 544 with it held to a share of the window. Under the least of those, and above what a phone 375
 * pixels wide gives the same text, 311.
 */
const COLUMN = 400

/** WCAG 1.4.3 for text of this size, and 1.4.11 for what is not text. */
const TEXT = 4.5
const NOT_TEXT = 3

/**
 * The least contrast between a wrapper's edge and the page where the table runs on past that edge,
 * and the most where it does not. The shadow is a hint beside a scrollbar and a cut word, not the
 * only sign, so it is not held to 1.4.11's 3:1; measured on 2026-12-22 as `shadowAt` reads it, it is
 * 1.5:1 or more in both themes where there is more, and 1.00:1 where there is not.
 */
const SHADOW = 1.3
const NO_SHADOW = 1.05

async function open(page, address) {
  await page.goto(address, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
}

/** How far the page can be moved sideways, scrolled there at once and back. Runs in the page. */
function slid() {
  window.scrollTo({ left: 9999, behavior: 'instant' })
  const by = Math.round(window.scrollX)
  window.scrollTo({ left: 0, behavior: 'instant' })
  return by
}

/**
 * What is wrong with the header's controls: one outside the window, two drawn over each other, or
 * the wordmark cut through rather than shown or gone. The header is fixed, so what overflows it
 * scrolls nothing and `slid` cannot see it. Runs in the page.
 */
function headerProblems() {
  const found = []
  const drawn = [...document.querySelectorAll('.page > header :is(a, button, select), .sl-menu-button')]
    .filter((control) => control.checkVisibility() && control.closest('dialog') === null)
    .map((control) => ({
      name: (control.textContent || control.getAttribute('aria-label') || control.localName).trim().slice(0, 20),
      box: control.getBoundingClientRect(),
    }))
  if (drawn.length < 3) found.push(`only ${String(drawn.length)} controls found, so this measured nothing`)
  for (const { name, box } of drawn) if (box.left < -0.5 || box.right > innerWidth + 0.5) found.push(`“${name}” ends at ${String(Math.round(box.right))}`)
  for (const [at, one] of drawn.entries()) {
    for (const other of drawn.slice(at + 1)) {
      const across = Math.min(one.box.right, other.box.right) - Math.max(one.box.left, other.box.left)
      const down = Math.min(one.box.bottom, other.box.bottom) - Math.max(one.box.top, other.box.top)
      if (across > 1 && down > 1) found.push(`“${one.name}” and “${other.name}” overlap by ${String(Math.round(across))}px`)
    }
  }
  const word = document.querySelector('.site-home .name')
  const link = word?.closest('a').getBoundingClientRect()
  const [box] = word?.getClientRects() ?? []
  if (box !== undefined) {
    const across = Math.max(0, Math.min(box.right, link.right) - Math.max(box.left, link.left)) / box.width
    const down = Math.max(0, Math.min(box.bottom, link.bottom) - Math.max(box.top, link.top)) / box.height
    const shown = across * down
    if (shown > 0.02 && shown < 0.98) found.push(`the wordmark is cut, ${String(Math.round(shown * 100))}% of it drawn`)
  }
  return found
}

/** Each page at each width and both text sizes: nothing to scroll sideways, a header in its window, a column to read. */
async function checkLayout(browser, origin, check) {
  const sideways = []
  const headers = []
  const narrow = []
  const columns = []
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    try {
      for (const path of PAGES) {
        await open(page, `${origin}${path}`)
        for (const root of ['100%', '200%']) {
          await page.evaluate((size) => document.documentElement.style.setProperty('font-size', size), root)
          const at = `${path} at ${String(width)} with the text at ${root}`
          const by = await page.evaluate(slid)
          if (by > 0) sideways.push(`${at} by ${String(by)}px`)
          const header = await page.evaluate(headerProblems)
          if (header.length > 0) headers.push(`${at}: ${header.join(', ')}`)
          if (root === '100%' || width < SIDEBAR_FROM) continue
          const column = await page.evaluate(() => Math.round(document.querySelector('.sl-markdown-content').getBoundingClientRect().width))
          columns.push(column)
          if (column < COLUMN) narrow.push(`${at} is ${String(column)}px wide`)
        }
      }
      // The mark alone names nothing: with the wordmark taken out of the page on a phone, the way
      // back to the site was a link a screen reader read as its address.
      const named = await page.getByRole('banner').getByRole('link', { name: 'formancy.ai', exact: true }).count()
      check(
        `the header's way back to the site has its name at ${String(width)}`,
        named === 1 ? null : `${String(named)} links in the header are named “formancy.ai”`,
      )
    } finally {
      await page.close()
    }
  }
  check(
    `no page scrolls sideways at ${WIDTHS.join(', ')}, at the browser's text size or twice it`,
    sideways.length === 0 ? null : sideways.join('\n          '),
  )
  check('and every control in the header is whole, inside the window and clear of the next', headers.length === 0 ? null : headers.join('\n          '))
  check(
    `with the text at 200%, the text beside a sidebar keeps ${String(COLUMN)}px or more: ${[...new Set(columns)].join(', ')}`,
    narrow.length === 0 ? null : narrow.join('\n          '),
  )
}

/**
 * The first screen says what this is. The status aside filled it, and the introduction began below
 * the fold at every size: so the first paragraph outside an aside ends inside the first screen.
 */
async function checkFirstScreen(browser, origin, check) {
  for (const [width, height] of [
    [375, 800],
    [1280, 800],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await open(page, `${origin}${HOME}`)
      const ends = await page.evaluate(() => Math.round(document.querySelector('.sl-markdown-content > p')?.getBoundingClientRect().bottom ?? Infinity))
      check(
        `the home page says what formancy is on its first screen at ${String(width)}×${String(height)}`,
        ends <= height ? null : `its first paragraph ends ${String(ends)}px down`,
      )
    } finally {
      await page.close()
    }
  }
}

/**
 * The documentation at the address it is served at, since what is asked is about its neighbours: a
 * page at the gate's own address has formancy.ai as another site, which Astro never prefetches. So
 * each request for formancy.ai is answered from the built site, under the headers it is served with,
 * and any other is aborted: nothing leaves the machine.
 */
async function servedAsItself(browser, origin, site) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const rules = headersFor(SITE_ORIGIN, inlineOf(site))
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== SITE_ORIGIN) return route.abort('blockedbyclient')
    const answer = await fetch(`${origin}${url.pathname}`)
    return route.fulfill({
      status: answer.status,
      headers: { 'content-type': answer.headers.get('content-type') ?? '', ...headersAt(rules, url.pathname) },
      body: Buffer.from(await answer.arrayBuffer()),
    })
  })
  return context
}

/**
 * A link out of the documentation is not prefetched. Astro fetches a link on the same origin once
 * the pointer rests on it, and the documentation's policy admits nothing of the site outside
 * `/docs/`, so every pass over the way home was an error in the console. Every link to the rest of
 * the site is passed over, in the header and in the text, and then one inside the documentation,
 * which must be fetched: otherwise this would pass with the prefetch gone, or never waited for.
 */
async function checkLinksOut(browser, origin, check, site) {
  const context = await servedAsItself(browser, origin, site)
  try {
    const page = await context.newPage()
    // The pointer has to rest for 80ms before Astro acts; the page's clock is moved, not waited for.
    await page.clock.install()
    const said = []
    page.on('console', (message) => message.type() === 'error' && said.push(message.text().split('\n')[0]))
    page.on('pageerror', (error) => said.push(String(error)))
    const passed = new Set()
    for (const path of [HOME, '/docs/concepts/logic/', '/docs/start/templates/']) {
      await open(page, `${SITE_ORIGIN}${path}`)
      const out = page.locator(`:is(header a, .sl-markdown-content a[href^="${SITE_ORIGIN}/"]:not([href^="${SITE_ORIGIN}/docs/"])):visible`)
      for (const link of await out.all()) {
        await link.hover()
        await page.clock.runFor(200)
        passed.add(await link.getAttribute('href'))
      }
      const inside = page.locator('.sidebar-pane a[href="/docs/start/react/"]')
      const fetched = page.waitForRequest(`${SITE_ORIGIN}/docs/start/react/`, { timeout: 10_000 }).then(
        () => null,
        () => 'the link was passed over and nothing was fetched, so a link out would not have been either',
      )
      await inside.hover()
      await page.clock.runFor(200)
      check(`${path} fetches a page of the documentation its link is passed over for`, await fetched)
    }
    const beside = [...passed].filter((href) => href.startsWith(`${SITE_ORIGIN}/`))
    check(
      `and a pass over ${String(passed.size)} links out of it, ${beside.join(', ')} among them, is refused nothing`,
      beside.length < 3
        ? 'fewer than three lead to the rest of the site, so this asked too little'
        : said.length === 0
          ? null
          : [...new Set(said)].join('\n          '),
    )
  } finally {
    await context.close()
  }
}

/** The tables a page hands assistive technology, each with what holds it, as Chromium's accessibility tree has them. */
async function tablesExposed(page) {
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send('Accessibility.getFullAXTree')
  await session.detach()
  const byId = new Map(nodes.map((node) => [node.nodeId, node]))
  const holds = (node, role) => node.role?.value === role || (node.childIds ?? []).some((id) => byId.has(id) && holds(byId.get(id), role))
  return nodes
    .filter((node) => !node.ignored && node.role?.value === 'table')
    .map((table) => {
      let holder = byId.get(table.parentId)
      while (holder?.ignored) holder = byId.get(holder.parentId)
      return {
        headers: holds(table, 'columnheader'),
        role: holder?.role?.value,
        name: holder?.name?.value ?? '',
        focusable: (holder?.properties ?? []).some(({ name, value }) => name === 'focusable' && value.value === true),
      }
    })
}

/**
 * The contrast with the page of a table's wrapper at its two edges, its table hidden so that only
 * the wrapper is in the picture. Hidden by script: a `<style>` put into the page for the picture is
 * one the page's own policy refuses, and the gate counts every refusal.
 */
async function shadowAt(reader, wrapper) {
  const show = (visibility) => wrapper.locator('> table').evaluate((table, value) => table.style.setProperty('visibility', value), visibility)
  await show('hidden')
  const picture = (await wrapper.screenshot({ animations: 'disabled' })).toString('base64')
  await show('visible')
  return reader.evaluate(async (png) => {
    const { picture: pixels, luminance, contrast } = globalThis.seenInPixels
    const shown = await pixels(png)
    // Halfway down, the strongest of the 16 pixels in from each edge, since a table a few pixels too
    // wide has its shadow beside the edge and not on it; the ground is the middle, clear of both.
    const at = (x) => luminance(shown, x, shown.height / 2)
    const ground = at(shown.width / 2)
    const strongest = (edge) => Math.max(...Array.from({ length: 16 }, (_, inward) => contrast(at(Math.abs(edge - inward)), ground)))
    return { left: strongest(0), right: strongest(shown.width - 1) }
  }, picture)
}

/**
 * A table on a phone is a table, and one wider than the screen says so and can be moved by keyboard.
 *
 * Starlight scrolls the `<table>` itself, by `display: block`, which takes the element's table
 * semantics with it in some browsers, gives the keyboard nothing to hold and shows nothing where the
 * columns are cut: the environment table on the self-hosting page is 573 pixels in a phone's 343.
 */
async function checkTables(browser, origin, check) {
  const reader = await browser.newPage()
  await reader.evaluate(installReader, { FOCUS, STATE, INK, COUNTED })
  const scrolled = []
  try {
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width: 375, height: 800 }, colorScheme })
      try {
        for (const path of [TABLES, CODE]) {
          await open(page, `${origin}${path}`)
          if (colorScheme === 'light') {
            const drawn = await page.locator('table').evaluateAll((all) =>
              all.map((table) => ({
                display: getComputedStyle(table).display,
                under: [...document.querySelectorAll('.sl-markdown-content :is(h1, h2, h3, h4, h5, h6)')]
                  .filter((heading) => heading.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)
                  .at(-1)
                  ?.textContent.trim(),
              })),
            )
            const exposed = await tablesExposed(page)
            const problems = drawn.flatMap(({ display, under }, at) => {
              const table = exposed[at]
              if (table === undefined || !table.headers) return [`the table under “${under}” is handed over as no table with headers`]
              return [
                ...(display === 'table' ? [] : [`the table under “${under}” is drawn as ${display}`]),
                ...(table.role === 'group' && table.focusable && table.name.startsWith(under)
                  ? []
                  : [
                      `the table under “${under}” is in a ${String(table.role)} named “${table.name}”${table.focusable ? '' : ', which the keyboard cannot reach'}`,
                    ]),
              ]
            })
            if (new Set(exposed.map(({ name }) => name)).size < exposed.length) problems.push('two of them are in groups of one name')
            check(
              `each of the ${String(drawn.length)} tables on ${path} is a table, in a group the keyboard reaches, named by its heading`,
              drawn.length < 2 ? 'fewer than two tables, so this asked too little' : problems.length === 0 ? null : problems.join('\n          '),
            )
          }
          for (const wrapper of await page.locator('.table-scroll').all()) {
            const over = await wrapper.evaluate((element) => element.scrollWidth - element.clientWidth)
            const where = `${path} ${colorScheme}, “${String(await wrapper.getAttribute('aria-label'))}”`
            if (over <= 0) continue
            const before = await shadowAt(reader, wrapper)
            await wrapper.focus()
            await page.keyboard.press('ArrowRight')
            const moved = await wrapper.evaluate(
              (element) =>
                new Promise((done) => {
                  const give = setTimeout(() => done(false), 2000)
                  const look = () => (element.scrollLeft > 0 ? (clearTimeout(give), done(true)) : requestAnimationFrame(look))
                  look()
                }),
            )
            await wrapper.evaluate((element) => element.scrollTo({ left: element.scrollWidth, behavior: 'instant' }))
            const after = await shadowAt(reader, wrapper)
            scrolled.push({ where, moved, before, after })
          }
        }
      } finally {
        await page.close()
      }
    }
  } finally {
    await reader.close()
  }
  const ratio = (value) => `${value.toFixed(2)}:1`
  const stuck = scrolled.filter(({ moved }) => !moved).map(({ where }) => where)
  check(
    `a table wider than a phone moves by the arrow keys: ${String(scrolled.length)} of them, in the two themes`,
    scrolled.length < 4
      ? `only ${String(scrolled.length)} wrappers scroll, so this asked too little`
      : stuck.length === 0
        ? null
        : `not on ${stuck.join(', ')}`,
  )
  const wrong = scrolled
    .filter(({ before, after }) => before.right < SHADOW || before.left > NO_SHADOW || after.left < SHADOW || after.right > NO_SHADOW)
    .map(
      ({ where, before, after }) =>
        `${where}: left ${ratio(before.left)} and right ${ratio(before.right)} at its start, ${ratio(after.left)} and ${ratio(after.right)} at its end`,
    )
  const faintest = Math.min(...scrolled.flatMap(({ before, after }) => [before.right, after.left]))
  check(
    `and has a shadow at the edge its columns run past, and at that edge alone${scrolled.length === 0 ? '' : `: ${ratio(faintest)} at the faintest`}`,
    scrolled.length === 0 ? 'nothing scrolls' : wrong.length === 0 ? null : wrong.join('\n          '),
  )
}

/**
 * What is read against what, as the page computes it: the contrast of an element's words, or of its
 * focus ring, or of its words selected, with the ground under them, composited through whatever is
 * not opaque. Runs in the page.
 */
function contrastOf(element, what) {
  const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
  const over = (ground, colour) => {
    context.clearRect(0, 0, 1, 1)
    for (const each of [ground, colour]) {
      context.fillStyle = each
      context.fillRect(0, 0, 1, 1)
    }
    return `rgb(${[...context.getImageData(0, 0, 1, 1).data].slice(0, 3).join(' ')})`
  }
  const luminance = (colour) => {
    const [r, g, b] = colour.match(/[\d.]+/g).map((value) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const under = (from) => {
    const painted = []
    for (let at = from; at !== null; at = at.parentElement) painted.unshift(getComputedStyle(at).backgroundColor)
    return painted.reduce(over, 'rgb(255 255 255)')
  }
  const style = getComputedStyle(element)
  const selection = getComputedStyle(element, '::selection')
  // A ring is drawn outside its element, on what the element stands on.
  let ground = under(what === 'ring' ? element.parentElement : element)
  const plain = ground
  if (what === 'selected') ground = over(ground, selection.backgroundColor)
  // The colour a selection gives the words, which is their own where it gives none.
  const mark = over(ground, what === 'ring' ? style.outlineColor : what === 'selected' ? selection.color : style.color)
  const [one, other] = [luminance(mark), luminance(ground)]
  return {
    ratio: (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05),
    mark,
    ground,
    outline: style.outlineStyle,
    // With no colour of its own a selection is the browser's, which is not in the computed style:
    // the words were then read as if nothing were selected, and passed.
    unseen: what === 'selected' && ground === plain,
  }
}

/**
 * Links, the current page, the ring and a selection, read in both themes, each theme the one the
 * reader's machine asks for; and a link on paper, which is white whichever theme it is printed from.
 */
async function checkColours(browser, origin, check) {
  for (const colorScheme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme })
    try {
      await open(page, `${origin}${TABLES}`)
      const theme = await page.evaluate(() => document.documentElement.dataset.theme)
      check(`the documentation is ${colorScheme} for a reader whose machine is`, theme === colorScheme ? null : `it is ${String(theme)}`)

      const link = page.locator('.sl-markdown-content > p a').first()
      const current = page.locator('.sidebar-pane [aria-current="page"]')
      const read = [
        ['a link in the text', link, 'text'],
        ['a link in the text, selected', link, 'selected'],
        ['the text, selected', page.locator('.sl-markdown-content > p').first(), 'selected'],
        ['the current page in the sidebar', current, 'text'],
        ['the current page in the sidebar, selected', current, 'selected'],
        ['the current heading beside the text', page.locator('.right-sidebar [aria-current="true"]').first(), 'text'],
        ['another page in the sidebar', page.locator('.sidebar-pane a:not([aria-current])').first(), 'text'],
        ['the wordmark', page.locator('.site-home .name'), 'text'],
        ['the way to the playground', page.getByRole('banner').getByRole('link', { name: 'Playground' }), 'text'],
      ]
      // The two kinds of aside these pages have, whose links Starlight sets in the aside's own colour.
      const inCaution = page.locator('.starlight-aside--caution a').first()
      read.push(['a link in a caution', inCaution, 'text'])
      const rings = [
        ['a link in the text', link],
        ['the current page in the sidebar', current],
        ['a link in a caution', inCaution],
        ['the search', page.getByRole('banner').getByRole('button', { name: 'Search' })],
      ]
      const low = []
      const all = []
      const ask = async (name, locator, what, least) => {
        if ((await locator.count()) === 0) {
          low.push(`${name}: not on the page`)
          return
        }
        const { ratio, mark, ground, outline, unseen } = await locator.evaluate(contrastOf, what)
        all.push(`${name} ${ratio.toFixed(2)}`)
        if (what === 'ring' && outline !== 'solid') low.push(`${name} has the browser's own ring, ${outline}`)
        else if (unseen) low.push(`${name} has the browser's own selection`)
        else if (ratio < least) low.push(`${name}: ${mark} on ${ground} is ${ratio.toFixed(2)}:1`)
      }
      for (const [name, locator, what] of read) await ask(name, locator, what, TEXT)
      // Every colour the page's code is in, since one of them alone was the one that could not be read.
      const tokens = await page.locator('.sl-markdown-content pre code span[style]').all()
      const inCode = new Map()
      for (const token of tokens) {
        const colour = await token.evaluate((element) => getComputedStyle(element).color)
        if (!inCode.has(colour)) inCode.set(colour, token)
      }
      if (inCode.size < 3) low.push(`only ${String(inCode.size)} colours in the page's code, so this asked too little`)
      for (const [colour, token] of inCode) await ask(`code in ${colour}, selected`, token, 'selected', TEXT)
      for (const [name, locator] of rings) {
        if ((await locator.count()) > 0) {
          // By Tab from the control before it, so that the ring is the keyboard's.
          await locator.focus()
          await page.keyboard.press('Shift+Tab')
          await page.keyboard.press('Tab')
        }
        await ask(`the ring on ${name}`, locator, 'ring', NOT_TEXT)
      }
      await page.emulateMedia({ media: 'print' })
      await ask('a link in the text, printed', link, 'text', TEXT)
      await page.emulateMedia({ media: 'screen' })
      await open(page, `${origin}${SPEC}`)
      await ask('a link in a note', page.locator('.starlight-aside--note a').first(), 'text', TEXT)
      check(
        `${colorScheme}: every link, on paper too, the current page and a selection, in code too, read at ${String(TEXT)}:1, and the ring at ${String(NOT_TEXT)}:1`,
        low.length === 0 ? null : low.join('\n          '),
      )
      console.log(`        ${all.join(', ')}`)
    } finally {
      await page.close()
    }
  }
}

/**
 * No code runs off a laptop's column. Ten blocks of the schema page did at 1280, so an example was
 * read by scrolling each. A block whose columns only line up unwrapped says `wrap=false` in its
 * fence; how many a page has is read from its source, so a page where nothing wraps is not passed
 * as one where every block was marked.
 */
async function checkCode(browser, origin, check, site) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  try {
    for (const path of [CODE, TABLES, '/docs/concepts/logic/']) {
      const source = readFileSync(join(site, '..', '..', 'docs', 'src', 'content', `${path.slice(1, -1)}.md`), 'utf8')
      const marked = [...source.matchAll(/^ *```.*\bwrap=false\b/gm)].length
      await open(page, `${origin}${path}`)
      const blocks = await page
        .locator('.sl-markdown-content pre')
        .evaluateAll((all) =>
          all.map((pre) => ({ wraps: pre.classList.contains('wrap'), over: pre.scrollWidth - pre.clientWidth, starts: pre.textContent.slice(0, 32) })),
        )
      const unwrapped = blocks.filter(({ wraps }) => !wraps).length
      const over = blocks.filter((block) => block.wraps && block.over > 0)
      check(
        `no block of code on ${path} scrolls sideways at 1280 but the ${String(marked)} marked, of ${String(blocks.length)}`,
        unwrapped !== marked
          ? `${String(unwrapped)} do not wrap, ${String(blocks.filter((block) => block.over > 0).length)} of the page's blocks scroll, and ${String(marked)} are marked`
          : over.length === 0
            ? null
            : over.map((block) => `“${block.starts}” by ${String(block.over)}px`).join(', '),
      )
    }
  } finally {
    await page.close()
  }
}

/** A group of the sidebar folded and unfolded: its caret turns, and for a reader who asked for less motion it is simply turned. */
async function checkCaret(browser, origin, check) {
  const running = {}
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion })
    try {
      await open(page, `${origin}${HOME}`)
      const group = page.locator('.sidebar-pane summary').nth(1)
      await group.click()
      running[reducedMotion] = await group.evaluate((summary) => {
        const caret = summary.querySelector('.caret')
        // Read, so that the turn has begun and its transition, if there is one, is there to count.
        getComputedStyle(caret).getPropertyValue('transform')
        return caret.getAnimations().length
      })
    } finally {
      await page.close()
    }
  }
  check(
    'a group folded in the sidebar turns its caret at once under reduced motion, and in motion without it',
    running.reduce === 0 && running['no-preference'] > 0
      ? null
      : `${String(running.reduce)} animations with reduced motion asked for, ${String(running['no-preference'])} without`,
  )
}

/** The menu a phone has instead of the header's links leads to the playground too. */
async function checkMenu(browser, origin, check) {
  const page = await browser.newPage({ viewport: { width: 375, height: 800 } })
  try {
    await open(page, `${origin}${HOME}`)
    await page.locator('.sl-menu-button').click()
    const link = page.locator('.sidebar-pane').getByRole('link', { name: 'Playground', exact: true })
    const there = await link.waitFor({ state: 'visible', timeout: 5000 }).then(
      () => link.getAttribute('href'),
      () => null,
    )
    check('the menu on a phone leads to the playground', there === `${SITE_ORIGIN}/playground/` ? null : `its link is ${String(there)}`)
  } finally {
    await page.close()
  }
}

export async function checkDocumentation(browser, origin, check, site) {
  console.log('\nthe documentation')
  await checkLayout(browser, origin, check)
  await checkFirstScreen(browser, origin, check)
  await checkLinksOut(browser, origin, check, site)
  await checkTables(browser, origin, check)
  await checkColours(browser, origin, check)
  await checkCode(browser, origin, check, site)
  await checkCaret(browser, origin, check)
  await checkMenu(browser, origin, check)
}
