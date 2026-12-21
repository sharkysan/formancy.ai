import { FOCUS, STATE, installReader, lineAlong } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * Under forced colours a chosen control is seen as chosen, in every shipped theme, on both
 * renderers' sheets; and with the keyboard on it, or disabled, it shows that too.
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
 * release, on the markup the renderers draw today: the radio from 0.2.0, the first to draw one, and
 * the rating step from 0.4.0, the first to draw one, through 0.15.0 (hazard D7c). jsdom resolves no
 * media query, so the question is asked here, under Playwright's `forcedColors: 'active'`.
 *
 * Computed values first: under forced colours the browser reports the colours it paints, so a
 * chosen control is asked to differ from one not chosen in a part painted in a colour other than
 * the ground it stands on, its own fill, edge and outline, its `::before` and `::after` where they
 * are drawn, and a rating step's number's colour. Then what is drawn, since a computed value that
 * differs is not a difference anybody sees (0277), by the thresholds `seen-in-pixels.mjs` holds for
 * every check that reads a control's pixels: chosen changes, by 2:1, at least as many pixels as a
 * line a pixel wide along one side of the control has, against the same control not chosen; the
 * keyboard on a chosen one changes every side by 3:1 over such a line; and disabled and invalid
 * change a chosen one by 2:1 over a line along a side, and at least half as many pixels as they
 * change one not chosen.
 *
 * Invalid has no system colour, so under forced colours it is said by the field's message in words.
 * Disabled has one, GrayText, which a box and a circle and their marks are asked to be painted in,
 * chosen and not; but the palette Chromium emulates sets it nearer its text colour than 2:1, a dark
 * red beside black, so no pixel changes by 2:1 however it is drawn, and the computed half holds it.
 * Each theme is named in `FAINT` for both, with the reason; a rating step draws neither disabled
 * nor invalid in any colours, which is named in `UNDRAWN` and recorded in risks and debt. Each
 * fails once it is drawn plainly. The switch is asked only whether on is seen: its states under
 * forced colours are `toggle-seen-browser-test.mjs`'s. The checkbox is the playground's toggle with
 * its part name taken off, the markup both renderers draw for a checkbox field, as
 * `checked-browser-test.mjs` reads it. Left to right only, and not under the pointer, as there.
 */

/** The controls a theme draws chosen, by the name each is printed under. */
const CONTROLS = ['radio option', 'checkbox option', 'checkbox', 'matrix option', 'rating step', 'toggle']

/** The states a chosen control is drawn in besides at rest. Not the switch's, which are D7b's. */
const STATES = ['with the keyboard on it', 'disabled', 'invalid']
const STATED = CONTROLS.filter((name) => name !== 'toggle')

/** The room around a control drawn with it: an outline and its offset. */
const AROUND = 8

/** How much of what a state changes on a control not chosen it must change on a chosen one. */
const PLAINLY = 0.5

/** How many times a picture is taken before the premises it lost are reported. */
const ATTEMPTS = 3

/**
 * A state each theme draws fainter than the rest are held to under forced colours, with the reason.
 * Each fails once it is drawn plainly on a chosen control.
 */
const WORDS = 'no system colour says invalid, so the field’s message says it, in words'
const GREY = 'drawn in the system’s GrayText, which the emulated palette sets nearer its text colour than 2:1, so the computed half holds it in GrayText'
const FAINT = {
  'pop invalid': WORDS,
  'blueprint invalid': WORDS,
  'dusk invalid': WORDS,
  'paper invalid': WORDS,
  'pop disabled': GREY,
  'blueprint disabled': GREY,
  'dusk disabled': GREY,
}

/** A state a control draws in no colours at all, in any theme. Each fails once it is drawn plainly. */
const UNDRAWN = {
  'rating step disabled': 'a rating step draws no disabled in any colours, recorded in risks and debt',
  'rating step invalid': 'a rating step draws no invalid in any colours, recorded in risks and debt',
}

/** Puts the functions that find and set the controls on the page, as `forcedChosen`. Runs in the page. */
function install() {
  /**
   * Each sheet's controls, by name, found once and kept: the toggle by its part name, which `set`
   * takes off to make it the checkbox.
   */
  let found = null
  function controlsOf() {
    found ??= [...document.querySelectorAll('[data-formancy-theme]')]
      .filter((sheet) => sheet.querySelector('[data-formancy-part="rating-step"]'))
      .map((sheet) => {
        const one = (selector) => sheet.querySelector(`[data-formancy-part="field"] ${selector}`)
        const toggle = one('> input[data-formancy-part="toggle"]')
        return {
          'radio option': one('[data-formancy-part="radio-option"] input[type="radio"]'),
          'checkbox option': one('[data-formancy-part="checkbox-option"] input[type="checkbox"]'),
          checkbox: toggle,
          'matrix option': one('[data-formancy-part="matrix-option"] input[type="radio"]'),
          'rating step': one('[data-formancy-part="rating-step"] input[type="radio"]'),
          toggle,
        }
      })
    return found
  }

  /** What is pictured: a rating step's label, whose input lies over it unseen, or the input. */
  const targetOf = (control) => control.closest('[data-formancy-part="rating-step"]') ?? control
  const fieldOf = (control) => control.closest('[data-formancy-part="field"]')

  /** Everything `set` changes, as it was, and a function that puts it back. */
  function hold(names) {
    const controls = [...new Set(controlsOf().flatMap((sheet) => names.map((name) => sheet[name])))].filter((control) => control !== null)
    const sheets = [...document.querySelectorAll('[data-formancy-theme]')]
    const themes = sheets.map((sheet) => sheet.getAttribute('data-formancy-theme'))
    const held = controls.map((control) => ({
      control,
      checked: control.checked,
      disabled: control.disabled,
      part: control.getAttribute('data-formancy-part'),
      state: fieldOf(control).getAttribute('data-state'),
      chosen: [...targetOf(control).parentElement.children].map((each) => each.getAttribute('data-chosen')),
    }))
    return () => {
      if (controls.includes(document.activeElement)) document.activeElement.blur()
      for (const { control, checked, disabled, part, state, chosen } of held) {
        control.checked = checked
        control.disabled = disabled
        if (part === null) control.removeAttribute('data-formancy-part')
        else control.setAttribute('data-formancy-part', part)
        if (state === null) fieldOf(control).removeAttribute('data-state')
        else fieldOf(control).setAttribute('data-state', state)
        ;[...targetOf(control).parentElement.children].forEach((each, at) => {
          each.style.visibility = ''
          if (chosen[at] === null) each.removeAttribute('data-chosen')
          else each.setAttribute('data-chosen', chosen[at])
        })
      }
      sheets.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
    }
  }

  /**
   * One control in one theme, state and value, as a theme reads them: the toggle's part name on or
   * off, its field's `data-state`, its `disabled` and `checked`, a rating step's `data-chosen`, and
   * the keyboard on it only in the keyboard state.
   */
  function set(name, control, { theme, state, chosen }, all) {
    for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
    if (name === 'checkbox') control.removeAttribute('data-formancy-part')
    if (name === 'toggle') control.setAttribute('data-formancy-part', 'toggle')
    control.disabled = state === 'disabled'
    fieldOf(control).setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
    if (state === 'with the keyboard on it') control.focus()
    else if (all.includes(document.activeElement)) document.activeElement.blur()
    control.checked = chosen
    const target = targetOf(control)
    if (target !== control) {
      for (const each of target.parentElement.children) {
        if (each === target && chosen) each.setAttribute('data-chosen', 'true')
        else each.removeAttribute('data-chosen')
      }
    }
    for (const animation of document.getAnimations()) animation.finish()
  }

  /** What was not as measured: the value, the state, the keyboard, or forced colours themselves. */
  function premisesOf(control, { state, chosen }) {
    const premises = []
    const target = targetOf(control)
    if (!matchMedia('(forced-colors: active)').matches) premises.push('forced colours are not active')
    if (control.checked !== chosen || (target !== control && target.hasAttribute('data-chosen') !== chosen))
      premises.push(`it is ${chosen ? 'not ' : ''}chosen, so it was not the value measured`)
    if (state === 'with the keyboard on it' && !control.matches(':focus-visible')) premises.push('the keyboard on it does not show as :focus-visible')
    if (state !== 'with the keyboard on it' && control.matches(':focus')) premises.push('it has the keyboard on it, so it was not the state measured')
    if (control.disabled !== (state === 'disabled') || fieldOf(control).getAttribute('data-state') !== (state === 'invalid' ? 'invalid' : 'valid'))
      premises.push('its disabled or its field’s data-state is not the state measured')
    return premises
  }

  /**
   * What is painted, part by part, leaving out a part painted in the ground's colour, Canvas or Field
   * as the browser resolves them, or not at all: under forced colours a fill the system replaced is
   * the ground, and differs from nothing anybody sees. A colour or an edge, the means forced colours
   * keep, and not a weight: a bolder number changes only its strokes, about a line's worth of pixels
   * in Blueprint's rating step, at the edge of what the drawn half counts. And not what an input
   * paints that lies unseen over its label, as a rating step's does: the dot a theme draws on every
   * radio is drawn there too, and read as chosen, while nobody sees it.
   */
  function paintOf(control, ground) {
    const shown = (colour) => !ground.includes(colour) && !/^rgba\(.*, 0\)$/.test(colour) && colour !== 'transparent'
    const paint = {}
    const box = (prefix, style) => {
      if (shown(style.backgroundColor)) paint[`${prefix}fill`] = style.backgroundColor
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && shown(style[`border${side}Color`]))
          paint[`${prefix}${side.toLowerCase()} edge`] = `${style[`border${side}Width`]} ${style[`border${side}Style`]} ${style[`border${side}Color`]}`
      }
    }
    const target = targetOf(control)
    const style = getComputedStyle(target)
    box('', style)
    if (style.outlineStyle !== 'none' && shown(style.outlineColor)) paint.outline = `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`
    for (const pseudo of Number(getComputedStyle(control).opacity) > 0 ? ['::before', '::after'] : []) {
      const mark = getComputedStyle(control, pseudo)
      if (['none', 'normal'].includes(mark.content) || mark.display === 'none' || mark.scale === '0') continue
      box(`${pseudo} `, mark)
    }
    const number = target.querySelector('[data-formancy-part="rating-label"]')
    if (number !== null) paint.number = getComputedStyle(number).color
    return paint
  }

  globalThis.forcedChosen = { controlsOf, targetOf, hold, set, premisesOf, paintOf }
}

/** The computed half: each control's paint not chosen and chosen at rest, in each theme. Runs in the page. */
function measure({ themes, names }) {
  const { controlsOf, hold, set, premisesOf, paintOf } = globalThis.forcedChosen
  const system = Object.fromEntries(
    ['Canvas', 'Field', 'FieldText', 'GrayText'].map((colour) => {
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
          for (const state of ['at rest', 'disabled']) {
            for (const chosen of [false, true]) {
              set(name, control, { theme, state, chosen }, all)
              readings[`${state} ${chosen ? 'on' : 'off'}`] = { paint: paintOf(control, ground), premises: premisesOf(control, { state, chosen }) }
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

/**
 * One control alone, the rest of what holds it hidden, in one theme, state and value, settled, with
 * its box and whether the window shows it at its middle. Runs in the page.
 */
async function put({ at, name, theme, state, chosen, AROUND, names }) {
  const { controlsOf, targetOf, set } = globalThis.forcedChosen
  const found = controlsOf()
  const control = found[at][name]
  const target = targetOf(control)
  const all = found.flatMap((sheet) => names.map((each) => sheet[each]))
  for (const sibling of target.parentElement.children) sibling.style.visibility = sibling === target ? '' : 'hidden'
  for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
  void target.getBoundingClientRect()
  await document.fonts.ready
  set(name, control, { theme, state, chosen }, all)
  // Scrolled only when it does not fit or something else is drawn at its middle, so a state that
  // thickens an edge does not move it between its picture and the one it is compared with.
  const shown = () => {
    const { top, left, bottom, right } = target.getBoundingClientRect()
    const fits = top >= AROUND && left >= AROUND && bottom <= innerHeight - AROUND && right <= innerWidth - AROUND
    return fits && target.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
  }
  if (!shown()) target.scrollIntoView({ block: 'center', behavior: 'instant' })
  const { x, y, width, height } = target.getBoundingClientRect()
  return { x, y, width, height, radius: parseFloat(getComputedStyle(target).borderTopLeftRadius), shown: shown() }
}

/** Whether the control is still as its picture was taken, and where. Runs in the page. */
function still({ at, name, state, chosen, box }) {
  const { controlsOf, targetOf, premisesOf } = globalThis.forcedChosen
  const control = controlsOf()[at][name]
  const { x, y } = targetOf(control).getBoundingClientRect()
  const moved =
    Math.abs(x - box.x) > 0.5 || Math.abs(y - box.y) > 0.5 ? [`it moved from ${box.x.toFixed(1)},${box.y.toFixed(1)} to ${x.toFixed(1)},${y.toFixed(1)}`] : []
  return [...premisesOf(control, { state, chosen }), ...moved]
}

/** Each picture against the one it is compared with, by `seen-in-pixels.mjs`. Runs in a page of its own. */
async function analyse({ shots, jobs }) {
  const { picture, changes } = globalThis.seenInPixels
  const results = {}
  for (const job of jobs) {
    const shown = await picture(shots[job.key])
    const against = await picture(shots[job.against])
    results[job.key] =
      shown.width === against.width && shown.height === against.height ? changes(shown, against, { shape: job.shape, box: job.box }) : { moved: true }
  }
  return results
}

/** The pictures each control is drawn in: chosen and not at rest, and in each state unless it is the switch. */
function cellsOf(name) {
  const rest = [false, true].map((chosen) => ({ state: 'at rest', chosen }))
  if (name === 'toggle') return rest
  return [...rest, ...STATES.flatMap((state) => (state === STATES[0] ? [true] : [false, true]).map((chosen) => ({ state, chosen })))]
}

/** Each control drawn in each theme, state and value, every one put back as it was. */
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
            // The renderer owns `checked` and puts it back when it draws the form again, so a picture
            // whose premises were lost is taken again, as `checked-browser-test.mjs` does.
            let box, clip, lost
            for (let attempt = 0; attempt < ATTEMPTS && (lost === undefined || lost.length > 0); attempt++) {
              box = await page.evaluate(put, { at, name, theme, state, chosen, AROUND, names: CONTROLS })
              clip = { x: Math.floor(box.x) - AROUND, y: Math.floor(box.y) - AROUND }
              clip.width = Math.ceil(box.x + box.width) + AROUND - clip.x
              clip.height = Math.ceil(box.y + box.height) + AROUND - clip.y
              shots[key] = (await page.screenshot({ clip })).toString('base64')
              lost = await page.evaluate(still, { at, name, state, chosen, box })
              if (!box.shown) lost.push('something else is drawn where it is, so its picture is not of it')
            }
            if (lost.length > 0) premises.set(key, lost)
            if (state === 'at rest' && !chosen) continue
            const origin = { x: box.x - clip.x, y: box.y - clip.y }
            const shape = name === 'toggle' ? 'pill' : 'box'
            jobs.push({
              key,
              // Chosen at rest against not chosen; a state against chosen, or not, at rest.
              against: `${theme} ${String(at)} ${name} at rest ${state === 'at rest' ? 'off' : chosen ? 'on' : 'off'}`,
              shape,
              box: { left: origin.x, top: origin.y, right: origin.x + box.width, bottom: origin.y + box.height },
              line: lineAlong(shape, box),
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

/** The smallest of some readings, with where it was read, for the log. */
function least(readings) {
  return readings.reduce((low, reading) => (low === null || reading.value < low.value ? reading : low), null)
}

/** What was lost while a cell's pictures, or the ones they are read against, were taken. */
function premiseProblems(premises, job, reading) {
  const found = [job.key, job.against].flatMap((key) => (premises.has(key) ? [`${key}: ${premises.get(key).join(', ')}`] : []))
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

/** Draws every cell, reads the pictures, and checks each, printing what it does not read and the smallest margins. */
async function drawnChecks(browser, page, { themes, found, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, { themes, found })
  const reader = await browser.newPage()
  let results
  try {
    await reader.evaluate(installReader, { FOCUS, STATE })
    results = await reader.evaluate(analyse, { shots, jobs: [...jobs.values()] })
  } finally {
    await reader.close()
  }
  const margins = { chosen: [], focus: [], seen: [], plainly: [] }
  for (const [at, names] of found.entries()) {
    for (const name of names) {
      for (const theme of themes) {
        const where = `${theme} ${String(at)} ${name}`
        const named = `${theme}, ${renderer(at)}’s ${name}, under forced colours, as drawn,`
        const chosen = jobs.get(`${where} at rest on`)
        const lost = premiseProblems(premises, chosen, results[chosen.key])
        check(`${named} is seen chosen`, (lost.length > 0 ? lost : chosenProblems(results[chosen.key], chosen, margins)).join('; ') || null)
        if (name === 'toggle') continue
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
    }
  }
  // A name kept for a theme, a control or a state nobody measures any more is kept for nothing.
  const stale = [
    ...Object.keys(FAINT).filter((cell) => !themes.some((theme) => STATES.some((state) => cell === `${theme} ${state}`))),
    ...Object.keys(UNDRAWN).filter((cell) => !STATED.some((name) => STATES.some((state) => cell === `${name} ${state}`))),
  ]
  check('every cell named as drawn fainter under forced colours is one measured', stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
  const smallest = Object.entries(margins).map(([asked, list]) => {
    const low = least(list)
    return `${asked} ${low === null ? 'not read' : `${low.value.toFixed(2)}× at ${low.where}`}`
  })
  console.log(`  smallest margins: ${smallest.join('; ')}`)
}

/** The computed half: chosen differs from not chosen in a part painted in other than the ground. */
async function computedChecks(page, { themes, check, renderer }) {
  await page.evaluate(install)
  const { found, measured, system } = await page.evaluate(measure, { themes, names: CONTROLS })
  check(
    `both renderers draw ${CONTROLS.join(', ')} on the playground`,
    found.length === 2 && found.every((names) => names.length === CONTROLS.length)
      ? null
      : `${found.map((names, at) => `sheet ${String(at)}: ${names.join(', ') || 'none'}`).join('; ') || 'no sheet'}, expected all of them on each of two`,
  )
  for (const { theme, sheet, name, readings } of measured) {
    const lost = (state) => ['off', 'on'].flatMap((value) => readings[`${state} ${value}`].premises.map((premise) => `${state} ${value}, ${premise}`))
    const problems = lost('at rest')
    const { off, on } = { off: readings['at rest off'].paint, on: readings['at rest on'].paint }
    const parts = [...new Set([...Object.keys(off), ...Object.keys(on)])]
    if (problems.length === 0 && parts.every((part) => off[part] === on[part])) {
      problems.push(
        `chosen paints ${
          Object.entries(on)
            .map(([part, paint]) => `${part} ${paint}`)
            .join(', ') || 'nothing'
        } on the ground, as not chosen does`,
      )
    }
    check(`${theme}, ${renderer(sheet)}’s ${name}, under forced colours, is painted chosen`, problems.join('; ') || null)
    /*
     * Disabled, a box or a circle and its mark are painted in the system's colour for it, GrayText,
     * chosen and not: the fill and the muted text that say it are replaced. Not the switch, whose
     * states under forced colours are D7b's, nor a rating step, which draws none in any colours.
     */
    if (!STATED.includes(name) || UNDRAWN[`${name} disabled`] !== undefined) continue
    const grey = lost('disabled')
    for (const value of ['off', 'on']) {
      const edges = Object.entries(readings[`disabled ${value}`].paint).filter(([part]) => part.endsWith('edge'))
      const other = edges.filter(([, paint]) => !paint.endsWith(system.GrayText))
      if (edges.length === 0) grey.push(`${value}, it paints no edge`)
      for (const [part, paint] of other) grey.push(`${value}, its ${part} is ${paint}, not the system's GrayText, ${system.GrayText}`)
    }
    check(`${theme}, ${renderer(sheet)}’s ${name}, under forced colours, is painted disabled in GrayText, chosen and not`, grey.join('; ') || null)
  }
  return found
}

export async function checkForcedChosen(browser, url, check) {
  console.log('\na chosen control under forced colours in every theme, with the keyboard on it and disabled — 1180×820')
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
