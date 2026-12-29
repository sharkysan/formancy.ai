import { RENDERERS, openDrawnWith } from './drawn-with.mjs'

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

/**
 * A number and a date, a key at a time at the pace of a person (hazard A).
 *
 * Every key makes another answer, and Angular wrote it into the box before the next one: "-0" is minus nought, written
 * "0", so -0.5 was stored as 0.5 with nothing said; and a date with its month taken out is no answer, so the rest of
 * it went. A test that types a number at once, or waits for nothing between two keys, sees neither.
 *
 * And the comma of "500,50", which the number input of this Chromium, an English one, drops without a word: 50050 was stored
 * (0325). jsdom's takes no key away.
 */
export async function checkTypedAtPace(browser, url, check) {
  console.log('\na number and a date, a key at a time — 1440×900')
  for (const renderer of RENDERERS) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })).newPage()
    try {
      await openDrawnWith(page, url, renderer)
      const quantity = page.getByRole('textbox', { name: 'Quantity' })
      for (const typed of ['-0.5', '-0.05', '1.005', '1e5', '500,50']) {
        await quantity.fill('')
        await quantity.click()
        for (const key of typed) {
          await page.keyboard.type(key)
          // Longer than either renderer takes to draw, as a person's next key is.
          await page.waitForTimeout(120)
        }
        const held = await quantity.inputValue()
        check(`${renderer}’s number box keeps ${typed} as it is typed`, held === typed ? null : `it holds ${JSON.stringify(held)}`)
      }

      // The wheel moved a number input's number under a person who only meant to scroll.
      await quantity.hover()
      await page.mouse.wheel(0, 40)
      await page.waitForTimeout(120)
      await page.keyboard.press('Tab')
      await page.waitForTimeout(120)
      const read = await quantity.inputValue()
      check(
        `${renderer} reads 500,50 as five hundred and a half, and the wheel leaves it alone`,
        read === '500.5' ? null : `the box shows ${JSON.stringify(read)}`,
      )

      const date = page.locator('input[type="date"]')
      await date.fill('2027-01-31')
      await date.focus()
      await page.keyboard.press('Backspace')
      await page.waitForTimeout(200)
      // What is left of a date is not to be read off the box, which hands out nothing: only that something is.
      check(
        `${renderer}’s date keeps its day and year when its month is taken out`,
        (await date.evaluate((box) => box.validity.badInput)) ? null : 'it is empty',
      )
    } finally {
      await page.context().close()
    }
  }
}

export async function checkNumberEntry(browser, url, check) {
  console.log('\na number shown grouped, taking focus — 1180×820')
  for (const renderer of RENDERERS) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
    try {
      await openDrawnWith(page, url, renderer)
      const box = page.getByRole('textbox', { name: 'Unit price' })
      const quantity = page.getByRole('textbox', { name: 'Quantity' })
      const drawn = await box.count()
      check(`${renderer} draws the grouped price as a text box`, drawn === 1 ? null : `${String(drawn)} text boxes, expected one`)
      if (drawn !== 1) continue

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
    } finally {
      await page.close()
    }
  }
}

/**
 * Enter in a box of a form that stands in a `<form>`: the browser presses the first submit button for it (0325).
 *
 * The buttons that send were none, so nothing happened. The shared suite asks the same of each renderer with a keyboard of its own, and
 * which button Enter presses is the browser's to say.
 */
export async function checkEnterSends(browser, url, check) {
  console.log('\nEnter in a box — 1180×820')
  for (const renderer of RENDERERS) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
    try {
      await openDrawnWith(page, url, renderer)
      await page.evaluate(() => {
        window.sentByTheBrowser = 0
        document.addEventListener('submit', () => (window.sentByTheBrowser += 1), true)
      })
      const quantity = page.getByRole('textbox', { name: 'Quantity' })
      const before = await quantity.count()
      await quantity.focus()
      await page.keyboard.press('Enter')
      const summary = page.locator('[data-formancy-part="error-summary"]')
      await summary.waitFor({ timeout: 5_000 }).catch(() => undefined)
      check(`${renderer}: Enter asks to send, and what is missing is said`, (await summary.count()) === 1 ? null : 'nothing happened')
      const after = await quantity.count()
      check(`${renderer}: Enter adds no row`, after === before ? null : `there were ${String(before)} and are ${String(after)}`)
      const sent = await page.evaluate(() => window.sentByTheBrowser)
      check(`${renderer}: the browser sends nothing itself`, sent === 0 ? null : `it sent ${String(sent)} times, or left the page`)

      // Counted and kept from the form, whose refusal would take the focus, and the rest of the presses with it.
      await page.evaluate(() => {
        window.pressed = 0
        const count = (event) => {
          if (!event.target.closest('[type="submit"]')) return
          window.pressed += 1
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        document.addEventListener('click', count, true)
      })
      await quantity.focus()
      // Playwright's second and third press without a release are a key held down.
      for (let press = 0; press < 3; press += 1) await page.keyboard.down('Enter')
      await page.keyboard.up('Enter')
      const pressed = await page.evaluate(() => window.pressed)
      check(`${renderer}: Enter held down counts once`, pressed === 1 ? null : `it counted ${String(pressed)} times`)
    } finally {
      await page.close()
    }
  }
}
