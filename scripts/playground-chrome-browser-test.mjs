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
     * One small uppercase label. The pane's heading is the pattern; the inspector's headings, the
     * renderers' names and the builder's chooser are each compared with it, and the editor's mode
     * buttons, which stand where the other panes' headings stand, in type alone, since their colour
     * says which is pressed. In the face the page's text is in: a label is not code.
     */
    const heading = await look(page.locator('.pane.preview > h2'), LABEL)
    const body = await look(page.locator('body'), ['font-family'])
    const labels = [
      ['the inspector’s heading', page.locator('.inspect h3').first(), LABEL],
      ['the renderer’s name', page.locator('.renderers h3').first(), LABEL],
      ['the builder’s chooser', page.locator('.built-with'), LABEL],
      ['the editor’s mode', page.locator('.pane.editor > h2 .mode').first(), TYPE],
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
  for (const faces of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const page = await context.newPage()
    try {
      if (!faces) await page.route(/\.woff2?(\?|$)/, (route) => route.abort())
      await page.goto(url, { waitUntil: 'load' })
      await page.locator('.builder-tools').waitFor({ timeout: 30_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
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
  check(
    'the builder’s toolbar has as many rows before its faces load as after',
    rows[0] === rows[1] ? null : `${String(rows[0])} without the faces and ${String(rows[1])} with them, so the builder moves as they arrive`,
  )

  /*
   * Text twice its size. A root font of 200% is how a reader's larger text reaches the page, and
   * the breakpoint is in the browser's rem, which it does not move: at 1280px the three panes stay
   * side by side, and their minimums, in the page's rem, summed to 59rem — 1,888px.
   */
  console.log('\ntext at twice its size — 1280×800')
  const zoomed = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  try {
    await zoomed.goto(url, { waitUntil: 'load' })
    await zoomed.waitForSelector('[data-formancy-part="signature-surface"]', { timeout: 30_000 })
    await zoomed.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'))
    await zoomed.waitForTimeout(300)
    const slid = await zoomed.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check('with the text at twice its size the page does not scroll sideways', slid > 0 ? `${String(slid)}px of horizontal overflow` : null)
  } finally {
    await zoomed.close()
  }
}
