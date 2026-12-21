import { ATTEMPTS, readPictures, shoot, smallestMargins } from './control-pictures.mjs'
import { STATE, faintOf, focusProblems, lineAlong, printFaint, seenProblems, staleFaint } from './seen-in-pixels.mjs'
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
 * edges, its shadow or its number, otherwise than at rest, chosen and not; the two together are
 * painted otherwise than either alone, so a step that is both shows both; where invalid draws an
 * edge, the two together draw it in invalid's colour; and they keep every other part either state
 * alone draws where the other leaves it as at rest. And under the pointer an invalid step is painted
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

/** The states that are the field's, not the keyboard's: each is asked whether it is seen and whether chosen still is. */
const FIELD_STATES = ['disabled', 'invalid', 'disabled and invalid']

/**
 * What is asked of a state: what it is read against, and what the difference between the two says. A
 * step both disabled and invalid is read against each alone, so it shows both, and against at rest,
 * so it does not pass by being drawn as at rest while each alone is seen. The keyboard's states are
 * read against the same state without it.
 */
const QUESTIONS = [
  { state: 'disabled', against: 'at rest', shows: 'disabled' },
  { state: 'invalid', against: 'at rest', shows: 'invalid' },
  { state: 'disabled and invalid', against: 'at rest', shows: 'disabled and invalid' },
  { state: 'disabled and invalid', against: 'invalid', shows: 'disabled' },
  { state: 'disabled and invalid', against: 'disabled', shows: 'invalid' },
  { state: 'with the keyboard on it', against: 'at rest', shows: 'the keyboard' },
  { state: 'invalid, with the keyboard on it', against: 'invalid', shows: 'the keyboard' },
]

/** A question's name, and its cell's on the faint list after the theme: the state, and what it is read against where that is not at rest. */
const asked = ({ state, against }) => (against === 'at rest' ? state : `${state} against ${against}`)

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

/** One reading of a step's paint in one cell, the pointer moved onto it where the cell asks: what it paints, and what was not as the cell says. */
async function readOnce(page, { at, cell }) {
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
      // The pointer starts a theme's easing into the paint it asks for, Dusk's over 120 ms, after
      // `set` has finished the cell's own: read where it settles. Read on the way, a step under the
      // pointer was painted as it was before the pointer came, so its invalid paint was still there
      // when a theme's rule for the pointer would take it away.
      for (const animation of document.getAnimations()) animation.finish()
      return { paint: paintOf(control), premises: premisesOf(control, cell) }
    },
    { at, cell },
  )
}

/**
 * One step's paint in one cell, read again while a premise is lost, as a picture is taken again: the
 * pointer is moved between setting the cell and reading it, and the renderer puts the radio's
 * `checked` back whenever it draws the form again, at a moment the page does not choose.
 */
async function readPaint(page, { at, cell }) {
  let read
  for (let attempt = 0; attempt < ATTEMPTS && (read === undefined || read.premises.length > 0); attempt++) read = await readOnce(page, { at, cell })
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

/** An edge's colour, without the style `paintOf` reads with it. */
const colourOf = (edge) => edge.slice(0, edge.lastIndexOf(' '))

/**
 * Whether a step both disabled and invalid draws its edges in the colour invalid alone draws them in,
 * wherever invalid changes an edge from rest, off and on: the edge is where a step says invalid, and
 * Blueprint's and Dusk's chosen step, disabled and invalid, drew the faded or grey edge disabled gives
 * it, because the rule for a chosen step disabled outweighed the one for invalid. Its style is
 * disabled's to keep: Paper dots the vermilion foot of a chosen step both.
 */
function edgeProblems(readings) {
  const found = []
  for (const value of ['off', 'on']) {
    for (const part of ['top edge', 'bottom edge']) {
      const [rest, invalid, both] = ['at rest', 'invalid', 'disabled and invalid'].map((state) => colourOf(readings[`${state} ${value}`].paint[part]))
      if (invalid !== rest && both !== invalid) found.push(`${value}, its ${part} is ${both}, and invalid alone draws it ${invalid}`)
    }
  }
  return found
}

/**
 * Whether a step both disabled and invalid keeps each part either state draws alone where the other
 * leaves that part as at rest, off and on: a step that is both shows both, so neither state's rules
 * may take away a part only the other paints. Pop's chosen step, both, was drawn as invalid alone,
 * its yellow and its lift kept, because invalid's rule outweighed disabled's. Where both paint a
 * part, the edge is invalid's, `edgeProblems` holds, and the rest is the theme's to choose.
 */
function keptProblems(readings) {
  const found = []
  for (const value of ['off', 'on']) {
    const [rest, disabled, invalid, both] = ['at rest', 'disabled', 'invalid', 'disabled and invalid'].map((state) => readings[`${state} ${value}`].paint)
    for (const part of Object.keys(rest)) {
      for (const [state, own, other] of [
        ['disabled', disabled, invalid],
        ['invalid', invalid, disabled],
      ]) {
        if (own[part] !== rest[part] && other[part] === rest[part] && both[part] !== own[part])
          found.push(`${value}, its ${part} is ${both[part]}, where ${state} alone draws ${own[part]} and the other leaves it as at rest`)
      }
    }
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
        for (const question of QUESTIONS.filter((question) => !keyboard(question))) {
          const { state, against, shows } = question
          const why = against === 'at rest' ? `no rule for being ${state} reaches the step` : `being ${shows} is not painted on a step that is ${against}`
          const problems = paintProblems(readings, { state, against, why })
          check(`${theme}, ${renderer(at)}’s rating step, ${asked(question)}, is painted so, off and on`, problems.length === 0 ? null : problems.join('; '))
        }
        const edge = edgeProblems(readings)
        check(
          `${theme}, ${renderer(at)}’s rating step, disabled and invalid, takes the edge invalid draws, off and on`,
          edge.length === 0 ? null : edge.join('; '),
        )
        const kept = keptProblems(readings)
        check(
          `${theme}, ${renderer(at)}’s rating step, disabled and invalid, keeps what each draws alone, off and on`,
          kept.length === 0 ? null : kept.join('; '),
        )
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
 * Each step drawn in each theme, state and value, and the jobs that read the pictures: each question's
 * state against what it is read against, off and on, and each field state chosen against not chosen.
 * Every step is put back as it was.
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
          const drawn = new Map()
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
      }
    }
  } finally {
    await putBack.evaluate((putBack) => putBack())
    await putBack.dispose()
  }
  return { shots, jobs, premises }
}

/** What was not as measured when the pictures a cell reads were taken, or that moved between the two it compares. */
function premiseProblems(premises, reading, shots) {
  const found = shots.flatMap((shot) => (premises.has(shot) ? [`${shot.split(' ').slice(2).join(' ')}: ${premises.get(shot).join(', ')}`] : []))
  for (const [value, read] of Object.entries(reading)) if (read?.moved === true) found.push(`${value} moved between its picture and the one it is read against`)
  return found
}

/** Whether a field state leaves which step is chosen seen: the step chosen against the same step not chosen. */
function chosenProblems(reading, line, margins, { where, state }) {
  margins.chosen.push({ value: reading.changed / line, where })
  if (reading.changed >= line) return []
  return [
    `chosen against not, ${String(reading.changed)} pixels change by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: being ${state} hides which step is chosen`,
  ]
}

/** What a field question's pictures are asked, by what is named faint: the name it is checked under, and the values not read. */
function question(theme, { state, against, shows }) {
  const faint = faintOf(FAINT, `${theme} ${asked({ state, against })}`)
  const read = ['off', 'on'].filter((value) => faint[value] === undefined)
  return { asks: read.length === 0 ? 'is drawn no plainer than named, off and on' : `is seen as ${shows}, ${read.join(' and ')}`, faint }
}

/** Draws every step in every theme, state and value, reads the pictures, and checks each question and each field state's chosen step. */
async function drawnChecks(browser, page, { themes, found, check, renderer }) {
  const { shots, jobs, premises } = await draw(page, { themes, found })
  const results = await readPictures(browser, { shots, jobs })
  const byKey = new Map(jobs.map((job) => [job.key, job]))
  const margins = { focus: [], seen: [], plainly: [], chosen: [], faint: [] }
  for (const [at, names] of found.entries()) {
    if (names.length === 0) continue
    for (const theme of themes) {
      const where = (state, value) => `${theme} ${String(at)} ${state} ${value}`
      const named = (what) => `${theme}, ${renderer(at)}’s rating step, ${what}, as drawn,`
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
        const margin = `${theme} ${String(at)} ${asked(each)}`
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
            ...chosenProblems(reading, byKey.get(`${where(state, 'on')} chosen`).line.top, margins, { where: `${theme} ${String(at)} ${state}`, state }),
          )
        check(`${named(state)} still shows which step is chosen`, problems.length === 0 ? null : problems.join('; '))
      }
    }
  }
  // A cell named for a theme, a question or a value nobody measures any more is a name kept for nothing.
  const stale = staleFaint(
    FAINT,
    themes.flatMap((theme) => QUESTIONS.filter((each) => !keyboard(each)).flatMap((each) => ['off', 'on'].map((value) => `${theme} ${asked(each)} ${value}`))),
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
