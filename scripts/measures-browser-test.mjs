/**
 * Blueprint's measures are a host's to set, and every control of a line follows them.
 *
 * A control's height, the room above and below its text, and the size of the form's text stood in the
 * rules as numbers. So a page with forms that are filled in all day had to write rules of its own
 * against them, one for each kind of control, and the kind it forgot stood taller than its neighbours.
 *
 * So, on the playground's form in Blueprint, on both renderers' sheets: every text box, date, select,
 * typeahead and file picker has one height as it comes, and the height a host sets once it sets one,
 * with room for its line of text; the labels and options have the form's text size; and a field keeps
 * the step to the next. But for the box a signature is typed in, which is stretched to the button beside
 * it. jsdom lays nothing out, so the question is asked here.
 */

/** What a host sets, put on each sheet, and what the controls and the words measure by it. Runs in the page. */
function measure(measures) {
  const sheets = [...document.querySelectorAll('[data-formancy-theme]')].filter((sheet) => sheet.querySelector('[data-formancy-part="field"] select') !== null)
  const was = sheets.map((sheet) => sheet.getAttribute('data-formancy-theme'))
  // The playground takes its files by a button of its own, and a host's page by the browser's.
  const pickers = sheets.map((sheet) => {
    const picker = document.createElement('input')
    picker.type = 'file'
    picker.setAttribute('aria-label', 'A file picker')
    sheet.querySelector('[data-formancy-part="field"]').append(picker)
    return picker
  })
  const asked = '[data-formancy-part="field"] :is(input:not([type="checkbox"], [type="radio"], [type="range"]), select:not([multiple]))'
  const seen = (element) => element.offsetParent !== null
  const nameOf = (control) => control.labels?.[0]?.textContent?.trim() || control.getAttribute('aria-label') || control.type
  // What the page shows before it is Blueprint's: a control this theme hid would otherwise only not be measured.
  const before = sheets.map((sheet) => [...sheet.querySelectorAll(asked)].filter(seen))
  for (const sheet of sheets) {
    sheet.setAttribute('data-formancy-theme', 'blueprint')
    for (const [name, value] of Object.entries(measures)) sheet.style.setProperty(name, value)
  }
  const kindOf = (control) =>
    control.localName === 'select'
      ? 'select'
      : control.type === 'file'
        ? 'file picker'
        : ['date', 'time', 'datetime-local'].includes(control.type)
          ? 'date or time'
          : control.closest('[data-formancy-part="typeahead-anchor"]') !== null
            ? 'typeahead'
            : 'text box'
  const px = (value) => parseFloat(value)
  const measured = sheets.map((sheet, at) => ({
    gone: before[at].filter((control) => !seen(control)).map(nameOf),
    controls: [...sheet.querySelectorAll(asked)]
      .filter((control) => seen(control) && control.closest('[data-formancy-part="signature"]') === null)
      .map((control) => {
        const style = getComputedStyle(control)
        return {
          kind: kindOf(control),
          label: nameOf(control),
          height: Math.round(control.getBoundingClientRect().height * 100) / 100,
          text: px(style.fontSize),
          // A text box says it holds its text whatever is cut off, so the line is added up.
          line: px(style.lineHeight) + px(style.paddingTop) + px(style.paddingBottom) + px(style.borderTopWidth) + px(style.borderBottomWidth),
        }
      }),
    words: [
      ...sheet.querySelectorAll(
        ':is([data-formancy-part="label"], [data-formancy-part="matrix-row-label"], :is([data-formancy-part="radio-option"], [data-formancy-part="checkbox-option"], [data-formancy-part="matrix-option"]) label)',
      ),
    ]
      .filter(seen)
      .map((word) => ({ part: word.closest('[data-formancy-part]').getAttribute('data-formancy-part'), text: px(getComputedStyle(word).fontSize) })),
    steps: [...sheet.querySelectorAll('[data-formancy-part="field"]')].filter(seen).map((field) => px(getComputedStyle(field).marginBottom)),
  }))
  sheets.forEach((sheet, at) => {
    pickers[at].remove()
    sheet.setAttribute('data-formancy-theme', was[at])
    // One by one, as they were set: writing the attribute is what the page's policy refuses.
    for (const name of Object.keys(measures)) sheet.style.removeProperty(name)
  })
  return measured
}

const KINDS = ['text box', 'date or time', 'select', 'typeahead', 'file picker']
const AS_IT_COMES = { height: 42, within: 0.5, text: 15, step: 18 }
/** The example of the themes' README. */
const SET = { '--fm-step': '0.75rem', '--fm-control-size': '2rem', '--fm-control-pad': '0.1875rem', '--fm-text-size': '0.875rem' }
const AS_SET = { height: 32, within: 0.5, text: 14, step: 12 }
/** No room asked for beside the height, which the file picker's button has some of all the same. */
const BARE = { ...SET, '--fm-control-pad': '0px' }
/** The least a control can be with that text and that room, where two pixels too many in one kind show. A time is one more. */
const TIGHT = { ...SET, '--fm-control-size': '0px' }
const AS_TIGHT = { height: 27.6, within: 1.5, text: 14, step: 12 }

export async function checkMeasures(browser, url, check) {
  console.log('\nBlueprint’s measures, as they come and as a host sets them — 1180×820')
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    // Both renderers' sheets: Angular's is drawn after React's.
    const both = () =>
      [...document.querySelectorAll('[data-formancy-theme]')].filter((sheet) => sheet.querySelector('[data-formancy-part="field"] select') !== null).length ===
      2
    await page.waitForFunction(both, undefined, { timeout: 30_000 })
    for (const [how, measures, expected] of [
      ['as it comes', {}, AS_IT_COMES],
      ['as a host sets it', SET, AS_SET],
      ['with no room beside it', BARE, AS_SET],
      ['with no height set', TIGHT, AS_TIGHT],
    ]) {
      const sheets = await page.evaluate(measure, measures)
      for (const [at, { gone, controls, words, steps }] of sheets.entries()) {
        const whose = at === 0 ? 'React’s' : 'Angular’s'
        check(`${whose} controls are all still there, ${how}`, gone.length === 0 ? null : gone.join('; '))
        for (const kind of KINDS) {
          const those = controls.filter((control) => control.kind === kind)
          const off = those.filter(
            ({ height, text, line }) => Math.abs(height - expected.height) > expected.within || text !== expected.text || line > height + 0.5,
          )
          check(
            `${whose} every ${kind} is ${String(expected.height)} px high, ${how}`,
            those.length === 0
              ? 'there is none on its sheet'
              : off.length === 0
                ? null
                : off
                    .map(({ label, height, text, line }) => `“${label}” is ${String(height)} px with text of ${String(text)}, and needs ${String(line)}`)
                    .join('; '),
          )
        }
        const others = [...new Set(words.filter(({ text }) => text !== expected.text).map(({ part, text }) => `${part} ${String(text)}`))]
        check(
          `${whose} labels and options are ${String(expected.text)} px, ${how}`,
          ['label', 'matrix-row-label', 'radio-option', 'checkbox-option'].some((part) => !words.some((word) => word.part === part))
            ? `not every kind is on its sheet: ${[...new Set(words.map(({ part }) => part))].join(', ')}`
            : others.length === 0
              ? null
              : others.join('; '),
        )
        check(
          `${whose} fields stand ${String(expected.step)} px apart, ${how}`,
          steps.every((step) => step === expected.step || step === 0) && steps.includes(expected.step) ? null : [...new Set(steps)].join(', '),
        )
      }
    }
  } finally {
    await page.close()
  }
}
