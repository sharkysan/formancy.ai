/**
 * The site's own pages, laid out: what a reader of the landing page, a keyboard user on any
 * page and a visitor who asked for less motion each get, measured in Chromium. jsdom performs
 * no layout and runs no animation, so none of the three is a fact it can represent.
 *
 * - **The running submission covers no words.** It is fixed to the landing page's corner from
 *   the first section a visitor reads, and each band kept out of its lane on its own, so four
 *   bands did not: measured on 2026-12-22, it sat over the words of `#engine`, `#features`,
 *   `#agents` and `#stack` at 1024 pixels, and over nearly everything from 736 to 991, where
 *   it was drawn and no lane was kept at all. So the page is read top to bottom, in steps
 *   shorter than the panel is tall, at five widths, and every line of words in `<main>` and
 *   the footer is compared with the panel's box on every step. The marquee is left out: its
 *   words pass under everything in a loop, by design, and are read once from a list that does
 *   not move. Words count where they can be seen: a line of code scrolled out of its window
 *   runs on under the panel, clipped by the window, and is not covered by it.
 * - **Focus is never drawn under the sticky bar** (WCAG 2.4.11). Tabbing backwards up a
 *   page scrolls each control into view at the very top of the viewport, which is where the
 *   bar is: measured on 2026-12-22, 25 stops tabbing up `/templates/` and 3 up the landing page
 *   were under it. `/products/data/`, long and full of links, is asked as well, and was not.
 *   Read where the scroll comes to rest, and asked of what the browser draws on top, at points
 *   across the control, so a control drawn above the bar, as the skip link is, is not under it.
 * - **With reduced motion asked for, nothing moves** on any page. Each page's cut lived in its
 *   own stylesheet, so the backdrop's three drifts kept going on the templates page and the
 *   Angular page, and the landing page's two-column band kept its arrival. Asked of
 *   `document.getAnimations()`, the browser's own list, so an animation in any stylesheet is
 *   found whatever its selector.
 */

/** The landing page read at the widths from where the panel is drawn, and the viewport height each is usually seen at. */
const READING = [
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
]

/** Every page the site's own build makes, the two notices included. */
const PAGES = ['/', '/templates/', '/angular-form-builder/', '/products/data/', '/products/report/', '/products/health/', '/legal/', '/privacy/']

export async function checkSiteLayout(browser, origin, check) {
  console.log('\nthe site, laid out: the running submission, focus under the bar, reduced motion')

  for (const [width, height] of READING) {
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      const total = await page.evaluate(() => document.documentElement.scrollHeight)
      const covered = new Set()
      let drawn = false
      // Shorter than the panel is tall, so every line passes through its box on some step.
      for (let top = 0; top < total; top += 120) {
        await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)
        // The journey hears a section arrive from an observer, and the panel follows a render later.
        await page.waitForTimeout(50)
        const found = await page.evaluate(() => {
          const panel = document.querySelector('.panel')
          if (panel === null || getComputedStyle(panel).display === 'none') return null
          const box = panel.getBoundingClientRect()
          // The part of the screen an element's words can be seen in: its ancestors that clip
          // what overflows them, intersected. A line of code scrolled out of its window's view
          // runs on past the window's edge, under the panel, and nobody can see it there.
          const seen = (element) => {
            const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
            for (let at = element; at !== null; at = at.parentElement) {
              const style = getComputedStyle(at)
              if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
              const edge = at.getBoundingClientRect()
              if (style.overflowX !== 'visible') {
                view.left = Math.max(view.left, edge.left)
                view.right = Math.min(view.right, edge.right)
              }
              if (style.overflowY !== 'visible') {
                view.top = Math.max(view.top, edge.top)
                view.bottom = Math.min(view.bottom, edge.bottom)
              }
            }
            return view
          }
          const under = []
          for (const root of document.querySelectorAll('main, footer')) {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
            for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
              const words = (node.textContent ?? '').trim()
              if (words === '' || node.parentElement === null || node.parentElement.closest('.marquee') !== null) continue
              const range = document.createRange()
              range.selectNodeContents(node)
              const view = seen(node.parentElement)
              const hit = [...range.getClientRects()]
                .map((line) => ({
                  left: Math.max(line.left, view.left),
                  right: Math.min(line.right, view.right),
                  top: Math.max(line.top, view.top),
                  bottom: Math.min(line.bottom, view.bottom),
                }))
                .some(
                  (line) =>
                    line.right - line.left > 1 &&
                    line.bottom - line.top > 1 &&
                    line.right > box.left &&
                    line.left < box.right &&
                    line.bottom > box.top &&
                    line.top < box.bottom,
                )
              if (hit)
                under.push(
                  `${node.parentElement?.closest('section, footer')?.id || node.parentElement?.closest('section, footer, div')?.className || '?'}: “${words.slice(0, 28)}”`,
                )
            }
          }
          return under
        })
        if (found === null) continue
        drawn = true
        for (const each of found) covered.add(each)
      }
      check(
        `at ${String(width)}×${String(height)} the running submission covers no words while the landing page is read`,
        !drawn ? 'the panel was never drawn, so this measured nothing' : covered.size === 0 ? null : `under it: ${[...covered].slice(0, 5).join('; ')}`,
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
      for (let step = 0; step < 120; step += 1) {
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
        const found = await page.evaluate(() => {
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
        })
        if (found.top === true) break
        stops += 1
        if (found.name !== null && found.name !== undefined) hidden.push(found.name)
      }
      check(
        `tabbing backwards up ${path}, no focused control is under the sticky bar`,
        stops < 5
          ? `only ${String(stops)} stops reached, so this measured nothing`
          : hidden.length === 0
            ? null
            : `${String(hidden.length)} under it: ${[...new Set(hidden)].slice(0, 4).join(', ')}`,
      )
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
        // animation runs only while its section is in range, and has finished past it.
        const moving = await page.evaluate(async () => {
          const running = new Set()
          for (let y = 0; y < document.documentElement.scrollHeight; y += 400) {
            window.scrollTo({ top: y, behavior: 'instant' })
            await new Promise((done) => setTimeout(done, 60))
            for (const animation of document.getAnimations()) {
              if (animation.playState !== 'running') continue
              const target = animation.effect?.target
              const name = 'animationName' in animation ? animation.animationName : 'transitionProperty' in animation ? animation.transitionProperty : 'script'
              running.add(`${String(name)} on ${target instanceof Element ? `${target.tagName.toLowerCase()}.${String(target.className).split(' ')[0]}` : '?'}`)
            }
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
