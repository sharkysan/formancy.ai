/**
 * A builder's question stands whole in the pane that holds it.
 *
 * In the playground that pane is narrower than a window, and a question sized by the window was wider
 * than it and lost the end of its text. Right to left on a phone, moved back by half its width the wrong
 * way, it stood beside the screen. Neither is a rule that reads badly, and jsdom lays nothing out, so this
 * measures: in both builders, read either way, at a desktop's width and a phone's.
 *
 * What a long tree and a field with many choices do to the panes beside them is asked in the admin, where
 * the panes have the window's height (`scripts/admin-browser-test.mjs`). Here they grow with what is in them.
 */
export async function checkBuilderFits(browser, url, check) {
  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 375, height: 800 },
  ]) {
    console.log(`\na builder’s question stands whole in its pane — ${String(width)}×${String(height)}`)
    for (const builder of ['React', 'Angular']) {
      const page = await browser.newPage({ viewport: { width, height } })
      try {
        await page.goto(url, { waitUntil: 'load' })
        // One pane at a time on a phone, and the form's is the one it opens on.
        const editor = page.getByRole('button', { name: 'Editor', exact: true })
        if (await editor.isVisible()) await editor.click()
        await page.getByRole('button', { name: 'Build', exact: true }).click()
        await page.getByRole('combobox', { name: 'Demo' }).selectOption('starter')
        if (builder === 'Angular') {
          await page.getByRole('combobox', { name: 'Builder' }).selectOption('angular')
          await page.locator('formancy-playground-angular-builder [data-formancy-part]').first().waitFor({ timeout: 15_000 })
        }
        await page.evaluate(() => document.fonts.ready)
        const pane = page.locator('.builder-pane')
        await pane.getByRole('button', { name: 'Fields', exact: true }).click()
        await pane
          .getByRole('treeitem', { name: /^Delivery$/ })
          .first()
          .click()

        for (const direction of ['ltr', 'rtl']) {
          await page.evaluate((dir) => document.documentElement.setAttribute('dir', dir), direction)
          for (const [name, title] of [
            ['Add a field', /^Add a field$/],
            ['move the focused field', /^Move /],
          ]) {
            await pane.getByRole('button', { name, exact: true }).click()
            const dialog = pane.getByRole('dialog', { name: title })
            await dialog.waitFor({ timeout: 10_000 })
            const cut = await dialog.evaluate((element) => {
              // What can be seen of it: the window, less what anything round it cuts off.
              const seen = { left: 0, right: window.innerWidth }
              for (let around = element.parentElement; around !== null; around = around.parentElement) {
                if (getComputedStyle(around).overflowX === 'visible') continue
                const box = around.getBoundingClientRect()
                seen.left = Math.max(seen.left, box.left)
                seen.right = Math.min(seen.right, box.right)
              }
              const box = element.getBoundingClientRect()
              return box.left < seen.left - 1 || box.right > seen.right + 1
                ? `it stands from ${String(Math.round(box.left))} to ${String(Math.round(box.right))}, and ${String(Math.round(seen.left))} to ${String(Math.round(seen.right))} can be seen`
                : null
            })
            check(`${builder}, ${direction}: the question “${name}” stands whole in its pane`, cut)
            await page.keyboard.press('Escape')
            await dialog.waitFor({ state: 'detached', timeout: 10_000 })
          }
        }
      } catch (error) {
        check(`${builder}: could be looked at`, String(error?.message ?? error).split('\n')[0])
      } finally {
        await page.close()
      }
    }
  }
}
