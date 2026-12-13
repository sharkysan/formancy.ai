/**
 * A number shown grouped keeps the selection a person made as it takes focus (0254).
 *
 * Focused, the box shows `1234.5` where it showed `1,234.50`, and writing a new value into an
 * input moves its selection to the end. A keyboard's focus selects all of the text, so a 9 typed
 * to replace the price was appended to it — 1234.59 — and a press that put the caret between two
 * digits found it at the end in Angular and at the same pixel, not the same digit, in React. Each
 * box puts the selection back between the same digits once the plain text is drawn.
 *
 * jsdom has no caret to place and no keyboard focus to select all, so this is asked of Chromium:
 * the starter's `Unit price`, in the first row of its items, in both renderers, found by role and
 * accessible name only (0034).
 */

/** The renderers draw the one schema in this order, as the signature and select cases read them. */
const RENDERERS = ['React', 'Angular']

/** The box's text, and where its selection is. */
const stateOf = (box) => box.evaluate((input) => ({ value: input.value, start: input.selectionStart, end: input.selectionEnd }))

/** Where, in the page, the boundary after the first `characters` of the box's text is drawn. */
const boundaryAt = (box, characters) =>
  box.evaluate((input, count) => {
    const style = getComputedStyle(input)
    const measure = document.createElement('canvas').getContext('2d')
    measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const rect = input.getBoundingClientRect()
    const before = measure.measureText(input.value.slice(0, count)).width
    const whole = measure.measureText(input.value).width
    const right = style.textAlign === 'right' || style.textAlign === 'end'
    const x = right
      ? rect.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight) - (whole - before)
      : rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft) + before
    return { x, y: rect.top + rect.height / 2 }
  }, characters)

export async function checkNumberEntry(browser, url, check) {
  console.log('\na number shown grouped, taking focus — 1180×820')
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    const boxes = page.getByRole('textbox', { name: 'Unit price' })
    const quantities = page.getByRole('spinbutton', { name: 'Quantity' })
    await boxes.first().waitFor({ timeout: 30_000 })
    check(
      'both renderers draw the grouped price as a text box',
      (await boxes.count()) === 2 ? null : `${String(await boxes.count())} text boxes, expected one per renderer`,
    )

    for (const [at, renderer] of RENDERERS.entries()) {
      const box = boxes.nth(at)
      const quantity = quantities.nth(at)
      const price = async () => {
        await box.fill('1234.5')
        await quantity.click()
        await page.waitForFunction((input) => input.value === '1,234.50', await box.elementHandle(), { timeout: 5_000 }).catch(() => undefined)
      }

      await box.scrollIntoViewIfNeeded()
      await price()
      const blurred = await box.inputValue()
      check(`${renderer}: 1234.5 is shown 1,234.50`, blurred === '1,234.50' ? null : `the box shows “${blurred}”`)

      // Tab from the quantity selects all of the price, and the rewrite must keep it all.
      await page.keyboard.press('Tab')
      await page.waitForFunction((input) => input.value === '1234.5', await box.elementHandle(), { timeout: 5_000 }).catch(() => undefined)
      const tabbed = await stateOf(box)
      check(
        `${renderer}: Tab into the price selects all of 1234.5`,
        tabbed.value === '1234.5' && tabbed.start === 0 && tabbed.end === 6
          ? null
          : `“${tabbed.value}” selected from ${String(tabbed.start)} to ${String(tabbed.end)}`,
      )
      await page.keyboard.type('9')
      const replaced = await box.inputValue()
      check(`${renderer}: a 9 typed there replaces the price`, replaced === '9' ? null : `the box holds “${replaced}”`)

      // A press between the 3 and the 4 of 1,234.50 leaves the caret between them in 1234.5.
      await price()
      const { x, y } = await boundaryAt(box, '1,23'.length)
      await page.mouse.move(x + 1, y)
      await page.mouse.down()
      await page.mouse.up()
      await page.waitForFunction((input) => input.value === '1234.5', await box.elementHandle(), { timeout: 5_000 }).catch(() => undefined)
      const pressed = await stateOf(box)
      check(
        `${renderer}: a press between the 3 and the 4 leaves the caret between them`,
        pressed.value === '1234.5' && pressed.start === 3 && pressed.end === 3
          ? null
          : `“${pressed.value}” with the selection from ${String(pressed.start)} to ${String(pressed.end)}`,
      )
      await quantity.click()
    }
  } finally {
    await page.close()
  }
}
