import { innerBox, readPictures, wholeClip } from './control-pictures.mjs'
import { legibility } from './seen-in-pixels.mjs'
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

/**
 * The list's second row, once the box names the row `presses` presses of the down arrow reach and
 * draws it alone as active: the first, so the second is pictured not arrowed to, then the second
 * itself. Its box and its text's box as the page lays them out, or what is not yet so. Each renderer
 * draws `data-active` on its own schedule, after it names the row, so both are asked. Runs in the
 * page.
 */
function secondRow(combobox, presses) {
  const list = document.getElementById(combobox.getAttribute('aria-controls') ?? '')
  const named = document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '')
  if (!matchMedia('(forced-colors: active)').matches) return { problem: 'forced colours are not active' }
  if (list === null || named === null) return { problem: 'the box names no row' }
  const [row, reached] = [list.children[1], list.children[presses - 1]]
  if (row === undefined) return { problem: 'the list has no second row' }
  if (named !== reached) return { problem: `the box names “${named.textContent}”, not row ${String(presses)}` }
  if ([...list.children].some((each) => (each.getAttribute('data-active') === 'true') !== (each === reached)))
    return { problem: `“${reached.textContent}” is not alone drawn active` }
  const shown = list.getBoundingClientRect()
  const box = row.getBoundingClientRect()
  if (box.top < shown.top || box.bottom > shown.bottom) return { problem: 'the second row lies outside the list’s visible box' }
  const range = document.createRange()
  range.selectNodeContents(row)
  const text = range.getBoundingClientRect()
  const { backgroundColor: fill, color } = getComputedStyle(row)
  return { box: box.toJSON(), text: text.width > 0 && text.height > 0 ? text.toJSON() : null, label: row.textContent, colours: { fill, text: color } }
}

/**
 * One renderer's second row pictured not arrowed to and then arrowed to, `off` and `on`, each with
 * its text's box in the picture, or null where it has none; or what went wrong.
 */
async function shootSecondRow(page, box) {
  await box.scrollIntoViewIfNeeded()
  await box.focus()
  const pictured = {}
  try {
    for (const [presses, value] of [
      [1, 'off'],
      [2, 'on'],
    ]) {
      await box.press('ArrowDown')
      let row = null
      await settled(async () => {
        row = await box.evaluate(secondRow, presses)
        return row.problem ?? null
      })
      if (row.problem !== undefined) return { problem: row.problem }
      await page.evaluate(() => document.fonts.ready)
      const clip = wholeClip(row.box)
      const shot = (await page.screenshot({ clip })).toString('base64')
      pictured[value] = { shot, text: row.text && innerBox(row.text, clip), label: row.label, colours: row.colours }
    }
    return pictured
  } finally {
    await box.press('Escape')
    await box.evaluate((combobox) => combobox.blur())
  }
}

/** Each renderer's second row pictured in every theme, each sheet's own theme put back after. */
async function shootEveryTheme(page, boxes) {
  const sheets = await page.evaluate(() => [...document.querySelectorAll('[data-formancy-theme]')].map((sheet) => sheet.getAttribute('data-formancy-theme')))
  const read = []
  try {
    for (const theme of themeNames()) {
      await page.evaluate((theme) => {
        for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
      }, theme)
      for (const [at, renderer] of ['React', 'Angular'].entries()) read.push({ where: `${theme}, ${renderer}`, row: await shootSecondRow(page, boxes.nth(at)) })
    }
  } finally {
    await page.evaluate((themes) => {
      document.querySelectorAll('[data-formancy-theme]').forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
    }, sheets)
  }
  return read
}

/** What of the row arrowed to's fill and text is not the system's pair for a chosen item, or null. */
function pairProblems({ fill, text }, { Highlight, HighlightText }) {
  const found = []
  if (fill !== Highlight) found.push(`its fill is ${fill}, not the system's Highlight, ${Highlight}`)
  if (text !== HighlightText) found.push(`its text is ${text}, not the system's HighlightText, ${HighlightText}`)
  return found.join('; ') || null
}

/**
 * Whether each second row arrowed to is the system's pair for a chosen item, as each theme says it
 * is, and can still be read, as `legibility` asks, printing the smallest margin. The pair by name:
 * another pair drawn legibly passes the ink.
 */
function legibleRowChecks(read, results, system, check) {
  let smallest = null
  for (const { where, row } of read) {
    check(
      `${where}: under forced colours, the row arrowed to is the system's Highlight with its text in HighlightText`,
      row.problem ?? pairProblems(row.on.colours, system),
    )
    const { problems, margin } =
      row.problem === undefined ? legibility({ on: results[`${where} on`], off: results[`${where} off`] }) : { problems: [row.problem] }
    if (margin !== undefined && (smallest === null || margin < smallest.margin)) smallest = { margin, where }
    const said = row.on === undefined ? '' : `“${row.on.label}”: `
    check(`${where}: under forced colours, the row the list is arrowed to can be read`, problems.length === 0 ? null : said + problems.join('; '))
  }
  if (smallest !== null) console.log(`  smallest margin: ${smallest.margin.toFixed(2)}× at ${smallest.where}`)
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
 * `forced-chosen-browser-test.mjs`, by `legibility`: the pixels of the text's box that stand out by
 * 3:1 from the box's commonest colour, on the second row arrowed to against the same row before it
 * is, in the same run. The same row, so that the two readings are of one string and the ratio says
 * nothing about the length of a label. Comparing the row with its text hidden does not ask this:
 * hiding the text takes its plate away too, and the white block counts as a change.
 */
export async function checkActiveOptionLegible(browser, url, check) {
  console.log('\nthe row a typeahead’s list is arrowed to, under forced colours in every theme — 1440×1000')
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    const boxes = page.getByRole('combobox', { name: NAME, exact: true })
    await boxes.nth(1).waitFor({ timeout: 30_000 })
    await page.emulateMedia({ forcedColors: 'active' })
    const system = await page.evaluate(() =>
      Object.fromEntries(
        ['Highlight', 'HighlightText'].map((colour) => {
          const probe = document.createElement('i')
          probe.style.backgroundColor = colour
          document.body.append(probe)
          const resolved = getComputedStyle(probe).backgroundColor
          probe.remove()
          return [colour, resolved]
        }),
      ),
    )
    const read = await shootEveryTheme(page, boxes)
    const pictures = read.flatMap(({ where, row }) =>
      row.problem === undefined ? ['on', 'off'].map((value) => ({ key: `${where} ${value}`, ...row[value] })) : [],
    )
    const shots = Object.fromEntries(pictures.map(({ key, shot }) => [key, shot]))
    // A picture whose text has no box has no job, and `legibility` fails the reading it lacks.
    const jobs = pictures.flatMap(({ key, text }) => (text === null ? [] : [{ key, text }]))
    legibleRowChecks(read, await readPictures(browser, { shots, jobs }), system, check)
  } finally {
    await page.close()
  }
}
