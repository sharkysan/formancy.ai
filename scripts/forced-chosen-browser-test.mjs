import { readPictures, shoot, smallestMargins } from './control-pictures.mjs'
import { FOCUS, STATE, legibility, lineAlong } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * Under forced colours a chosen control is seen as chosen, in every shipped theme, on both
 * renderers' sheets; a chosen rating step's number can still be read; and with the keyboard on it,
 * or disabled, a chosen control shows that too.
 *
 * Forced colours draw a page in a palette its reader chose. The browser replaces every colour an
 * author gives a text, a fill, an edge or an outline with one of the system's, unless the author
 * named a system colour, and takes away every shadow and every image but a `url()` (CSS Color
 * Adjustment 1). What a theme draws with a fill or a shadow is gone; what it draws with an edge, an
 * outline, text or a system colour stays. A chosen radio's dot was a fill, Pop's and Paper's in
 * `::before`, or Blueprint's and Dusk's own fill inside an inset shadow, so in every theme a chosen
 * radio was drawn exactly as one not chosen, and so was the radio of a matrix; and a chosen rating
 * step, a fill and a coloured edge, was drawn as one not chosen in Pop, Dusk and Paper and in
 * Blueprint only by its bolder number. The checkbox's tick is an edge, and the switch says on in
 * the system's Highlight (D7b), so both were seen. A disabled box or circle was drawn as an enabled
 * one, but for a few dots of Paper's hairline. Measured in Chromium on the stylesheets of every
 * release, on the markup the renderers draw today (hazard D7d). jsdom resolves no media query, so
 * the question is asked here, under Playwright's `forcedColors: 'active'`.
 *
 * Computed values first: under forced colours the browser reports the colours it paints, so a
 * chosen control is asked to paint a part, in a colour other than the ground it stands on, that the
 * same control not chosen does not paint so: its own fill, edge and outline, its `::before` and
 * `::after` where they are drawn, and a rating step's number's colour. A disabled checkbox, radio or
 * switch is asked to paint every part it paints in the system's GrayText, chosen and not. And a
 * field is asked to say invalid with an edge of its own where its theme is named in `EDGED` as
 * doing so, and not elsewhere. Then what is drawn, since a computed value that differs is not a
 * difference anybody sees (0277), by the thresholds `seen-in-pixels.mjs` holds for every check that
 * reads a control's pixels: chosen changes, by 2:1, at least as many pixels as a line a pixel wide
 * along one side of the control has, against the same control not chosen; the keyboard on a chosen
 * one changes every side by 3:1 over such a line; and disabled and invalid change a chosen one by
 * 2:1 over a line along a side, and at least half as many pixels as they change one not chosen.
 *
 * A chosen rating step's number was drawn in HighlightText, white on the step's Highlight; but under
 * forced colours the browser draws a plate of Canvas behind every text it adjusts, so the number was
 * white on white, and the step said chosen by its fill while its number could not be read. Its
 * computed colour was not the ground's, and its fill changed thousands of pixels. So the number is
 * asked, in the same picture, for its ink: the pixels of its box that stand out by 3:1 from the box's
 * commonest colour, at least half as many on a chosen step as on one not chosen and at least as
 * many as the box is tall (`legibility` in `seen-in-pixels.mjs`); and a number the check no longer
 * finds fails rather than going unread. Comparing the step with its number hidden does not ask
 * this: hiding the number takes its plate away too, and the white block counted as a change.
 *
 * Invalid has no system colour, so under forced colours a control says it only by the field's
 * message in words, or by an edge on the field that forced colours keep, Blueprint's, which lies
 * outside the control's picture and is held by the computed half. Disabled has one, GrayText; but
 * the palette Chromium emulates sets it nearer its text colour than 2:1, a dark red beside black, so
 * no pixel changes by 2:1 however it is drawn, and the computed half holds it. Each theme is named in
 * `FAINT` for both, with the reason; a rating step draws neither disabled nor invalid under forced
 * colours, its rules for both being written for a theme's own colours only
 * (`rating-browser-test.mjs`), which is named in `UNDRAWN` and recorded in risks and debt. Each
 * fails once it is drawn plainly.
 * The switch's states are drawn by `toggle-seen-browser-test.mjs`; here it is asked whether on is
 * seen, and whether disabled is GrayText. The checkbox is the playground's toggle with its part name
 * taken off, the markup both renderers draw for a checkbox field, as `checked-browser-test.mjs`
 * reads it. Left to right only, and not under the pointer, as there.
 */

/** The controls a theme draws chosen, by the name each is printed under. */
const CONTROLS = ['radio option', 'checkbox option', 'checkbox', 'matrix option', 'rating step', 'toggle']

/** The states a chosen control is drawn in besides at rest. Not the switch's, which are D7b's. */
const STATES = ['with the keyboard on it', 'disabled', 'invalid']
const STATED = CONTROLS.filter((name) => name !== 'toggle')

/** The controls chosen in the system's pair, Highlight behind HighlightText, whose text is read for its ink. */
const LEGIBLE = ['rating step']

/** The controls a theme paints disabled in GrayText: all but a rating step, which draws no disabled here. */
const GREYED = CONTROLS.filter((name) => name !== 'rating step')

/** The room around a control drawn with it: an outline and its offset. */
const AROUND = 8

/** How much of what a state changes on a control not chosen it must change on a chosen one. */
const PLAINLY = 0.5

/**
 * A state each theme draws fainter than the rest are held to under forced colours, with the reason.
 * Each fails once it is drawn plainly on a chosen control.
 */
const WORDS = 'no system colour says invalid, so the field’s message says it, in words'
const EDGE = 'said on the field’s leading edge, outside the control’s picture, which the computed half holds, and in words'
const GREY = 'drawn in the system’s GrayText, which the emulated palette sets nearer its text colour than 2:1, so the computed half holds it in GrayText'
const FAINT = {
  'pop invalid': WORDS,
  'blueprint invalid': EDGE,
  'dusk invalid': WORDS,
  'paper invalid': WORDS,
  'pop disabled': GREY,
  'blueprint disabled': GREY,
  'dusk disabled': GREY,
}

/** A state a control does not draw under forced colours, in any theme. Each fails once it is drawn plainly. */
const UNDRAWN = {
  'rating step disabled': 'a rating step draws no disabled under forced colours, recorded in risks and debt',
  'rating step invalid': 'a rating step draws no invalid under forced colours, recorded in risks and debt',
}

/** The themes whose field says invalid with an edge of its own, which forced colours keep. */
const EDGED = ['blueprint']

/**
 * How the functions run in the page find the controls and hold what they change, put on it once as
 * `forcedChosen`; what puts a control in a cell is added by `installCells`, what reads its paint by
 * `installPaint`, and each control's own knowledge under `kinds` by the install for it, below. A
 * kind says how its control is found on a sheet, `find`, and chosen, `choose` and `chosen`; and
 * where it differs from an input pictured alone, what is pictured, `target`, the text read, `text`,
 * what `set` changes first, `prepare`, and what else it must put back, `hold`. Runs in the page.
 */
function installForm() {
  const kinds = {}
  const fieldOf = (control) => control.closest('[data-formancy-part="field"]')
  const targetOf = (control, name) => kinds[name].target?.(control) ?? control
  const textOf = (control, name) => kinds[name].text?.(control) ?? null

  /** Each sheet's controls, by name, found once and kept: `set` changes the name that finds one. */
  let found = null
  function controlsOf() {
    found ??= [...document.querySelectorAll('[data-formancy-theme]')]
      .filter((sheet) => sheet.querySelector('[data-formancy-part="rating-step"]'))
      .map((sheet) => Object.fromEntries(Object.entries(kinds).map(([name, kind]) => [name, kind.find(sheet)])))
    return found
  }

  /** Everything `set` changes, as it was, and a function that puts it back. */
  function hold(names) {
    const sheets = [...document.querySelectorAll('[data-formancy-theme]')]
    const themes = sheets.map((sheet) => sheet.getAttribute('data-formancy-theme'))
    const controls = []
    const held = controlsOf().flatMap((sheet) =>
      names.flatMap((name) => {
        const control = sheet[name]
        if (control === null) return []
        controls.push(control)
        const [field, target] = [fieldOf(control), targetOf(control, name)]
        const [checked, disabled, part, state] = [
          control.checked,
          control.disabled,
          control.getAttribute('data-formancy-part'),
          field.getAttribute('data-state'),
        ]
        const own = kinds[name].hold?.(control)
        return [
          () => {
            control.checked = checked
            control.disabled = disabled
            if (part === null) control.removeAttribute('data-formancy-part')
            else control.setAttribute('data-formancy-part', part)
            if (state === null) field.removeAttribute('data-state')
            else field.setAttribute('data-state', state)
            for (const sibling of target.parentElement.children) sibling.style.visibility = ''
            own?.()
          },
        ]
      }),
    )
    return () => {
      if (controls.includes(document.activeElement)) document.activeElement.blur()
      for (const putBack of held) putBack()
      sheets.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
    }
  }

  globalThis.forcedChosen = { kinds, fieldOf, controlsOf, targetOf, textOf, hold }
}

/** Adds what puts a control in a cell, and says whether it is in it, to `forcedChosen`. Runs in the page. */
function installCells() {
  const { kinds, fieldOf } = globalThis.forcedChosen

  /** One control in one theme, state and value, as a theme reads them, the keyboard on it only in the keyboard state. */
  function set(name, control, { theme, state, chosen }, all) {
    for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
    kinds[name].prepare?.(control)
    control.disabled = state === 'disabled'
    fieldOf(control).setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
    if (state === 'with the keyboard on it') control.focus()
    else if (all.includes(document.activeElement)) document.activeElement.blur()
    kinds[name].choose(control, chosen)
    for (const animation of document.getAnimations()) animation.finish()
  }

  /** What was not as measured: the value, the state, the keyboard, or forced colours themselves. */
  function premisesOf(control, { state, chosen }, name) {
    const premises = []
    if (!matchMedia('(forced-colors: active)').matches) premises.push('forced colours are not active')
    if (kinds[name].chosen(control) !== chosen) premises.push(`it is not ${chosen ? '' : 'un'}chosen alone, so it was not the value measured`)
    if (state === 'with the keyboard on it' && !control.matches(':focus-visible')) premises.push('the keyboard on it does not show as :focus-visible')
    if (state !== 'with the keyboard on it' && control.matches(':focus')) premises.push('it has the keyboard on it, so it was not the state measured')
    if (control.disabled !== (state === 'disabled') || fieldOf(control).getAttribute('data-state') !== (state === 'invalid' ? 'invalid' : 'valid'))
      premises.push('its disabled or its field’s data-state is not the state measured')
    return premises
  }

  Object.assign(globalThis.forcedChosen, { set, premisesOf })
}

/** Adds what reads a control's paint, for the computed half, to `forcedChosen`. Runs in the page. */
function installPaint() {
  const { fieldOf, targetOf, textOf } = globalThis.forcedChosen

  /**
   * What an element paints, part by part, leaving out a part painted in the ground's colour, Canvas
   * or Field as the browser resolves them, or not at all: under forced colours a fill the system
   * replaced is the ground, and differs from nothing anybody sees.
   */
  function boxPaint(style, ground, prefix = '') {
    const shown = (colour) => !ground.includes(colour) && !/^rgba\(.*, 0\)$/.test(colour) && colour !== 'transparent'
    const paint = {}
    if (shown(style.backgroundColor)) paint[`${prefix}fill`] = style.backgroundColor
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && shown(style[`border${side}Color`]))
        paint[`${prefix}${side.toLowerCase()} edge`] = `${style[`border${side}Width`]} ${style[`border${side}Style`]} ${style[`border${side}Color`]}`
    }
    if (style.outlineStyle !== 'none' && shown(style.outlineColor))
      paint[`${prefix}outline`] = `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`
    return paint
  }

  /**
   * A control's paint: what is pictured, the `::before` and `::after` of an input that is seen, and
   * the colour of the text read. A colour or an edge, the means forced colours keep, and not a weight:
   * a bolder number changes only its strokes, about a line's worth of pixels in Blueprint's rating
   * step, at the edge of what the drawn half counts. And not what an input paints that lies unseen
   * over its label, as a rating step's does: the dot a theme draws on every radio is drawn there too,
   * and was read as chosen while nobody sees it.
   */
  function paintOf(control, name, ground) {
    const paint = boxPaint(getComputedStyle(targetOf(control, name)), ground)
    for (const pseudo of Number(getComputedStyle(control).opacity) > 0 ? ['::before', '::after'] : []) {
      const mark = getComputedStyle(control, pseudo)
      if (['none', 'normal'].includes(mark.content) || mark.display === 'none' || mark.scale === '0') continue
      Object.assign(paint, boxPaint(mark, ground, `${pseudo} `))
    }
    const text = textOf(control, name)
    if (text !== null) paint.text = getComputedStyle(text).color
    return paint
  }

  /** The edges a control's field paints, which is where Blueprint says invalid. */
  const fieldEdgesOf = (control, ground) => boxPaint(getComputedStyle(fieldOf(control)), ground)

  Object.assign(globalThis.forcedChosen, { paintOf, fieldEdgesOf })
}

/** The options a theme draws as a box or a circle: a radio option, a checkbox option, a matrix's radio. Runs in the page. */
function installOptions() {
  const { kinds } = globalThis.forcedChosen
  const option = (part, type) => ({
    find: (sheet) => sheet.querySelector(`[data-formancy-part="field"] [data-formancy-part="${part}"] input[type="${type}"]`),
    choose: (control, chosen) => (control.checked = chosen),
    chosen: (control) => control.checked,
  })
  kinds['radio option'] = option('radio-option', 'radio')
  kinds['checkbox option'] = option('checkbox-option', 'checkbox')
  kinds['matrix option'] = option('matrix-option', 'radio')
}

/**
 * The playground's toggle, as the switch it is and, its part name taken off, as the checkbox both
 * renderers draw for a checkbox field. Found by that name, before anything takes it off: the first
 * checkbox that is a field's own child is the repeater grid's. Runs in the page.
 */
function installSwitch() {
  const { kinds } = globalThis.forcedChosen
  const find = (sheet) => sheet.querySelector('[data-formancy-part="field"] > input[data-formancy-part="toggle"]')
  const choose = (control, chosen) => (control.checked = chosen)
  const chosen = (control) => control.checked
  kinds.checkbox = { find, choose, chosen, prepare: (control) => control.removeAttribute('data-formancy-part') }
  kinds.toggle = { find, choose, chosen, prepare: (control) => control.setAttribute('data-formancy-part', 'toggle') }
}

/**
 * A rating step: a label holding a radio nobody sees, laid over it, and the number. Chosen is the
 * label's `data-chosen`, which the renderer sets from its model, with the radio's `checked`; what is
 * pictured is the label, and the text read is the number. Runs in the page.
 */
function installRating() {
  const { kinds } = globalThis.forcedChosen
  const stepOf = (control) => control.closest('[data-formancy-part="rating-step"]')
  kinds['rating step'] = {
    find: (sheet) => sheet.querySelector('[data-formancy-part="field"] [data-formancy-part="rating-step"] input[type="radio"]'),
    target: stepOf,
    text: (control) => stepOf(control).querySelector('[data-formancy-part="rating-label"]'),
    choose(control, chosen) {
      control.checked = chosen
      for (const step of stepOf(control).parentElement.children) {
        if (step === stepOf(control) && chosen) step.setAttribute('data-chosen', 'true')
        else step.removeAttribute('data-chosen')
      }
    },
    // Chosen only where the two agree and no other step says it is.
    chosen: (control) =>
      control.checked === stepOf(control).hasAttribute('data-chosen') &&
      [...stepOf(control).parentElement.children].every((step) => step === stepOf(control) || !step.hasAttribute('data-chosen'))
        ? control.checked
        : null,
    hold(control) {
      const steps = [...stepOf(control).parentElement.children]
      const was = steps.map((step) => step.getAttribute('data-chosen'))
      return () => steps.forEach((step, at) => (was[at] === null ? step.removeAttribute('data-chosen') : step.setAttribute('data-chosen', was[at])))
    },
  }
}

/** The computed half: each control's paint, and its field's edges, at rest, disabled and invalid, chosen and not, in each theme. Runs in the page. */
function measure({ themes, names }) {
  const { controlsOf, hold, set, premisesOf, paintOf, fieldEdgesOf } = globalThis.forcedChosen
  const system = Object.fromEntries(
    ['Canvas', 'Field', 'GrayText', 'Highlight', 'HighlightText'].map((colour) => {
      const probe = document.createElement('i')
      probe.style.backgroundColor = colour
      document.body.append(probe)
      const resolved = getComputedStyle(probe).backgroundColor
      probe.remove()
      return [colour, resolved]
    }),
  )
  const ground = [system.Canvas, system.Field]
  const found = controlsOf()
  const putBack = hold(names)
  const all = found.flatMap((sheet) => names.map((name) => sheet[name]))
  const measured = []
  try {
    for (const theme of themes) {
      found.forEach((sheet, at) => {
        for (const name of names) {
          const control = sheet[name]
          if (control === null) continue
          const readings = {}
          for (const state of ['at rest', 'disabled', 'invalid']) {
            for (const chosen of [false, true]) {
              set(name, control, { theme, state, chosen }, all)
              readings[`${state} ${chosen ? 'on' : 'off'}`] = {
                paint: paintOf(control, name, ground),
                field: fieldEdgesOf(control, ground),
                premises: premisesOf(control, { state, chosen }, name),
              }
            }
          }
          measured.push({ theme, sheet: at, name, readings })
        }
      })
    }
  } finally {
    putBack()
  }
  return { found: found.map((sheet) => names.filter((name) => sheet[name] !== null)), measured, system }
}

/** The pictures each control is drawn in: chosen and not at rest, and, but for the switch, in each state. */
function cellsOf(name) {
  const rest = [false, true].map((chosen) => ({ state: 'at rest', chosen }))
  if (name === 'toggle') return rest
  return [...rest, ...STATES.flatMap((state) => (state === STATES[0] ? [true] : [false, true]).map((chosen) => ({ state, chosen })))]
}

/** Each control drawn in each theme, state and value, every one put back as it was, with the jobs that read the pictures. */
async function draw(page, { themes, found }) {
  const putBack = await page.evaluateHandle((names) => globalThis.forcedChosen.hold(names), CONTROLS)
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (const [at, names] of found.entries()) {
      for (const name of names) {
        for (const theme of themes) {
          for (const { state, chosen } of cellsOf(name)) {
            const key = `${theme} ${String(at)} ${name} ${state} ${chosen ? 'on' : 'off'}`
            const shape = name === 'toggle' ? 'pill' : 'box'
            const cell = { theme, state, chosen }
            const { shot, lost, size, box, text } = await shoot(page, { api: 'forcedChosen', at, name, cell, names: CONTROLS, around: AROUND })
            shots[key] = shot
            if (lost.length > 0) premises.set(key, lost)
            // The number's ink, chosen and not, in the pictures at rest.
            if (state === 'at rest' && text) jobs.push({ key: `${key} ink`, shot: key, text })
            if (state === 'at rest' && !chosen) continue
            jobs.push({
              key,
              // Chosen at rest against not chosen; a state against chosen, or not, at rest.
              against: `${theme} ${String(at)} ${name} at rest ${state === 'at rest' ? 'off' : chosen ? 'on' : 'off'}`,
              shape,
              box,
              line: lineAlong(shape, size),
            })
          }
        }
      }
    }
  } finally {
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return { shots, jobs: new Map(jobs.map((job) => [job.key, job])), premises }
}

/** What was lost while a cell's pictures, or the ones they are read against, were taken. */
function premiseProblems(premises, job, reading) {
  const found = [job.key, job.against ?? job.shot].flatMap((key) => (premises.has(key) ? [`${key}: ${premises.get(key).join(', ')}`] : []))
  if (reading?.moved === true) found.push('it moved between its picture and the one it is read against')
  return found
}

/** Whether chosen is seen: as many pixels changed by 2:1 as a line along one side has. */
function chosenProblems(reading, job, margins) {
  const line = job.line.top
  margins.chosen.push({ value: reading.changed / line, where: job.key })
  if (reading.changed >= line) return []
  return [
    `${String(reading.changed)} pixels change from not chosen by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: chosen is not seen`,
  ]
}

/** Whether the keyboard on a chosen control changes every side of it by 3:1. */
function focusProblems(reading, job, margins) {
  for (const side of Object.keys(job.line)) margins.focus.push({ value: reading.sides[side] / job.line[side], where: `${job.key}, ${side}` })
  const short = Object.keys(job.line).filter((side) => reading.sides[side] < job.line[side])
  if (short.length === 0) return []
  const each = short.map((side) => `${String(reading.sides[side])} at the ${side} by ${String(FOCUS)}:1, under a line along it, ${job.line[side].toFixed(0)}`)
  return [`${each.join(', ')}: the keyboard on it is not seen all the way round`]
}

/**
 * Whether disabled or invalid is seen on a chosen control, or, where it is named as drawn fainter,
 * that it still is; and whether being chosen hides what it shows on one not chosen.
 */
function stateProblems({ on, off }, job, margins, { state, faint }) {
  const found = []
  const line = job.line.top
  if (faint !== undefined) {
    if (on.changed >= line)
      found.push(
        `${String(on.changed)} pixels change by ${String(STATE)}:1, a line along a side, where it is named as fainter, ${faint}: take it off that list`,
      )
  } else {
    margins.seen.push({ value: on.changed / line, where: job.key })
    if (on.changed < line)
      found.push(
        `${String(on.changed)} pixels change from chosen at rest by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: being ${state} is not seen`,
      )
  }
  if (off.changed > 0) {
    margins.plainly.push({ value: on.changed / (off.changed * PLAINLY), where: job.key })
    if (on.changed < off.changed * PLAINLY)
      found.push(`${String(on.changed)} pixels change on, ${String(off.changed)} off: being chosen hides that it is ${state}`)
  }
  return found
}

/** One control's states on a chosen control, in one theme, as drawn. */
function stateChecks({ results, jobs, premises, margins, check }, { where, named, name, theme }) {
  for (const state of STATES) {
    const job = jobs.get(`${where} ${state} on`)
    const reading = { on: results[job.key], off: results[`${where} ${state} off`] }
    const problems = premiseProblems(premises, job, reading.on)
    if (state === STATES[0]) {
      if (problems.length === 0) problems.push(...focusProblems(reading.on, job, margins))
      check(`${named} chosen, ${state}, is seen all the way round`, problems.join('; ') || null)
      continue
    }
    problems.push(...premiseProblems(premises, jobs.get(`${where} ${state} off`), reading.off))
    const faint = UNDRAWN[`${name} ${state}`] ?? FAINT[`${theme} ${state}`]
    if (faint !== undefined)
      console.log(`  skip  ${named} chosen, ${state}: not read in pixels, ${faint}; its strongest change ${reading.on.strongest?.toFixed(2) ?? '–'}:1`)
    if (problems.length === 0) problems.push(...stateProblems(reading, job, margins, { state, faint }))
    check(`${named} chosen, ${state}, ${faint === undefined ? 'is seen' : 'is drawn no plainer than named'}`, problems.join('; ') || null)
  }
}

/** Draws every cell, reads the pictures, and checks each, printing what it does not read and the smallest margins. */
async function drawnChecks(browser, page, { themes, found, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, { themes, found })
  const results = await readPictures(browser, { shots, jobs: [...jobs.values()] })
  const margins = { chosen: [], legible: [], focus: [], seen: [], plainly: [] }
  for (const [at, names] of found.entries()) {
    for (const name of names) {
      for (const theme of themes) {
        const where = `${theme} ${String(at)} ${name}`
        const named = `${theme}, ${renderer(at)}’s ${name}, under forced colours, as drawn,`
        const chosen = jobs.get(`${where} at rest on`)
        const lost = premiseProblems(premises, chosen, results[chosen.key])
        check(`${named} is seen chosen`, (lost.length > 0 ? lost : chosenProblems(results[chosen.key], chosen, margins)).join('; ') || null)
        if (LEGIBLE.includes(name)) {
          const [on, off] = ['on', 'off'].map((value) => jobs.get(`${where} at rest ${value} ink`))
          const lost = [on, off].flatMap((job) => (job === undefined ? [] : premiseProblems(premises, job)))
          const { problems, margin } = lost.length > 0 ? { problems: lost } : legibility({ on: on && results[on.key], off: off && results[off.key] })
          if (margin !== undefined) margins.legible.push({ value: margin, where: `${where} at rest` })
          check(`${named} chosen, its text can be read`, problems.join('; ') || null)
        }
        if (name !== 'toggle') stateChecks({ results, jobs, premises, margins, check }, { where, named, name, theme })
      }
    }
  }
  // A name kept for a theme, a control or a state nobody measures any more is kept for nothing.
  const stale = [
    ...Object.keys(FAINT).filter((cell) => !themes.some((theme) => STATES.some((state) => cell === `${theme} ${state}`))),
    ...Object.keys(UNDRAWN).filter((cell) => !STATED.some((name) => STATES.some((state) => cell === `${name} ${state}`))),
  ]
  check('every cell named as drawn fainter under forced colours is one measured', stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
  console.log(`  smallest margins: ${smallestMargins(margins)}`)
}

/** What of a chosen control's fill and text is not the system's pair, asked by name: another pair drawn legibly passes the rest. */
function pairProblems({ fill, text }, { Highlight, HighlightText }) {
  const found = []
  if (fill !== Highlight) found.push(`its fill is ${fill ?? 'the ground’s'}, not the system's Highlight, ${Highlight}`)
  if (text !== HighlightText) found.push(`its text is ${text ?? 'not found'}, not the system's HighlightText, ${HighlightText}`)
  return found.join('; ') || null
}

/** The computed half's questions of one control in one theme. */
function computedProblems({ readings, name }, system) {
  const lost = (state) => ['off', 'on'].flatMap((value) => readings[`${state} ${value}`].premises.map((premise) => `${state} ${value}, ${premise}`))
  const chosen = lost('at rest')
  const { off, on } = { off: readings['at rest off'].paint, on: readings['at rest on'].paint }
  // Something chosen paints that not chosen does not paint so; not merely something that differs.
  if (chosen.length === 0 && !Object.entries(on).some(([part, paint]) => off[part] !== paint)) {
    chosen.push(
      `chosen paints ${
        Object.entries(on)
          .map(([part, paint]) => `${part} ${paint}`)
          .join(', ') || 'nothing'
      } on the ground, all of which not chosen paints`,
    )
  }
  /*
   * Disabled, a box, a circle or a switch is painted in the system's colour for it, GrayText,
   * every part of it, chosen and not: the fill and the muted text that say it in a theme's colours
   * are replaced, and a switch that is on kept the Highlight that says on as if it were live.
   */
  const grey = GREYED.includes(name) ? lost('disabled') : null
  for (const value of grey === null ? [] : ['off', 'on']) {
    const paint = Object.entries(readings[`disabled ${value}`].paint)
    if (!paint.some(([part]) => part.endsWith('edge'))) grey.push(`${value}, it paints no edge`)
    for (const [part, colour] of paint.filter(([, colour]) => !colour.endsWith(system.GrayText)))
      grey.push(`${value}, its ${part} is ${colour}, not the system's GrayText, ${system.GrayText}`)
  }
  return { chosen, grey }
}

/** The computed half: chosen paints what not chosen does not, disabled is GrayText, and a field says invalid on its edge where named. */
async function computedChecks(page, { themes, check, renderer }) {
  for (const install of [installForm, installCells, installPaint, installOptions, installSwitch, installRating]) await page.evaluate(install)
  const { found, measured, system } = await page.evaluate(measure, { themes, names: CONTROLS })
  check(
    `both renderers draw ${CONTROLS.join(', ')} on the playground`,
    found.length === 2 && found.every((names) => names.length === CONTROLS.length)
      ? null
      : `${found.map((names, at) => `sheet ${String(at)}: ${names.join(', ') || 'none'}`).join('; ') || 'no sheet'}, expected all of them on each of two`,
  )
  for (const entry of measured) {
    const { theme, sheet, name, readings } = entry
    const named = `${theme}, ${renderer(sheet)}’s ${name}, under forced colours,`
    const { chosen, grey } = computedProblems(entry, system)
    check(`${named} is painted chosen`, chosen.join('; ') || null)
    if (grey !== null) check(`${named} is painted disabled in GrayText, chosen and not`, grey.join('; ') || null)
    if (LEGIBLE.includes(name))
      check(`${named} chosen, is the system's Highlight with its text in HighlightText`, pairProblems(readings['at rest on'].paint, system))
    // Once a sheet, by the field of its radio option: whether the field says invalid on its edge.
    if (name !== CONTROLS[0]) continue
    const [rest, invalid] = [readings['at rest off'].field, readings['invalid off'].field]
    const edges = Object.entries(invalid).filter(([part, paint]) => part.endsWith('edge') && rest[part] !== paint)
    const said = EDGED.includes(theme)
    check(
      `${named} its field says invalid with an edge of its own ${said ? 'as' : 'only where'} named`,
      edges.length > 0 === said
        ? null
        : said
          ? `its field paints no edge invalid that it does not valid: take ${theme} off EDGED`
          : `its field paints ${edges.map(([part, paint]) => `${part} ${paint}`).join(', ')} invalid and not valid: add ${theme} to EDGED`,
    )
  }
  return found
}

export async function checkForcedChosen(browser, url, check) {
  console.log('\na chosen control under forced colours in every theme, its text, the keyboard on it and disabled — 1180×820')
  const themes = themeNames()
  check('the themes are found, so there is something to put on the form', themes.length > 1 ? null : `${String(themes.length)} themes found`)
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    // Both renderers' ratings, not the first: Angular mounts from an effect after React's commit.
    await page
      .waitForFunction(() => document.querySelectorAll('[data-formancy-theme] [data-formancy-part="rating-step"]').length >= 2 * 11, null, { timeout: 30_000 })
      .catch(() => undefined)
    await page.emulateMedia({ forcedColors: 'active' })
    const renderer = (sheet) => (sheet === 0 ? 'React' : 'Angular')
    const found = await computedChecks(page, { themes, check, renderer })
    await drawnChecks(browser, page, { themes, found, check, renderer })
  } finally {
    await page.close()
  }
}
