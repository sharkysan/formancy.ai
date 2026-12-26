/**
 * The site's own pages, laid out: what a reader of the landing page, a keyboard user on any
 * page and a visitor who asked for less motion each get, measured in Chromium. jsdom performs
 * no layout and runs no animation, so none of the three is a fact it can represent.
 *
 * - **The plan holds the page still** (0316). Each press on it says another sentence, one line long or up to three, and what stands under it is
 *   where somebody presses next. At four widths, the part under the plan stands where it stood, whoever is sent through.
 * - **Focus is never drawn under the sticky bar** (WCAG 2.4.11). Tabbing backwards up a
 *   page scrolls each control into view at the very top of the viewport, which is where the
 *   bar is: measured on 2026-12-22, 25 stops tabbing up `/templates/` and 3 up the landing page
 *   were under it. `/products/data/`, long and full of links, is asked as well, and was not.
 *   Read where the scroll comes to rest, and asked of what the browser draws on top, at points
 *   across the control, so a control drawn above the bar, as the skip link is, is not under it.
 *   A page that runs out of stops before the bar fails: it stopped after 120 without a word.
 * - **With reduced motion asked for, nothing moves** on any page, nor in a frame on one. Each
 *   page's cut lived in its own stylesheet, and pages went on moving without one. Asked of `document.getAnimations()`, the browser's own list, so an animation in
 *   any stylesheet is found whatever its selector, and of each frame's document, which that
 *   list leaves out: the Angular page's starter.
 */

/** The start page's plan, across on a laptop and upright on a phone, with the sentence on one line, on two and on three. */
const PLAN = [320, 390, 768, 1280]

/** The most stops tabbing backwards up a page may take before it counts as not having reached the bar. */
const LONGEST = 400

/** Every page the site's own build makes, the two notices included. */
const PAGES = ['/', '/templates/', '/angular-form-builder/', '/products/data/', '/products/report/', '/products/health/', '/legal/', '/privacy/']

export async function checkSiteLayout(browser, origin, check) {
  console.log('\nthe site, laid out: the plan, focus under the bar, reduced motion')

  for (const width of PLAN) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      const trips = page.getByRole('group', { name: 'Send somebody through' }).getByRole('button')
      const stood = []
      for (let at = 0; at < (await trips.count()); at += 1) {
        await trips.nth(at).click()
        stood.push(await page.evaluate(() => Math.round((document.querySelector('#build')?.getBoundingClientRect().top ?? NaN) + window.scrollY)))
      }
      check(
        `at ${String(width)} pixels what stands under the plan stays where it is, whoever is sent through`,
        stood.length < 2 || stood.some(Number.isNaN)
          ? 'no plan with something under it, so nothing was measured'
          : new Set(stood).size === 1
            ? null
            : `it stood at ${stood.join(', ')}`,
      )
    } finally {
      await page.close()
    }
  }

  for (const path of ['/', '/templates/', '/products/data/']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    try {
      await page.goto(`${origin}${path}`, { waitUntil: 'load' })
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
      await page.locator('footer a').last().focus()
      const hidden = []
      let stops = 0
      let reached = false
      // Enough for the longest of the three with room to spare; a page that runs out of them
      // before its bar was not read to the top, and fails below rather than passing on a part.
      for (let step = 0; step < LONGEST && !reached; step += 1) {
        await page.keyboard.press('Shift+Tab')
        // The page scrolls smoothly, so the focused control is still on its way when the key
        // returns, and may not have started: read where it comes to rest, once the scroll has
        // held still for 150ms, as a reader would see it. Read sooner, a control still sliding
        // under the bar is counted, and one that will slide under it is not.
        await page.evaluate(
          () =>
            new Promise((rested) => {
              let last = window.scrollY
              let still = 0
              const look = () => {
                still = window.scrollY === last ? still + 1 : 0
                last = window.scrollY
                if (still >= 3) rested(undefined)
                else setTimeout(look, 50)
              }
              setTimeout(look, 50)
            }),
        )
        const look = () => {
          const control = document.activeElement
          if (!(control instanceof HTMLElement) || control === document.body) return { top: true }
          if (control.closest('.bar') !== null) return { top: true }
          const box = control.getBoundingClientRect()
          if (box.width === 0 || box.height === 0) return { name: null }
          // What the browser draws on top, across the control: the bar there means it is hidden.
          const xs = [0.1, 0.5, 0.9].map((at) => box.left + box.width * at)
          const ys = [0.1, 0.5, 0.9].map((at) => box.top + box.height * at)
          const bar = document.querySelector('.bar')
          const under = xs.some((x) => ys.some((y) => y >= 0 && bar !== null && bar.contains(document.elementFromPoint(x, y))))
          return {
            name: under ? `${control.tagName.toLowerCase()} “${(control.textContent || control.getAttribute('aria-label') || '').trim().slice(0, 24)}”` : null,
          }
        }
        let found = await page.evaluate(look)
        // On a busy machine the scroll may not have begun by then. One that is on its way comes out from under the bar; one that stays there does not.
        if (found.name !== null && found.name !== undefined) {
          await page.waitForTimeout(1_000)
          found = await page.evaluate(look)
        }
        if (found.top === true) {
          reached = true
          break
        }
        stops += 1
        if (found.name !== null && found.name !== undefined) hidden.push(found.name)
      }
      check(
        `tabbing backwards up ${path}, no focused control is under the sticky bar`,
        stops < 5
          ? `only ${String(stops)} stops reached, so this measured nothing`
          : !reached
            ? `${String(stops)} stops without reaching the bar, so the top of the page was not read`
            : hidden.length === 0
              ? null
              : `${String(hidden.length)} under it: ${[...new Set(hidden)].slice(0, 4).join(', ')}`,
      )
      console.log(`        ${String(stops)} stops to the bar`)
    } finally {
      await page.close()
    }
  }

  const still = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  try {
    for (const path of PAGES) {
      const page = await still.newPage()
      try {
        await page.goto(`${origin}${path}`, { waitUntil: 'load' })
        // Asked at every step down the page, not once at the top or the bottom: a scroll-driven
        // animation runs only while its section is in range, and has finished past it. And of
        // every frame on it, the Angular page's starter among them: a document of its own, with
        // stylesheets of its own, which the page's list of animations does not include. It is
        // served from this site, so its document can be read; one that cannot fails here.
        const moving = await page.evaluate(async () => {
          const running = new Set()
          const sweep = async (document, window, where) => {
            for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
              window.scrollTo({ top: y, behavior: 'instant' })
              await new Promise((done) => setTimeout(done, 60))
              for (const animation of document.getAnimations()) {
                if (animation.playState !== 'running') continue
                const target = animation.effect?.target
                const name =
                  'animationName' in animation ? animation.animationName : 'transitionProperty' in animation ? animation.transitionProperty : 'script'
                running.add(
                  `${String(name)} on ${where}${target instanceof window.Element ? `${target.tagName.toLowerCase()}.${String(target.className).split(' ')[0]}` : '?'}`,
                )
              }
            }
          }
          await sweep(document, window, '')
          for (const frame of document.querySelectorAll('iframe')) {
            frame.scrollIntoView({ behavior: 'instant', block: 'center' })
            for (let waited = 0; waited < 15_000 && frame.contentDocument?.readyState !== 'complete'; waited += 100) {
              await new Promise((done) => setTimeout(done, 100))
            }
            // The starter draws itself once its script has run, after the frame's load.
            await new Promise((done) => setTimeout(done, 1500))
            const inner = frame.contentDocument
            if (inner === null || frame.contentWindow === null || inner.readyState !== 'complete') running.add(`a frame that could not be read: ${frame.src}`)
            else await sweep(inner, frame.contentWindow, `${new URL(frame.src).pathname} `)
          }
          return [...running]
        })
        check(`with reduced motion asked for, nothing on ${path} moves`, moving.length === 0 ? null : `running: ${moving.slice(0, 5).join(', ')}`)
      } finally {
        await page.close()
      }
    }
  } finally {
    await still.close()
  }
}
