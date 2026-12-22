import { least } from './control-pictures.mjs'
import { COUNTED, FOCUS, PLAINLY, STATE, decisiveProblems, focusProblems, installReader, lineAlong, staleFaint } from './seen-in-pixels.mjs'

/**
 * Whether what a toggle's state says can be seen, read from what Chromium draws rather than from the
 * computed values `toggle-browser-test.mjs` compares. A computed value that differs is not a
 * difference anybody sees: Paper's disabled toggle that was on drew its dotted edge in the accent on
 * a fill of the accent, and its invalid one a vermilion edge on that fill, 1.308:1, and both differed
 * from rest as text. So each toggle is drawn, one at a time and alone in its field, in every theme
 * and state, off and on, left to right, and the pictures of one run are compared with a number or
 * with each other, never with a picture kept from before (0277): the same toggle at rest a moment
 * earlier is the reference.
 *
 * Three questions, each a contrast between pixels, as WCAG measures it:
 *
 * - The knob stands out from the fill it sits on, off and on, in every state: 3:1, WCAG 1.4.11's
 *   figure for a graphical object needed to understand a state. Not one pixel at its centre, which a
 *   dot of the right colour passes: at least KNOB_COVER of the pixels inside the circle the computed
 *   values give it, its antialiased rim left out, reach 3:1 against the fill read at the same place
 *   from the other end. A knob drawn whole reaches it with every one of them; four in five leaves room
 *   for a mark drawn on it, and none for one a third hidden in the fill's colour, which reached two
 *   in three. That the circle is the size of a knob at all is the computed comparison's question.
 * - With the keyboard on it the toggle is drawn otherwise than at rest, off and on, all the way
 *   round: on each side of the pill, the top, the bottom and either end, at least as many pixels
 *   change by 3:1 as a line a pixel wide along that side has, so the whole is at least a line a
 *   pixel wide round it. A pixel belongs to the end whose half-circle it lies across, and otherwise
 *   to the top or the bottom by the half of the pill it lies in. The contrast is WCAG 2.4.13's for a
 *   focus indicator, a criterion at AAA; the area is half the line two pixels wide it asks for, which
 *   Dusk's on switch misses by a little, its outline drawn over its glow. A bar under the pill or a
 *   crescent at one end leaves a side unchanged; an outline one pixel wide, in a theme's colours,
 *   falls short at the ends, where its curves are antialiased. Read over the toggle and the room
 *   around it where an outline or a ring is drawn, at one device pixel to a CSS pixel.
 * - Disabled and invalid are seen on an off toggle, and at least half as plainly on an on one,
 *   counted in pixels of the toggle's own box that change from rest by 2:1 or more: off, at least as
 *   many as the pill's straight edge is long, which a state drawn on one edge reaches, as Paper's
 *   invalid is; on, at least half as many as off. The 2:1 is measured, on 2026-12-21: the on toggles that hid their state
 *   changed no pixel by more than 1.42:1 in Paper or 1.58:1 in Dusk's invalid, and the faintest change
 *   a theme draws on purpose that this counts, Paper's invalid line from ink to vermilion, is 2.404:1.
 *   Half, because an on toggle draws a state on another fill and need not change exactly as many
 *   pixels; the on toggles that hid their state changed none.
 *
 * Where a theme draws a state fainter than 2:1 on purpose, an off toggle changes no pixel by it and
 * there is nothing to compare an on one with. Each such cell is named in `FAINT`, with the reason,
 * and read as asserting the opposite: it fails once it is drawn plainly, so the list cannot keep a
 * cell nobody needs, and a cell missing from it is held to the rule above. In a theme's colours,
 * what an on toggle keeps there is the computed comparison's question; under forced colours such a
 * state is drawn as at rest, and nothing reads it (D7b).
 *
 * Under forced colours the same, since the system's colours can make a knob or an edge vanish where
 * a theme's did not. Right to left is not drawn: it moves the knob and nothing else, which the
 * computed comparison asks about in both reading orders.
 *
 * Contrasts computed from a stylesheet's hex values are given to three places, rounded to the
 * nearest; contrasts read from pixels to two, as the check prints them.
 */

/** The room around a toggle that is drawn with it: an outline, its offset, a ring. */
const AROUND = 8
const KNOB = 3
const KNOB_COVER = 0.8

/**
 * The cells, a theme and a state, where a state is drawn fainter than 2:1 on purpose, so that an off
 * toggle changes no pixel of its box by it. Each fails once it is drawn plainly.
 */
const FAINT = {
  colours: {
    // Blueprint's disabled and Dusk's change the fill alone, to Blueprint's chrome, 1.125:1, and to a
    // darker control, 1.141:1. Blueprint's invalid changes the edge to its red, 1.954:1 against the
    // edge at rest, and the fill to a wash fainter still.
    'blueprint disabled': 'its chrome fill, 1.125:1',
    'blueprint invalid': 'its red edge, 1.954:1, and a wash',
    'dusk disabled': 'its darker fill, 1.141:1',
  },
  // The system replaces the colours that say invalid in every theme. Disabled, every theme draws a
  // switch in the system's GrayText, as a box and a circle are (D7d), which the palette Chromium
  // emulates sets 1.50:1 from its text colour; `toggle-browser-test.mjs` holds the on fill in it and
  // `forced-chosen-browser-test.mjs` every part. Paper's dotted edge is a style, which survives.
  forced: {
    'pop disabled': 'GrayText, 1.50:1 from the text colour',
    'pop invalid': 'its colours replaced',
    'blueprint disabled': 'GrayText, 1.50:1 from the text colour',
    'blueprint invalid': 'its colours replaced',
    'dusk disabled': 'GrayText, 1.50:1 from the text colour',
    'dusk invalid': 'its colours replaced',
    'paper invalid': 'its colours replaced',
  },
}

/**
 * One toggle alone in its field, the rest of the field hidden so a label that changes with the
 * state is not counted, in one theme, state and value, left to right, and settled. Only the
 * keyboard state has a toggle focused: one left focused by the state before would be measured with
 * its focus painted. Runs in the page.
 */
function put({ at, theme, state, checked, AROUND }) {
  const toggles = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
  for (const sheet of new Set(toggles.map((toggle) => toggle.closest('[data-formancy-theme]')))) sheet.setAttribute('data-formancy-theme', theme)
  document.documentElement.setAttribute('dir', 'ltr')
  const toggle = toggles[at]
  for (const sibling of toggle.parentElement.children) if (sibling !== toggle) sibling.style.visibility = 'hidden'
  toggle.disabled = state === 'disabled'
  toggle.closest('[data-formancy-part="field"]').setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
  if (state === 'with the keyboard on it') toggle.focus()
  else if (toggles.includes(document.activeElement)) document.activeElement.blur()
  toggle.checked = checked
  void getComputedStyle(toggle).backgroundPosition
  for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish()
  /*
   * Scrolled only when it and the room around it do not fit in the window, or something else is what
   * the window shows at its middle, so a state that thickens one edge does not move the toggle
   * between its picture and the one at rest it is compared with. In the window is not enough, as
   * `control-pictures.mjs` already asks: a toggle inside it can lie below the scrolled edge of its
   * pane, and was pictured as the pane's foot, a knob of 1.00:1 against a fill that was not there.
   */
  const shown = () => {
    const { top, left, bottom, right } = toggle.getBoundingClientRect()
    const fits = top >= AROUND && left >= AROUND && bottom <= innerHeight - AROUND && right <= innerWidth - AROUND
    return fits && document.elementFromPoint((left + right) / 2, (top + bottom) / 2) === toggle
  }
  if (!shown()) toggle.scrollIntoView({ block: 'center', behavior: 'instant' })
  const { x, y, width, height } = toggle.getBoundingClientRect()
  const style = getComputedStyle(toggle)
  return {
    x,
    y,
    width,
    height,
    left: parseFloat(style.borderLeftWidth),
    top: parseFloat(style.borderTopWidth),
    // The padding box's height: the knob is centred in it, and a state may thicken one edge only.
    inner: toggle.clientHeight,
    keyboard: toggle.matches(':focus-visible'),
    focused: toggle.matches(':focus'),
  }
}

/** Every toggle as it was. Runs in the page. */
function putBack({ held, sheets, order }) {
  const toggles = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
  if (toggles.includes(document.activeElement)) document.activeElement.blur()
  toggles.forEach((toggle, at) => {
    for (const sibling of toggle.parentElement.children) sibling.style.visibility = ''
    toggle.checked = held[at].checked
    toggle.disabled = held[at].disabled
    const field = toggle.closest('[data-formancy-part="field"]')
    if (held[at].state === null) field.removeAttribute('data-state')
    else field.setAttribute('data-state', held[at].state)
  })
  const all = document.querySelectorAll('[data-formancy-theme]')
  for (const [sheet, theme] of sheets) all[sheet]?.setAttribute('data-formancy-theme', theme)
  if (order === null) document.documentElement.removeAttribute('dir')
  else document.documentElement.setAttribute('dir', order)
}

/**
 * The pictures read in a page of their own: each knob's contrast with its fill at its centre and over
 * its inside, and, against rest, how many pixels of the toggle's box change by 2:1 and how many
 * on each side of the pill change by 3:1.
 */
async function analyse({ shots, jobs, KNOB }) {
  const { picture: pixels, luminance, contrast, changes } = globalThis.seenInPixels
  const results = {}
  for (const job of jobs) {
    const picture = await pixels(shots[job.key])
    const fill = luminance(picture, job.fill.x, job.fill.y)
    // The knob's inside, a pixel in from its rim, by the centres of the pixels.
    const reach = job.knob.radius - 1
    let inside = 0
    let standing = 0
    for (let y = Math.floor(job.knob.y - reach); y <= Math.ceil(job.knob.y + reach); y++) {
      for (let x = Math.floor(job.knob.x - reach); x <= Math.ceil(job.knob.x + reach); x++) {
        if ((x + 0.5 - job.knob.x) ** 2 + (y + 0.5 - job.knob.y) ** 2 > reach ** 2) continue
        inside++
        if (contrast(luminance(picture, x, y), fill) >= KNOB) standing++
      }
    }
    const result = { knob: contrast(luminance(picture, job.knob.x, job.knob.y), fill), cover: inside === 0 ? 0 : standing / inside }
    if (job.rest !== null) {
      // The toggle's own box: a state here is drawn on the pill, and nothing a theme draws around it
      // says disabled or invalid.
      const { inBox, sides, countedInBox } = changes(picture, await pixels(shots[job.rest]), { shape: 'pill', box: job.box })
      Object.assign(result, { inBox, sides, countedInBox })
    }
    results[job.key] = result
  }
  return results
}

/**
 * Each toggle drawn in each theme and state, off and on, under the colours in effect, with where in
 * each picture its knob, its fill and its box lie, and what it was drawn without that the state
 * needs. `measured` is the computed comparison's reading of the same page in the same colours, for
 * where each knob is. Every toggle is put back as it was.
 */
async function draw(page, { themes, states, measured, toggles }) {
  const held = await page.evaluate(() => {
    const all = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
    return {
      toggles: all.map((toggle) => ({
        checked: toggle.checked,
        disabled: toggle.disabled,
        state: toggle.closest('[data-formancy-part="field"]').getAttribute('data-state'),
      })),
      sheets: [...document.querySelectorAll('[data-formancy-theme]')].map((sheet, at) => [at, sheet.getAttribute('data-formancy-theme')]),
      order: document.documentElement.getAttribute('dir'),
    }
  })
  const readings = new Map(
    measured.filter(({ direction }) => direction === 'ltr').map((entry) => [`${entry.theme} ${String(entry.sheet)} ${entry.state}`, entry]),
  )
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (let at = 0; at < toggles; at++) {
      for (const theme of themes) {
        for (const state of states) {
          const where = `${theme} ${String(at)} ${state}`
          for (const checked of [false, true]) {
            const value = checked ? 'on' : 'off'
            const box = await page.evaluate(put, { at, theme, state, checked, AROUND })
            // Whole pixels, so a pixel of the picture is a pixel of the page and the toggle's corner
            // lies where `origin` says.
            const clip = { x: Math.floor(box.x) - AROUND, y: Math.floor(box.y) - AROUND }
            clip.width = Math.ceil(box.x + box.width) + AROUND - clip.x
            clip.height = Math.ceil(box.y + box.height) + AROUND - clip.y
            shots[`${where} ${value}`] = (await page.screenshot({ clip })).toString('base64')
            const keyboard = state === 'with the keyboard on it'
            if (keyboard && !box.keyboard) premises.set(where, 'the keyboard on it does not show as :focus-visible')
            if (!keyboard && box.focused) premises.set(where, 'it has the keyboard on it, so it was not the state measured')
            const reading = readings.get(where)?.[value]
            if (reading === undefined || reading.knob === null) continue
            const origin = { x: box.x - clip.x, y: box.y - clip.y }
            const middle = origin.y + box.top + box.inner / 2
            jobs.push({
              key: `${where} ${value}`,
              rest: state === states[0] ? null : `${theme} ${String(at)} ${states[0]} ${value}`,
              knob: { x: origin.x + box.left + reading.knob.centre, y: middle, radius: reading.knob.radius },
              fill: { x: origin.x + box.left + (reading.room - reading.knob.centre), y: middle },
              box: { left: origin.x, top: origin.y, right: origin.x + box.width, bottom: origin.y + box.height },
              line: lineAlong('pill', box),
              edge: box.width - box.height,
            })
          }
        }
      }
    }
  } finally {
    await page.evaluate(putBack, { held: held.toggles, sheets: held.sheets, order: held.order })
  }
  return { shots, jobs, premises }
}

/** Whether the knob stands out from its fill, off and on. */
function knobProblems(reading, margins, where) {
  const found = []
  for (const value of ['off', 'on']) {
    if (reading[value] === undefined) {
      found.push(`${value} was not drawn with a knob to read`)
      continue
    }
    const { knob, cover } = reading[value]
    margins['knob centre, printed only'].push({ value: knob / KNOB, where: `${where} ${value}` })
    margins['knob cover'].push({ value: cover / KNOB_COVER, where: `${where} ${value}` })
    if (cover < KNOB_COVER) {
      found.push(
        `${value}, ${(cover * 100).toFixed(0)}% of its knob stands out from its fill by ${String(KNOB)}:1, under ${String(KNOB_COVER * 100)}%, ${knob.toFixed(2)}:1 at its centre`,
      )
    }
  }
  return found
}

/**
 * Whether disabled or invalid is seen off, and on at least half as plainly, each by pixels that
 * change clearly; or, where the theme draws it fainter on purpose, that it still is.
 */
function stateProblems(reading, jobs, margins, { where, state, why }) {
  if (reading.off === undefined || reading.on === undefined) return []
  const { off, on } = reading
  if (why !== undefined) {
    return off.inBox > 0
      ? [
          `off, ${String(off.inBox)} pixels of the toggle change from rest by ${String(STATE)}:1, where it is named as drawn fainter, ${why}: take it off that list`,
        ]
      : []
  }
  const edge = jobs.get(`${where} off`)?.edge ?? 0
  margins.seen.push({ value: off.inBox / edge, where: `${where} off` })
  if (off.inBox > 0) margins.plainly.push({ value: on.inBox / (off.inBox * PLAINLY), where: `${where} on` })
  if (off.inBox < edge) {
    return [
      `off, ${String(off.inBox)} pixels of the toggle change from rest by ${String(STATE)}:1, fewer than its straight edge, ${edge.toFixed(0)}: being ${state} is not seen`,
    ]
  }
  if (on.inBox < off.inBox * PLAINLY) {
    return [`on, ${String(on.inBox)} pixels of the toggle change from rest by ${String(STATE)}:1, off ${String(off.inBox)}: being on hides that it is ${state}`]
  }
  // Each value by the count it must reach: off its straight edge, on half of what off changed.
  return [
    ...decisiveProblems({ changed: off.inBox, counted: off.countedInBox }, edge, margins, { where: `${where} off`, what: `being ${state}` }).map(
      (problem) => `off, ${problem}`,
    ),
    ...decisiveProblems({ changed: on.inBox, counted: on.countedInBox }, off.inBox * PLAINLY, margins, { where: `${where} on`, what: `being ${state}` }).map(
      (problem) => `on, ${problem}`,
    ),
  ]
}

/**
 * Draws each toggle in each theme and state, off and on, under the colours in effect, and returns
 * what is wrong with what is seen, by theme, sheet and state, with the smallest margin each question
 * passed by, the cells it does not read and any of those named for nothing. `forced` says which
 * colours are in effect.
 */
export async function seen(browser, page, { themes, states, measured, toggles, forced }) {
  const faint = forced ? FAINT.forced : FAINT.colours
  const { shots, jobs, premises } = await draw(page, { themes, states, measured, toggles })
  const reader = await browser.newPage()
  let results
  try {
    await reader.evaluate(installReader, { FOCUS, STATE, COUNTED })
    results = await reader.evaluate(analyse, { shots, jobs, KNOB })
  } finally {
    await reader.close()
  }

  const found = new Map()
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  const margins = { 'knob centre, printed only': [], 'knob cover': [], focus: [], seen: [], decisive: [], plainly: [] }
  for (let at = 0; at < toggles; at++) {
    for (const theme of themes) {
      for (const state of states) {
        const where = `${theme} ${String(at)} ${state}`
        const reading = { off: results[`${where} off`], on: results[`${where} on`] }
        const problems = [...(premises.has(where) ? [premises.get(where)] : []), ...knobProblems(reading, margins, where)]
        if (state === 'with the keyboard on it') {
          // Each value pictured, against the line along each side of the pill its job measured.
          const lines = Object.fromEntries(
            ['off', 'on'].flatMap((value) => {
              const job = byKey.get(`${where} ${value}`)
              return job === undefined || reading[value]?.sides === undefined ? [] : [[value, job.line]]
            }),
          )
          problems.push(...focusProblems(reading, lines, margins, where))
        } else if (state !== states[0]) {
          const cell = `${theme} ${state}`
          problems.push(...stateProblems(reading, byKey, margins, { where, state, why: Object.hasOwn(faint, cell) ? faint[cell] : undefined }))
        }
        found.set(where, problems)
      }
    }
  }
  const smallest = Object.entries(margins).map(([question, list]) => {
    const low = least(list)
    return `${question} ${low === null ? 'not read' : `${low.value.toFixed(2)}× at ${low.where}`}`
  })
  // A cell named for a theme or a state nobody measures any more is a name kept for nothing.
  const stale = staleFaint(
    faint,
    themes.flatMap((theme) => states.map((state) => `${theme} ${state}`)),
  )
  return { found, smallest, unread: Object.entries(faint).map(([cell, why]) => `${cell} (${why})`), stale }
}
