/**
 * A box to tick that has help keeps its label beside it, in each of the four themes.
 *
 * The box and its label stand in two columns, the first as wide as what is in it. The help came into that
 * column too, being the next thing in the field, so the column was as wide as a sentence and the label stood at
 * the end of it, far from the box it is for. No form of the playground has such a box, so one is given its help
 * here, where both renderers write it.
 */

/** How far each sheet's label is from its box in a theme, and where its help stands. Runs in the page. */
function lay(theme) {
  return [...document.querySelectorAll('[data-formancy-theme]')]
    .filter((sheet) => sheet.querySelector('[data-formancy-part="field"] > input[type="checkbox"]') !== null)
    .map((sheet) => {
      sheet.setAttribute('data-formancy-theme', theme)
      const box = sheet.querySelector('[data-formancy-part="field"] > input[type="checkbox"]')
      const label = box.parentElement.querySelector('[data-formancy-part="label"]')
      const help = document.createElement('p')
      help.setAttribute('data-formancy-part', 'description')
      help.textContent = 'You can read them at any time on the page about this shop, and take this back.'
      label.after(help)
      const [at, words, said] = [box, label, help].map((element) => element.getBoundingClientRect())
      help.remove()
      return {
        gap: words.left - at.right,
        level: Math.abs((words.top + words.bottom) / 2 - (at.top + at.bottom) / 2),
        under: said.top - Math.max(at.bottom, words.bottom),
      }
    })
}

export async function checkTickBox(browser, url, check) {
  console.log('\na box to tick, with help — 1180×820')
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    // Both renderers' sheets: Angular's is drawn after React's.
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('[data-formancy-theme]')].filter(
          (sheet) => sheet.querySelector('[data-formancy-part="field"] > input[type="checkbox"]') !== null,
        ).length === 2,
      undefined,
      { timeout: 30_000 },
    )
    for (const theme of ['blueprint', 'dusk', 'pop', 'paper']) {
      for (const [at, { gap, level, under }] of (await page.evaluate(lay, theme)).entries()) {
        const whose = `${theme}, ${at === 0 ? 'React’s' : 'Angular’s'}`
        check(
          `${whose} label stands beside its box`,
          gap >= 0 && gap <= 20 && level <= 6 ? null : `${String(Math.round(gap))} px after it, ${String(Math.round(level))} px off its middle`,
        )
        check(`${whose} help stands under both`, under >= -1 ? null : `${String(Math.round(under))} px`)
      }
    }
  } finally {
    await page.close()
  }
}
