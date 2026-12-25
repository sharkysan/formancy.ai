/**
 * Blueprint's compact density, where it applies and where it does not (0299).
 *
 * It is a media query round a container query, and each of the two is a promise. Where a finger is what the
 * device has, nothing gets smaller. On a narrow sheet a label stays above its box, since beside it neither has
 * room. And where the labels do stand beside their boxes, they stand in one column, whatever kind of question it
 * is, with all the field says of itself, an error first of all, under the box and not under the label. A kind of
 * control the rules forgot would show here as one that starts somewhere else.
 *
 * On both renderers' sheets of the playground's form, on both of its tabs. jsdom has no width to ask for.
 */

/** Puts every sheet in a density at a width, and says where each question's label and its parts stand. Runs in the page. */
function lay({ width, direction = 'ltr', density = 'compact' }) {
  const sheets = [...document.querySelectorAll('[data-formancy-theme]')].filter((sheet) => sheet.querySelector('[data-formancy-part="field"] select') !== null)
  return sheets.map((sheet) => {
    sheet.setAttribute('data-formancy-theme', 'blueprint')
    if (density === null) sheet.removeAttribute('data-formancy-density')
    else sheet.setAttribute('data-formancy-density', density)
    sheet.setAttribute('dir', direction)
    sheet.style.setProperty('width', `${String(width)}px`)
    sheet.style.setProperty('max-width', 'none')
    const from = sheet.getBoundingClientRect()
    // How far a box is from the side the sheet is read from, so that both directions ask one question.
    const edges = (element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect()
      return direction === 'rtl'
        ? { start: from.right - right, end: from.right - left, top, bottom }
        : { start: left - from.left, end: right - from.left, top, bottom }
    }
    // An element a renderer draws round a part takes no room, and what is in it is laid out for it.
    const drawn = (element) => (getComputedStyle(element).display === 'contents' ? [...element.children].flatMap(drawn) : [element])
    const questions = [...sheet.querySelectorAll('[data-formancy-part="field"]')]
      .filter((field) => field.offsetParent !== null && field.closest('[data-formancy-part="datagrid-cell"], [data-formancy-part="repeater"]') === null)
      .map((field) => {
        const label = field.querySelector(':scope > [data-formancy-part="label"]')
        const tick = field.querySelector(':scope > input[type="checkbox"]')
        const parts = [...field.children]
          .flatMap(drawn)
          .filter((part) => part !== label && part.offsetParent !== null && part.getAttribute('data-formancy-part') !== 'visually-hidden')
        const error = field.querySelector(':scope > [data-formancy-part="error"]')
        const box = field.querySelector(':scope > :is(input:not([type="checkbox"]), select)')
        // Where the middle of the first line of something is, which is what one reads along.
        const line = (element) => {
          const words = document.createRange()
          words.selectNodeContents(element)
          const first = [...words.getClientRects()].find(({ height }) => height > 0)
          return first === undefined ? null : (first.top + first.bottom) / 2
        }
        const middle = (element) => (element.getBoundingClientRect().top + element.getBoundingClientRect().bottom) / 2
        const choices = parts.filter((part) => ['radio-option', 'checkbox-option'].includes(part.getAttribute('data-formancy-part')))
        // What is under the box, as a number of pixels of nothing between the two.
        const under = box === null ? undefined : parts[parts.indexOf(box) + 1]
        return {
          name: label.textContent.trim(),
          label: edges(label),
          first: edges(tick ?? parts[0]),
          // A choice after the first stands where the one before it ends.
          parts: parts.filter((part) => !choices.includes(part) && part !== tick && part.getBoundingClientRect().height > 0).map(edges),
          error: error === null ? null : edges(error),
          gap:
            under === undefined || under.getBoundingClientRect().height === 0 ? null : under.getBoundingClientRect().top - box.getBoundingClientRect().bottom,
          choices: choices.map(edges),
          pictures: field.querySelector('[data-formancy-part="option-image"]') !== null,
          // How far off the label's first line is from what it stands before: the text in a box, or the help's.
          off:
            box !== null && parts[0] === box
              ? line(label) - middle(box)
              : parts[0]?.getAttribute('data-formancy-part') === 'description'
                ? line(label) - line(parts[0])
                : 0,
          bar: parseFloat(getComputedStyle(field).borderInlineStartWidth),
          box: box === null || box.closest('[data-formancy-part="field-control-row"]') !== null ? null : edges(box),
          frame: parseFloat(getComputedStyle(field).borderTopWidth),
          height: box === null ? null : box.getBoundingClientRect().height,
          tick: tick !== null,
        }
      })
    const button = sheet.querySelector(':is([data-formancy-part="check-answers"], [data-formancy-part="submit"])')
    return { questions, over: sheet.scrollWidth - sheet.clientWidth, button: button.getBoundingClientRect().height }
  })
}

/** Gives one text field and one group of each sheet a label of several lines, as a careful author does. Runs in the page. */
function askAtLength() {
  for (const kind of ['div', 'fieldset']) {
    for (const sheet of document.querySelectorAll('[data-formancy-density="compact"]')) {
      const field = [...sheet.querySelectorAll(`${kind}[data-formancy-part="field"]`)].find(
        (candidate) =>
          candidate.offsetParent !== null &&
          candidate.querySelector(kind === 'div' ? '[data-formancy-part="error"]' : '[data-formancy-part="checkbox-option"]') !== null,
      )
      field.querySelector('[data-formancy-part="label"]').textContent =
        'The name as it stands in the passport or the identity card, with every given name and in the same order'
    }
  }
}

/** What a host draws under a field, and a cell as wide as two columns, neither of which the form shows as it opens. Runs in the page. */
function addToIt() {
  for (const sheet of document.querySelectorAll('[data-formancy-density="compact"]')) {
    sheet.querySelector('[data-formancy-part="field-addition"]').append('Open until six')
    const cell = sheet.querySelector('[data-formancy-part="layout-cell"]')
    cell.removeAttribute('data-span')
    cell.style.setProperty('--fm-span', '2')
  }
}

/** A sheet where nothing round it says how wide it is, as in a dialog, which is as wide as what is in it. Runs in the page. */
function inDialog() {
  const sheet = document.querySelector('[data-formancy-density="compact"]')
  const dialog = document.createElement('dialog')
  const inner = document.createElement('div')
  inner.setAttribute('data-formancy-theme', 'blueprint')
  inner.setAttribute('data-formancy-density', 'compact')
  inner.append(sheet.querySelector('div[data-formancy-part="field"]').cloneNode(true))
  dialog.append(inner)
  document.body.append(dialog)
  dialog.showModal()
  const width = (element) => element.getBoundingClientRect().width
  const answer = { sheet: width(inner), box: width(inner.querySelector('input')) }
  dialog.remove()
  return answer
}

const near = (a, b) => Math.abs(a - b) <= 1.5
const all = (questions, wrong) => {
  const off = questions.filter(wrong).map(({ name }) => name)
  return off.length === 0 ? null : off.join('; ')
}
const boxesOf = (size) => (questions) => all(questions, ({ height }) => height !== null && !near(height, size))
const labelsAbove = (questions) => all(questions, ({ tick, label, first }) => !tick && label.bottom > first.top + 0.5)

export async function checkCompact(browser, url, check) {
  console.log('\nBlueprint’s compact density — for a pointer, on a narrow sheet, and for a finger')
  const open = async (options) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options })
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'load' })
    const both = () =>
      [...document.querySelectorAll('[data-formancy-theme]')].filter((sheet) => sheet.querySelector('[data-formancy-part="field"] select') !== null).length ===
      2
    await page.waitForFunction(both, undefined, { timeout: 30_000 })
    return { page, close: () => context.close() }
  }
  const whose = (at) => (at === 0 ? 'React’s' : 'Angular’s')
  /** Opens a tab on both sheets, and waits for both, since each renderer draws it in its own time. */
  const turnTo = async (page, name) => {
    for (const tab of await page.getByRole('tab', { name }).all()) await tab.click()
    await page.waitForFunction(
      (wanted) =>
        [...document.querySelectorAll('[role="tab"]')]
          .filter((tab) => tab.textContent.trim() === wanted)
          .every((tab) => tab.getAttribute('aria-selected') === 'true'),
      name,
    )
  }

  const mouse = await open({})
  try {
    // The theme editor shows what the theme has, and went on showing the other density's measures.
    const editor = mouse.page.getByRole('region', { name: 'Editor' })
    await editor.getByRole('button', { name: 'Theme', exact: true }).click()
    const size = editor.getByRole('textbox', { name: 'control size' })
    const before = await size.inputValue()
    const themes = (page) => page.getByRole('combobox', { name: 'Theme', exact: true })
    await themes(mouse.page).selectOption('blueprint-compact')
    await mouse.page.waitForTimeout(200)
    const sizes = `${before}, then ${await size.inputValue()}`
    check('the playground’s theme editor shows the measures of the density that is chosen', sizes === '2.625rem, then 2rem' ? null : sizes)
    await themes(mouse.page).selectOption('blueprint')

    // Every required question wrong, so that errors are among what is laid out.
    for (const button of await mouse.page.locator(':is([data-formancy-part="check-answers"], [data-formancy-part="submit"])').all()) await button.click()
    await mouse.page.waitForFunction(
      () =>
        [...document.querySelectorAll('[data-formancy-theme]')].filter((sheet) => sheet.querySelector('[data-formancy-part="error"]') !== null).length === 2,
    )

    // What nobody has asked for looks as it did, which is what most forms are.
    for (const [at, { questions }] of (await mouse.page.evaluate(lay, { width: 640, density: null })).entries()) {
      const on = `${whose(at)}, 640 px wide and not compact`
      check(`${on}: every box is 42 px high`, boxesOf(42)(questions))
      check(`${on}: every label stands above its box`, labelsAbove(questions))
      check(
        `${on}: a group has its frame, and its choices one under the other`,
        all(questions, ({ choices, frame }) => choices.length > 1 && (frame !== 1 || near(choices[0].top, choices[1].top))),
      )
      check(`${on}: two questions of a row stand side by side`, near(questions[0].first.top, questions[1].first.top) ? null : questions[1].name)
    }

    // On a narrow sheet two choices share a line only where their words are short.
    const beside = ({ questions, over, button }, on, share = true) => {
      const column = questions.find(({ height }) => height !== null)?.first.start ?? 0
      check(
        `${on}: every label stands before its box`,
        all(questions, ({ tick, label, first }) => !tick && !(label.end <= first.start && label.top < first.bottom)),
      )
      check(
        `${on}: all of every question starts in one column`,
        all(questions, ({ first, parts }) => [first, ...parts].some(({ start }) => !near(start, column))),
      )
      check(
        `${on}: every error stands under the box`,
        all(questions, ({ error, first }) => error !== null && error.top < first.bottom - 0.5),
      )
      check(
        `${on}: what stands under a box stands at it`,
        all(questions, ({ gap }) => gap !== null && (gap < 3 || gap > 8)),
      )
      check(
        `${on}: every box ends at one line`,
        all(questions, ({ box }) => box !== null && !near(box.end, questions.find((one) => one.box !== null).box.end)),
      )
      check(
        `${on}: every label is level with what it stands before`,
        all(questions, ({ off }) => Math.abs(off) > 2.5),
      )
      check(
        `${on}: every question that is wrong has its bar`,
        all(questions, ({ error, bar }) => error !== null && bar !== 2),
      )
      check(
        `${on}: a choice is 28 px high, and the button 32`,
        all(questions, ({ choices, pictures }) => !pictures && choices.some(({ top, bottom }) => !near(bottom - top, 28))) ??
          (near(button, 32) ? null : `${String(button)} px`),
      )
      check(`${on}: every box is 32 px high`, boxesOf(32)(questions))
      check(
        `${on}: a group has no frame, and its first choices share a line that starts at the label's`,
        all(
          questions,
          ({ choices, frame, label }) =>
            choices.length > 1 && (frame !== 0 || (share && !near(choices[0].top, choices[1].top)) || choices[0].top > label.top + 40),
        ),
      )
      check(`${on}: nothing runs past the sheet`, over > 0 ? `${String(over)} px` : null)
    }
    for (const direction of ['ltr', 'rtl']) {
      for (const [at, laid] of (await mouse.page.evaluate(lay, { width: 640, direction })).entries()) {
        const { questions } = laid
        const on = `${whose(at)}, ${direction}, 640 px wide`
        check(
          `${on}: there are questions of every kind`,
          questions.length > 15 &&
            questions.some(({ tick }) => tick) &&
            questions.some(({ error }) => error) &&
            questions.some(({ choices }) => choices.length > 1)
            ? null
            : `${String(questions.length)} questions`,
        )
        beside(laid, on)
      }
    }
    // The sheet of a window of 1280 pixels, whose labels give way so that a date and its time have room.
    for (const [at, laid] of (await mouse.page.evaluate(lay, { width: 443 })).entries()) {
      const on = `${whose(at)}, 443 px wide`
      beside(laid, on, false)
      check(
        `${on}: a box has twice the room of its label`,
        all(laid.questions, ({ box, label }) => box !== null && box.end - box.start < 2 * (label.end - label.start)),
      )
    }
    for (const [at, { questions, over }] of (await mouse.page.evaluate(lay, { width: 400 })).entries()) {
      const on = `${whose(at)}, 400 px wide`
      check(`${on}: every label stands above its box`, labelsAbove(questions))
      check(`${on}: every box is 32 px high`, boxesOf(32)(questions))
      check(`${on}: nothing runs past the sheet`, over > 0 ? `${String(over)} px` : null)
    }

    const { sheet, box } = await mouse.page.evaluate(inDialog)
    check(
      'in a dialog, which is as wide as its content, the sheet has a width of its own',
      sheet >= 400 && box >= 200 ? null : `${String(sheet)} px, its box ${String(box)}`,
    )

    // The other tab has the box of several lines, whose count Angular draws in an element of its own.
    // And the one box to tick is right by then, which is laid out by a rule of its own.
    for (const box of await mouse.page.getByRole('checkbox', { name: /^I accept the terms/ }).all()) await box.check()
    await turnTo(mouse.page, 'Anything else')
    for (const [at, laid] of (await mouse.page.evaluate(lay, { width: 640 })).entries()) {
      const notes = laid.questions.find(({ name }) => name === 'Notes')
      check(
        `${whose(at)}, on the other tab: the box of several lines is there, with its count`,
        notes !== undefined && notes.parts.length > 1 ? null : 'it is not',
      )
      beside(laid, `${whose(at)}, on the other tab`)
    }
    await turnTo(mouse.page, 'Extras')
    await mouse.page.evaluate(askAtLength)
    for (const [at, laid] of (await mouse.page.evaluate(lay, { width: 640 })).entries()) beside(laid, `${whose(at)}, with labels of several lines`)
    await mouse.page.evaluate(addToIt)
    for (const [at, laid] of (await mouse.page.evaluate(lay, { width: 640 })).entries()) {
      beside(laid, `${whose(at)}, with what a host adds and a cell of two columns`)
    }
  } finally {
    await mouse.close()
  }

  const finger = await open({ hasTouch: true, isMobile: true })
  try {
    check(
      'for a finger the playground offers no density, which would do nothing',
      (await finger.page.locator('option[value="blueprint-compact"]').count()) === 0 ? null : 'it does',
    )
    for (const [at, { questions }] of (await finger.page.evaluate(lay, { width: 640 })).entries()) {
      const on = `${whose(at)}, for a finger`
      check(`${on}: every box is 42 px high, as ever`, boxesOf(42)(questions))
      check(`${on}: every label stands above its box`, labelsAbove(questions))
    }
  } finally {
    await finger.close()
  }
}
