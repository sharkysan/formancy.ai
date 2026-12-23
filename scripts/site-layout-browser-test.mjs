/**
 * The site's own pages, laid out: what a reader of the landing page, a keyboard user on any
 * page and a visitor who asked for less motion each get, measured in Chromium. jsdom performs
 * no layout and runs no animation, so none of the three is a fact it can represent.
 *
 * - **The running submission covers no words** (0282). It is fixed to the landing page's
 *   corner, no band keeps a lane for it (0053), and it steps aside where what is under it
 *   reaches its column. So the page is read top to bottom and then bottom to top, in steps of
 *   half the panel's height, at four widths it is drawn at, and every line of words in
 *   `<main>` and the footer is compared with the panel's box on every step it is drawn on:
 *   shown, and not faded out. Both ways, because the panel stays once it has appeared: read
 *   down, it is not there yet over the hero; read back up, it was drawn over the hero's form
 *   at all four widths on 2026-12-22, before it stepped aside. And at 768 it is not drawn at
 *   all, where it covered 78 lines. The marquee is left out: its words pass under everything
 *   in a loop, by design. Words count where they can be seen: a line of code scrolled out of
 *   its window runs on under the panel, clipped by the window, and is not covered by it.
 *   On every step it is inert exactly where it is faded out, which jsdom's role queries cannot
 *   say, since they find an inert element all the same; and it is drawn on at least a tenth of
 *   the steps, since a panel that is never there covers nothing either. And focus in it keeps
 *   it: made inert, it drops the focus to the page's body.
 * - **The landing page's figures stand in rows that they fill**: one row on a laptop, three over
 *   two on a tablet, two to a row with the last across both on a phone. The phone's rule for the
 *   last outranked the wider ones, so from 2026-12-22 to 2026-12-23 the fifth figure stood on a
 *   row of its own at every width, beside an empty column.
 * - **Focus is never drawn under the sticky bar** (WCAG 2.4.11). Tabbing backwards up a
 *   page scrolls each control into view at the very top of the viewport, which is where the
 *   bar is: measured on 2026-12-22, 25 stops tabbing up `/templates/` and 3 up the landing page
 *   were under it. `/products/data/`, long and full of links, is asked as well, and was not.
 *   Read where the scroll comes to rest, and asked of what the browser draws on top, at points
 *   across the control, so a control drawn above the bar, as the skip link is, is not under it.
 *   A page that runs out of stops before the bar fails: it stopped after 120 without a word.
 * - **With reduced motion asked for, nothing moves** on any page, nor in a frame on one. Each
 *   page's cut lived in its own stylesheet, so the backdrop's three drifts kept going on the
 *   templates page and the Angular page, and the landing page's two-column band kept its
 *   arrival. Asked of `document.getAnimations()`, the browser's own list, so an animation in
 *   any stylesheet is found whatever its selector, and of each frame's document, which that
 *   list leaves out: the Angular page's starter.
 */

/** The landing page read at widths the panel is drawn at, from 62rem, and the viewport height each is usually seen at. */
const READING = [
  [1000, 720],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
]

/**
 * The fewest steps of a reading, per 100, the panel may be drawn on. A panel that covers nothing
 * because it is hardly ever there passes the check on words, and the conceit with it: it was
 * drawn on 19 to 48 of every 100 at the four widths, either way, measured on 2026-12-22. A tenth
 * is about half the least of those: room for the page to change, and not for a panel that has
 * all but stopped coming back.
 */
const FLOOR = 10

/** And at a width it is not drawn at: a tablet held upright, where it covered 78 lines of words. */
const UNDRAWN = [768, 1024]

/** Widths the landing page's figures are laid out at, and the rows each is meant to have. */
const FIGURES = [
  [390, 3],
  [768, 2],
  [1024, 1],
  [1280, 1],
  [1920, 1],
]

/** The most stops tabbing backwards up a page may take before it counts as not having reached the bar. */
const LONGEST = 400

/** Every page the site's own build makes, the two notices included. */
const PAGES = ['/', '/templates/', '/angular-form-builder/', '/products/data/', '/products/report/', '/products/health/', '/legal/', '/privacy/']

/**
 * One pass over the landing page, run in the page: scrolled in steps of half the panel's height,
 * so every line passes through its box on some step, and on each step every line of words in
 * `<main>` and the footer that can be seen is compared with the panel's box, if the panel is
 * drawn there. Read where the panel comes to rest: the observer that moves it reports a frame
 * after the scroll, React draws it a render later, and its fade is run to its end. Before the
 * panel is there, nothing can be under it, and the page is scrolled a quarter of a screen.
 */
async function pass(direction) {
  const frame = () => new Promise((done) => requestAnimationFrame(() => done(undefined)))
  // The part of the screen an element's words can be seen in: its ancestors that clip what
  // overflows them, intersected. A line of code scrolled out of its window's view runs on past
  // the window's edge, under the panel, and nobody can see it there.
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
  const covered = new Set()
  // Where the panel's `inert` said otherwise than its opacity: faded out and reachable, or drawn
  // and out of reach.
  const inert = new Set()
  let steps = 0
  let drawn = 0
  const end = document.documentElement.scrollHeight - innerHeight
  let y = direction === 'down' ? 0 : end
  for (;;) {
    window.scrollTo({ top: y, behavior: 'instant' })
    await frame()
    await frame()
    await new Promise((done) => setTimeout(done, 30))
    const panel = document.querySelector('.panel')
    for (const animation of panel?.getAnimations() ?? []) animation.finish()
    steps += 1
    const style = panel === null ? null : getComputedStyle(panel)
    const box = panel?.getBoundingClientRect()
    if (panel !== null && panel.inert !== (Number(style.opacity) === 0)) {
      inert.add(`${panel.inert ? 'inert' : 'not inert'} at opacity ${style.opacity}, at ${String(y)}`)
    }
    if (style !== null && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0 && box.width > 0) {
      drawn += 1
      for (const root of document.querySelectorAll('main, footer')) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
          const words = (node.textContent ?? '').trim()
          // The marquee's words pass under everything in a loop, by design, and are read once
          // from a list that does not move.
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
          if (hit) {
            const band = node.parentElement.closest('main > *, footer')
            covered.add(`${band?.id || String(band?.className ?? '?').split(' ')[0]}: “${words.slice(0, 28)}”`)
          }
        }
      }
    }
    const step = box !== undefined && box.height > 0 ? Math.max(16, Math.floor(box.height / 2)) : Math.floor(innerHeight / 4)
    if (direction === 'down' ? y >= end : y <= 0) break
    y = direction === 'down' ? Math.min(end, y + step) : Math.max(0, y - step)
  }
  return { covered: [...covered], steps, drawn, inert: [...inert] }
}

/**
 * Whether the panel keeps focus that is in it. Its code window scrolls once it holds more than
 * it shows, so Chromium lets it take focus from the keyboard, though not from a click, and an
 * element made inert drops its focus to the page's body: without the hold, on 2026-12-22, focus
 * went to the body at the first step the panel stepped aside at. So: read down to a step where
 * the panel is drawn with its window scrolling and on to the next where it steps aside; focus
 * the window at the first, scroll to the second, and ask where focus is and whether the panel
 * is still drawn; then let the focus go and ask that it steps aside there after all, which says
 * the second step was one it steps aside at rather than one it was drawn at anyway. Returns
 * what went wrong, or null.
 */
async function keepsFocus(page) {
  const rest = () =>
    page.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(undefined))))
      await new Promise((done) => setTimeout(done, 30))
      const panel = document.querySelector('.panel')
      for (const animation of panel?.getAnimations() ?? []) animation.finish()
      return panel === null
        ? null
        : {
            drawn: Number(getComputedStyle(panel).opacity) > 0,
            inert: panel.inert,
            holds: panel.contains(document.activeElement),
            focus: document.activeElement?.tagName.toLowerCase(),
          }
    })
  const to = async (y) => {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y)
    return rest()
  }
  let shown = null
  let aside = null
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  for (let y = 0; y <= end && aside === null; y += 100) {
    const state = await to(y)
    if (state === null) continue
    const scrolls = await page.evaluate(() => {
      const code = document.querySelector('.panel pre')
      return code !== null && code.scrollHeight > code.clientHeight
    })
    if (state.drawn && scrolls) shown = y
    else if (!state.drawn && shown !== null) aside = y
  }
  if (aside === null) return 'no step had the panel drawn with its window scrolling and a step after it where it steps aside, so this measured nothing'
  await to(shown)
  await page.locator('.panel pre').focus()
  const focused = await rest()
  if (!focused.holds) return `the panel's window at ${String(shown)} took no focus, which went to ${String(focused.focus)}, so this measured nothing`
  const held = await to(aside)
  if (!held.holds || !held.drawn || held.inert) {
    return `scrolled from ${String(shown)} to ${String(aside)}, focus went to ${String(held.focus)} and the panel was ${held.drawn ? 'drawn' : 'faded out'}${held.inert ? ' and inert' : ''}`
  }
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  const left = await rest()
  return left.drawn || !left.inert ? `with the focus gone, at ${String(aside)} the panel was still ${left.drawn ? 'drawn' : 'not inert'}` : null
}

export async function checkSiteLayout(browser, origin, check) {
  console.log('\nthe site, laid out: the running submission, focus under the bar, reduced motion')

  for (const [width, height] of READING) {
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      // Down the page and back up it: the panel stays once it has appeared, so going back up
      // brings it over the hero, which reading down never does.
      for (const direction of ['down', 'up']) {
        const read = await page.evaluate(pass, direction)
        const at = `at ${String(width)}×${String(height)}`
        const way = direction === 'down' ? 'top to bottom' : 'bottom to top'
        check(
          `${at} the running submission covers no words while the landing page is read ${way}`,
          read.drawn === 0
            ? `the panel was not drawn on any of ${String(read.steps)} steps, so this measured nothing`
            : read.covered.length === 0
              ? null
              : `${String(read.covered.length)} lines under it, among them ${read.covered.slice(0, 5).join('; ')}`,
        )
        check(
          `${at} it is drawn on at least ${String(FLOOR)} of every 100 steps read ${way}`,
          read.drawn * 100 >= read.steps * FLOOR ? null : `drawn on ${String(read.drawn)} of ${String(read.steps)}`,
        )
        // Faded out, it is inert, so it takes no pointer and no focus; drawn, it is not. Asked here
        // because jsdom's role queries find an inert element all the same.
        check(
          `${at} it is inert on every step it is faded out on read ${way}, and on no other`,
          read.inert.length === 0 ? null : `${String(read.inert.length)} steps: ${read.inert.slice(0, 3).join('; ')}`,
        )
        console.log(`        drawn on ${String(read.drawn)} of ${String(read.steps)} steps`)
      }
    } finally {
      await page.close()
    }
  }

  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      check(
        'at 1280×800 the running submission keeps the focus in it while a part it would cover passes under, and steps aside once the focus leaves',
        await keepsFocus(page),
      )
    } finally {
      await page.close()
    }
  }

  {
    const [width, height] = UNDRAWN
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      // Read to the end, so the panel has every answer and would be drawn if it were going to be.
      const state = await page.evaluate(async () => {
        for (const section of document.querySelectorAll('[data-section]')) {
          section.scrollIntoView({ behavior: 'instant', block: 'center' })
          await new Promise((done) => setTimeout(done, 60))
        }
        const panel = document.querySelector('.panel')
        if (panel === null) return 'absent'
        const style = getComputedStyle(panel)
        return style.display === 'none' ? 'not drawn' : `drawn, at opacity ${style.opacity}`
      })
      check(
        `at ${String(width)}×${String(height)} the running submission is not drawn`,
        state === 'not drawn' ? null : state === 'absent' ? 'the panel never appeared, so this measured nothing' : `it is ${state}`,
      )
    } finally {
      await page.close()
    }
  }

  for (const [width, meant] of FIGURES) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      // Each row's figures, and what it leaves empty at its end: the figures share the width, so a
      // row that ends before the list does has a column nothing stands in.
      const rows = await page.evaluate(() => {
        const list = document.querySelector('.readings')
        if (list === null) return []
        const end = list.getBoundingClientRect().right
        const byTop = new Map()
        for (const figure of list.children) {
          const box = figure.getBoundingClientRect()
          const top = Math.round(box.top)
          const row = byTop.get(top) ?? { figures: 0, empty: Infinity }
          byTop.set(top, { figures: row.figures + 1, empty: Math.min(row.empty, Math.round(end - box.right)) })
        }
        return [...byTop.values()]
      })
      const short = rows.filter(({ empty }) => Math.abs(empty) > 1)
      check(
        `at ${String(width)} pixels the landing page's figures fill ${String(meant)} row${meant === 1 ? '' : 's'}`,
        rows.length === 0
          ? 'no figures on the page, so nothing was measured'
          : rows.length !== meant || short.length > 0
            ? `rows of ${rows.map(({ figures }) => String(figures)).join(', ')}${short.length === 0 ? '' : `, with ${short.map(({ empty }) => String(empty)).join(', ')} pixels empty at the end`}`
            : null,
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
