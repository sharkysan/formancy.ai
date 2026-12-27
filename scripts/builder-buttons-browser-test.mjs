/**
 * Every button the builder draws is dressed by the workbench, wherever a host mounts it.
 *
 * `workbench.css` dressed a builder button through `.wb-pane button`, the pane the admin draws
 * the builder in. A host that mounts the builder in a pane of its own got the browser's button
 * for every part no other rule reached: the playground's "Add a rule" was 77×21px, 13.33px
 * Arial on the platform's grey, and so were the property panel's "Add a choice", a choice's
 * Remove, "Add “Other, please specify”", every button of a rule being written and the tree's
 * dialogs. In both builders, which share the parts and the stylesheet. jsdom applies no
 * stylesheet, and `apps/docs/src/workbench.test.ts` asks only whether a rule names a part,
 * which these all were: the rule was there and did not reach them.
 *
 * So in each builder, on the starter at 1440×1000, through the views that draw those buttons —
 * a choice field selected, the tree's add dialog, a rule being written with a group in it and
 * the arrangement's add dialog — no button inside a part of the builder is drawn in the font or
 * with the padding of a button nothing styles, read from such a button made on the same page.
 * Not "Add an arrangement", which the same rule dresses: the playground names its arrangement,
 * so the pane never offers to add one there. And "Add a rule" changes its edge under the
 * pointer and draws the workbench's ring with the keyboard on it, in `--wb-signal` as the page
 * resolves it: the playground's own ring is another colour, and the page leaves the builder's
 * parts to the workbench, so a button the workbench left alone shows the browser's ring.
 *
 * The dress outside the admin weighs nothing, so that it is what a host that says nothing gets
 * and never what one that says something does. The last case holds that.
 */

/** The views that draw the builder's buttons, each opened from the one before where it can be. */
const VIEWS = [
  {
    view: 'a choice field selected',
    known: 'Add a choice',
    open: async (pane) => {
      await pane.getByRole('button', { name: 'Fields', exact: true }).click()
      await pane
        .getByRole('treeitem', { name: /^Country/ })
        .first()
        .click()
    },
  },
  {
    view: 'the tree’s add dialog',
    known: 'Cancel',
    open: async (pane, page) => {
      await pane
        .getByRole('treeitem', { name: /^Country/ })
        .first()
        .focus()
      await page.keyboard.press('a')
      await pane.getByRole('dialog', { name: 'Add a field' }).waitFor({ timeout: 10_000 })
    },
    close: (pane) => pane.getByRole('dialog', { name: 'Add a field' }).getByRole('button', { name: 'Cancel', exact: true }).click(),
  },
  {
    view: 'a rule being written, with a group in it',
    known: 'Add a comparison',
    open: async (pane) => {
      await pane.getByRole('button', { name: 'Add a rule', exact: true }).click()
      await pane.getByRole('button', { name: 'Add a group', exact: true }).click()
    },
  },
  {
    view: 'the arrangement’s add dialog',
    known: 'Cancel',
    open: async (pane, page) => {
      await pane.getByRole('button', { name: 'Arrangement', exact: true }).click()
      const row = pane.getByRole('treeitem', { name: /Row with First name/ }).first()
      await row.click()
      await row.focus()
      await page.keyboard.press('a')
      await pane.getByRole('dialog', { name: 'Add to the arrangement' }).waitFor({ timeout: 10_000 })
    },
  },
]

/**
 * The buttons inside the builder's parts that are drawn as a button nothing styles, and the names
 * of every one it read: a button not drawn has no box and is not read, so the view says which
 * button it is there for, and a view that drew none of it is not a view with nothing bare.
 */
function bareButtons(page) {
  return page.locator('.builder-pane').evaluate((pane) => {
    const plain = document.createElement('button')
    document.body.append(plain)
    const ua = getComputedStyle(plain)
    const browser = { family: ua.fontFamily, size: ua.fontSize, padding: ua.padding }
    plain.remove()

    const drawn = [...pane.querySelectorAll('[data-formancy-part] button')].filter((button) => button.getBoundingClientRect().width > 0)
    const bare = drawn.flatMap((button) => {
      const style = getComputedStyle(button)
      const kept = [
        style.fontFamily === browser.family ? `the browser’s ${browser.family}` : null,
        style.fontSize === browser.size ? `its ${browser.size}` : null,
        style.padding === browser.padding ? `its padding of ${browser.padding}` : null,
      ].filter((said) => said !== null)
      if (kept.length === 0) return []
      const part = button.closest('[data-formancy-part]')?.getAttribute('data-formancy-part')
      return [`“${(button.textContent ?? '').trim().slice(0, 32)}” in ${String(part)} keeps ${kept.join(', ')}`]
    })
    return { bare, read: drawn.map((button) => (button.textContent ?? '').trim()) }
  })
}

/** What `--wb-signal` resolves to inside the builder, as a computed colour. */
function signal(page) {
  return page.locator('.builder-pane').evaluate((pane) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--wb-signal)'
    pane.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
}

export async function checkBuilderButtonsDressed(browser, url, check) {
  console.log('\nevery button the builder draws, dressed outside the admin — 1440×1000')
  for (const builder of ['React', 'Angular']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    try {
      await page.goto(url, { waitUntil: 'load' })
      await page.getByRole('button', { name: 'Build', exact: true }).click()
      await page.getByRole('combobox', { name: 'Demo' }).selectOption('starter')
      await page.evaluate(() => document.fonts.ready)
      if (builder === 'Angular') {
        await page.getByRole('combobox', { name: 'Builder' }).selectOption('angular')
        await page.locator('formancy-playground-angular-builder [data-formancy-part]').first().waitFor({ timeout: 15_000 })
      }
      const pane = page.locator('.builder-pane')

      for (const { view, known, open, close } of VIEWS) {
        await open(pane, page)
        await page.waitForTimeout(200)
        const { bare, read } = await bareButtons(page)
        check(`${builder}, ${view}: “${known}” is among the buttons read`, read.includes(known) ? null : `read ${String(read.length)}: ${read.join(', ')}`)
        check(
          `${builder}, ${view}: no button of the builder is the browser’s own`,
          bare.length === 0 ? null : `${bare.slice(0, 4).join('; ')}${bare.length > 4 ? `; and ${String(bare.length - 4)} more` : ''}`,
        )
        if (view.includes('dialog')) {
          // Its name was for a screen reader alone, and the choices stood there with nothing said of what they were for.
          const { name, shown, room } = await pane.getByRole('dialog').evaluate((dialog) => ({
            name: dialog.getAttribute('aria-label') ?? '',
            shown: getComputedStyle(dialog, '::before').content,
            room: (dialog.firstElementChild?.getBoundingClientRect().top ?? 0) - dialog.getBoundingClientRect().top,
          }))
          check(
            `${builder}, ${view}: what it asks stands over the choices`,
            name !== '' && (shown.includes(name) || shown.includes('attr(aria-label)')) && room > 30
              ? null
              : `“${name}” is its name, ${shown} is shown, ${String(Math.round(room))} pixels over the first choice`,
          )
        }
        if (close !== undefined) await close(pane)

        if (view === 'a choice field selected') {
          /*
           * The pointer and the keyboard on "Add a rule", which is where the defect was reported.
           * Its edge at rest and under the pointer, read after the hover settles; then the ring,
           * with the keyboard put on the button by Tab from the control before it, which is what
           * makes `:focus-visible` match.
           */
          const add = pane.getByRole('button', { name: 'Add a rule', exact: true })
          const edge = () => add.evaluate((button) => getComputedStyle(button).borderTopColor)
          const rest = await edge()
          await add.hover()
          await page.waitForTimeout(200)
          const hovered = await edge()
          await page.mouse.move(0, 0)
          check(
            `${builder}: “Add a rule” changes its edge under the pointer`,
            hovered !== rest && hovered === (await signal(page)) ? null : `its edge is ${rest} at rest and ${hovered} under the pointer`,
          )

          await add.focus()
          await page.keyboard.press('Shift+Tab')
          await page.keyboard.press('Tab')
          const ring = await add.evaluate((button) => ({
            focused: button.matches(':focus-visible'),
            outline: `${getComputedStyle(button).outlineStyle} ${getComputedStyle(button).outlineColor}`,
          }))
          const wanted = `solid ${await signal(page)}`
          check(
            `${builder}: and draws the workbench’s ring with the keyboard on it`,
            ring.focused && ring.outline === wanted
              ? null
              : `with the keyboard on it${ring.focused ? '' : ' (not :focus-visible)'} its outline is ${ring.outline}, not ${wanted}`,
          )
        }
      }
    } finally {
      await page.close()
    }
  }

  /*
   * And the dress gives way to any rule of the host's, however little it weighs. A host that says
   * nothing about a builder's button gets the workbench's; one that says anything keeps it. Put
   * before every other rule on the page, at the head of its first stylesheet, and in the fewest
   * words a rule can have — the element alone, or one pseudo-class — so it loses every tie on order
   * and wins only where the dress weighs nothing. Through the stylesheet's object model rather than
   * a `<style>`, which is an inline style the playground's second policy reports (`policy-browser-
   * test.mjs`): the page itself writes none but Monaco's. It weighed more than these: the admin's own ring, `:focus-visible`, lost to it on the
   * logic panel's fields, and the Angular starter's Material buttons took its hover and ring.
   */
  const AUTHOR = ['button { padding: 7px 9px }', 'button:hover { border-top-color: rgb(1, 2, 3) }', ':focus-visible { outline: 3px dotted rgb(1, 2, 3) }']
  for (const builder of ['React', 'Angular']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    try {
      await page.goto(url, { waitUntil: 'load' })
      await page.getByRole('button', { name: 'Build', exact: true }).click()
      await page.getByRole('combobox', { name: 'Demo' }).selectOption('starter')
      if (builder === 'Angular') {
        await page.getByRole('combobox', { name: 'Builder' }).selectOption('angular')
        await page.locator('formancy-playground-angular-builder [data-formancy-part]').first().waitFor({ timeout: 15_000 })
      }
      const pane = page.locator('.builder-pane')
      await VIEWS[0].open(pane, page)
      await page.evaluate((rules) => {
        const first = document.styleSheets[0]
        for (const rule of [...rules].reverse()) first.insertRule(rule, 0)
      }, AUTHOR)
      const add = pane.getByRole('button', { name: 'Add a rule', exact: true })
      const yielded = []
      const padding = await add.evaluate((button) => getComputedStyle(button).padding)
      if (padding !== '7px 9px') yielded.push(`its padding is ${padding}`)
      await add.hover()
      await page.waitForTimeout(200)
      const edge = await add.evaluate((button) => getComputedStyle(button).borderTopColor)
      if (edge !== 'rgb(1, 2, 3)') yielded.push(`its edge under the pointer is ${edge}`)
      await page.mouse.move(0, 0)
      await add.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      const ring = await add.evaluate((button) => `${getComputedStyle(button).outlineStyle} ${getComputedStyle(button).outlineColor}`)
      if (ring !== 'dotted rgb(1, 2, 3)') yielded.push(`its ring is ${ring}`)
      check(`${builder}: a host’s rule of the least weight still decides how “Add a rule” is drawn`, yielded.length === 0 ? null : yielded.join('; '))
    } finally {
      await page.close()
    }
  }
}
