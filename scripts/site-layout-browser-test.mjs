/**
 * The site's own pages, laid out: what a reader of the landing page, a keyboard user on any
 * page and a visitor who asked for less motion each get, measured in Chromium. jsdom performs
 * no layout and runs no animation, so none of these is a fact it can represent.
 *
 * - **The plan holds the page still** (0316). Each press on it says another sentence, one line long or up to three, and what stands under it is
 *   where somebody presses next. At five widths, the part under the plan stands where it stood, whoever is sent through.
 * - **And so does the order it opens on** (0324). What is said beside its button had a line on a laptop and three on a phone.
 * - **The builder on the start page is one** (0320). It comes after the page, for a window that can drag, and a question dropped at another's side stands
 *   beside it. What is under it stands where it stood, before it came and after the drop. A phone is not sent it, and has the pictures, as has
 *   whoever runs no script.
 * - **Focus is never drawn under the sticky bar** (WCAG 2.4.11). Tabbing backwards up a
 *   page scrolls each control into view at the very top of the viewport, which is where the
 *   bar is: measured on 2026-12-22, 25 stops tabbing up `/templates/` and 3 up the landing page
 *   were under it. `/products/data/`, long and full of links, is asked as well, and was not.
 *   Read where the scroll comes to rest, and asked of what the browser draws on top, at points
 *   across the control, so a control drawn above the bar, as the skip link is, is not under it.
 *   A page that runs out of stops before the bar fails: it stopped after 120 without a word.
 * - **The menu of a narrow window** is shut until it is asked for, opens without a script, with every link on the screen, and is shut by Escape (0320).
 * - **With reduced motion asked for, nothing moves** on any page, nor in a frame on one. Each
 *   page's cut lived in its own stylesheet, and pages went on moving without one. Asked of `document.getAnimations()`, the browser's own list, so an animation in
 *   any stylesheet is found whatever its selector, and of each frame's document, which that
 *   list leaves out: the Angular page's starter.
 */

/** The start page's plan, across on a laptop and upright on a phone, with the sentence on one line, on two and on three. */
const PLAN = [320, 390, 768, 900, 1280]

/** The widths of a window that drags: the narrowest that does, where the list under the builder's takes the most lines, and two laptops. */
const DRAGS = [1024, 1152, 1280, 1440]

/** The most stops tabbing backwards up a page may take before it counts as not having reached the bar. */
const LONGEST = 400

/** Every page the site's own build makes, the two notices included. */
const PAGES = ['/', '/templates/', '/angular-form-builder/', '/products/data/', '/products/report/', '/products/health/', '/legal/', '/privacy/']

export async function checkSiteLayout(browser, origin, check) {
  console.log('\nthe site, laid out: the plan, focus under the bar, the menu, reduced motion')

  for (const width of PLAN) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      const trips = page.getByRole('group', { name: 'Example: a conference ticket' }).getByRole('button')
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

      // And under the order the page opens on, whatever is said beside its button (0324): one line, or two when something was not saved.
      const order = (customer) => page.getByRole('button', { name: new RegExp(`^${customer}`) }).click()
      const under = []
      const look = async () =>
        under.push(await page.evaluate(() => Math.round((document.querySelector('.one-note')?.getBoundingClientRect().top ?? NaN) + window.scrollY)))
      await look()
      await order('Muster AG')
      await look()
      await page.getByRole('spinbutton', { name: /^Amount/ }).fill('99')
      await order('Beispiel KG')
      await look()
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await look()
      check(
        `at ${String(width)} pixels what stands under the order stays where it is, whichever is chosen and saved`,
        under.some(Number.isNaN)
          ? 'no order with something under it, so nothing was measured'
          : new Set(under).size === 1
            ? null
            : `it stood at ${under.join(', ')}`,
      )
    } finally {
      await page.close()
    }
  }

  for (const width of DRAGS) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    try {
      // Held back, or the place of what is under it would be read after it came.
      let letThrough = () => undefined
      const held = new Promise((resolve) => {
        letThrough = resolve
      })
      await page.route(/live-builder-[^/]*\.js$/, async (route) => {
        await held
        await route.continue()
      })
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' })
      await page.evaluate(() => document.fonts.ready)
      const pictures = page.locator('#build img')
      await pictures.first().scrollIntoViewIfNeeded()
      await page.waitForFunction(() => [...document.querySelectorAll('#build img')].every((picture) => picture.complete))
      const under = () => page.evaluate(() => Math.round((document.querySelector('#frameworks')?.getBoundingClientRect().top ?? NaN) + window.scrollY))
      const stood = [await under()]
      const waited = await pictures.count()
      letThrough()
      const question = (key) => page.locator(`#build [data-formancy-field-path="${key}"]`)
      await question('email')
        .waitFor({ timeout: 10_000 })
        .catch(() => undefined)
      if ((await question('email').count()) !== 1) {
        check(`at ${String(width)} pixels Email is dragged beside Name on the start page`, 'the builder did not come')
        continue
      }
      stood.push(await under())
      await question('email').scrollIntoViewIfNeeded()
      const [from, to] = await Promise.all([question('email').boundingBox(), question('name').boundingBox()])
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 })
      // On the edge it was told of in two of the widths, and a little over it in the others, as a hand goes.
      await page.mouse.move(to.x + to.width + (width % 256 === 0 ? 14 : -12), to.y + to.height / 2, { steps: 6 })
      await page.mouse.up()
      await page
        .getByText(/^Name and Email share a row\./)
        .waitFor({ timeout: 5_000 })
        .catch(() => undefined)
      const [name, email] = await Promise.all([question('name').boundingBox(), question('email').boundingBox()])
      check(
        `at ${String(width)} pixels Email is dragged beside Name on the start page`,
        name.y === email.y && email.x >= name.x + name.width
          ? null
          : `Name is at ${String(name.x)}, ${String(name.y)} and Email at ${String(email.x)}, ${String(email.y)}`,
      )
      stood.push(await under())
      check(
        `and what stands under the builder stays where it is, before it comes, with it and after the drop`,
        waited !== 2
          ? `${String(waited)} pictures were there before it, so nothing was measured`
          : new Set(stood).size === 1
            ? null
            : `it stood at ${stood.join(', ')}`,
      )
    } finally {
      await page.close()
    }
  }

  {
    // On its way for long and then lost, to somebody who reads further down by then: the room kept for it went, and the text with it.
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    try {
      let lose = () => undefined
      const held = new Promise((resolve) => {
        lose = resolve
      })
      const lost = page.waitForEvent('requestfailed', { predicate: (request) => request.url().includes('live-builder'), timeout: 10_000 }).catch(() => null)
      await page.route(/live-builder-[^/]*\.js$/, async (route) => {
        await held
        await route.abort()
      })
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' })
      await page.evaluate(() => document.fonts.ready)
      const seen = () =>
        page.evaluate(() => ({
          under: Math.round((document.querySelector('#frameworks')?.getBoundingClientRect().top ?? NaN) + window.scrollY),
          pictures: document.querySelectorAll('#build img').length,
        }))
      const before = await seen()
      lose()
      const went = await lost
      await page.waitForTimeout(300)
      const after = await seen()
      check(
        'a builder that does not arrive leaves the pictures, and what is under them where it was',
        went === null
          ? 'nothing was lost on its way, so nothing was measured'
          : before.under === after.under && after.pictures === 2
            ? null
            : `it stood at ${String(before.under)} and ${String(after.under)}, with ${String(after.pictures)} pictures`,
      )
    } finally {
      await page.close()
    }
  }

  // What cannot drag is not sent the builder: a phone, and a page whose scripts do not run, where the room kept for it would be a hole.
  for (const [who, options] of [
    ['a phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
    ['a window that runs no script', { viewport: { width: 1280, height: 800 }, javaScriptEnabled: false }],
  ]) {
    const context = await browser.newContext(options)
    try {
      const page = await context.newPage()
      const sent = []
      page.on('request', (request) => sent.push(request.url()))
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
      const { pictures, hole } = await page.locator('#build').evaluate((section) => {
        const [room, drag] = ['.building', '.drag'].map((part) => section.querySelector(part)?.getBoundingClientRect().bottom ?? NaN)
        return { pictures: section.querySelectorAll('img').length, hole: Math.round(room - drag) }
      })
      const builder = sent.filter((url) => url.includes('live-builder'))
      check(
        `${who} has the two pictures of a drag in the builder's place, and nothing is fetched for it`,
        !sent.some((url) => url.endsWith('.css'))
          ? 'no stylesheet was seen on its way, so nothing was measured'
          : pictures === 2 && hole === 0 && builder.length === 0
            ? null
            : `${String(pictures)} pictures, ${String(hole)} pixels of nothing under them, ${String(builder.length)} files of the builder`,
      )
    } finally {
      await context.close()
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

  // The menu of a narrow window (0320). jsdom has no popover, so whether it is shut until it is asked for, and opens at all, is seen here and nowhere
  // else. Without scripts, since the page is sent as it stands and somebody may press before one has arrived.
  for (const width of [320, 390, 1280]) {
    const plain = await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: false })
    try {
      const page = await plain.newPage()
      await page.goto(`${origin}/templates/`, { waitUntil: 'load' })
      const menu = page.getByRole('navigation', { name: 'Menu' })
      const asks = page.getByRole('button', { name: 'Menu', exact: true })
      const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
      check(`at ${String(width)} pixels the menu is shut until it is asked for`, (await menu.count()) === 0 ? null : 'it stood open')
      if (width >= 1000) {
        const shown = await links.count()
        check(`and the bar has its links itself`, (await asks.count()) === 0 && shown === 5 ? null : `${String(shown)} links in the bar`)
        continue
      }
      await asks.click()
      const boxes = await Promise.all((await menu.getByRole('link').all()).map((link) => link.boundingBox()))
      const out = boxes.filter((box) => box === null || box.x < 0 || box.x + box.width > width || box.y < 0 || box.y + box.height > 800)
      check(
        `and opens with every link of it on the screen`,
        boxes.length > 6 && out.length === 0 ? null : `${String(boxes.length)} links, ${String(out.length)} of them off it`,
      )
      const small = boxes.filter((box) => box !== null && box.height < 44)
      check(`and each tall enough for a thumb`, small.length === 0 ? null : `${String(small.length)} under 44 pixels`)
      await page.keyboard.press('Escape')
      check(`and is shut by Escape`, (await menu.count()) === 0 ? null : 'it stayed')
    } finally {
      await plain.close()
    }
  }

  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await page.goto(`${origin}/`, { waitUntil: 'load' })
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
      await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Paid modules' }).click()
      const open = await page.getByRole('navigation', { name: 'Menu' }).count()
      check('a link in the menu to a part of the same page shuts it, and does not leave it over that part', open === 0 ? null : 'it stayed open')
    } finally {
      await page.close()
    }
  }

  // The footer's groups are headed by words as large as its links. A rule for every section's heading drew them three times that, one into the next.
  for (const path of PAGES) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    try {
      await page.goto(`${origin}${path}`, { waitUntil: 'load' })
      const heads = await page.evaluate(() =>
        [...document.querySelectorAll('footer h2')].map((head) => ({
          text: head.textContent,
          larger: parseFloat(getComputedStyle(head).fontSize) / parseFloat(getComputedStyle(head.parentElement.querySelector('a')).fontSize),
          out: head.scrollWidth - head.clientWidth,
        })),
      )
      const wrong = heads.filter(({ larger, out }) => larger > 1.3 || out > 0)
      check(
        `on ${path} the footer's groups are headed in the size of their links`,
        heads.length < 3
          ? `${String(heads.length)} groups`
          : wrong.length === 0
            ? null
            : wrong.map(({ text, larger }) => `${text}: ${larger.toFixed(1)} times`).join(', '),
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
