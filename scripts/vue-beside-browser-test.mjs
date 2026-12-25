import { themeNames } from './shipped-themes.mjs'

/**
 * A form drawn by Vue stands where React's stands, part by part, in every shipped theme.
 *
 * The themes are written against the parts a renderer names, and each renderer draws its own elements. A wrapper more, a space a
 * template leaves, a part under another name: all of it passes the shared cases, which find things by role and name, and is seen
 * at once by somebody who has both on one page. So every part and every control is measured in both, from the corner of its sheet.
 */
function parts() {
  return [...document.querySelectorAll('.renderers .sheet')].map((sheet) => {
    const corner = sheet.getBoundingClientRect()
    return [...sheet.querySelectorAll('[data-formancy-part], input, select, textarea, button')].map((element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      const what = `${element.closest('[data-formancy-field-path]')?.getAttribute('data-formancy-field-path') ?? 'the form'}: ${element.getAttribute('data-formancy-part') ?? element.localName}`
      // One that is not drawn, a closed list or an empty status, stands nowhere.
      return {
        what,
        at: (width === 0 && height === 0 ? [0, 0, 0, 0] : [left - corner.left, top - corner.top, width, height]).map((number) => Math.round(number)),
      }
    })
  })
}

/** The first parts that stand elsewhere, or are not there: what follows a taller one is lower for its sake alone. */
function apart([react, vue]) {
  if (react.length !== vue.length) {
    const at = react.findIndex(({ what }, index) => vue[index]?.what !== what)
    return `${String(react.length)} parts in React’s and ${String(vue.length)} in Vue’s, apart from ${react[at]?.what ?? 'the end'} against ${vue[at]?.what ?? 'nothing'}`
  }
  const found = react.flatMap(({ what, at }, index) =>
    vue[index].what === what && vue[index].at.every((number, side) => Math.abs(number - at[side]) <= 1)
      ? []
      : [`${what} at ${at.join(' ')} in React’s, and ${vue[index].what} at ${vue[index].at.join(' ')} in Vue’s`],
  )
  return found.length === 0 ? null : `${String(found.length)} apart, first ${found[0]}`
}

/**
 * How somebody gets to it, on a screen the two forms do not stand side by side on: one press over both, or an address. Where a page
 * puts them there is layout, and it is all of the question: the second form's name stood four thousand pixels down, and on no screen
 * before it.
 */
async function checkTheWay(browser, url, check) {
  for (const { width, height, by } of [
    { width: 1440, height: 900, by: 'press' },
    { width: 1440, height: 900, by: 'address' },
    { width: 390, height: 844, by: 'press' },
  ]) {
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await page.goto(by === 'address' ? `${url}?with=vue` : url, { waitUntil: 'load' })
      const over = page.locator('.form-switches').getByRole('button', { name: 'Vue' })
      if (by === 'press') {
        await page.locator('.second-pane formancy-form').waitFor({ timeout: 30_000 })
        const { y } = await over.boundingBox()
        check(`${String(width)}: the choice of Vue is on the first screen`, y < height ? null : `it is at ${String(Math.round(y))} of ${String(height)}`)
        await over.click()
        await page.locator('.second-pane formancy-form').waitFor({ state: 'detached' })
      }
      await page.locator('.second-pane [data-formancy-part="check-answers"]').waitFor({ timeout: 30_000 })
      const at = await page.evaluate(() => {
        const heading = document.querySelector('#renderer-second')
        const pane = heading.closest('.body')
        const from = pane.scrollHeight > pane.clientHeight ? pane.getBoundingClientRect().top : 0
        return { top: Math.round(heading.getBoundingClientRect().top - from), focused: document.activeElement === heading }
      })
      // A third of the screen: the form it is the heading of has to be there to see, and not its name at the bottom.
      check(
        `${String(width)}: ${by === 'press' ? 'a press' : 'its address'} brings somebody to Vue’s form, and the keyboard with them`,
        at.focused && at.top >= 0 && at.top < height / 3 ? null : `its heading is at ${String(at.top)}, ${at.focused ? 'and' : 'and not'} focused`,
      )
    } finally {
      await page.close()
    }
  }
}

export async function checkVueBeside(browser, url, check) {
  console.log('\nThe way to the form Vue draws')
  await checkTheWay(browser, url, check)
  for (const width of [1700, 390]) {
    console.log(`\nVue’s form beside React’s — ${String(width)}×900`)
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const said = []
    page.on('pageerror', (error) => said.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') said.push(message.text())
    })
    try {
      await page.goto(url, { waitUntil: 'load' })
      const angular = page.locator('.second-pane formancy-form')
      await angular.waitFor({ timeout: 30_000 })
      await page.locator('.second-pane').getByRole('button', { name: 'Vue' }).click()
      await angular.waitFor({ state: 'detached' })
      await page.locator('.second-pane [data-formancy-part="submit"], .second-pane [data-formancy-part="check-answers"]').waitFor({ timeout: 30_000 })
      // A list from a source is fetched as each form is drawn, and is there a moment later than the form. One that never comes is
      // told below, by the parts that are missing.
      await page
        .waitForFunction(
          () => {
            const [react, vue] = [...document.querySelectorAll('.renderers .sheet')].map((sheet) => sheet.querySelectorAll('[role="option"]').length)
            return react > 0 && react === vue
          },
          undefined,
          { timeout: 10_000 },
        )
        .catch(() => undefined)

      for (const theme of themeNames()) {
        await page.evaluate((name) => document.querySelectorAll('.renderers .sheet').forEach((sheet) => sheet.setAttribute('data-formancy-theme', name)), theme)
        const measured = await page.evaluate(parts)
        check(`${theme}: Vue’s form has the parts of React’s, each where React’s stands`, measured[0].length > 100 ? apart(measured) : 'there is hardly a form')
      }
      check('and nothing is said on the console', said.length === 0 ? null : said.join(' | '))
    } finally {
      await page.close()
    }
  }
}
