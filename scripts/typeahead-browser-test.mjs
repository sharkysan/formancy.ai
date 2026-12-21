import { readPictures } from './control-pictures.mjs'
import { INK } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * Where the row a keyboard person arrows to lands in a typeahead's list, in either renderer, and
 * whether it can be read under forced colours.
 *
 * A typeahead keeps DOM focus in its text box and names the row arrowed to with
 * `aria-activedescendant`, so the browser scrolls nothing on its own, and a theme draws the list
 * shorter than its options: Blueprint's is 14rem, and the starter's card language has twelve. A
 * person who arrowed past the last row it showed went on hearing rows they could not find on the
 * screen (0072). jsdom lays nothing out and has no `scrollIntoView`, so the renderers' suites can
 * hold only that the call is made; whether the row is then on the screen is measured here.
 *
 * So, on the starter, for the card language in each renderer: after End the last row, and after
 * Home the first, is the one the box names, and lies inside the list's visible box.
 */
const NAME = 'Language on the gift card'

/**
 * What is wrong with the row the box names, or null: that it is not the row `key` goes to, or
 * how far it lies outside the list's visible box. Runs in the page.
 */
function problem(combobox, key) {
  const list = document.getElementById(combobox.getAttribute('aria-controls') ?? '')
  const row = document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '')
  if (list === null || row === null) return 'the box names no row'
  const expected = key === 'End' ? list.lastElementChild : list.firstElementChild
  if (row !== expected) return `the box names “${row.textContent}”, not the row ${key} goes to`
  const shown = list.getBoundingClientRect()
  const top = shown.top + list.clientTop
  const { top: rowTop, bottom: rowBottom } = row.getBoundingClientRect()
  const off = Math.max(0, top - rowTop, rowBottom - (top + list.clientHeight))
  return off < 1 ? null : `“${row.textContent}” is ${String(Math.round(off))}px outside it`
}

/** `read` again until it finds nothing wrong or two seconds pass: each renderer draws on its own schedule. */
async function settled(read) {
  const started = Date.now()
  for (;;) {
    const found = await read()
    if (found === null || Date.now() - started > 2000) return found
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

export async function checkActiveOptionInView(browser, url, check) {
  console.log('\nthe row a typeahead’s list is arrowed to — 1440×1000')
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    const boxes = page.getByRole('combobox', { name: NAME, exact: true })
    await boxes.nth(1).waitFor({ timeout: 30_000 })
    const count = await boxes.count()
    check('both renderers draw the card language as a typeahead', count === 2 ? null : `${String(count)} boxes named “${NAME}”, expected one per renderer`)

    for (const [at, renderer] of ['React', 'Angular'].entries()) {
      const box = boxes.nth(at)
      await box.scrollIntoViewIfNeeded()
      await box.focus()
      await box.press('ArrowDown')
      check(
        `${renderer}: the list opens shorter than its options, so there is somewhere to scroll`,
        await settled(() =>
          box.evaluate((combobox) => {
            const list = document.getElementById(combobox.getAttribute('aria-controls') ?? '')
            if (list === null || combobox.getAttribute('aria-expanded') !== 'true') return 'the list did not open'
            return list.scrollHeight > list.clientHeight ? null : 'every option fits, so this measures nothing'
          }),
        ),
      )

      for (const key of ['End', 'Home']) {
        await box.press(key)
        check(`${renderer}: after ${key}, the row the box names is inside the list’s visible box`, await settled(() => box.evaluate(problem, key)))
      }
      await box.press('Escape')
    }
  } finally {
    await page.close()
  }
}

/** How much of the ink a row not arrowed to has the row arrowed to must have. */
const PLAINLY = 0.5

/**
 * The second row, which two presses of the down arrow name, and the first, which they passed, each
 * as a whole-pixel clip of the page with the box of its text inside it; or what is not yet so. Each
 * renderer draws `data-active` on its own schedule, after it names the row, so both are asked.
 * Runs in the page.
 */
function rowsOf(combobox) {
  const list = document.getElementById(combobox.getAttribute('aria-controls') ?? '')
  const named = document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '')
  if (!matchMedia('(forced-colors: active)').matches) return { problem: 'forced colours are not active' }
  if (list === null || named === null) return { problem: 'the box names no row' }
  const [rest, active] = list.children
  if (active === undefined) return { problem: 'the list has no second row' }
  if (named !== active) return { problem: `the box names “${named.textContent}”, not the second row` }
  if (active.getAttribute('data-active') !== 'true' || rest.getAttribute('data-active') === 'true')
    return { problem: `“${active.textContent}” is not alone drawn active` }
  const shown = list.getBoundingClientRect()
  const picture = (row) => {
    const { left, top, right, bottom } = row.getBoundingClientRect()
    if (top < shown.top || bottom > shown.bottom) return null
    const clip = { x: Math.floor(left), y: Math.floor(top), width: Math.ceil(right) - Math.floor(left), height: Math.ceil(bottom) - Math.floor(top) }
    const range = document.createRange()
    range.selectNodeContents(row)
    const text = range.getBoundingClientRect()
    // The text's box in whole pixels inside it, so its edge's blend with what surrounds it is not read.
    return {
      clip,
      text: {
        left: Math.ceil(text.left) - clip.x,
        top: Math.ceil(text.top) - clip.y,
        right: Math.floor(text.right) - clip.x,
        bottom: Math.floor(text.bottom) - clip.y,
      },
      label: row.textContent,
    }
  }
  const pictured = { active: picture(active), rest: picture(rest) }
  if (pictured.active === null || pictured.rest === null) return { problem: 'a row read lies outside the list’s visible box' }
  return pictured
}

/**
 * Under forced colours the row arrowed to can be read, in every shipped theme, in either renderer.
 *
 * Each theme hands the active row to the system's own pair there, Highlight behind HighlightText.
 * But the browser draws a plate of Canvas behind every text it adjusts, so the row's text was white
 * on white, a block of Highlight with nothing in it to read: in every theme, from 0.2.0 through
 * 0.15.0, measured in Chromium on each release's stylesheets and today's markup (D7d). Its computed
 * colours were the system's pair and its fill changed every pixel of the row, so neither says
 * whether it can be read. So its text is asked for its ink, as a chosen rating step's number is in
 * `forced-chosen-browser-test.mjs`: the pixels of the text's box that stand out by 3:1 from the
 * box's commonest colour, at least half as many on the row arrowed to as on a row of the same list
 * that is not, in the same run. Comparing the row with its text hidden does not ask this: hiding the
 * text takes its plate away too, and the white block that hid the text counts as a change.
 */
export async function checkActiveOptionLegible(browser, url, check) {
  console.log('\nthe row a typeahead’s list is arrowed to, under forced colours in every theme — 1440×1000')
  const themes = themeNames()
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    const boxes = page.getByRole('combobox', { name: NAME, exact: true })
    await boxes.nth(1).waitFor({ timeout: 30_000 })
    await page.emulateMedia({ forcedColors: 'active' })
    const sheets = await page.evaluate(() => [...document.querySelectorAll('[data-formancy-theme]')].map((sheet) => sheet.getAttribute('data-formancy-theme')))
    const shots = {}
    const read = []
    try {
      for (const theme of themes) {
        await page.evaluate((theme) => {
          for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
        }, theme)
        for (const [at, renderer] of ['React', 'Angular'].entries()) {
          const box = boxes.nth(at)
          await box.scrollIntoViewIfNeeded()
          await box.focus()
          // The first row, then the second: the second arrowed to, the first read against it.
          await box.press('ArrowDown')
          await box.press('ArrowDown')
          let rows = null
          await settled(async () => {
            rows = await box.evaluate(rowsOf)
            return rows.problem ?? null
          })
          await page.evaluate(() => document.fonts.ready)
          const where = `${theme}, ${renderer}`
          if (rows.problem === undefined) {
            for (const kind of ['active', 'rest']) shots[`${where} ${kind}`] = (await page.screenshot({ clip: rows[kind].clip })).toString('base64')
          }
          read.push({ where, rows })
          await box.press('Escape')
          await box.evaluate((combobox) => combobox.blur())
        }
      }
    } finally {
      await page.evaluate((themes) => {
        document.querySelectorAll('[data-formancy-theme]').forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
      }, sheets)
    }
    const jobs = read.flatMap(({ where, rows }) =>
      rows.problem === undefined ? ['active', 'rest'].map((kind) => ({ key: `${where} ${kind}`, text: rows[kind].text })) : [],
    )
    const results = await readPictures(browser, { shots, jobs })
    let smallest = null
    for (const { where, rows } of read) {
      const named = `${where}: under forced colours, the row the list is arrowed to can be read`
      if (rows.problem !== undefined) {
        check(named, rows.problem)
        continue
      }
      const [active, rest] = [results[`${where} active`], results[`${where} rest`]]
      if (rest.ink === 0) {
        check(named, `“${rows.rest.label}”, not arrowed to, has no ink by ${String(INK)}:1 in a box of ${String(rest.box)} pixels, so this measures nothing`)
        continue
      }
      const margin = active.ink / (rest.ink * PLAINLY)
      if (smallest === null || margin < smallest.margin) smallest = { margin, where }
      check(
        named,
        active.ink >= rest.ink * PLAINLY
          ? null
          : `${String(active.ink)} of “${rows.active.label}”’s pixels stand out from their ground by ${String(INK)}:1, “${rows.rest.label}”’s ${String(rest.ink)}: the row arrowed to cannot be read`,
      )
    }
    if (smallest !== null) console.log(`  smallest margin: ${smallest.margin.toFixed(2)}× at ${smallest.where}`)
  } finally {
    await page.close()
  }
}
