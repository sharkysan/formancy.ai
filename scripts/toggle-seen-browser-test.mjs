/**
 * Whether what a toggle's state says can be seen, read from what Chromium draws rather than from the
 * computed values `toggle-browser-test.mjs` compares. A computed value that differs is not a
 * difference anybody sees: Paper's disabled toggle that was on drew its dotted edge in the accent on
 * a fill of the accent, and its invalid one a vermilion edge on that fill, 1.3:1, and both differed
 * from rest as text. So each toggle is drawn, one at a time and alone in its field, in every theme
 * and state, off and on, left to right, and the pictures of one run are compared with each other:
 * not with a picture kept from before, which is what 0102 rules out, but with the same toggle at
 * rest a moment earlier.
 *
 * Three questions, each a contrast between pixels, as WCAG measures it:
 *
 * - The knob stands out from the fill it sits on, off and on, in every state: 3:1, WCAG 1.4.11's
 *   figure for a graphical object needed to understand a state. Read at the knob's centre, from the
 *   computed values, and at the same place from the other end, where the fill is.
 * - With the keyboard on it the toggle is drawn otherwise than at rest, off and on: at least a line a
 *   pixel wide around the pill changes by 3:1. The contrast is WCAG 2.4.13's for a focus indicator,
 *   a criterion at AAA; the area is half the line two pixels wide it asks for, which Dusk's on
 *   switch misses by a little, its outline drawn over its glow, 207 pixels against 210, measured on
 *   2026-12-21. A focus nobody sees changes none. Read over the toggle and the room around it where
 *   an outline or a ring is drawn, at one device pixel to a CSS pixel.
 * - Disabled and invalid, an on toggle shows the state at least half as plainly as an off one does,
 *   counted in pixels of the toggle's own box that change from rest by 2:1 or more. The figure is
 *   measured, on 2026-12-21: the on toggles that hid their state changed no pixel by more than 1.42:1
 *   in Paper or 1.58:1 in Dusk's invalid, and the faintest change a theme draws on purpose that this
 *   counts, Paper's invalid line from ink to vermilion, is 2.41:1. Fainter changes a theme draws on
 *   purpose, Blueprint's disabled fill at 1.12:1 and its invalid at 1.96:1, count as none here, so
 *   whether an on toggle keeps those is held by the computed comparison instead. Half, because an on
 *   toggle draws a state on another fill and need not change exactly as many pixels; the on toggles
 *   that hid their state changed none.
 *
 * Under forced colours the same, since the system's colours can make a knob or an edge vanish where
 * a theme's did not. Right to left is not drawn: it moves the knob and nothing else, which the
 * computed comparison asks about in both reading orders.
 */

/** The room around a toggle that is drawn with it: an outline, its offset, a ring. */
const AROUND = 8
const KNOB = 3
const FOCUS = 3
const STATE = 2

/**
 * One toggle alone in its field, the rest of the field hidden so a label that changes with the
 * state is not counted, in one theme, state and value, left to right, and settled. Runs in the page.
 */
function put({ at, theme, state, checked }) {
  const toggles = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
  for (const sheet of new Set(toggles.map((toggle) => toggle.closest('[data-formancy-theme]')))) sheet.setAttribute('data-formancy-theme', theme)
  document.documentElement.setAttribute('dir', 'ltr')
  const toggle = toggles[at]
  for (const sibling of toggle.parentElement.children) if (sibling !== toggle) sibling.style.visibility = 'hidden'
  toggle.disabled = state === 'disabled'
  toggle.closest('[data-formancy-part="field"]').setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
  if (state === 'with the keyboard on it') toggle.focus()
  else if (document.activeElement === toggle) toggle.blur()
  toggle.checked = checked
  void getComputedStyle(toggle).backgroundPosition
  for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish()
  toggle.scrollIntoView({ block: 'center' })
  const { x, y, width, height } = toggle.getBoundingClientRect()
  const style = getComputedStyle(toggle)
  return { x, y, width, height, left: parseFloat(style.borderLeftWidth), keyboard: toggle.matches(':focus-visible') }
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
 * The pictures read in a page of their own: each knob's contrast with its fill, and how many pixels
 * of each state differ from rest by a contrast, in the toggle's box and around it.
 */
async function analyse({ shots, jobs, STATE, FOCUS }) {
  const pixels = async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, image.width, image.height)
  }
  const channel = (value) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  const luminance = ({ data }, at) => 0.2126 * channel(data[at]) + 0.7152 * channel(data[at + 1]) + 0.0722 * channel(data[at + 2])
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  const results = {}
  for (const job of jobs) {
    const picture = await pixels(shots[job.key])
    const at = (x, y) => (Math.round(y) * picture.width + Math.round(x)) * 4
    const result = { knob: contrast(luminance(picture, at(job.knob, job.middle)), luminance(picture, at(job.fill, job.middle))) }
    if (job.rest !== null) {
      const rest = await pixels(shots[job.rest])
      let inBox = 0
      let around = 0
      for (let y = 0; y < picture.height; y++) {
        for (let x = 0; x < picture.width; x++) {
          const step = contrast(luminance(picture, at(x, y)), luminance(rest, at(x, y)))
          if (step >= FOCUS) around++
          if (step >= STATE && x >= job.box.left && x < job.box.right && y >= job.box.top && y < job.box.bottom) inBox++
        }
      }
      Object.assign(result, { inBox, around })
    }
    results[job.key] = result
  }
  return results
}

/**
 * Draws each toggle in each theme and state, off and on, under the colours in effect, and returns
 * what is wrong with what is seen, by theme, sheet and state. `measured` is the computed comparison's
 * reading of the same page in the same colours, for where each knob is.
 */
export async function seen(browser, page, { themes, states, measured, toggles }) {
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
  const knobs = new Map(measured.filter(({ direction }) => direction === 'ltr').map((entry) => [`${entry.theme} ${String(entry.sheet)} ${entry.state}`, entry]))
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (let at = 0; at < toggles; at++) {
      for (const theme of themes) {
        for (const state of states) {
          for (const checked of [false, true]) {
            const value = checked ? 'on' : 'off'
            const box = await page.evaluate(put, { at, theme, state, checked })
            const key = `${theme} ${String(at)} ${state} ${value}`
            shots[key] = (
              await page.screenshot({ clip: { x: box.x - AROUND, y: box.y - AROUND, width: box.width + 2 * AROUND, height: box.height + 2 * AROUND } })
            ).toString('base64')
            if (state === 'with the keyboard on it' && !box.keyboard)
              premises.set(`${theme} ${String(at)} ${state}`, 'the keyboard on it does not show as :focus-visible')
            const knob = knobs.get(`${theme} ${String(at)} ${state}`)?.[value]
            if (knob === undefined || knob.knob === null) continue
            const centre = AROUND + box.left + knob.knob.centre
            jobs.push({
              key,
              rest: state === states[0] ? null : `${theme} ${String(at)} ${states[0]} ${value}`,
              knob: centre,
              fill: AROUND + box.left + (knob.room - knob.knob.centre),
              middle: AROUND + box.height / 2,
              box: { left: AROUND, top: AROUND, right: AROUND + box.width, bottom: AROUND + box.height },
              perimeter: 2 * (box.width - box.height) + Math.PI * box.height,
            })
          }
        }
      }
    }
  } finally {
    await page.evaluate(putBack, { held: held.toggles, sheets: held.sheets, order: held.order })
  }

  const reader = await browser.newPage()
  let results
  try {
    results = await reader.evaluate(analyse, { shots, jobs, STATE, FOCUS })
  } finally {
    await reader.close()
  }

  const found = new Map()
  const say = (where, problem) => found.set(where, [...(found.get(where) ?? []), problem])
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  for (let at = 0; at < toggles; at++) {
    for (const theme of themes) {
      for (const state of states) {
        const where = `${theme} ${String(at)} ${state}`
        found.set(where, [])
        if (premises.has(where)) say(where, premises.get(where))
        const reading = Object.fromEntries(['off', 'on'].map((value) => [value, results[`${where} ${value}`]]))
        for (const value of ['off', 'on']) {
          if (reading[value] === undefined) say(where, `${value} was not drawn with a knob to read`)
          else if (reading[value].knob < KNOB)
            say(where, `${value}, its knob stands out from its fill by ${reading[value].knob.toFixed(2)}:1, under ${String(KNOB)}:1`)
        }
        if (state === 'with the keyboard on it') {
          for (const value of ['off', 'on']) {
            const line = byKey.get(`${where} ${value}`)?.perimeter ?? 0
            const changed = reading[value]?.around ?? 0
            if (changed < line) {
              say(
                where,
                `${value}, ${String(changed)} pixels change from rest by ${String(FOCUS)}:1, fewer than a line round the pill, ${line.toFixed(0)}: the keyboard on it is not seen`,
              )
            }
          }
        } else if (state !== states[0] && reading.off !== undefined && reading.on !== undefined && reading.on.inBox < reading.off.inBox / 2) {
          say(
            where,
            `on, ${String(reading.on.inBox)} pixels of the toggle change from rest by ${String(STATE)}:1, off ${String(reading.off.inBox)}: being on hides that it is ${state}`,
          )
        }
      }
    }
  }
  return found
}
