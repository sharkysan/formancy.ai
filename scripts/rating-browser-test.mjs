import { readPictures, shoot, smallestMargins } from './control-pictures.mjs'
import { FOCUS, STATE, lineAlong } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * A rating step shows that it is disabled and that it is invalid, chosen and not, in every shipped
 * theme, on both renderers' sheets; neither state hides which step is chosen; and the keyboard on a
 * step is seen all the way round, invalid as well.
 *
 * A step is a label holding a radio nobody sees, laid over it at no opacity, and the number. The
 * field's disabled and invalid rules reach the radio, `:is(input, …)`, so they painted only what is
 * never seen, and no theme had a rule of its own for either on the step: a disabled rating and an
 * invalid one were drawn exactly as an enabled, valid one, chosen or not, in every theme, from 0.4.0,
 * the first release to draw a rating, through 0.15.0 (hazard D7c). Measured in Chromium on the
 * stylesheets of every release, on the markup the renderers draw today. jsdom applies no CSS, so the
 * question is asked here.
 *
 * Computed values first. Disabled, invalid and the two together each paint the step, its fill, its
 * edges, its shadow or its number, otherwise than at rest, chosen and not; and under the pointer an
 * invalid step is painted otherwise than a valid one, so no hover rule outweighs what says invalid.
 * The pointer is moved away and back for each reading, since a theme switched under a resting pointer
 * is not reliably hovered again, and is read in computed values only: what it changes is the fill of
 * a step that is not chosen, in Dusk, the one theme that draws a hover on a step at all.
 *
 * Then what is drawn, since a computed value that differs is not a difference anybody sees (0277).
 * Each step is drawn alone, the steps beside it hidden, in each state chosen and not, and each picture
 * compared with another of the same run, over the step and the room around it, where Pop draws its
 * shadow, Dusk its ring and every theme its outline, by the thresholds `seen-in-pixels.mjs` holds for
 * every check that reads a control's pixels:
 *
 * - Disabled, invalid and the two together are seen against the step at rest: at least as many
 *   pixels change by 2:1 as a line a pixel wide along one side has, off and on; and on, at least half
 *   as many as off, so being chosen does not hide them.
 * - Which step is chosen is seen in each of those states, the step chosen against the same step not
 *   chosen, by the same measure: a state that recolours the mark of being chosen must leave a mark.
 * - With the keyboard on it, valid and invalid, every side of the step changes by 3:1 over a line
 *   along it, against the step in the same state without the keyboard.
 *
 * Where a theme draws a state fainter than that on purpose, as it does on its checkbox and radio, the
 * cell is named in `FAINT` with the reason and printed as not read in pixels; it fails once it is
 * drawn plainly, and a name nobody measures fails too. Disabled and invalid are set as a theme reads
 * them, every radio of the rating disabled, as the renderers do (0210), and the field's `data-state`;
 * chosen as the renderer draws it, the step's `data-chosen` with its radio's `checked`; and all of it
 * put back. Left to right only. Not held here: forced colours, where the steps' new rules do not
 * apply and a step draws neither state (`forced-chosen-browser-test.mjs`, recorded in risks and debt).
 */

/** The states a step is drawn in, in the order they are measured. */
const STATES = ['at rest', 'disabled', 'invalid', 'disabled and invalid', 'with the keyboard on it', 'invalid, with the keyboard on it']

/** What each state is compared with to ask whether it is seen: the keyboard's, the same state without it. */
const AGAINST = {
  disabled: 'at rest',
  invalid: 'at rest',
  'disabled and invalid': 'at rest',
  'with the keyboard on it': 'at rest',
  'invalid, with the keyboard on it': 'invalid',
}

/** The states that are the field's, not the keyboard's: each is asked whether it is seen and whether chosen still is. */
const FIELD_STATES = ['disabled', 'invalid', 'disabled and invalid']

/** What the computed half reads: each field state, and at rest and invalid with the pointer on the step. */
const PAINTED = [
  ...['at rest', ...FIELD_STATES].map((state) => ({ state, pointer: false })),
  { state: 'at rest', pointer: true },
  { state: 'invalid', pointer: true },
]

/** The room around a step drawn with it: Pop's shadow, Dusk's ring, an outline and its offset. */
const AROUND = 8

/** How much of what a state changes on a step not chosen it must change on a chosen one. */
const PLAINLY = 0.5

/**
 * The cells, a theme, a state and a value, where a state is drawn fainter on purpose than the line
 * along a side the rest are held to, each for the reason its checkbox and radio are in
 * `checked-browser-test.mjs`. Each fails once it is drawn plainly. The contrasts are computed from the
 * colours, and the check prints the strongest change of any pixel beside each cell on every run.
 */
const FAINT = {
  // A step not chosen has no shadow to lose and no colour of its own to give up, so disabled changes
  // its fill alone, to Blueprint's chrome, Dusk's darker well and Pop's disabled fill, and in Pop
  // its number to the muted ink as well.
  'blueprint disabled off': 'its chrome fill, 1.12:1',
  'dusk disabled off': 'its darker well, 1.18:1',
  'pop disabled off': 'its disabled fill, 1.18:1, and its number muted, 2.13:1',
  // Paper's disabled dots its foot, which leaves half of it as it was, chosen or not.
  'paper disabled off': 'its foot dotted',
  'paper disabled on': 'its foot dotted',
}

/**
 * What the functions run in the page share, put on the page once as `ratingSteps`: each is needed by
 * more than one of them, and a function handed to the page carries nothing it closes over. Runs in
 * the page.
 */
function install() {
  const stepOf = (control) => control.closest('[data-formancy-part="rating-step"]')
  const fieldOf = (control) => control.closest('[data-formancy-part="field"]')
  const radiosOf = (control) => [...stepOf(control).parentElement.querySelectorAll('input[type="radio"]')]

  /**
   * Each sheet's step, by name: the fourth of the playground's rating, a step with steps on both
   * sides of it, so nothing at the rating's ends is what is read. Found once and kept.
   */
  let found = null
  function controlsOf() {
    found ??= [...document.querySelectorAll('[data-formancy-theme]')]
      .filter((sheet) => sheet.querySelector('[data-formancy-part="rating-step"]'))
      .map((sheet) => ({
        sheet,
        'rating step': sheet.querySelectorAll('[data-formancy-part="field"] [data-formancy-part="rating-step"] input[type="radio"]')[3] ?? null,
      }))
    return found
  }

  /** Chosen as the renderer draws it: the step's `data-chosen` with its radio's `checked`, and no other step chosen. */
  function choose(control, chosen) {
    for (const radio of radiosOf(control)) {
      radio.checked = radio === control && chosen
      if (radio.checked) stepOf(radio).setAttribute('data-chosen', 'true')
      else stepOf(radio).removeAttribute('data-chosen')
    }
  }

  /** Everything the measurement changes, as it was, and a function that puts it back. */
  function hold(found, names) {
    const all = [...document.querySelectorAll('[data-formancy-theme]')]
    const themes = all.map((sheet) => sheet.getAttribute('data-formancy-theme'))
    const controls = found.flatMap((sheet) => names.map((name) => sheet[name]).filter((control) => control !== null))
    const held = controls.flatMap((control) =>
      radiosOf(control).map((radio) => ({
        radio,
        checked: radio.checked,
        disabled: radio.disabled,
        chosen: stepOf(radio).getAttribute('data-chosen'),
        state: fieldOf(radio).getAttribute('data-state'),
      })),
    )
    return () => {
      if (held.some(({ radio }) => radio === document.activeElement)) document.activeElement.blur()
      for (const { radio, checked, disabled, chosen, state } of held) {
        radio.checked = checked
        radio.disabled = disabled
        if (chosen === null) stepOf(radio).removeAttribute('data-chosen')
        else stepOf(radio).setAttribute('data-chosen', chosen)
        if (state === null) fieldOf(radio).removeAttribute('data-state')
        else fieldOf(radio).setAttribute('data-state', state)
        stepOf(radio).style.visibility = ''
      }
      all.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
    }
  }

  /** One step in one theme, state and value, as a theme reads them, the keyboard on it only in a keyboard state. */
  function set(_name, control, { theme, state, checked }, focusables) {
    for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
    for (const radio of radiosOf(control)) radio.disabled = state.startsWith('disabled')
    fieldOf(control).setAttribute('data-state', state.includes('invalid') ? 'invalid' : 'valid')
    // The last step given the keyboard keeps it into the next state unless it is taken away.
    if (state.endsWith('with the keyboard on it')) control.focus()
    else if (focusables.includes(document.activeElement)) document.activeElement.blur()
    choose(control, checked)
    for (const animation of document.getAnimations()) animation.finish()
  }

  /** What was not as the cell says, the pointer included where a cell asks for it. */
  function premisesOf(control, { state, checked, pointer = false }) {
    const premises = []
    if (control.checked !== checked || stepOf(control).hasAttribute('data-chosen') !== checked)
      premises.push(`its radio is ${control.checked ? '' : 'not '}checked and its step ${stepOf(control).hasAttribute('data-chosen') ? '' : 'not '}chosen`)
    if (control.disabled !== state.startsWith('disabled') || fieldOf(control).getAttribute('data-state') !== (state.includes('invalid') ? 'invalid' : 'valid'))
      premises.push('its disabled or its field’s data-state is not the state measured')
    if (state.endsWith('with the keyboard on it') !== control.matches(':focus')) premises.push('the keyboard is not where the state says')
    if (pointer !== stepOf(control).matches(':hover')) premises.push(`it is ${pointer ? 'not ' : ''}under the pointer`)
    return premises
  }

  /** What a state paints on a step: its fill, its edges, its shadow, its outline and its number's colour. */
  function paintOf(control) {
    const step = getComputedStyle(stepOf(control))
    const number = getComputedStyle(stepOf(control).querySelector('[data-formancy-part="rating-label"]'))
    return {
      fill: step.backgroundColor,
      'top edge': `${step.borderTopColor} ${step.borderTopStyle}`,
      'bottom edge': `${step.borderBottomColor} ${step.borderBottomStyle}`,
      shadow: step.boxShadow,
      outline: step.outlineStyle === 'none' ? 'none' : `${step.outlineStyle} ${step.outlineWidth} ${step.outlineColor}`,
      number: number.color,
    }
  }

  /** Where the middle of the step lies, for the pointer. */
  function middleOf(control) {
    const { x, y, width, height } = stepOf(control).getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  }

  globalThis.ratingSteps = { controlsOf, targetOf: stepOf, hold, set, premisesOf, paintOf, middleOf }
}

/** One step's paint in one cell, the pointer moved onto it where the cell asks: what it paints, and what was not as the cell says. */
async function readPaint(page, { at, cell }) {
  await page.mouse.move(0, 0)
  const middle = await page.evaluate(
    ({ at, cell }) => {
      const { controlsOf, set, middleOf } = globalThis.ratingSteps
      const found = controlsOf()
      const control = found[at]['rating step']
      set(
        'rating step',
        control,
        cell,
        found.map((sheet) => sheet['rating step']),
      )
      control.closest('[data-formancy-part="rating-step"]').scrollIntoView({ block: 'center', behavior: 'instant' })
      return middleOf(control)
    },
    { at, cell },
  )
  if (cell.pointer === true) await page.mouse.move(middle.x, middle.y)
  return page.evaluate(
    ({ at, cell }) => {
      const { controlsOf, premisesOf, paintOf } = globalThis.ratingSteps
      const control = controlsOf()[at]['rating step']
      return { paint: paintOf(control), premises: premisesOf(control, cell) }
    },
    { at, cell },
  )
}

/** What is wrong when a state paints a step as another does: the premises that were lost, or the two being the same. */
function paintProblems(readings, { state, against, why }) {
  const found = []
  for (const value of ['off', 'on']) {
    const [look, rest] = [readings[`${state} ${value}`], readings[`${against} ${value}`]]
    found.push(...[...look.premises, ...rest.premises].map((premise) => `${value}, ${premise}`))
    if (Object.keys(rest.paint).every((part) => look.paint[part] === rest.paint[part]))
      found.push(`${value} is painted as ${against}, ${Object.values(look.paint).join(' | ')}, so ${why}`)
  }
  return found
}

/** The computed half: each step's paint in each field state, and invalid under the pointer, against what it must differ from. */
async function computedChecks(page, { themes, check, renderer }) {
  await page.evaluate(install)
  const found = await page.evaluate(() => globalThis.ratingSteps.controlsOf().map((sheet) => (sheet['rating step'] === null ? [] : ['rating step'])))
  check(
    'both renderers draw a rating on the playground',
    found.length === 2 && found.every((names) => names.length === 1)
      ? null
      : `${String(found.filter((names) => names.length === 1).length)} of 2 sheets have one`,
  )
  const putBack = await page.evaluateHandle(() => globalThis.ratingSteps.hold(globalThis.ratingSteps.controlsOf(), ['rating step']))
  try {
    for (const theme of themes) {
      for (const [at, names] of found.entries()) {
        if (names.length === 0) continue
        const readings = {}
        for (const { state, pointer } of PAINTED) {
          for (const checked of [false, true]) {
            const name = `${state}${pointer ? ' under the pointer' : ''} ${checked ? 'on' : 'off'}`
            readings[name] = await readPaint(page, { at, cell: { theme, state, checked, pointer } })
          }
        }
        for (const state of FIELD_STATES) {
          const problems = paintProblems(readings, { state, against: 'at rest', why: `no rule for being ${state} reaches the step` })
          check(`${theme}, ${renderer(at)}’s rating step, ${state}, is painted so, off and on`, problems.length === 0 ? null : problems.join('; '))
        }
        const problems = paintProblems(readings, {
          state: 'invalid under the pointer',
          against: 'at rest under the pointer',
          why: 'the pointer hides that it is invalid',
        })
        check(
          `${theme}, ${renderer(at)}’s rating step, invalid under the pointer, is painted so, off and on`,
          problems.length === 0 ? null : problems.join('; '),
        )
      }
    }
  } finally {
    await page.mouse.move(0, 0)
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return found
}

/**
 * Each step drawn in each theme, state and value, and the jobs that read the pictures: each state
 * against what `AGAINST` names, off and on, and each field state chosen against not chosen. Every
 * step is put back as it was.
 */
async function draw(page, { themes, found }) {
  const putBack = await page.evaluateHandle(() => globalThis.ratingSteps.hold(globalThis.ratingSteps.controlsOf(), ['rating step']))
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (const [at, names] of found.entries()) {
      for (const name of names) {
        for (const theme of themes) {
          const where = (state, value) => `${theme} ${String(at)} ${state} ${value}`
          for (const state of STATES) {
            for (const checked of [false, true]) {
              const value = checked ? 'on' : 'off'
              const { shot, lost, size, box } = await shoot(page, {
                api: 'ratingSteps',
                at,
                name,
                cell: { theme, state, checked },
                names: [name],
                around: AROUND,
              })
              shots[where(state, value)] = shot
              if (lost.length > 0) premises.set(where(state, value), lost)
              const line = lineAlong('box', size)
              if (state !== 'at rest') jobs.push({ key: where(state, value), against: where(AGAINST[state], value), shape: 'box', box, line })
              if (checked && state !== 'at rest' && !state.endsWith('with the keyboard on it'))
                jobs.push({ key: `${where(state, 'on')} chosen`, shot: where(state, 'on'), against: where(state, 'off'), shape: 'box', box, line })
            }
          }
        }
      }
    }
  } finally {
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return { shots, jobs, premises }
}

/** What was not as measured when a cell's pictures, or the ones they are read against, were taken. */
function premiseProblems(premises, reading, keys) {
  const found = keys.flatMap((key) => (premises.has(key) ? [`${key.split(' ').slice(2).join(' ')}: ${premises.get(key).join(', ')}`] : []))
  for (const [value, read] of Object.entries(reading)) if (read?.moved === true) found.push(`${value} moved between its picture and the one it is read against`)
  return found
}

/** Whether the keyboard on it changes every side of the step, off and on. */
function focusProblems(reading, byKey, margins, where) {
  const found = []
  for (const value of ['off', 'on']) {
    const { line } = byKey.get(`${where} ${value}`)
    const { sides } = reading[value]
    for (const side of Object.keys(line)) margins.focus.push({ value: sides[side] / line[side], where: `${where} ${value}, ${side}` })
    const short = Object.keys(line).filter((side) => sides[side] < line[side])
    if (short.length > 0) {
      const each = short.map(
        (side) => `${String(sides[side])} pixels at the ${side} change by ${String(FOCUS)}:1, fewer than a line along it, ${line[side].toFixed(0)}`,
      )
      found.push(`${value}, ${each.join(', ')}: the keyboard on it is not seen all the way round`)
    }
  }
  return found
}

/**
 * Whether a field state is seen, off and on, or where the theme draws it fainter on purpose that it
 * still is; whether being chosen hides it; and whether it hides which step is chosen. `faint` names,
 * for each value, why it is not read, or nothing.
 */
function stateProblems(reading, byKey, margins, { where, state, faint }) {
  const found = []
  for (const value of ['off', 'on']) {
    const changed = reading[value].changed
    const line = byKey.get(`${where} ${value}`).line.top
    if (faint[value] !== undefined) {
      if (changed >= line)
        found.push(
          `${value}, ${String(changed)} pixels change by ${String(STATE)}:1, a line along a side, ${line.toFixed(0)}, where it is named as drawn fainter, ${faint[value]}: take it off that list`,
        )
      continue
    }
    margins.seen.push({ value: changed / line, where: `${where} ${value}` })
    if (changed < line)
      found.push(
        `${value}, ${String(changed)} pixels change by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: being ${state} is not seen`,
      )
  }
  const { off, on } = { off: reading.off.changed, on: reading.on.changed }
  if (off > 0 && faint.on === undefined) {
    margins.plainly.push({ value: on / (off * PLAINLY), where: `${where} on` })
    if (on < off * PLAINLY) found.push(`on, ${String(on)} pixels change by ${String(STATE)}:1, off ${String(off)}: being chosen hides that it is ${state}`)
  }
  const chosen = reading.chosen.changed
  const line = byKey.get(`${where} on chosen`).line.top
  margins.chosen.push({ value: chosen / line, where })
  if (chosen < line)
    found.push(
      `chosen against not, ${String(chosen)} pixels change by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: being ${state} hides which step is chosen`,
    )
  return found
}

/** The values of a cell named as drawn fainter, each with its reason. */
function faintOf(theme, state) {
  return Object.fromEntries(
    ['off', 'on'].flatMap((value) => (Object.hasOwn(FAINT, `${theme} ${state} ${value}`) ? [[value, FAINT[`${theme} ${state} ${value}`]]] : [])),
  )
}

/** Draws every step in every theme, state and value, reads the pictures, and checks each cell. */
async function drawnChecks(browser, page, { themes, found, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, { themes, found })
  const results = await readPictures(browser, { shots, jobs })
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  const margins = { focus: [], seen: [], plainly: [], chosen: [] }
  for (const [at, names] of found.entries()) {
    if (names.length === 0) continue
    for (const theme of themes) {
      for (const state of STATES.slice(1)) {
        const where = `${theme} ${String(at)} ${state}`
        const reading = { off: results[`${where} off`], on: results[`${where} on`], chosen: results[`${where} on chosen`] }
        const keys = ['off', 'on'].flatMap((value) => [`${where} ${value}`, `${theme} ${String(at)} ${AGAINST[state]} ${value}`])
        const problems = premiseProblems(premises, reading, keys)
        const keyboard = state.endsWith('with the keyboard on it')
        const faint = keyboard ? {} : faintOf(theme, state)
        if (problems.length === 0)
          problems.push(...(keyboard ? focusProblems(reading, byKey, margins, where) : stateProblems(reading, byKey, margins, { where, state, faint })))
        const named = `${theme}, ${renderer(at)}’s rating step, ${state}, as drawn,`
        for (const [value, why] of Object.entries(faint)) {
          const strongest = reading[value]?.strongest
          console.log(
            `  skip  ${named} ${value}: not read in pixels, ${why}${strongest === undefined ? '' : `; its strongest change ${strongest.toFixed(2)}:1`}`,
          )
        }
        const asks = keyboard ? 'is seen all the way round, off and on' : 'is seen, and so is which step is chosen'
        check(`${named} ${asks}`, problems.length === 0 ? null : problems.join('; '))
      }
    }
  }
  // A cell named for a theme, a state or a value nobody measures any more is a name kept for nothing.
  const stale = Object.keys(FAINT).filter(
    (cell) => !themes.some((theme) => FIELD_STATES.some((state) => ['off', 'on'].some((value) => cell === `${theme} ${state} ${value}`))),
  )
  check('every rating cell named as drawn fainter is one measured', stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
  console.log(`  smallest margins: ${smallestMargins(margins)}`)
}

export async function checkRatingStates(browser, url, check) {
  console.log('\na rating step shows disabled, invalid and the keyboard in every theme, and which step is chosen — 1180×820')
  const themes = themeNames()
  check('the themes are found, so there is something to put on the form', themes.length > 1 ? null : `${String(themes.length)} themes found`)
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    // Both renderers' ratings, not the first: Angular mounts from an effect after React's commit.
    await page
      .waitForFunction(() => document.querySelectorAll('[data-formancy-theme] [data-formancy-part="rating-step"]').length >= 2 * 11, null, { timeout: 30_000 })
      .catch(() => undefined)
    const renderer = (sheet) => (sheet === 0 ? 'React' : 'Angular')
    const found = await computedChecks(page, { themes, check, renderer })
    await drawnChecks(browser, page, { themes, found, check, renderer })
  } finally {
    await page.close()
  }
}
