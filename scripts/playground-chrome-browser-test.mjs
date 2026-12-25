/**
 * The playground's own chrome, drawn one way wherever it repeats.
 *
 * The page around the form is the playground's (`apps/playground/src/app.css`), and the same few
 * things recur in it: a small uppercase label, a pane's heading, a select, a pressed button, the
 * ring the keyboard draws. Each had grown more than one spelling — the labels four, in two
 * families, three spacings and two greys; the headings two heights; the rings two colours; the
 * builder's select the browser's own arrow and no hover — and the builder's toolbar wrapped one
 * row later once its faces arrived, which moved everything under it. None of it changes a role or
 * a name, and jsdom computes no style, so only a browser sees it.
 *
 * What is asked is that the things that are alike are drawn alike — compared with each other as
 * the page computes them, never with a literal — so changing the playground's look is one change
 * and still passes, and a fifth spelling does not. And, since 1.4.4 asks it of text twice its
 * size, that a root font of twice the browser's leaves nothing to scroll sideways at 1280px: the
 * panes' minimums were in rem and summed past the window.
 *
 * The builder's own parts are `workbench.css`'s and the forms are their themes', so both are left
 * out: the playground demonstrates them, and nothing here may restyle what a consumer gets.
 */

/** A control and the computed properties that make up its look, read on the page. */
function look(locator, properties) {
  return locator.evaluate((element, names) => {
    const style = getComputedStyle(element)
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]))
  }, properties)
}

/** Where two looks differ, in words, or nothing. */
function unlike(name, one, other) {
  return Object.keys(one)
    .filter((property) => one[property] !== other[property])
    .map((property) => `${name} ${property} ${other[property]} against ${one[property]}`)
}

const TYPE = ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-transform']
const LABEL = [...TYPE, 'color']

/** What a colour written with the page's custom property resolves to. */
function resolved(page, property) {
  return page.evaluate((name) => {
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, property)
}

/**
 * Whether each select in the header shows the longest choice it offers, or is as wide as the
 * header's line where the line is too short to hold that choice.
 *
 * A select clips its label and scrolls nothing, so no overflow shows a cut choice: each option's
 * label is measured in the select's own font against the room inside its padding, which is what
 * the browser draws the label into. The longest, not the one chosen, because the site's gallery
 * opens the playground on any template by name and a cap that fits the starter cut the longest
 * names at every width. Where even the longest cannot fit, at the narrowest phones, the select
 * must have the whole line, so nothing narrower than the window is what cut it; the list it
 * opens shows every choice whole.
 *
 * Returns the cuts in words, and how many selects it read against how many comboboxes the banner
 * has, so a header that drew no select, or a class renamed, is not read as one with nothing cut.
 */
export async function headerSelects(page) {
  const offered = await page.getByRole('banner').getByRole('combobox').count()
  const read = await page.evaluate(() =>
    [...document.querySelectorAll('.bar select')].map((select) => {
      const style = getComputedStyle(select)
      const words = document.createElement('span')
      words.style.font = style.font
      words.style.position = 'absolute'
      words.style.whiteSpace = 'pre'
      document.body.append(words)
      const needed = Math.max(
        ...[...select.options].map((option) => {
          words.textContent = option.textContent ?? ''
          return words.getBoundingClientRect().width
        }),
      )
      words.remove()
      const room = select.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
      const line = select.closest('.controls') ?? select.parentElement
      const lined = getComputedStyle(line)
      const across = line.clientWidth - Number.parseFloat(lined.paddingLeft) - Number.parseFloat(lined.paddingRight)
      return {
        name: select.closest('label')?.firstChild?.textContent?.trim() ?? '?',
        short: needed - room,
        lineLong: select.getBoundingClientRect().width >= across - 0.5,
      }
    }),
  )
  return {
    read: read.length,
    offered,
    cut: read
      .filter(({ short, lineLong }) => short > 0.5 && !lineLong)
      .map(({ name, short }) => `${name} by ${String(Math.round(short))}px, where its line had room`),
  }
}

/** The keyboard put on `target` by Tab from the control before it, so `:focus-visible` matches. */
async function tabTo(page, target) {
  await target.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
}

export async function checkPlaygroundChrome(browser, url, check) {
  console.log('\nthe playground’s own chrome — 1440×900')
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForSelector('[data-formancy-part="signature-surface"]', { timeout: 30_000 })
    await page.evaluate(() => document.fonts.ready)

    /*
     * One small uppercase label. The pane's heading is the pattern; the inspector's headings and
     * the builder's chooser are each compared with it, and the editor's mode buttons and the form's
     * renderers, which stand in the headings, in type alone, since their colour says which is
     * pressed. In the face the page's text is in: a label is not code.
     */
    const heading = await look(page.locator('.pane.preview > h2'), LABEL)
    const body = await look(page.locator('body'), ['font-family'])
    const labels = [
      ['the inspector’s heading', page.locator('.inspect h3').first(), LABEL],
      ['the builder’s chooser', page.locator('.built-with'), LABEL],
      ['the editor’s mode', page.locator('.pane.editor > h2 .mode').first(), TYPE],
      ['the form’s renderer', page.locator('.renderer-choice .mode').first(), TYPE],
    ]
    const apart = []
    for (const [name, locator, properties] of labels) {
      const mine = await look(locator, properties)
      apart.push(...unlike(name, Object.fromEntries(properties.map((property) => [property, heading[property]])), mine))
    }
    check('every small uppercase label is drawn as a pane’s heading is', apart.length === 0 ? null : apart.slice(0, 4).join('; '))
    check(
      'and a pane’s heading is in the face the page’s text is in, not the face for code',
      heading['font-family'] === body['font-family'] ? null : `${heading['font-family']}, where the page's text is ${body['font-family']}`,
    )

    // One height for the three headings, whatever each holds: two buttons, a dot or a fold.
    const heights = await page.locator('.pane > h2').evaluateAll((all) => all.map((h) => Math.round(h.getBoundingClientRect().height * 10) / 10))
    check('the three panes’ headings are one height', new Set(heights).size === 1 ? null : `they are ${heights.join(', ')}px`)

    /*
     * One select. The builder's chooser is smaller than the header's, so its size is its own; how
     * it is drawn, and what the pointer does to it, are the header's.
     */
    const SELECT = ['appearance', 'background-image', 'border-top-style', 'border-top-color', 'border-top-left-radius', 'cursor']
    const header = page.locator('.bar select').first()
    const builder = page.locator('.built-with select')
    const selects = unlike('the builder’s select', await look(header, SELECT), await look(builder, SELECT))
    await header.hover()
    await page.waitForTimeout(250)
    const headerHover = await look(header, ['border-top-color'])
    await builder.hover()
    await page.waitForTimeout(250)
    selects.push(...unlike('the builder’s select under the pointer', headerHover, await look(builder, ['border-top-color'])))
    await page.mouse.move(0, 0)
    check('the builder’s select is drawn and answers the pointer as the header’s do', selects.length === 0 ? null : selects.join('; '))

    /*
     * A pressed button looks pressed. Read with the mouse held down on it, against the same button
     * at rest, in whichever of the properties a press could change.
     */
    const PRESS = ['translate', 'scale', 'transform', 'background-color', 'background-image', 'box-shadow', 'filter', 'border-top-color']
    const pressable = [
      ['a pane’s fold', page.locator('.pane.preview .fold')],
      ['the editor’s mode', page.locator('.pane.editor > h2 .mode').nth(1)],
      ['the form’s renderer', page.locator('.renderer-choice .mode').nth(1)],
      ['a builder’s tab', page.locator('.builder-tabs button').nth(1)],
      ['a suggestion', page.locator('.suggestions button').first()],
    ]
    const still = []
    for (const [name, locator] of pressable) {
      await locator.hover()
      await page.waitForTimeout(250)
      const rest = await look(locator, PRESS)
      await page.mouse.down()
      const pressed = await look(locator, PRESS)
      // Away before letting go, so the press is not a click and nothing on the page changes.
      await page.mouse.move(0, 0)
      await page.mouse.up()
      if (unlike(name, rest, pressed).length === 0) still.push(name)
    }
    check('every button of the playground’s own looks pressed while it is pressed', still.length === 0 ? null : `nothing changes on ${still.join(', ')}`)

    /*
     * One ring. The page's own controls, each given the keyboard by Tab, draw the ring the page
     * draws for any element; the theme editor's file input is invisible, so its label draws it.
     */
    const ring = `solid ${await resolved(page, '--server')}`
    const drawn = (locator) => locator.evaluate((element) => `${getComputedStyle(element).outlineStyle} ${getComputedStyle(element).outlineColor}`)
    const rings = []
    const ask = async (name, target, drawer = target) => {
      await tabTo(page, target)
      const outline = await drawn(drawer)
      if (outline !== ring) rings.push(`${name} ${outline}`)
    }
    await ask('a header select', page.locator('.bar select').first())
    await ask('a pane’s fold', page.locator('.pane.preview .fold'))
    await ask('a renderer', page.locator('.renderer-choice .mode').nth(1))
    await ask('a splitter', page.locator('.split').first())
    await ask('the builder’s tab', page.locator('.builder-tabs button').nth(1))
    await ask('a suggestion', page.locator('.suggestions button').first())
    await page.getByRole('button', { name: 'Theme', exact: true }).click()
    await page.locator('.theme-token input[type="text"]').first().waitFor({ timeout: 10_000 })
    await ask('a theme token', page.locator('.theme-token input[type="text"]').first())
    await ask('the theme import', page.locator('.theme-import input'), page.locator('.theme-import'))
    check(`the playground’s own controls draw one ring with the keyboard on them, ${ring}`, rings.length === 0 ? null : rings.join('; '))
  } finally {
    await page.close()
  }

  // Under forced colours a fill is taken away, and which renderer draws the form is said by nothing else on the page.
  const forced = await browser.newPage({ viewport: { width: 1440, height: 900 }, forcedColors: 'active' })
  try {
    await forced.goto(url, { waitUntil: 'load' })
    const buttons = forced.locator('.renderer-choice .mode')
    await buttons.first().waitFor({ timeout: 30_000 })
    // Against the system's own colour: the page's fill computes to its own there, and is not painted.
    const [pressed, other] = await Promise.all([0, 1].map(async (at) => (await look(buttons.nth(at), ['background-color']))['background-color']))
    const highlight = await forced.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.backgroundColor = 'Highlight'
      document.body.append(probe)
      const { backgroundColor } = getComputedStyle(probe)
      probe.remove()
      return backgroundColor
    })
    check(
      'under forced colours the renderer that is chosen is in the colour of what is chosen, and the others are not',
      pressed === highlight && other !== highlight ? null : `it is ${pressed}, the next ${other}, and what is chosen ${highlight}`,
    )
  } finally {
    await forced.close()
  }

  /*
   * The builder's toolbar holds its rows whether or not its faces have arrived.
   *
   * It wrapped once IBM Plex replaced the fallback, from one row to two at 1920px, and moved the
   * whole builder down: 0.073 of the layout shift measured at load, nearly all of it. Counted as
   * rows rather than measured as a height, because the two faces' lines differ by a pixel and the
   * shift is a row. Fonts are refused on one page and served on the other.
   */
  console.log('\nthe builder’s toolbar, with and without its faces — 1920×1080')
  const rows = []
  const refused = []
  for (const faces of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const page = await context.newPage()
    try {
      let aborted = 0
      if (!faces)
        await page.route(/\.woff2?(\?|$)/, (route) => {
          aborted += 1
          return route.abort()
        })
      await page.goto(url, { waitUntil: 'load' })
      await page.locator('.builder-tools').waitFor({ timeout: 30_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      // That the faces were refused on the one page and arrived on the other: otherwise two pages
      // with the same faces agree about their rows and say nothing about the shift.
      const plex = await page.evaluate(() => [...document.fonts].filter((face) => face.family.includes('IBM Plex Sans')).map((face) => face.status))
      if (!faces && (aborted === 0 || plex.includes('loaded')))
        refused.push(`refused ${String(aborted)} requests, and the faces are ${plex.join(', ') || 'none'}`)
      if (faces && !plex.includes('loaded')) refused.push(`served, the faces are ${plex.join(', ') || 'none'}`)
      // A row starts where an item's top is below the last row's bottom: items in one row are
      // centred on it, so their tops differ by the pixel their heights do.
      rows.push(
        await page.locator('.builder-tools').evaluate(
          (tools) =>
            [...tools.children]
              .map((item) => item.getBoundingClientRect())
              .sort((one, other) => one.top - other.top)
              .reduce((found, box) => (found.length > 0 && box.top < found.at(-1).bottom ? found : [...found, box]), []).length,
        ),
      )
    } finally {
      await context.close()
    }
  }
  check('the page drew without its faces on the one page and with them on the other', refused.length === 0 ? null : refused.join('; '))
  check(
    'the builder’s toolbar has as many rows before its faces load as after',
    rows[0] === rows[1] ? null : `${String(rows[0])} without the faces and ${String(rows[1])} with them, so the builder moves as they arrive`,
  )

  /*
   * The header is two rows beside the panes, its links on the first: they are drawn in what the
   * window has left, so a third row is taken from every pane at once, 39px of a laptop's window.
   * After the selects, the one link took it in every window under 1,075 pixels, and a second would
   * have in every one under 1,204 (0283).
   */
  for (const width of [1025, 1180]) {
    const headed = await browser.newPage({ viewport: { width, height: 800 } })
    try {
      await headed.goto(url, { waitUntil: 'load' })
      await headed.evaluate(() => document.fonts.ready)
      // A row by its middle, since what stands on one is centred on it and differs in height.
      const tall = await headed.locator('.bar > *').evaluateAll((all) => {
        const middles = all.filter((part) => part.checkVisibility()).map((part) => part.getBoundingClientRect())
        return new Set(middles.map(({ top, bottom }) => Math.round((top + bottom) / 8))).size
      })
      check(`the playground's header is two rows at ${String(width)}px`, tall === 2 ? null : `it is ${String(tall)}`)
    } finally {
      await headed.close()
    }
  }

  /*
   * The three panes side by side, from the narrowest window they are drawn in. The breakpoint is in
   * the browser's rem, which a root font of 200% — how a reader's larger text reaches the page —
   * does not move, and the panes' minimums were in the page's rem, which it doubles: at 1280px they
   * summed to 59rem, 1,888px. And at the browser's own size they summed, with the row's gaps, to
   * 1,040px, so a window between the breakpoint and that scrolled sideways too. Just past the
   * breakpoint at both sizes, and at a laptop at twice.
   */
  for (const { width, root } of [
    { width: 1025, root: '100%' },
    { width: 1025, root: '200%' },
    { width: 1280, root: '200%' },
  ]) {
    console.log(`\nthe panes side by side, with the text at ${root} — ${String(width)}×800`)
    const sized = await browser.newPage({ viewport: { width, height: 800 } })
    try {
      await sized.goto(url, { waitUntil: 'load' })
      await sized.waitForSelector('[data-formancy-part="signature-surface"]', { timeout: 30_000 })
      await sized.evaluate((size) => document.documentElement.style.setProperty('font-size', size), root)
      await sized.waitForTimeout(300)
      const row = await sized.evaluate(() => ({
        slid: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        columns: getComputedStyle(document.querySelector('.panes')).gridTemplateColumns.split(' ').length,
      }))
      // Three panes and two handles: a row that fell back to one pane would fit for another reason.
      const at = `at ${String(width)}px with the text at ${root}`
      check(`the row is three panes wide ${at}`, row.columns === 5 ? null : `${String(row.columns)} columns`)
      check(`and the page does not scroll sideways ${at}`, row.slid > 0 ? `${String(row.slid)}px of horizontal overflow` : null)
      // The buttons in the headings: the last of them lay outside its pane, where nothing scrolls to it.
      const outside = await sized.locator('.pane > h2 button').evaluateAll((all) =>
        all.flatMap((button) => {
          const [mine, pane] = [button, button.closest('.pane')].map((element) => element.getBoundingClientRect())
          return mine.left >= pane.left && mine.right <= pane.right ? [] : [button.textContent.trim()]
        }),
      )
      check(`and every button of the panes’ headings lies in its pane ${at}`, outside.length === 0 ? null : `outside: ${outside.join(', ')}`)
    } finally {
      await sized.close()
    }
  }
}
