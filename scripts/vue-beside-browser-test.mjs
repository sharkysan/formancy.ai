import { openDrawnWith } from './drawn-with.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * A form drawn by Vue stands where React's stands, part by part, in every shipped theme.
 *
 * The themes are written against the parts a renderer names, and each renderer draws its own elements. A wrapper more, a space a
 * template leaves, a part under another name: all of it passes the shared cases, which find things by role and name, and is seen at
 * once by somebody who goes from one to the other. So every part and every control is measured in both, from the corner of its sheet,
 * with the colours, edges and letters it is painted in.
 */
function parts() {
  const sheet = document.querySelector('.sheet')
  const corner = sheet.getBoundingClientRect()
  return [...sheet.querySelectorAll('[data-formancy-part], input, select, textarea, button')].map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect()
    const what = `${element.closest('[data-formancy-field-path]')?.getAttribute('data-formancy-field-path') ?? 'the form'}: ${element.getAttribute('data-formancy-part') ?? element.localName}`
    const { color, backgroundColor, backgroundImage, borderTopColor, borderTopWidth, boxShadow, fontFamily, fontSize, fontWeight } = getComputedStyle(element)
    // One that is not drawn, a closed list or an empty status, stands nowhere.
    return {
      what,
      painted: [color, backgroundColor, backgroundImage, borderTopColor, borderTopWidth, boxShadow, fontFamily, fontSize, fontWeight].join(' '),
      at: (width === 0 && height === 0 ? [0, 0, 0, 0] : [left - corner.left, top - corner.top, width, height]).map((number) => Math.round(number)),
    }
  })
}

/** The first parts that stand elsewhere, or are not there: what follows a taller one is lower for its sake alone. */
function apart(react, vue) {
  if (react.length !== vue.length) {
    const at = react.findIndex(({ what }, index) => vue[index]?.what !== what)
    return `${String(react.length)} parts in React’s and ${String(vue.length)} in Vue’s, apart from ${react[at]?.what ?? 'the end'} against ${vue[at]?.what ?? 'nothing'}`
  }
  const found = react.flatMap(({ what, at, painted }, index) => {
    const other = vue[index]
    if (other.what !== what || !other.at.every((number, side) => Math.abs(number - at[side]) <= 1))
      return [`${what} at ${at.join(' ')} in React’s, and ${other.what} at ${other.at.join(' ')} in Vue’s`]
    return other.painted === painted ? [] : [`${what} painted ${painted} in React’s, and ${other.painted} in Vue’s`]
  })
  return found.length === 0 ? null : `${String(found.length)} apart, first ${found[0]}`
}

/**
 * Waits until a form has all it is given: the faces, the editor for its rich text and the list its source sends each come a moment
 * after it is drawn, and each makes something in it higher. One that never comes is told by the parts that are missing.
 */
async function atRest(page) {
  await page.locator('.sheet:not([data-state]) [data-formancy-part="check-answers"]').waitFor({ timeout: 30_000 })
  await page
    .waitForFunction(() => document.querySelector('.sheet [data-formancy-field-path="deliveryPoint"] [role="option"]') !== null, undefined, { timeout: 10_000 })
    .catch(() => undefined)
  await page.evaluate(async () => {
    await document.fonts.ready
    const sheet = document.querySelector('.sheet')
    for (let height = -1, same = 0; same < 5;) {
      same = sheet.offsetHeight === height ? same + 1 : 0
      height = sheet.offsetHeight
      await new Promise((resolve) => setTimeout(resolve, 80))
    }
  })
}

const choiceOn = (page) => page.getByRole('group', { name: 'Drawn with' })
const priceOn = (page) => page.getByRole('form').getByLabel('Unit price', { exact: true })
/** Where the question somebody is at stands in the window. */
const standsAt = (page) => priceOn(page).evaluate((box) => Math.round(box.getBoundingClientRect().top))
/** What has the keyboard: the renderer's name for its button. */
const keyboardOn = (page) => page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 40) ?? 'nothing')
/** How far down the form somebody is, in the pane on a desk and in the page on a phone. */
const scrolled = (page) => page.evaluate(() => Math.round(document.querySelector('.pane.preview .body').scrollTop + window.scrollY))

/**
 * Somebody in the middle of the form changes the renderer and is still at the same question, with what they typed in it. The forms
 * are thousands of pixels high, and Vue's is fetched: with nothing in its place meanwhile, the pane is empty and scrolls to its top.
 *
 * And with the list of what is wrong over the form, which takes the keyboard as it is drawn: whoever compared the errors in two
 * renderers was sent to the top of the form with each press, and the keyboard with them.
 */
async function checkTheSwitch(browser, url, check) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1024 })
    try {
      // Fetched slowly, as on a line that is: at once, there is no moment without a form to lose one's place in.
      await page.route(/vue-preview/, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400))
        await route.continue()
      })
      await openDrawnWith(page, url, 'React')
      const desk = width >= 1024
      // Once the faces are there: the header over the panes is two pixels higher in them.
      await atRest(page)
      const stood = (await choiceOn(page).boundingBox()).y
      for (const wrong of [false, true]) {
        const how = `${String(width)}${wrong ? ', with errors' : ''}`
        if (wrong) {
          await page.getByRole('button', { name: /check your answers/i }).click()
          await page.locator('[data-formancy-part="error-summary"]').waitFor()
        }
        if (!wrong) await priceOn(page).fill('12')
        await priceOn(page).evaluate((box) => box.scrollIntoView({ block: 'center' }))
        await atRest(page)
        const before = await standsAt(page)
        // The browser scrolls whatever it can to bring a field into view, the frame of the pane as well, which took the heading with the
        // choice in it out of the picture by half. On a phone the page scrolls, and the heading sticks under the switch of the panes.
        const { y } = await choiceOn(page).boundingBox()
        check(
          `${how}: the choice is in sight in the middle of the form`,
          (desk ? y === stood : y >= 0 && y < height / 4) ? null : `it is at ${String(Math.round(y))}, and was at ${String(Math.round(stood))}`,
        )

        const moved = []
        const lost = []
        for (const renderer of ['Vue', 'Angular', 'React']) {
          const button = choiceOn(page).getByRole('button', { name: renderer })
          // On a phone by the keyboard: a finger scrolls nothing, and a reader who has the page enlarged has the phone's page and a keyboard.
          await (desk ? button.click() : button.press('Enter'))
          await atRest(page)
          const now = await standsAt(page)
          const held = await priceOn(page).inputValue()
          if (Math.abs(now - before) > 1) moved.push(`${renderer} has it at ${String(now)}, where it was at ${String(before)}`)
          if (held !== '12.00') moved.push(`${renderer} has “${held}” in it`)
          if ((await keyboardOn(page)) !== renderer) lost.push(`with ${renderer} it is on “${await keyboardOn(page)}”`)
        }
        check(`${how}: changing the renderer leaves somebody at their question, with their answer`, moved.length === 0 ? null : moved.join('; '))
        check(`${how}: and the keyboard on the button they pressed`, lost.length === 0 ? null : lost.join('; '))
      }
    } finally {
      await page.close()
    }
  }
}

/**
 * The form is opened again by the page as well: in another language, read-only, for somebody else, and with each change in the builder.
 * React draws it in one go. Vue's and Angular's was taken down first and drawn a moment later, and in between the pane was empty.
 */
async function checkOpenedAgain(browser, url, check) {
  for (const renderer of ['React', 'Angular', 'Vue']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    try {
      await openDrawnWith(page, url, renderer)
      await priceOn(page).evaluate((box) => box.scrollIntoView({ block: 'center' }))
      await atRest(page)
      const before = await scrolled(page)
      const gone = []
      for (const locale of ['de', 'en']) {
        await page.getByRole('banner').getByRole('combobox', { name: 'Language' }).selectOption(locale)
        await atRest(page)
        const now = await scrolled(page)
        // A German form is a line higher here and there.
        if (Math.abs(now - before) > 100) gone.push(`in ${locale} at ${String(now)}, and was at ${String(before)}`)
      }
      check(`${renderer}: another language leaves somebody where they are in the form`, gone.length === 0 ? null : gone.join('; '))
    } finally {
      await page.close()
    }
  }
}

/** A renderer that does not arrive says so where somebody is, and going back to one that does leaves them there. */
async function checkNoneArrives(browser, url, check) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await page.route(/vue-preview/, (route) => route.abort())
    await openDrawnWith(page, url, 'React')
    await priceOn(page).evaluate((box) => box.scrollIntoView({ block: 'center' }))
    await atRest(page)
    const before = await standsAt(page)
    await choiceOn(page).getByRole('button', { name: 'Vue' }).click()
    const again = page.getByRole('button', { name: 'Try again' })
    await again.waitFor()
    const { y } = await again.boundingBox()
    check('one that does not arrive says so in sight', y > 0 && y < 900 ? null : `Try again is at ${String(Math.round(y))}`)
    await again.press('Enter')
    await again.waitFor()
    const on = await keyboardOn(page)
    check('and leaves the keyboard on its name once it is tried again', on === 'Vue' ? null : `it is on “${on}”`)
    await choiceOn(page).getByRole('button', { name: 'React' }).click()
    await atRest(page)
    const now = await standsAt(page)
    check('and going back leaves somebody at their question', Math.abs(now - before) <= 1 ? null : `it is at ${String(now)}, and was at ${String(before)}`)
  } finally {
    await page.close()
  }
}

export async function checkVueBeside(browser, url, check) {
  console.log('\nGoing from one renderer to another in the middle of the form')
  await checkTheSwitch(browser, url, check)
  await checkOpenedAgain(browser, url, check)
  await checkNoneArrives(browser, url, check)
  for (const width of [1700, 390]) {
    console.log(`\nVue’s form where React’s stands — ${String(width)}×900`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const said = []
    page.on('pageerror', (error) => said.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') said.push(message.text())
    })
    try {
      await openDrawnWith(page, url, 'React')
      const measured = {}
      for (const renderer of ['React', 'Vue']) {
        if (renderer !== 'React') await page.getByRole('group', { name: 'Drawn with' }).getByRole('button', { name: renderer }).click()
        await atRest(page)
        const sheet = page.locator('.sheet')
        measured[renderer] = []
        for (const theme of themeNames()) {
          await sheet.evaluate((element, name) => element.setAttribute('data-formancy-theme', name), theme)
          // A theme has faces of its own, asked for as it is put on.
          await atRest(page)
          measured[renderer].push(await page.evaluate(parts))
        }
        await sheet.evaluate((element) => element.setAttribute('data-formancy-theme', 'blueprint'))
      }
      for (const [at, theme] of themeNames().entries()) {
        const [react, vue] = [measured.React[at], measured.Vue[at]]
        check(`${theme}: Vue’s form has the parts of React’s, each where React’s stands`, react.length > 100 ? apart(react, vue) : 'there is hardly a form')
      }
      check('and nothing is said on the console', said.length === 0 ? null : said.join(' | '))
    } finally {
      await page.close()
    }
  }
}
