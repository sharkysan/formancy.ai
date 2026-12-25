import { themeNames } from './shipped-themes.mjs'

/**
 * Buttons on the paper that are not a control's: those a host draws under a field (0233), and "Change" beside an answer that is checked
 * before it is sent (0204).
 *
 * A host may style nothing on the paper, so what no theme says of its buttons is the browser's. Two of them under a field stood three
 * pixels apart, the width of a space, and touched where they wrapped; the one that does something for good looked like the one beside it
 * that does nothing; and "Change" was a grey button of the operating system in every theme. jsdom applies no CSS, so nothing else sees it.
 *
 * Measured on the playground's own sheet, with what a host would draw put into the addition under one of its fields.
 */
function drawn(theme) {
  const sheet = document.querySelector('.react-pane .sheet')
  sheet.setAttribute('data-formancy-theme', theme)
  const field = sheet.querySelector('[data-formancy-part="field"]')
  const host = document.createElement('div')
  host.innerHTML =
    '<div data-formancy-part="field-addition"><p>Sent to the workshop.</p><p>Is it done?</p>' +
    '<button type="button">Not yet</button> <button type="button" data-formancy-action="main">Mark as shipped</button></div>' +
    '<div data-formancy-part="field-addition"><span>Marked as placed.</span> <button type="button">Take it back</button></div>' +
    '<div data-formancy-part="field-addition"><div>Marked as placed.</div><button type="button">Take it back</button></div>' +
    '<dl data-formancy-part="review-answers"><div data-formancy-part="review-answer"><dt>Town</dt><dd>Bern</dd><dd><button type="button">Change</button></dd></div></dl>'
  // As wide as the form, whichever column the field stands in.
  host.style.cssText = 'grid-column: 1 / -1; inline-size: 24rem'
  field.after(host)
  const [quiet, main, after, below, change] = host.querySelectorAll('button')
  const sentence = Math.round(after.getBoundingClientRect().left - host.querySelector('span').getBoundingClientRect().right)
  const box = (element) => element.getBoundingClientRect()
  const underSentence = Math.round(box(below).top - box(below.previousElementSibling).bottom)
  const [first, second] = host.querySelectorAll('p')
  const beside = Math.round(box(main).left - box(quiet).right)
  const paragraphs = Math.round(box(second).top - box(first).bottom)
  host.firstElementChild.style.inlineSize = '8rem'
  const under = Math.round(box(main).top - box(quiet).bottom)
  const submit = sheet.querySelector('[data-formancy-part="submit"], [data-formancy-part="check-answers"]')
  const dress = (element) => {
    const { backgroundColor, backgroundImage, color, fontFamily, borderTopStyle } = getComputedStyle(element)
    return { background: `${backgroundColor} ${backgroundImage}`, color, fontFamily, border: borderTopStyle }
  }
  const all = {
    beside,
    under,
    sentence,
    underSentence,
    paragraphs,
    quiet: dress(quiet),
    main: dress(main),
    change: dress(change),
    submit: dress(submit),
    size: Math.round(box(change).height),
  }
  host.remove()
  return all
}

export async function checkHostButtons(browser, url, check) {
  console.log('\nbuttons a host draws under a field, and the one that goes back to an answer — 1440×900')
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    await page.locator('.react-pane [data-formancy-part="check-answers"]').waitFor({ timeout: 30_000 })
    // A theme that is put on fades into its colours, and is measured as it ends up. By a sheet of the script's own and not an element: the
    // gate holds the playground to a policy that hears of every style written into it (`policy-browser-test.mjs`).
    await page.evaluate(() => {
      const still = new CSSStyleSheet()
      still.replaceSync('* { transition: none !important }')
      document.adoptedStyleSheets.push(still)
    })
    for (const theme of themeNames()) {
      const { beside, under, sentence, underSentence, paragraphs, quiet, main, change, submit, size } = await page.evaluate(drawn, theme)
      // Eight pixels: what a finger that lands between two of them needs to hit neither, and what the themes leave between their own.
      check(
        `${theme}: two buttons under a field stand apart, beside each other and one under the other, and from a sentence before them`,
        Math.min(beside, under, sentence, underSentence) >= 8
          ? null
          : `${String(beside)} px beside, ${String(under)} px under, ${String(sentence)} px after a sentence, ${String(underSentence)} px under one`,
      )
      check(`${theme}: and two paragraphs keep to each other`, paragraphs > 0 && paragraphs <= 12 ? null : `${String(paragraphs)} px apart`)
      check(
        `${theme}: the main one has the fill and the ink of the button that sends, and the other has not`,
        main.background === submit.background && main.color === submit.color && quiet.background !== main.background
          ? null
          : JSON.stringify({ quiet, main, submit }),
      )
      check(
        `${theme}: “Change” is the theme’s, and big enough to press`,
        change.border !== 'outset' && change.fontFamily === quiet.fontFamily && size >= 24 ? null : JSON.stringify({ change, size }),
      )
    }
  } finally {
    await page.close()
  }
}
