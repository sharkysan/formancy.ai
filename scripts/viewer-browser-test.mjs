import { RENDERERS, openDrawnWith } from './drawn-with.mjs'

/**
 * The playground's *Viewing as* switch, worked from the keyboard at 320 pixels.
 *
 * jsdom draws nothing and operates no select: user-event chooses an option the way a pointer does,
 * and the keys that move a closed select are the browser's. So the suite can say the switch is
 * named and next in the order after Read-only (`viewer-switch.test.tsx`), and only a browser can say
 * that a person with a keyboard changes who is viewing with it, and that at the narrowest width WCAG's
 * reflow criterion names it is all on the screen beside the tick box rather than past the pane's edge.
 *
 * So, at 320×720, over the form as each renderer draws it: the switch, its label and the hint
 * describing it lie inside the form pane and the window; the keyboard is put in the select and
 * ArrowDown pressed, which chooses the reviewer; the form then draws the starter's internal note,
 * required, and the keyboard is still in the select, which nothing put back; and ArrowUp takes the
 * note away again (0261, 0265). Found by role and accessible name (0034).
 */
export async function checkViewerSwitch(browser, url, check) {
  console.log('\nthe Viewing as switch, from the keyboard — 320×720')
  for (const renderer of RENDERERS) {
    const page = await browser.newPage({ viewport: { width: 320, height: 720 } })
    try {
      await openDrawnWith(page, url, renderer)
      const viewing = page.getByRole('combobox', { name: 'Viewing as', exact: true })

      const placed = await viewing.evaluate((select) => {
        const pane = select.closest('.pane')?.getBoundingClientRect()
        const label = select.closest('label')?.getBoundingClientRect()
        const described = select.getAttribute('aria-describedby')
        const hint = described === null ? undefined : document.getElementById(described)?.getBoundingClientRect()
        const box = select.getBoundingClientRect()
        const width = document.documentElement.clientWidth
        const outside = [
          ['the select', box],
          ['its label', label],
          ['the hint describing it', hint],
        ].flatMap(([name, rect]) =>
          rect === undefined || pane === undefined
            ? [`${name} is not there, or has no pane around it`]
            : rect.left < Math.max(pane.left, 0) - 0.5 || rect.right > Math.min(pane.right, width) + 0.5
              ? [`${name} runs ${rect.left.toFixed(1)}–${rect.right.toFixed(1)}px in a pane of ${pane.left.toFixed(1)}–${pane.right.toFixed(1)}px`]
              : [],
        )
        return { outside, text: select.selectedOptions[0]?.textContent ?? '' }
      })
      check(
        `${renderer}: the switch, its label and its hint lie inside the form pane and the window`,
        placed.outside.length === 0 ? null : placed.outside.join('; '),
      )
      check(`${renderer}: and it opens as nobody`, placed.text.startsWith('Nobody') ? null : `it opened as "${placed.text}"`)
      check(`${renderer}: and its select shows all of who that is`, await clipped(viewing))

      // Not `exact`: a theme marks a required label with generated content, which Chromium counts in the name.
      const note = page.getByRole('textbox', { name: 'Internal note' })
      await viewing.focus()
      await page.keyboard.press('ArrowDown')
      const chosen = await viewing.evaluate((select) => select.selectedOptions[0]?.textContent ?? '')
      check(`${renderer}: ArrowDown in the switch chooses the reviewer`, chosen === 'A reviewer' ? null : `it chose "${chosen}"`)
      check(`${renderer}: and shows all of who that is`, await clipped(viewing))

      const shown = await note
        .waitFor({ timeout: 15_000 })
        .then(() => null)
        .catch(() => 'it is not drawn')
      check(`${renderer}: and the form draws the internal note for a reviewer`, shown)
      const required = await note.evaluateAll((boxes) => boxes.map((box) => box.getAttribute('aria-required')))
      check(`${renderer}: required in it`, required.length === 1 && required[0] === 'true' ? null : `aria-required: ${JSON.stringify(required)}`)

      // The form was built again under it, and a focus that went with it would leave a keyboard
      // user at the top of the page (WCAG 2.4.3). Not put back first, so the check can see it stayed.
      const kept = await viewing.evaluate((select) =>
        document.activeElement === select ? null : `the focus is on ${document.activeElement?.tagName ?? 'nothing'}`,
      )
      check(`${renderer}: and the keyboard is still in the switch once the form is built again`, kept)

      await page.keyboard.press('ArrowUp')
      // Only once it was drawn: a note never drawn is trivially gone, and would pass this for the wrong reason.
      const gone =
        shown !== null
          ? 'there was no note to take away'
          : await note
              .waitFor({ state: 'detached', timeout: 15_000 })
              .then(() => null)
              .catch(() => 'the internal note is still drawn')
      check(`${renderer}: and ArrowUp, back to nobody, takes it away again`, gone)
    } finally {
      await page.close()
    }
  }
}

/**
 * Whether the select is narrower than the viewer it shows, measured as the browser draws the words:
 * a select clips its text without saying so, and the header's Language once showed "English" as "E"
 * that way. The text is laid out in the select's own font beside it, and compared with the room the
 * select leaves between its padding.
 */
function clipped(select) {
  return select.evaluate((element) => {
    const style = getComputedStyle(element)
    const words = document.createElement('span')
    words.style.font = style.font
    words.style.position = 'absolute'
    words.style.whiteSpace = 'pre'
    words.textContent = element.selectedOptions[0]?.textContent ?? ''
    document.body.append(words)
    const needed = words.getBoundingClientRect().width
    words.remove()
    const room = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    return room + 0.5 >= needed ? null : `"${words.textContent}" needs ${needed.toFixed(1)}px and the select leaves ${room.toFixed(1)}px`
  })
}
