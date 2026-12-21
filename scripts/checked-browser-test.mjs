import { readPictures, shoot, smallestMargins } from './control-pictures.mjs'
import { edgeProblems, keptProblems } from './disabled-and-invalid.mjs'
import { chosenProblems, faintOf, focusProblems, lineAlong, printFaint, seenProblems, staleFaint } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * A checkbox or radio, chosen and not, shows that it is disabled, that it is invalid, that it is both
 * at once, and that the keyboard is on it, in every shipped theme, on both renderers' sheets.
 *
 * Each theme draws the two itself (`appearance: none`). Pop, Blueprint and Dusk say chosen on the box
 * with a rule of their own, `input:is([type='checkbox'], [type='radio']):checked`, which weighs a
 * field, three attributes and an element: (0,4,1). A field's disabled, invalid and keyboard rules
 * reach every control in it through `:is(input, select, textarea, …)` and weigh (0,4,0). So wherever
 * `:checked` set what one of them sets, a chosen control stood above that rule and hid what it says:
 * in Blueprint and Dusk a chosen checkbox or radio that was disabled or invalid was painted exactly
 * as an enabled, valid one; in Pop it kept the state's shadow and lost its fill; and in Dusk the glow
 * `:checked` draws took the place of the focus ring, so the keyboard on a chosen one changed nothing
 * at all, which WCAG 2.4.7 does not allow. Paper draws its mark in `::before`, which no field rule
 * reaches, and showed each state. Measured in Chromium on the stylesheets of every release, on the
 * markup the renderers draw today: so from 0.2.0, the first to draw the two, through 0.15.0 (hazard
 * D7c). jsdom applies no CSS, so the question is asked here.
 *
 * And a control both disabled and invalid was painted pixel for pixel as one only invalid in Pop,
 * chosen or not, and in Blueprint where it was not chosen, measured the same way through the same
 * releases: the field's rules for the two weigh the same, and invalid's comes later. So the two
 * together are read against each alone, as well as against at rest, as the rating step's check
 * reads them.
 *
 * Computed values first. Disabled, invalid and the two together are each painted otherwise than at
 * rest, and the two together otherwise than either alone, off against off and on against on; and
 * whatever part of the control a state changes off from what it is read against, its fill, an edge
 * or its shadow, it changes on too, though not necessarily to the same colour, since a chosen
 * control still has to say it is chosen. That second question is the one Pop failed: its disabled
 * and invalid shadows reached a chosen box and their fills did not. The two together keep each part
 * either alone paints where the other leaves it as at rest, and draw an edge invalid changes in
 * invalid's colour, which `disabled-and-invalid.mjs` asks of a rating step as well. With the keyboard
 * on it, the control is painted otherwise than at rest, off and on, its outline counted.
 *
 * Then what is drawn, since a computed value that differs is not a difference anybody sees: a chosen
 * box drawn disabled in Blueprint's muted ink would differ from the signal it replaced by 1.03:1.
 * Each control is drawn alone, at rest, disabled, invalid, both and with the keyboard on it, off and
 * on, and each picture compared with the same control in the same value, in the state it is read
 * against, a moment earlier, over its box and the room around it, where Pop draws its shadow and
 * Dusk its ring, by the thresholds `seen-in-pixels.mjs` holds for every check that reads a control's
 * pixels (0277):
 *
 * - With the keyboard on it, on each side of the control, the top, the bottom, the left and the
 *   right, at least as many pixels change by 3:1 as a line a pixel wide along that side has, a
 *   pixel belonging to the side it lies nearest.
 * - Disabled, invalid and both are seen against at rest, and both against invalid alone is seen as
 *   disabled and against disabled alone as invalid, off and on: at least as many pixels change by
 *   2:1 as a line a pixel wide along one side has, which a state drawn on one edge reaches. And on,
 *   at least half as many as off: being chosen does not hide what being disabled or invalid shows.
 * - Disabled, invalid and both do not hide that a control is chosen: in each, chosen against not
 *   chosen, as many pixels change by 2:1 as a line along one side has.
 *
 * Where a theme draws a state fainter than that on purpose, the cell is named in `FAINT`, with the
 * reason, and printed as not read in pixels; it fails once it is drawn plainly, so the list cannot
 * keep a cell nobody needs, and a cell missing from it is held to the rule above. What such a cell
 * still paints is the computed comparison's question.
 *
 * The playground draws a list of several answers as checkboxes and a radio set, so the first option
 * of each is read. It draws no checkbox field of its own, only the toggle, which is one with a part
 * name: taken off, the element is the box both renderers draw for `type: "checkbox"`, the same markup
 * a checkbox field has, so it is read that way and put back. Disabled, invalid, chosen and the
 * keyboard are set the way a theme reads them, by the element's `disabled`, `checked` and focus and
 * its field's `data-state`, and all of it put back, as `toggle-browser-test.mjs` sets them. Left to
 * right only: no rule a theme writes for the two depends on the reading order. Not held here: a
 * control under the pointer, since a theme switched under a resting pointer is not reliably hovered
 * again; and forced colours, where the system replaces the colours that say each state and, in every
 * theme, takes away the dot of a chosen radio (recorded in risks and debt).
 */

/** The states a theme paints a control in with rules of its own, in the order they are measured. */
const STATES = ['at rest', 'disabled', 'invalid', 'disabled and invalid', 'with the keyboard on it']

/**
 * What is asked of a state: what it is read against, and what the difference between the two says. A
 * control both disabled and invalid is read against each alone, so it shows both, and against at
 * rest, so it does not pass by being drawn as at rest while each alone is seen.
 */
const QUESTIONS = [
  { state: 'disabled', against: 'at rest', shows: 'disabled' },
  { state: 'invalid', against: 'at rest', shows: 'invalid' },
  { state: 'disabled and invalid', against: 'at rest', shows: 'disabled and invalid' },
  { state: 'disabled and invalid', against: 'invalid', shows: 'disabled' },
  { state: 'disabled and invalid', against: 'disabled', shows: 'invalid' },
  { state: 'with the keyboard on it', against: 'at rest', shows: 'the keyboard' },
]

/** A question's name, and its cell's on the faint list after the theme: the state, and what it is read against where that is not at rest. */
const asked = ({ state, against }) => (against === 'at rest' ? state : `${state} against ${against}`)

/** Whether a question is the keyboard's. */
const keyboard = ({ state }) => state === 'with the keyboard on it'

/** The states that are the field's, not the keyboard's: in each, a control chosen is told from it not chosen. */
const FIELD_STATES = ['disabled', 'invalid', 'disabled and invalid']

/** The controls read on each sheet, by name, in the order they are read. */
const CONTROLS = ['checkbox', 'checkbox option', 'radio option']

/** The room around a control drawn with it: Pop's shadow, Dusk's ring, an outline and its offset. */
const AROUND = 8

/**
 * The cells, a theme, a state and a value, where a state is drawn fainter on purpose than the line
 * along a side that `seenProblems` holds the rest to. Each fails once it is drawn plainly, and how far
 * below the line it lies is printed with the other margins. The contrasts are computed from the
 * colours the check reads, on 2026-12-21; the strongest change of any pixel beside each cell is
 * printed on every run.
 */
const FAINT = {
  // A disabled control's fill changes alone, to Blueprint's chrome and to Dusk's darker well, which
  // inside a list's fieldset, whose own ground is darker, is all but the box's fill at rest; and so
  // it does on one invalid as well, whose red edge and ring stay.
  'blueprint disabled off': 'its chrome fill, 1.12:1',
  'blueprint disabled and invalid against invalid off': 'its chrome in place of the wash, 1.03:1',
  'dusk disabled off': 'its darker well, 1.14:1, and 1.01:1 inside a list',
  'dusk disabled and invalid against invalid off': 'its darker well, 1.14:1, and 1.01:1 inside a list',
  // Paper's boxes and circles are a hairline, and disabled dots its foot, which changes a few
  // pixels a great deal. The same chosen or not, and invalid or not.
  'paper disabled off': 'its hairline dotted',
  'paper disabled on': 'its hairline dotted',
  'paper disabled and invalid against invalid off': 'its vermilion hairline dotted',
  'paper disabled and invalid against invalid on': 'its vermilion hairline dotted',
}

/**
 * What the functions run in the page share, put on the page once as `checkedControls`: each is
 * needed by more than one of them, and a function handed to the page carries nothing it closes over.
 * Runs in the page.
 */
function install() {
  /**
   * Each sheet's controls, by name: the first checkbox and radio options of the playground's lists,
   * and the toggle, whose part name `set` takes off so it is the checkbox field both renderers draw.
   * Found once and kept, since that name is what finds the toggle: the first checkbox that is a
   * field's own child is not it, but the repeater grid's, out of sight in its scroller.
   */
  let found = null
  function controlsOf() {
    found ??= [...document.querySelectorAll('[data-formancy-theme]')]
      .filter((sheet) => sheet.querySelector('[data-formancy-part="field"] input[type="radio"]'))
      .map((sheet) => ({
        sheet,
        checkbox: sheet.querySelector('[data-formancy-part="field"] > input[type="checkbox"][data-formancy-part="toggle"]'),
        'checkbox option': sheet.querySelector('[data-formancy-part="field"] [data-formancy-part="checkbox-option"] input[type="checkbox"]'),
        'radio option': sheet.querySelector('[data-formancy-part="field"] [data-formancy-part="radio-option"] input[type="radio"]'),
      }))
    return found
  }

  /**
   * Everything the measurement changes, as it was, and a function that puts it back.
   */
  function hold(found, names) {
    const all = [...document.querySelectorAll('[data-formancy-theme]')]
    const themes = all.map((sheet) => sheet.getAttribute('data-formancy-theme'))
    const order = document.documentElement.getAttribute('dir')
    const controls = found.flatMap((sheet) => names.map((name) => sheet[name]).filter((control) => control !== null))
    const held = controls.map((control) => {
      const field = control.closest('[data-formancy-part="field"]')
      return {
        control,
        field,
        checked: control.checked,
        disabled: control.disabled,
        part: control.getAttribute('data-formancy-part'),
        state: field.getAttribute('data-state'),
      }
    })
    return () => {
      if (controls.includes(document.activeElement)) document.activeElement.blur()
      for (const { control, field, checked, disabled, part, state } of held) {
        control.checked = checked
        control.disabled = disabled
        if (part !== null) control.setAttribute('data-formancy-part', part)
        if (state === null) field.removeAttribute('data-state')
        else field.setAttribute('data-state', state)
        for (const sibling of control.parentElement.children) sibling.style.visibility = ''
      }
      all.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', themes[at] ?? ''))
      if (order === null) document.documentElement.removeAttribute('dir')
      else document.documentElement.setAttribute('dir', order)
    }
  }

  /** Whether a state is disabled, and whether it is invalid: the two together are both. */
  const disabledIn = (state) => state === 'disabled' || state === 'disabled and invalid'
  const invalidIn = (state) => state === 'invalid' || state === 'disabled and invalid'

  /**
   * One control in one theme, state and value, as a theme reads them: its part name off, its field's
   * `data-state`, its `disabled` and `checked`, and the keyboard on it only in the keyboard state.
   */
  function set(_name, control, { theme, state, checked }, focusables) {
    for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
    control.removeAttribute('data-formancy-part')
    control.disabled = disabledIn(state)
    control.closest('[data-formancy-part="field"]').setAttribute('data-state', invalidIn(state) ? 'invalid' : 'valid')
    // The last control given the keyboard keeps it into the next state unless it is taken away.
    if (state === 'with the keyboard on it') control.focus()
    else if (focusables.includes(document.activeElement)) document.activeElement.blur()
    control.checked = checked
    for (const animation of document.getAnimations()) animation.finish()
  }

  /** What a state paints on a control, and whether it was the state measured. */
  function lookOf(control, { state, checked }) {
    const style = getComputedStyle(control)
    const field = control.closest('[data-formancy-part="field"]')
    const premises = []
    if (control.checked !== checked) premises.push(`it is ${control.checked ? '' : 'not '}:checked, so it was not the value measured`)
    if (state === 'with the keyboard on it' && !control.matches(':focus-visible')) premises.push('the keyboard on it does not show as :focus-visible')
    if (state !== 'with the keyboard on it' && control.matches(':focus')) premises.push('it has the keyboard on it, so it was not the state measured')
    if (control.disabled !== disabledIn(state) || field.getAttribute('data-state') !== (invalidIn(state) ? 'invalid' : 'valid'))
      premises.push('its disabled or its field’s data-state is not the state measured')
    // The chip an option is drawn as, where it is one, and what fills it.
    const chip = control.closest('[data-formancy-part="checkbox-option"], [data-formancy-part="radio-option"], [data-formancy-part="matrix-option"]')
    return {
      premises,
      chip: chip === null ? null : getComputedStyle(chip).backgroundColor,
      // What a state paints: the fill, the edges, the shadow and the outline. Not the pointer, which is
      // a cursor and not paint.
      look: {
        fill: style.backgroundColor,
        'top edge': `${style.borderTopColor} ${style.borderTopStyle}`,
        'bottom edge': `${style.borderBottomColor} ${style.borderBottomStyle}`,
        shadow: style.boxShadow,
        outline: style.outlineStyle === 'none' ? 'none' : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
      },
    }
  }

  globalThis.checkedControls = { controlsOf, hold, set, lookOf, premisesOf: (control, cell) => lookOf(control, cell).premises }
}

/** Each control read in each theme, state and value. Runs in the page. */
function measure({ themes, states, names }) {
  const { controlsOf, hold, set, lookOf } = globalThis.checkedControls
  const found = controlsOf()
  const putBack = hold(found, names)
  const focusables = found.flatMap((sheet) => names.map((name) => sheet[name]))
  const measured = []
  try {
    for (const theme of themes) {
      found.forEach((sheet, at) => {
        for (const name of names) {
          const control = sheet[name]
          if (control === null) continue
          const readings = {}
          for (const state of states) {
            for (const checked of [false, true]) {
              set(name, control, { theme, state, checked }, focusables)
              readings[`${state} ${checked ? 'on' : 'off'}`] = lookOf(control, { state, checked })
            }
          }
          measured.push({ theme, sheet: at, name, readings })
        }
      })
    }
  } finally {
    putBack()
  }
  return { found: found.map((sheet) => names.filter((name) => sheet[name] !== null)), measured }
}

/** What is wrong with one control's paint in one theme, in a question's state against what it is read against, or nothing. */
function paintProblems(readings, question) {
  const { state, against, shows } = question
  const found = []
  for (const value of ['off', 'on'])
    found.push(...[state, against].flatMap((each) => readings[`${each} ${value}`].premises.map((premise) => `${value}, ${each}, ${premise}`)))
  const was = { off: readings[`${against} off`].look, on: readings[`${against} on`].look }
  const look = { off: readings[`${state} off`].look, on: readings[`${state} on`].look }
  const why = against === 'at rest' ? `no rule for being ${state} reaches it` : `being ${shows} is not painted on one that is ${against}`
  for (const value of ['off', 'on']) {
    if (Object.keys(was[value]).every((part) => look[value][part] === was[value][part])) {
      found.push(`${value} is painted as ${against}, ${Object.values(look[value]).join(' | ')}, so ${why}`)
    }
  }
  // A focus is drawn on a chosen control with whatever shows there, not with what it changes off.
  if (keyboard(question)) return found
  for (const part of Object.keys(was.off)) {
    if (look.off[part] !== was.off[part] && look.on[part] === was.on[part]) {
      found.push(`its ${part} is ${look.off[part]} off and ${look.on[part]} on, as ${against}, so being chosen hides it`)
    }
  }
  return found
}

/**
 * A matrix's first option, chosen, in each theme on each sheet: what fills its box and what fills
 * the option it is drawn in. The third kind of option a theme may draw as a chip, beside the
 * checkbox and radio options `measure` reads; a matrix option is not in `CONTROLS`, since nothing
 * else here is asked of it. Put back as it was. Runs in the page.
 */
function matrixChips({ themes }) {
  const all = [...document.querySelectorAll('[data-formancy-theme]')]
  const names = all.map((sheet) => sheet.getAttribute('data-formancy-theme'))
  const inputs = all.flatMap((sheet) => {
    const input = sheet.querySelector('[data-formancy-part="field"] [data-formancy-part="matrix-option"] input')
    return input === null ? [] : [{ input }]
  })
  // Choosing one radio of a row takes the choice from the others, so the whole row is held.
  const held = inputs.flatMap(({ input }) =>
    [...input.closest('[data-formancy-part="matrix-row"]').querySelectorAll('input')].map((radio) => ({ radio, checked: radio.checked })),
  )
  const read = []
  try {
    for (const theme of themes) {
      for (const sheet of all) sheet.setAttribute('data-formancy-theme', theme)
      inputs.forEach(({ input }, at) => {
        input.checked = true
        // A chip eases into its fill: read as it settles, not from the theme before.
        for (const animation of document.getAnimations()) animation.finish()
        const chip = input.closest('[data-formancy-part="matrix-option"]')
        read.push({ theme, sheet: at, name: 'matrix option', chip: getComputedStyle(chip).backgroundColor, fill: getComputedStyle(input).backgroundColor })
      })
    }
  } finally {
    for (const { radio, checked } of held) radio.checked = checked
    all.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', names[at] ?? ''))
  }
  return { sheets: inputs.length, read }
}

/** Whether a colour paints nothing: no colour at all, or one with no alpha. */
const unpainted = (colour) => colour === 'transparent' || /^rgba\(.*,\s*0\)$/.test(colour)

/**
 * Whether a chosen option's box is filled otherwise than the chip it is drawn in, where an option is
 * a chip with a fill of its own: Pop's chosen box took the yellow its chosen chip takes, because the
 * rule filling it with paper weighed less than the one filling every chosen box yellow, so it was
 * filled in the chip's own colour, from 0.2.0 to 0.15.0, outlined only by its ink edge. A computed
 * question: the box's fill is not the chip's. A theme whose options have no fill has no chip to be
 * filled like, and is not asked. `options` holds, for each option read chosen, its box's fill and
 * its chip's, or no chip.
 */
function chipChecks(options, { check, renderer }) {
  let asked = 0
  for (const { theme, sheet, name, chip, fill } of options) {
    if (chip === null || unpainted(chip)) continue
    asked++
    check(
      `${theme}, ${renderer(sheet)}’s ${name}, chosen, is filled otherwise than its chip`,
      fill === chip ? `its box is filled ${fill}, the chip’s own fill` : null,
    )
  }
  // Guards the check above against passing because no theme draws a chip any more.
  check('some theme draws an option as a chip with a fill of its own, so a chosen box is asked about it', asked > 0 ? null : 'no option has a fill')
}

/**
 * Each control drawn in each theme, state and value, with where its box lies in each picture and
 * how long a line along each of its sides is. Every control is put back as it was.
 */
async function draw(page, { themes, found }) {
  const putBack = await page.evaluateHandle((names) => {
    const { controlsOf, hold } = globalThis.checkedControls
    return hold(controlsOf(), names)
  }, CONTROLS)
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (const [at, names] of found.entries()) {
      for (const name of names) {
        for (const theme of themes) {
          const where = (state, value) => `${theme} ${String(at)} ${name} ${state} ${value}`
          const drawn = new Map()
          for (const state of STATES) {
            for (const checked of [false, true]) {
              const key = where(state, checked ? 'on' : 'off')
              const { shot, lost, size, box } = await shoot(page, {
                api: 'checkedControls',
                at,
                name,
                cell: { theme, state, checked },
                names: CONTROLS,
                around: AROUND,
              })
              shots[key] = shot
              if (lost.length > 0) premises.set(key, lost)
              drawn.set(key, { shape: 'box', box, line: lineAlong('box', size) })
            }
          }
          for (const { state, against } of QUESTIONS) {
            for (const value of ['off', 'on']) {
              const shot = where(state, value)
              jobs.push({ key: `${shot} against ${against}`, shot, against: where(against, value), ...drawn.get(shot) })
            }
          }
          for (const state of FIELD_STATES)
            jobs.push({ key: `${where(state, 'on')} chosen`, shot: where(state, 'on'), against: where(state, 'off'), ...drawn.get(where(state, 'on')) })
        }
      }
    }
  } finally {
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return { shots, jobs, premises }
}

/**
 * What was not as measured when the pictures a question reads were taken, each named by its state and
 * value, `where` giving a picture's key from those; or that moved between the two it compares.
 */
function premiseProblems(premises, reading, { where, cells }) {
  const found = cells.flatMap((cell) => (premises.has(where(cell)) ? [`${cell}: ${premises.get(where(cell)).join(', ')}`] : []))
  for (const [value, read] of Object.entries(reading)) if (read?.moved === true) found.push(`${value} moved between its picture and the one it is read against`)
  return found
}

/**
 * What a question's pictures are asked, by the question and by what is named faint: the name it is
 * printed under, and the values not read in pixels, each with its reason.
 */
function question(theme, each) {
  if (keyboard(each)) return { asks: 'is seen all the way round, off and on', faint: {} }
  const faint = faintOf(FAINT, `${theme} ${asked(each)}`)
  const read = ['off', 'on'].filter((value) => faint[value] === undefined)
  return {
    asks: read.length === 0 ? 'is drawn no plainer than named, off and on' : `is seen as ${each.shows}, ${read.join(' and ')}`,
    faint,
  }
}

/**
 * Draws every control in every theme, state and value, reads the pictures, and checks each cell,
 * printing the cells it does not read and the smallest margin each question passed by.
 */
async function drawnChecks(browser, page, { themes, found, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, { themes, found })
  const results = await readPictures(browser, { shots, jobs })
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  const margins = { focus: [], seen: [], plainly: [], chosen: [], faint: [] }
  for (const [at, names] of found.entries()) {
    for (const name of names) {
      for (const theme of themes) {
        const where = (cell) => `${theme} ${String(at)} ${name} ${cell}`
        for (const each of QUESTIONS) {
          const key = (value) => `${where(`${each.state} ${value}`)} against ${each.against}`
          const reading = { off: results[key('off')], on: results[key('on')] }
          const { asks, faint } = question(theme, each)
          const cells = ['off', 'on'].flatMap((value) => [`${each.state} ${value}`, `${each.against} ${value}`])
          const problems = premiseProblems(premises, reading, { where, cells })
          const line = (value) => byKey.get(key(value)).line
          const margin = where(asked(each))
          if (problems.length === 0) {
            problems.push(
              ...(keyboard(each)
                ? focusProblems(reading, { off: line('off'), on: line('on') }, margins, margin)
                : seenProblems(reading, { off: line('off').top, on: line('on').top }, margins, { where: margin, shows: each.shows, faint })),
            )
          }
          const named = `${theme}, ${renderer(at)}’s ${name}, ${asked(each)}, as drawn,`
          printFaint(named, faint, reading)
          check(`${named} ${asks}`, problems.length === 0 ? null : problems.join('; '))
        }
        for (const state of FIELD_STATES) {
          const key = `${where(`${state} on`)} chosen`
          const problems = premiseProblems(premises, { chosen: results[key] }, { where, cells: [`${state} on`, `${state} off`] })
          if (problems.length === 0)
            problems.push(
              ...chosenProblems(results[key], byKey.get(key).line.top, margins, { where: where(state), why: `being ${state} hides that it is chosen` }),
            )
          check(`${theme}, ${renderer(at)}’s ${name}, ${state}, as drawn, still shows that it is chosen`, problems.length === 0 ? null : problems.join('; '))
        }
      }
    }
  }
  // A cell named for a theme, a question or a value nobody measures any more is a name kept for nothing.
  const stale = staleFaint(
    FAINT,
    themes.flatMap((theme) => QUESTIONS.filter((each) => !keyboard(each)).flatMap((each) => ['off', 'on'].map((value) => `${theme} ${asked(each)} ${value}`))),
  )
  check('every cell named as drawn fainter is one measured', stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
  console.log(`  smallest margins: ${smallestMargins(margins)}`)
}

/** The computed half: each control's paint in each theme and state, off and on, against itself at rest. */
async function computedChecks(page, { themes, check, renderer }) {
  await page.evaluate(install)
  const { found, measured } = await page.evaluate(measure, { themes, states: STATES, names: CONTROLS })
  // One sheet per renderer, in the order the page draws them, each with every control read.
  check(
    'both renderers draw a checkbox field, a checkbox option and a radio option on the playground',
    found.length === 2 && found.every((names) => names.length === CONTROLS.length)
      ? null
      : `${found.map((names, at) => `sheet ${String(at)}: ${names.join(', ') || 'none'}`).join('; ') || 'no sheet'}, expected ${CONTROLS.join(', ')} on each of two`,
  )
  for (const { theme, sheet, name, readings } of measured) {
    const named = `${theme}, ${renderer(sheet)}’s ${name}`
    for (const question of QUESTIONS) {
      const found = paintProblems(readings, question)
      check(`${named}, ${asked(question)}, is painted so, off and on`, found.length === 0 ? null : found.join('; '))
    }
    const paintOf = (state, value) => readings[`${state} ${value}`].look
    const edge = edgeProblems(paintOf)
    check(`${named}, disabled and invalid, takes the edge invalid draws, off and on`, edge.length === 0 ? null : edge.join('; '))
    const kept = keptProblems(paintOf)
    check(`${named}, disabled and invalid, keeps what each draws alone, off and on`, kept.length === 0 ? null : kept.join('; '))
  }
  const matrix = await page.evaluate(matrixChips, { themes })
  // A matrix option is asked about only where the playground draws one: so it must, on both sheets.
  check('both renderers draw a matrix option on the playground', matrix.sheets === 2 ? null : `${String(matrix.sheets)} of 2 sheets have one`)
  const options = measured.map(({ theme, sheet, name, readings }) => ({
    theme,
    sheet,
    name,
    chip: readings['at rest on'].chip,
    fill: readings['at rest on'].look.fill,
  }))
  chipChecks([...options, ...matrix.read], { check, renderer })
  return found
}

export async function checkCheckedControls(browser, url, check) {
  console.log('\na checkbox and radio, chosen and not, show disabled, invalid, both and the keyboard in every theme — 1180×820')
  const themes = themeNames()
  check('the themes are found, so there is something to put on the form', themes.length > 1 ? null : `${String(themes.length)} themes found`)
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    // Both renderers' radio sets, not the first: Angular mounts from an effect after React's commit.
    await page
      .waitForFunction(() => document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] input[type="radio"]').length >= 2, null, {
        timeout: 30_000,
      })
      .catch(() => undefined)
    const renderer = (sheet) => (sheet === 0 ? 'React' : 'Angular')
    const found = await computedChecks(page, { themes, check, renderer })
    await drawnChecks(browser, page, { themes, found, check, renderer })
  } finally {
    await page.close()
  }
}
