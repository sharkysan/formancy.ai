import { RENDERERS, openDrawnWith } from './drawn-with.mjs'

/**
 * Dropping between two nodes on the preview (0146), picking things up again after a drop
 * (0148), and picking up what carried no path (0150).
 *
 * The surface tests hand every element a rectangle, because jsdom draws nothing, and
 * then say where the pointer is. That takes two facts on trust: that the theme leaves
 * any space between two stacked nodes at all, and that a browser reports a pointer
 * there as over their container. Either one false, and the gap is a target nobody can
 * reach. Here Chromium lays out the playground, the pointer is put into the gap, and a
 * real drag is made into it — in both renderers' markup, since the playground's one
 * surface holds whichever renderer's form is chosen.
 */

const NODE = '[data-formancy-layout-path],[data-formancy-field-path]'

/** How many nodes in a preview can be picked up. */
async function pickable(pane) {
  return pane.locator('[data-arrangeable="true"]').count()
}

/** The order the preview draws the given fields in, read from the page. */
async function fieldOrder(pane) {
  return pane.locator('[data-formancy-field-path]').evaluateAll((elements) => elements.map((element) => element.dataset.formancyFieldPath))
}

/**
 * The middle of the space between two nodes, one above the other, and what a browser
 * says is under it there: the layout path of the nearest element that names a node,
 * or `null` for none.
 */
async function gapBetween(page, above, below) {
  const top = await above.boundingBox()
  const bottom = await below.boundingBox()
  const gap = bottom.y - (top.y + top.height)
  const point = { x: bottom.x + bottom.width / 2, y: top.y + top.height + gap / 2 }
  const under = await page.evaluate(
    ({ x, y, selector }) => {
      const hit = document.elementFromPoint(x, y)?.closest(selector)
      return hit === null || hit === undefined
        ? null
        : (hit.getAttribute('data-formancy-layout-path') ?? `field ${hit.getAttribute('data-formancy-field-path')}`)
    },
    { ...point, selector: NODE },
  )
  return { gap, point, under }
}

/**
 * A drag as a person makes it: pressed on the node's label, moved in steps, released.
 * Pressed on the label rather than the control, because pressing in a text box
 * selects text instead of picking anything up.
 */
async function dragInto(page, handle, point) {
  const from = await handle.boundingBox()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(point.x, point.y, { steps: 10 })
  await page.mouse.up()
}

/**
 * How much of the mark beside a node is to be seen, as a share of it, while something is held over the node.
 *
 * Read from the picture, since the mark takes no pointer and the page would say where it is and not whether anything lies on it: it was drawn inside
 * the node, and the node's own box covered it.
 */
async function markSeen(page, node) {
  const { bar, colour } = await node.evaluate((element) => {
    const style = getComputedStyle(element, '::after')
    const box = element.getBoundingClientRect()
    const [top, left, width, height] = ['top', 'left', 'width', 'height'].map((side) => Number.parseFloat(style.getPropertyValue(side)))
    return { bar: { x: box.left + element.clientLeft + left, y: box.top + element.clientTop + top, width, height }, colour: style.backgroundColor }
  })
  if (![bar.x, bar.y, bar.width, bar.height].every(Number.isFinite)) return 0
  const picture = (await page.screenshot({ clip: bar })).toString('base64')
  return page.evaluate(
    async ({ picture, colour }) => {
      // As a picture, which the page's policy admits from such an address, and not fetched, which it refuses.
      const bitmap = new Image()
      bitmap.src = `data:image/png;base64,${picture}`
      await bitmap.decode()
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')
      context.drawImage(bitmap, 0, 0)
      const wanted = (colour.match(/[\d.]+/g) ?? []).map(Number)
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
      let same = 0
      for (let at = 0; at < data.length; at += 4) if ([0, 1, 2].every((channel) => Math.abs(data[at + channel] - wanted[channel]) < 12)) same += 1
      return same / (data.length / 4)
    },
    { picture, colour },
  )
}

/** Polls until `ready` holds or five seconds pass, and returns the last reading. */
async function settled(read, ready) {
  const started = Date.now()
  let value = await read()
  while (!ready(value) && Date.now() - started < 5000) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    value = await read()
  }
  return value
}

/**
 * The playground, fresh, with the Arrangement tab open and the form the given renderer
 * draws ready to be dragged in. Fresh for each drag, so each is the first on its page and a
 * check reads what one drop did rather than what a sequence of them left behind.
 */
async function arranging(browser, url, renderer) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  await openDrawnWith(page, url, renderer)
  await page.getByRole('button', { name: 'Arrangement', exact: true }).click()
  const pane = page.getByRole('form', { name: renderer, exact: true })
  await pane.locator('[data-arrangeable="true"]').first().waitFor({ timeout: 10_000 })

  /** The section holding a field. */
  const section = (holding) =>
    pane.locator('[data-formancy-part="layout-section"]', {
      has: page.locator(`[data-formancy-field-path="${holding}"]`),
    })
  const centred = (locator) => locator.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  return { page, pane, section, centred }
}

export async function checkArrangeGaps(browser, url, check) {
  for (const renderer of RENDERERS) {
    console.log(`\ndropping between two nodes on the ${renderer} preview — 1600×1000`)

    // ── Inside a section: Country into the space between Email and Phone ────────────
    const inSection = await arranging(browser, url, renderer)
    try {
      const { page, pane, section, centred } = inSection
      const about = section('email')
      const email = about.locator('[data-formancy-field-path="email"]').first()
      const phone = about.locator('[data-formancy-field-path="phone"]').first()
      const country = pane.locator('[data-formancy-field-path="country"]').first()
      await centred(phone)
      const gap = await gapBetween(page, email, phone)
      const before = await pickable(pane)
      // The section's own path, read from the page rather than written here: it was the literal
      // `'1'`, the section's place in the starter's layout, and a field placed above the section
      // moved it to `'2'` with the gap still the section's.
      const own = await about.first().getAttribute('data-formancy-layout-path')

      check(
        `${renderer}: two stacked nodes in a section have space between them, and it is the section's`,
        gap.gap > 0 && own !== null && gap.under === own
          ? null
          : `${String(gap.gap)}px between them, and under the middle of it: ${String(gap.under)}, where the section is ${String(own)}`,
      )

      await dragInto(page, country.locator('label').first(), gap.point)
      const drawn = await settled(
        () => fieldOrder(about),
        (order) => order.includes('country'),
      )
      check(
        `${renderer}: a field dropped there lands between them, not above or below the section`,
        drawn.join() === 'firstName,lastName,email,country,phone' ? null : `the section draws ${drawn.join(', ')}`,
      )

      // A drop redraws the preview — React's in the surface's own render, Angular's after
      // it, on Angular's schedule — and what is redrawn must still be there to pick up.
      // The Angular preview went from 33 such nodes to none after one drop (0148).
      const after = await settled(
        () => pickable(pane),
        (count) => count === before,
      )
      check(
        `${renderer}: after a drop, as much of the preview can be picked up as before`,
        before > 0 && after === before ? null : `${String(before)} nodes before the drop, ${String(after)} after`,
      )
    } finally {
      await inSection.page.close()
    }

    // ── Taking hold of a question anywhere, and seeing where it will land (0319) ─────────
    const held = await arranging(browser, url, renderer)
    try {
      const { page, pane, section, centred } = held
      const country = pane.locator('[data-formancy-field-path="country"]').first()
      const email = pane.locator('[data-formancy-field-path="email"]').first()
      await centred(email)
      // From the middle of its box, where no drag began: the pointer has to be over the question and not over what is in it.
      const box = await country.getByRole('combobox').boundingBox()
      const target = await email.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      // The first movement picks it up, and what it is over by then is said at the next.
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 })
      const seen = []
      for (const [edge, x, y] of [
        ['before', target.x + target.width / 2, target.y + 4],
        ['after', target.x + target.width / 2, target.y + target.height - 4],
        ['wrap-end', target.x + target.width - 8, target.y + target.height / 2],
      ]) {
        await page.mouse.move(x, y, { steps: 6 })
        const said = await settled(
          () => email.getAttribute('data-drop'),
          (value) => value === edge,
        )
        seen.push({ edge, said, share: said === edge ? await markSeen(page, email) : 0 })
      }
      check(
        `${renderer}: a question is taken hold of by the middle of its box, and is marked as held`,
        (await country.getAttribute('data-dragging')) === 'true' ? null : 'nothing was picked up there',
      )
      for (const { edge, said, share } of seen) {
        check(
          `${renderer}: where it will land is to be seen, ${edge}`,
          said !== edge ? `the question says ${String(said)}` : share >= 0.9 ? null : `${String(Math.round(share * 100))}% of the mark`,
        )
      }
      await page.mouse.up()
      check(
        `${renderer}: let go of at the side of another, the two stand in a row`,
        (await settled(
          () =>
            section('email')
              .locator('[data-formancy-part="layout-row"]', { has: page.locator('[data-formancy-field-path="country"]') })
              .count(),
          (count) => count === 1,
        )) === 1
          ? null
          : 'they do not',
      )
    } finally {
      await held.page.close()
    }

    // ── Above a whole row ──────────────────────────────────────────────────────────────
    // A row is full of its questions, so the pointer is never on it, and "above First name" had no place on the form that meant above both (0319).
    const overRow = await arranging(browser, url, renderer)
    try {
      const { page, pane, section, centred } = overRow
      const email = pane.locator('[data-formancy-field-path="email"]').first()
      const names = section('email').locator('[data-formancy-part="layout-row"]').first()
      await centred(names)
      const from = await email.boundingBox()
      const row = await names.boundingBox()
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(row.x + row.width / 4, row.y + 40, { steps: 6 })
      await page.mouse.move(row.x + row.width / 4, row.y + 4, { steps: 6 })
      const said = await settled(
        () => names.getAttribute('data-drop'),
        (value) => value === 'before',
      )
      check(`${renderer}: at the upper edge of a row the whole row is marked`, said === 'before' ? null : `the row says ${String(said)}`)
      await page.mouse.up()
      const above = await settled(
        async () => (await email.boundingBox()).y < (await names.boundingBox()).y,
        (is) => is,
      )
      const inside = await section('email').locator('[data-formancy-field-path="email"]').count()
      check(
        `${renderer}: and what is let go of there stands above it, in its section`,
        above && inside === 1 ? null : `above: ${String(above)}, in the section: ${String(inside)}`,
      )
    } finally {
      await overRow.page.close()
    }

    // ── A tab of the form, which leads to the questions behind it ──────────────────────
    // The boxes of a question do not answer the pointer while the form is arranged, and with them no tab did: what is in a closed one was out of reach.
    const tabbed = await arranging(browser, url, renderer)
    try {
      const shut = tabbed.pane.locator('[role="tab"][aria-selected="false"]').first()
      await tabbed.centred(shut)
      await shut.click({ timeout: 5000 }).catch(() => undefined)
      const opened = await settled(
        () => tabbed.pane.locator('[role="tab"]').evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('aria-selected')).join()),
        (chosen) => chosen !== 'true,false',
      )
      check(`${renderer}: a tab of the form is opened by the pointer while it is arranged`, opened === 'false,true' ? null : `the tabs say ${opened}`)
    } finally {
      await tabbed.page.close()
    }

    // ── What carried no path: a static text and a repeater ─────────────────────────────
    // Both renderers drew the intro as a bare paragraph and a repeater's fieldset naming
    // nothing, so neither could be picked up on the preview (0150).
    const unnamed = await arranging(browser, url, renderer)
    try {
      const { pane } = unnamed
      for (const [what, path] of [
        ['the static intro', 'intro'],
        ['the items repeater', 'items'],
      ]) {
        const mark = await pane
          .locator(`[data-formancy-field-path="${path}"]`)
          .first()
          .getAttribute('data-arrangeable', { timeout: 5000 })
          .catch(() => 'nothing names it')
        check(`${renderer}: ${what} can be picked up`, mark === 'true' ? null : `it carries no mark (${String(mark)})`)
      }
    } finally {
      await unnamed.page.close()
    }

    // ── A field a rule shows: the canton, once Switzerland is chosen ───────────────────
    // A hidden field leaves the DOM, and the one a rule shows is mounted by its own slot,
    // not by a render of the surface — so it arrived with no mark (0148).
    const shown = await arranging(browser, url, renderer)
    try {
      const { pane } = shown
      const canton = pane.locator('[data-formancy-field-path="canton"]').first()
      await pane.getByRole('combobox', { name: 'Country' }).selectOption('CH')
      await canton.waitFor({ timeout: 5000 })
      const marked = await settled(
        () => canton.getAttribute('data-arrangeable'),
        (mark) => mark === 'true',
      )
      check(`${renderer}: a field a rule shows while arranging can be picked up`, marked === 'true' ? null : 'the canton appeared with no mark on it')
    } finally {
      await shown.page.close()
    }

    // ── At the top level: the order section into the space between the first two ───
    const atTop = await arranging(browser, url, renderer)
    try {
      const { page, pane, section, centred } = atTop
      const about = section('email')
      const where = section('country')
      // Picked up by its heading: pressed on a field inside it, the field is what moves.
      const order = section('delivery').locator('[data-formancy-part="layout-section-heading"]').first()
      await centred(where)
      const gap = await gapBetween(page, about, where)

      check(
        `${renderer}: between two top-level sections there is space, and no node is under it`,
        gap.gap > 0 && gap.under === null ? null : `${String(gap.gap)}px between them, and under the middle of it: ${String(gap.under)}`,
      )

      await dragInto(page, order, gap.point)
      const drawn = await settled(
        () => fieldOrder(pane),
        (fields) => fields.indexOf('delivery') < fields.indexOf('country'),
      )
      const at = (key) => drawn.indexOf(key)
      check(
        `${renderer}: a section dropped there lands between the two`,
        at('phone') < at('delivery') && at('delivery') < at('country') ? null : `the form draws ${drawn.slice(0, 12).join(', ')}…`,
      )
    } finally {
      await atTop.page.close()
    }
  }
}
