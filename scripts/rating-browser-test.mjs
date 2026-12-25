import { ATTEMPTS, readPictures, shoot, smallestMargins } from './control-pictures.mjs'
import { FIELD_QUESTIONS, FIELD_STATES, asked, bothChecks } from './disabled-and-invalid.mjs'
import { RENDERERS, openDrawnWith } from './drawn-with.mjs'
import { chosenProblems, faintOf, focusProblems, lineAlong, printFaint, seenProblems, staleFaint } from './seen-in-pixels.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * A rating step shows that it is disabled and that it is invalid, chosen and not, in every shipped
 * theme, on each renderer's sheet; neither state hides which step is chosen; and the keyboard on a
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
 * edges, its shadow or its number, otherwise than at rest, chosen and not; the two together are
 * painted otherwise than either alone, so a step that is both shows both; where invalid draws an
 * edge, the two together draw it in invalid's colour; and they keep every other part either state
 * alone draws where the other leaves it as at rest, the two questions `disabled-and-invalid.mjs`
 * asks of a checkbox and a radio as well. And under the pointer an invalid step is painted
 * otherwise than a valid one, so no hover rule outweighs what says invalid. The pointer is moved away
 * and back for each reading, since a theme switched under a resting pointer is not reliably hovered
 * again, and the paint is read where the easing it starts settles; it is read in computed values
 * only: what it changes is the fill of a step that is not chosen, in Dusk, the one theme that draws
 * a hover on a step at all.
 *
 * Then what is drawn, since a computed value that differs is not a difference anybody sees (0277).
 * Each step is drawn alone, the steps beside it hidden, in each state chosen and not, and each picture
 * compared with another of the same run, over the step and the room around it, where Pop draws its
 * shadow, Dusk its ring and every theme its outline, by the thresholds `seen-in-pixels.mjs` holds for
 * every check that reads a control's pixels:
 *
 * - Disabled, invalid and the two together are seen against the step at rest: at least as many
 *   pixels change by 2:1 as a line a pixel wide along one side has, off and on; and on, at least half
 *   as many as off, so being chosen does not hide them. The two together are read as well against
 *   invalid alone, where what changes says disabled, and against disabled alone, where it says
 *   invalid: one state's rules outweighing the other's had a step that was both drawn as one.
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

/**
 * What is asked of a state: the field's, as `disabled-and-invalid.mjs` asks them of every control both
 * can be, and the keyboard's, each read against the same state without it.
 */
const QUESTIONS = [
  ...FIELD_QUESTIONS,
  { state: 'with the keyboard on it', against: 'at rest', shows: 'the keyboard' },
  { state: 'invalid, with the keyboard on it', against: 'invalid', shows: 'the keyboard' },
]

/** Whether a question is the keyboard's. */
const keyboard = ({ state }) => state.endsWith('with the keyboard on it')

/** What the computed half reads: each field state, and at rest and invalid with the pointer on the step. */
const PAINTED = [
  ...['at rest', ...FIELD_STATES].map((state) => ({ state, pointer: false })),
  { state: 'at rest', pointer: true },
  { state: 'invalid', pointer: true },
]

/** The room around a step drawn with it: Pop's shadow, Dusk's ring, an outline and its offset. */
const AROUND = 8

/**
 * The cells, a theme, a question and a value, where a state is drawn fainter on purpose than the line
 * along a side the rest are held to, each for the reason its checkbox and radio are in
 * `checked-browser-test.mjs`. Each fails once it is drawn plainly, and how far below the line it lies
 * is printed with the other margins. The contrasts are computed from the colours the check reads,
 * on 2026-12-21, and the strongest change of any pixel beside each cell is printed on every run.
 */
const FAINT = {
  // A step not chosen has no shadow to lose and no colour of its own to give up, so disabled changes
  // its fill alone, to Blueprint's chrome and Dusk's darker well; and so it does on a step invalid
  // as well, whose red edge stays.
  'blueprint disabled off': 'its chrome fill, 1.12:1',
  'blueprint disabled and invalid against invalid off': 'its chrome in place of the wash, 1.03:1',
  'dusk disabled off': 'its darker well, 1.14:1',
  'dusk disabled and invalid against invalid off': 'its darker well, 1.14:1',
  // Paper's disabled dots a foot drawn in a hair 1.37:1 from the paper and fades the number, which
  // changes fewer pixels than a line along a side; on a step invalid as well, the foot stays whole.
  'paper disabled off': 'its foot dotted and its number faded, 2.81:1',
  'paper disabled and invalid against invalid off': 'its number faded, 2.81:1',
}

/**
 * What the functions run in the page share, put on the page once as `ratingSteps`: each is needed by
 * more than one of them, and a function handed to the page carries nothing it closes over. Runs in
 * the page.
 */
function install() {
  const sheet = document.querySelector('[data-formancy-theme]')
  const stepOf = (control) => control.closest('[data-formancy-part="rating-step"]')
  const fieldOf = (control) => control.closest('[data-formancy-part="field"]')
  const radiosOf = (control) => [...stepOf(control).parentElement.querySelectorAll('input[type="radio"]')]

  /**
   * The sheet's step: the fourth of the playground's rating, a step with steps on both sides of it,
   * so nothing at the rating's ends is what is read. Found once and kept.
   */
  const control = sheet.querySelectorAll('[data-formancy-part="field"] [data-formancy-part="rating-step"] input[type="radio"]')[3] ?? null
  const controlsOf = () => ({ 'rating step': control })

  /** Chosen as the renderer draws it: the step's `data-chosen` with its radio's `checked`, and no other step chosen. */
  function choose(control, chosen) {
    for (const radio of radiosOf(control)) {
      radio.checked = radio === control && chosen
      if (radio.checked) stepOf(radio).setAttribute('data-chosen', 'true')
      else stepOf(radio).removeAttribute('data-chosen')
    }
  }

  /** Everything the measurement changes, as it was, and a function that puts it back. */
  function hold() {
    const theme = sheet.getAttribute('data-formancy-theme')
    const held = radiosOf(control).map((radio) => ({
      radio,
      checked: radio.checked,
      disabled: radio.disabled,
      chosen: stepOf(radio).getAttribute('data-chosen'),
      state: fieldOf(radio).getAttribute('data-state'),
    }))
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
      sheet.setAttribute('data-formancy-theme', theme)
    }
  }

  /** One step in one theme, state and value, as a theme reads them, the keyboard on it only in a keyboard state. */
  function set(_name, control, { theme, state, checked }, focusables) {
    sheet.setAttribute('data-formancy-theme', theme)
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

  globalThis.ratingSteps = { control, controlsOf, targetOf: stepOf, hold, set, premisesOf, paintOf, middleOf }
}

/** One reading of a step's paint in one cell, the pointer moved onto it where the cell asks: what it paints, and what was not as the cell says. */
async function readOnce(page, cell) {
  await page.mouse.move(0, 0)
  const middle = await page.evaluate((cell) => {
    const { control, set, middleOf } = globalThis.ratingSteps
    set('rating step', control, cell, [control])
    control.closest('[data-formancy-part="rating-step"]').scrollIntoView({ block: 'center', behavior: 'instant' })
    return middleOf(control)
  }, cell)
  if (cell.pointer === true) await page.mouse.move(middle.x, middle.y)
  return page.evaluate((cell) => {
    const { control, premisesOf, paintOf } = globalThis.ratingSteps
    // The pointer starts a theme's easing into the paint it asks for, Dusk's over 120 ms, after
    // `set` has finished the cell's own: read where it settles. Read on the way, a step under the
    // pointer was painted as it was before the pointer came, so its invalid paint was still there
    // when a theme's rule for the pointer would take it away.
    for (const animation of document.getAnimations()) animation.finish()
    return { paint: paintOf(control), premises: premisesOf(control, cell) }
  }, cell)
}

/**
 * One step's paint in one cell, read again while a premise is lost, as a picture is taken again: the
 * pointer is moved between setting the cell and reading it, and the renderer puts the radio's
 * `checked` back whenever it draws the form again, at a moment the page does not choose.
 */
async function readPaint(page, cell) {
  let read
  for (let attempt = 0; attempt < ATTEMPTS && (read === undefined || read.premises.length > 0); attempt++) read = await readOnce(page, cell)
  return read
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

/** The computed half: the step's paint in each field state, and invalid under the pointer, against what it must differ from. */
async function computedChecks(page, { themes, check, renderer }) {
  const putBack = await page.evaluateHandle(() => globalThis.ratingSteps.hold())
  try {
    for (const theme of themes) {
      const readings = {}
      for (const { state, pointer } of PAINTED) {
        for (const checked of [false, true]) {
          const name = `${state}${pointer ? ' under the pointer' : ''} ${checked ? 'on' : 'off'}`
          readings[name] = await readPaint(page, { theme, state, checked, pointer })
        }
      }
      for (const question of QUESTIONS.filter((question) => !keyboard(question))) {
        const { state, against, shows } = question
        const why = against === 'at rest' ? `no rule for being ${state} reaches the step` : `being ${shows} is not painted on a step that is ${against}`
        const problems = paintProblems(readings, { state, against, why })
        check(`${theme}, ${renderer}’s rating step, ${asked(question)}, is painted so, off and on`, problems.length === 0 ? null : problems.join('; '))
      }
      bothChecks((state, value) => readings[`${state} ${value}`].paint, `${theme}, ${renderer}’s rating step`, check)
      const problems = paintProblems(readings, {
        state: 'invalid under the pointer',
        against: 'at rest under the pointer',
        why: 'the pointer hides that it is invalid',
      })
      check(`${theme}, ${renderer}’s rating step, invalid under the pointer, is painted so, off and on`, problems.length === 0 ? null : problems.join('; '))
    }
  } finally {
    await page.mouse.move(0, 0)
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
}

/**
 * The step drawn in each theme, state and value, and the jobs that read the pictures: each question's
 * state against what it is read against, off and on, and each field state chosen against not chosen.
 * The step is put back as it was.
 */
async function draw(page, themes) {
  const putBack = await page.evaluateHandle(() => globalThis.ratingSteps.hold())
  const shots = {}
  const jobs = []
  const premises = new Map()
  try {
    for (const theme of themes) {
      const where = (state, value) => `${theme} ${state} ${value}`
      const drawn = new Map()
      for (const state of STATES) {
        for (const checked of [false, true]) {
          const value = checked ? 'on' : 'off'
          const { shot, lost, size, box } = await shoot(page, {
            api: 'ratingSteps',
            name: 'rating step',
            cell: { theme, state, checked },
            names: ['rating step'],
            around: AROUND,
          })
          shots[where(state, value)] = shot
          if (lost.length > 0) premises.set(where(state, value), lost)
          drawn.set(where(state, value), { shape: 'box', box, line: lineAlong('box', size) })
        }
      }
      for (const question of QUESTIONS) {
        for (const value of ['off', 'on']) {
          const shot = where(question.state, value)
          jobs.push({ key: `${shot} against ${question.against}`, shot, against: where(question.against, value), ...drawn.get(shot) })
        }
      }
      for (const state of FIELD_STATES)
        jobs.push({ key: `${where(state, 'on')} chosen`, shot: where(state, 'on'), against: where(state, 'off'), ...drawn.get(where(state, 'on')) })
    }
  } finally {
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return { shots, jobs, premises }
}

/** What was not as measured when the pictures a cell reads were taken, or that moved between the two it compares. */
function premiseProblems(premises, reading, shots) {
  const found = shots.flatMap((shot) => (premises.has(shot) ? [`${shot.split(' ').slice(1).join(' ')}: ${premises.get(shot).join(', ')}`] : []))
  for (const [value, read] of Object.entries(reading)) if (read?.moved === true) found.push(`${value} moved between its picture and the one it is read against`)
  return found
}

/** What a field question's pictures are asked, by what is named faint: the name it is checked under, and the values not read. */
function question(theme, { state, against, shows }) {
  const faint = faintOf(FAINT, `${theme} ${asked({ state, against })}`)
  const read = ['off', 'on'].filter((value) => faint[value] === undefined)
  return { asks: read.length === 0 ? 'is drawn no plainer than named, off and on' : `is seen as ${shows}, ${read.join(' and ')}`, faint }
}

/** Draws the step in every theme, state and value, reads the pictures, and checks each question and each field state's chosen step. */
async function drawnChecks(browser, page, { themes, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, themes)
  const results = await readPictures(browser, { shots, jobs })
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  const margins = { focus: [], seen: [], plainly: [], chosen: [], decisive: [], faint: [] }
  for (const theme of themes) {
    const where = (state, value) => `${theme} ${state} ${value}`
    const named = (what) => `${theme}, ${renderer}’s rating step, ${what}, as drawn,`
    for (const each of QUESTIONS) {
      const key = (value) => `${where(each.state, value)} against ${each.against}`
      const reading = { off: results[key('off')], on: results[key('on')] }
      const problems = premiseProblems(
        premises,
        reading,
        ['off', 'on'].flatMap((value) => [where(each.state, value), where(each.against, value)]),
      )
      const line = (value) => byKey.get(key(value)).line
      const { asks, faint } = keyboard(each) ? { asks: 'is seen all the way round, off and on', faint: {} } : question(theme, each)
      const margin = `${theme} ${asked(each)}`
      if (problems.length === 0)
        problems.push(
          ...(keyboard(each)
            ? focusProblems(reading, { off: line('off'), on: line('on') }, margins, margin)
            : seenProblems(reading, { off: line('off').top, on: line('on').top }, margins, { where: margin, shows: each.shows, faint })),
        )
      printFaint(named(asked(each)), faint, reading)
      check(`${named(asked(each))} ${asks}`, problems.length === 0 ? null : problems.join('; '))
    }
    for (const state of FIELD_STATES) {
      const reading = results[`${where(state, 'on')} chosen`]
      const problems = premiseProblems(premises, { chosen: reading }, [where(state, 'on'), where(state, 'off')])
      if (problems.length === 0)
        problems.push(
          ...chosenProblems(reading, byKey.get(`${where(state, 'on')} chosen`).line.top, margins, {
            where: `${theme} ${state}`,
            why: `being ${state} hides which step is chosen`,
          }),
        )
      check(`${named(state)} still shows which step is chosen`, problems.length === 0 ? null : problems.join('; '))
    }
  }
  console.log(`  ${renderer}, smallest margins: ${smallestMargins(margins)}`)
}

export async function checkRatingStates(browser, url, check) {
  console.log('\na rating step shows disabled, invalid and the keyboard in every theme, and which step is chosen — 1180×820')
  const themes = themeNames()
  check('the themes are found, so there is something to put on the form', themes.length > 1 ? null : `${String(themes.length)} themes found`)
  // A cell named for a theme, a question or a value nobody measures any more is a name kept for nothing.
  const stale = staleFaint(
    FAINT,
    themes.flatMap((theme) => QUESTIONS.filter((each) => !keyboard(each)).flatMap((each) => ['off', 'on'].map((value) => `${theme} ${asked(each)} ${value}`))),
  )
  check('every rating cell named as drawn fainter is one measured', stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
  for (const renderer of RENDERERS) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
    try {
      await openDrawnWith(page, url, renderer)
      await page.evaluate(install)
      const { sheets, drawn } = await page.evaluate(() => ({
        sheets: document.querySelectorAll('[data-formancy-theme]').length,
        drawn: globalThis.ratingSteps.control !== null,
      }))
      // One sheet, so the one read is this renderer's.
      check(
        `${renderer} draws a rating on the playground`,
        sheets === 1 && drawn ? null : `${drawn ? 'a' : 'no'} rating on the first of ${String(sheets)} sheet(s), expected one on the only sheet`,
      )
      if (!drawn) continue
      await computedChecks(page, { themes, check, renderer })
      await drawnChecks(browser, page, { themes, check, renderer })
    } finally {
      await page.close()
    }
  }
}
