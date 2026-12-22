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
 * resolves it: the playground's own ring is another colour, so a button the workbench left
 * alone shows the page's ring and not this one.
 */

/** The views that draw the builder's buttons, each opened from the one before where it can be. */
const VIEWS = [
  {
    view: 'a choice field selected',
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
    open: async (pane) => {
      await pane.getByRole('button', { name: 'Add a rule', exact: true }).click()
      await pane.getByRole('button', { name: 'Add a group', exact: true }).click()
    },
  },
  {
    view: 'the arrangement’s add dialog',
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

/** The buttons inside the builder's parts that are drawn as a button nothing styles. */
function bareButtons(page) {
  return page.locator('.builder-pane').evaluate((pane) => {
    const plain = document.createElement('button')
    document.body.append(plain)
    const ua = getComputedStyle(plain)
    const browser = { family: ua.fontFamily, size: ua.fontSize, padding: ua.padding }
    plain.remove()

    return [...pane.querySelectorAll('[data-formancy-part] button')]
      .filter((button) => button.getBoundingClientRect().width > 0)
      .flatMap((button) => {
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

      for (const { view, open, close } of VIEWS) {
        await open(pane, page)
        await page.waitForTimeout(200)
        const bare = await bareButtons(page)
        check(
          `${builder}, ${view}: no button of the builder is the browser’s own`,
          bare.length === 0 ? null : `${bare.slice(0, 4).join('; ')}${bare.length > 4 ? `; and ${String(bare.length - 4)} more` : ''}`,
        )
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
}
