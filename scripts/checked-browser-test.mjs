import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * A chosen checkbox or radio shows that it is disabled, that it is invalid and that the keyboard is
 * on it, in every shipped theme, on both renderers' sheets.
 *
 * Each theme draws the two itself (`appearance: none`) and says chosen with a rule of its own,
 * `input:is([type='checkbox'], [type='radio']):checked`, which weighs a field, three attributes and
 * an element: (0,4,1). A field's disabled, invalid and keyboard rules reach every control in it
 * through `:is(input, select, textarea, …)` and weigh (0,4,0). So wherever `:checked` set what one of
 * them sets, a chosen control stood above that rule and hid what it says: in Blueprint and Dusk a
 * chosen checkbox or radio that was disabled or invalid was painted exactly as an enabled, valid one;
 * in Pop it kept the state's shadow and lost its fill; and in Dusk the glow `:checked` draws took the
 * place of the focus ring, so the keyboard on a chosen one changed nothing at all, which WCAG 2.4.7
 * does not allow. Measured in Chromium on the stylesheets of every release, on the markup the
 * renderers draw today: so from 0.2.0, the first to draw the two, through 0.15.0 (hazard D7c). jsdom
 * applies no CSS, so the question is asked here.
 *
 * Computed values first. Disabled and invalid are each painted otherwise than at rest, off against
 * off and on against on; and whatever part of the control a state changes off, its fill, an edge or
 * its shadow, it changes on too, though not necessarily to the same colour, since a chosen control
 * still has to say it is chosen. That second question is the one Pop failed: its disabled and
 * invalid shadows reached a chosen box and their fills did not. With the keyboard on it, the control
 * is painted otherwise than at rest, off and on, its outline counted.
 *
 * Then what is drawn, since a computed value that differs is not a difference anybody sees (0277:
 * the pictures of one run are compared with a number or with each other, never with one kept from
 * before). Each control is drawn alone, at rest, disabled, invalid and with the keyboard on it, off
 * and on, and compared with itself at rest a moment earlier, over its box and the room around it,
 * where Pop draws its shadow and Dusk its ring:
 *
 * - With the keyboard on it, on each side of the control, the top, the bottom, the left and the
 *   right, at least as many pixels change by 3:1 as a line a pixel wide along that side has, a
 *   pixel belonging to the side it lies nearest. WCAG 2.4.13's contrast for a focus indicator, over
 *   half the area it asks for, as `toggle-seen-browser-test.mjs` asks of the switch.
 * - Disabled and invalid change at least half as many pixels by 2:1 on as they do off: being chosen
 *   does not hide what being disabled or invalid shows. The 2:1 is the switch's, measured there: a
 *   state hidden by an on switch changed no pixel by more than 1.58:1, and the faintest a theme
 *   draws on purpose that it counts is 2.404:1. Where a state changes no pixel by 2:1 off, which
 *   Blueprint's and Dusk's disabled and Blueprint's invalid do by design, there is nothing to hold
 *   on against, and the computed comparison alone holds it; those cells are printed on every run.
 *
 * The playground draws a list of several answers as checkboxes and a radio set, so the first option
 * of each is read. It draws no checkbox field of its own, only the toggle, which is one with a part
 * name: taken off, the element is the box both renderers draw for `type: "checkbox"`, so it is read
 * that way and put back. Disabled, invalid, chosen and the keyboard are set the way a theme reads
 * them, by the element's `disabled`, `checked` and focus and its field's `data-state`, and all of it
 * put back, as `toggle-browser-test.mjs` sets them. Left to right only: no rule a theme writes for
 * the two depends on the reading order. Not held here: a control under the pointer, since a theme
 * switched under a resting pointer is not reliably hovered again; and forced colours, where the
 * system replaces the colours that say each state and, in every theme, takes away the dot of a
 * chosen radio (recorded in risks and debt).
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

/** The form themes, by the name each scopes itself to, as `select-arrow-browser-test.mjs` finds them. */
function themeNames() {
  const directory = join(repo, 'packages', 'themes')
  return readdirSync(directory)
    .filter((name) => name.endsWith('.css'))
    .map((name) => /\[data-formancy-theme='([a-z-]+)'\]/.exec(readFileSync(join(directory, name), 'utf8'))?.[1])
    .filter((name) => name !== undefined)
}

/** The states a theme paints a chosen control in with rules of its own, in the order they are measured. */
const STATES = ['at rest', 'disabled', 'invalid', 'with the keyboard on it']

/** Each state by the name of the field's rule that paints it, for what is printed. */
const RULE = { disabled: 'disabled', invalid: 'invalid', 'with the keyboard on it': 'focus' }

/** The controls read on each sheet, by name, in the order they are read. */
const CONTROLS = ['checkbox', 'checkbox option', 'radio option']

/** The room around a control drawn with it: Pop's shadow, Dusk's ring, an outline and its offset. */
const AROUND = 8

/**
 * The contrast by which a pixel counts as changed: 3:1 for the keyboard, WCAG 2.4.13's, and 2:1 for
 * a state, which the faintest state change a theme draws on purpose passes and an on toggle that hid
 * its state did not (0277). And how much of what a state changes on a control not chosen it must
 * change on a chosen one.
 */
const FOCUS = 3
const STATE = 2
const PLAINLY = 0.5

/** How many times a picture is taken before the premises it lost are reported. */
const ATTEMPTS = 3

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

  /**
   * One control in one theme, state and value, as a theme reads them: its part name off, its field's
   * `data-state`, its `disabled` and `checked`, and the keyboard on it only in the keyboard state.
   */
  function set(control, { theme, state, checked }, focusables) {
    for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
    control.removeAttribute('data-formancy-part')
    control.disabled = state === 'disabled'
    control.closest('[data-formancy-part="field"]').setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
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
    if (control.disabled !== (state === 'disabled') || field.getAttribute('data-state') !== (state === 'invalid' ? 'invalid' : 'valid'))
      premises.push('its disabled or its field’s data-state is not the state measured')
    return {
      premises,
      // What a state paints: the fill, the edges, the shadow and the outline. Not the pointer, which is
      // a cursor and not paint.
      look: {
        fill: style.backgroundColor,
        'top edge': style.borderTopColor,
        'bottom edge': style.borderBottomColor,
        'bottom edge style': style.borderBottomStyle,
        shadow: style.boxShadow,
        outline: style.outlineStyle === 'none' ? 'none' : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
      },
    }
  }

  globalThis.checkedControls = { controlsOf, hold, set, lookOf }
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
              set(control, { theme, state, checked }, focusables)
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

/** What is wrong with one control's paint in one theme, against itself at rest, or nothing. */
function paintProblems(readings, state) {
  const found = []
  for (const value of ['off', 'on']) found.push(...readings[`${state} ${value}`].premises.map((premise) => `${value}, ${premise}`))
  const rest = { off: readings['at rest off'].look, on: readings['at rest on'].look }
  const look = { off: readings[`${state} off`].look, on: readings[`${state} on`].look }
  for (const value of ['off', 'on']) {
    if (Object.keys(rest[value]).every((part) => look[value][part] === rest[value][part])) {
      found.push(`${value} is painted as at rest, ${Object.values(look[value]).join(' | ')}, so the field’s ${RULE[state]} rule does not reach it`)
    }
  }
  // A focus is drawn on a chosen control with whatever shows there, not with what it changes off.
  if (state === 'with the keyboard on it') return found
  for (const part of Object.keys(rest.off)) {
    if (look.off[part] !== rest.off[part] && look.on[part] === rest.on[part]) {
      found.push(`its ${part} is ${look.off[part]} off and ${look.on[part]} on, as at rest, so being chosen hides it`)
    }
  }
  return found
}

/**
 * One control alone in its field, the rest of what holds it hidden so a label that changes with the
 * state is not counted, in one theme, state and value, settled. The theme's fonts are loaded first,
 * since a face that arrives after the picture moves the control within it; and the state is set only
 * then, since a renderer that draws the control again while the page waits puts its `checked` back.
 * Runs in the page.
 */
async function put({ at, name, theme, state, checked, AROUND, names }) {
  const { controlsOf, set } = globalThis.checkedControls
  const found = controlsOf()
  const control = found[at][name]
  const focusables = found.flatMap((sheet) => names.map((each) => sheet[each]))
  for (const sibling of control.parentElement.children) if (sibling !== control) sibling.style.visibility = 'hidden'
  for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', theme)
  void control.getBoundingClientRect()
  await document.fonts.ready
  set(control, { theme, state, checked }, focusables)
  /*
   * Scrolled only when it and the room around it do not fit in the window, or something else is
   * what the window shows at its middle: the playground's bar over the foot of its pane, or the
   * edge of a scroller. Not every time, so a state that thickens one edge does not move the control
   * between its picture and the one at rest it is compared with. At once, not smoothly as a page may
   * ask, so the box read next is where the picture finds it.
   */
  const shown = () => {
    const { top, left, bottom, right } = control.getBoundingClientRect()
    const fits = top >= AROUND && left >= AROUND && bottom <= innerHeight - AROUND && right <= innerWidth - AROUND
    return fits && document.elementFromPoint((left + right) / 2, (top + bottom) / 2) === control
  }
  if (!shown()) control.scrollIntoView({ block: 'center', behavior: 'instant' })
  const { x, y, width, height } = control.getBoundingClientRect()
  return { x, y, width, height, radius: parseFloat(getComputedStyle(control).borderTopLeftRadius), shown: shown() }
}

/**
 * Whether the control is still in the state its picture was taken in, and where it was: a picture
 * that missed it is caught here rather than read as a control that changed nothing. Runs in the page.
 */
function still({ at, name, state, checked, box }) {
  const { controlsOf, lookOf } = globalThis.checkedControls
  const control = controlsOf()[at][name]
  const { x, y } = control.getBoundingClientRect()
  const moved =
    Math.abs(x - box.x) > 0.5 || Math.abs(y - box.y) > 0.5
      ? [`it moved from ${box.x.toFixed(1)},${box.y.toFixed(1)} to ${x.toFixed(1)},${y.toFixed(1)} as its picture was taken`]
      : []
  return [...lookOf(control, { state, checked }).premises, ...moved]
}

/**
 * The pictures read in a page of their own: against the same control at rest, how many pixels of the
 * picture change by 2:1, and how many on each side by 3:1.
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
  const luminance = ({ data, width }, x, y) => {
    const at = (y * width + x) * 4
    return 0.2126 * channel(data[at]) + 0.7152 * channel(data[at + 1]) + 0.0722 * channel(data[at + 2])
  }
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  const results = {}
  for (const job of jobs) {
    const picture = await pixels(shots[job.key])
    const rest = await pixels(shots[job.rest])
    if (picture.width !== rest.width || picture.height !== rest.height) {
      results[job.key] = { moved: true }
      continue
    }
    const { left, top, right, bottom } = job.box
    const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
    let changed = 0
    const sides = { top: 0, bottom: 0, left: 0, right: 0 }
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const step = contrast(luminance(picture, x, y), luminance(rest, x, y))
        if (step >= STATE) changed++
        if (step < FOCUS) continue
        // The side a pixel lies nearest, the box's halves measured from its middle.
        const across = (x + 0.5 - middle.x) / ((right - left) / 2)
        const down = (y + 0.5 - middle.y) / ((bottom - top) / 2)
        sides[Math.abs(across) >= Math.abs(down) ? (across < 0 ? 'left' : 'right') : down < 0 ? 'top' : 'bottom']++
      }
    }
    results[job.key] = { changed, sides }
  }
  return results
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
          for (const state of STATES) {
            for (const checked of [false, true]) {
              const key = `${theme} ${String(at)} ${name} ${state} ${checked ? 'on' : 'off'}`
              /*
               * The renderer owns `checked`: whenever the form draws itself again, for an answer a
               * source or a check sends back or a timer of its own, it puts back the value its model
               * holds, at a moment this page does not choose. So a picture whose premises were lost
               * while it was taken is taken again, a few times at most, and only the last is kept,
               * with what it lost. The computed half needs none of this: it reads in one task.
               */
              let box, clip, lost
              for (let attempt = 0; attempt < ATTEMPTS && (lost === undefined || lost.length > 0); attempt++) {
                box = await page.evaluate(put, { at, name, theme, state, checked, AROUND, names: CONTROLS })
                // Whole pixels, so a pixel of the picture is a pixel of the page and the control's
                // corner lies where `origin` says.
                clip = { x: Math.floor(box.x) - AROUND, y: Math.floor(box.y) - AROUND }
                clip.width = Math.ceil(box.x + box.width) + AROUND - clip.x
                clip.height = Math.ceil(box.y + box.height) + AROUND - clip.y
                shots[key] = (await page.screenshot({ clip })).toString('base64')
                lost = await page.evaluate(still, { at, name, state, checked, box })
                if (!box.shown) lost.push('something else is drawn where it is, so its picture is not of it')
              }
              if (lost.length > 0) premises.set(key, lost)
              if (state === STATES[0]) continue
              const origin = { x: box.x - clip.x, y: box.y - clip.y }
              // A line a pixel wide along each side: its straight run and a quarter of each corner's arc.
              const radius = Math.min(box.radius, box.width / 2, box.height / 2)
              const arc = (Math.PI * radius) / 2 - 2 * radius
              jobs.push({
                key,
                rest: `${theme} ${String(at)} ${name} ${STATES[0]} ${checked ? 'on' : 'off'}`,
                box: { left: origin.x, top: origin.y, right: origin.x + box.width, bottom: origin.y + box.height },
                line: { top: box.width + arc, bottom: box.width + arc, left: box.height + arc, right: box.height + arc },
              })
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

/** The smallest of some readings, with where it was read, for the log. */
function least(readings) {
  return readings.reduce((low, reading) => (low === null || reading.value < low.value ? reading : low), null)
}

export async function checkCheckedControls(browser, url, check) {
  console.log('\na chosen checkbox and radio show disabled, invalid and the keyboard in every theme — 1180×820')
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
      for (const state of STATES.slice(1)) {
        const found = paintProblems(readings, state)
        check(`${theme}, ${renderer(sheet)}’s ${name}, ${state}, is painted so, off and on`, found.length === 0 ? null : found.join('; '))
      }
    }

    const { shots, jobs, premises } = await draw(page, { themes, found })
    const reader = await browser.newPage()
    let results
    try {
      results = await reader.evaluate(analyse, { shots, jobs, STATE, FOCUS })
    } finally {
      await reader.close()
    }
    const margins = { focus: [], plainly: [] }
    const unread = []
    for (const [at, names] of found.entries()) {
      for (const name of names) {
        for (const theme of themes) {
          for (const state of STATES.slice(1)) {
            const where = `${theme} ${String(at)} ${name} ${state}`
            const problems = [...premises.entries()]
              .filter(([key]) => key.startsWith(where) || key.startsWith(`${theme} ${String(at)} ${name} ${STATES[0]}`))
              .map(([key, lost]) => `${key.split(' ').at(-1)}: ${lost.join(', ')}`)
            const reading = { off: results[`${where} off`], on: results[`${where} on`] }
            for (const value of ['off', 'on']) if (reading[value]?.moved === true) problems.push(`${value} moved between its picture and the one at rest`)
            if (problems.length === 0 && state === 'with the keyboard on it') {
              for (const value of ['off', 'on']) {
                const { line } = jobs.find((job) => job.key === `${where} ${value}`)
                const { sides } = reading[value]
                for (const side of Object.keys(line)) margins.focus.push({ value: sides[side] / line[side], where: `${where} ${value}, ${side}` })
                const short = Object.keys(line).filter((side) => sides[side] < line[side])
                if (short.length > 0) {
                  problems.push(
                    `${value}, ${short.map((side) => `${String(sides[side])} pixels at the ${side} change from rest by ${String(FOCUS)}:1, fewer than a line along it, ${line[side].toFixed(0)}`).join(', ')}: the keyboard on it is not seen all the way round`,
                  )
                }
              }
            } else if (problems.length === 0) {
              const { off, on } = { off: reading.off.changed, on: reading.on.changed }
              if (off === 0) unread.push(`${theme} ${name} ${state}`)
              else {
                margins.plainly.push({ value: on / (off * PLAINLY), where: `${where} on` })
                if (on < off * PLAINLY)
                  problems.push(`on, ${String(on)} pixels change from rest by ${String(STATE)}:1, off ${String(off)}: being chosen hides that it is ${state}`)
              }
            }
            check(`${theme}, ${renderer(at)}’s ${name}, ${state}, as drawn, is seen off and on`, problems.length === 0 ? null : problems.join('; '))
          }
        }
      }
    }
    const smallest = Object.entries(margins).map(([question, list]) => {
      const low = least(list)
      return `${question} ${low === null ? 'not read' : `${low.value.toFixed(2)}× at ${low.where}`}`
    })
    console.log(`  smallest margins: ${smallest.join('; ')}`)
    console.log(`  not compared in pixels, off changing none by ${String(STATE)}:1: ${[...new Set(unread)].join(', ') || 'none'}`)
  } finally {
    await page.close()
  }
}
