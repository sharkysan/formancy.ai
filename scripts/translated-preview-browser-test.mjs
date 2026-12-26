/**
 * The form as a translation reads, on the ground its theme is drawn for (0317).
 *
 * The languages view draws the form in the theme the host names, on a sheet of the builder's own. Dusk writes in pale letters, and on that
 * sheet, which is white, its labels stood at 3:1. No theme paints the ground it stands on, so only a browser sees that one is missing.
 *
 * In each theme the playground offers, and in both builders.
 */

/** The least contrast of a question's label or a section's heading with what is painted behind it. Runs in the page. */
function leastContrast() {
  const channels = (colour) => (colour.match(/[\d.]+/g) ?? []).map(Number)
  const luminance = ([red, green, blue]) => {
    const [r, g, b] = [red, green, blue].map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const behind = (element) => {
    for (let at = element; at !== null; at = at.parentElement) {
      const painted = channels(getComputedStyle(at).backgroundColor)
      if (painted.length === 3 || painted[3] > 0) return painted
    }
    return [255, 255, 255]
  }
  const words = [...document.querySelectorAll('[data-formancy-part="translations-preview"] :is([data-formancy-part="label"], legend, h3)')].filter(
    (element) => element.getClientRects().length > 0 && element.textContent.trim() !== '',
  )
  const measured = words.map((element) => {
    const [one, other] = [luminance(channels(getComputedStyle(element).color)), luminance(behind(element))].sort((a, b) => b - a)
    return { said: element.textContent.trim(), contrast: (one + 0.05) / (other + 0.05) }
  })
  return { read: measured.length, least: measured.sort((a, b) => a.contrast - b.contrast)[0] }
}

export async function checkTranslatedPreview(browser, url, check) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    await page.getByRole('button', { name: 'Build', exact: true }).click()
    await page.getByRole('combobox', { name: 'Demo' }).selectOption('starter')
    const theme = page.getByRole('combobox', { name: 'Theme' })
    const themes = await theme.locator('option').evaluateAll((options) => options.map(({ value }) => value))
    check('the playground offers its themes to the languages view', themes.length >= 4 ? null : `${themes.length} themes`)
    for (const builder of ['react', 'angular']) {
      await page.getByRole('combobox', { name: 'Builder' }).selectOption(builder)
      await page.locator('.builder-pane').getByRole('button', { name: 'Translations', exact: true }).click()
      const preview = page.locator('.builder-pane [data-formancy-part="translations-preview"]').first()
      for (const name of themes) {
        await theme.selectOption(name)
        await preview
          .and(page.locator(`[data-formancy-theme="${name.replace('-compact', '')}"]`))
          .locator('[data-formancy-part="label"]')
          .first()
          .waitFor()
        const { read, least } = await page.evaluate(leastContrast)
        check(
          `${builder}: a translation previewed in ${name} can be read on its ground`,
          read === 0 ? 'no label was read' : least.contrast >= 4.5 ? null : `"${least.said}" at ${least.contrast.toFixed(2)}:1`,
        )
      }
    }
  } finally {
    await page.close()
  }
}
