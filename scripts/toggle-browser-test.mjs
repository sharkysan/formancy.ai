import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * A field drawn with `widget: "toggle"` is a switch, in every shipped theme, on both renderers'
 * sheets, in every state a theme paints it in.
 *
 * The toggle is a checkbox with `data-formancy-part="toggle"` on it, and both renderers draw it
 * inside its field. So every rule a theme writes for a field's checkbox reaches it, as does the rule
 * every control in a field shares, and those weigh a field and an attribute: (0,3,1) and (0,3,0).
 * Each theme's toggle rule weighed (0,2,0), so it lost every property the two also set: the switch
 * was drawn as the checkbox, a square with the tick in its `::before`. In Blueprint, Dusk and Paper
 * the checkbox's `background` shorthand also took the knob away, so the toggle was a checkbox. In Pop
 * the knob stayed, a dot filling the box while it was off, and slid almost wholly out of the box when
 * it was turned on: a control showing the state it is not in (hazard D7b). Measured in Chromium on the stylesheets
 * of 0.2.0, the first release with the toggle, and of 0.15.0: 28px square in Pop, 20 in Blueprint and
 * Paper, 22 in Dusk, and a tick in every one. jsdom applies no CSS, so the question is asked here.
 *
 * Once the toggle won its own rules, its knob was still erased wherever a rule that reaches it said
 * `background`, which also clears the image the knob is drawn in: Blueprint's and Dusk's checked
 * checkbox, Paper's checkbox with the keyboard on it, and Blueprint's and Dusk's disabled control. So the switch is
 * judged in four states, since a theme paints each with rules of its own: at rest, with the keyboard
 * on it, disabled, and invalid. In each, off and on: it is a pill, wider than it is tall with its
 * ends rounded through half its height; its `::before` draws nothing, the tick being the checkbox's;
 * it says on or off by where its knob is and by its fill, as each theme's comment says it must; and,
 * disabled or invalid, it is painted unlike at rest, since a toggle standing above those rules would
 * hide what they say. Then once under forced colours, where each theme hands the switch to the
 * system's colours by a rule of its own; and its knob glides, by its own rule.
 *
 * The playground's toggle is the consent at the foot of the starter; it is never disabled there, nor
 * invalid as the page opens. So it is disabled, made invalid and turned on the way a
 * theme reads each, by the element's `disabled` and `checked` and its field's `data-state`, for the
 * measurement, and put back in the same task, as `field-beside-browser-test.mjs` makes a field
 * invalid. Not held here: a toggle under the pointer, which lifts in Pop, since a theme switched under
 * a resting pointer is not reliably hovered again; and whether the switch *reads* as one, a judgement
 * of the eye that a shape, a knob and a fill only approach.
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

/** The states a theme paints a toggle in with rules of its own, in the order they are measured. */
const STATES = ['at rest', 'disabled', 'invalid', 'with the keyboard on it']

/**
 * Each theme put on every sheet in turn, and each toggle read in each state, off and on. Runs in the
 * page. `states` is which of `STATES` to measure: under forced colours only the toggle at rest is
 * asked about.
 */
function measure({ themes, states }) {
  const toggles = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
  const sheets = [...new Set(toggles.map((toggle) => toggle.closest('[data-formancy-theme]')))]
  const was = sheets.map((sheet) => sheet.getAttribute('data-formancy-theme'))
  const fields = toggles.map((toggle) => toggle.closest('[data-formancy-part="field"]'))
  const held = toggles.map((toggle, at) => ({ checked: toggle.checked, disabled: toggle.disabled, state: fields[at].getAttribute('data-state') }))

  /*
   * A theme eases the knob across, so read straight after a change the knob is where the last state
   * left it. Reading a property first makes the browser start the transitions the change asks for,
   * and they are then ended.
   */
  const settle = () => {
    for (const toggle of toggles) void getComputedStyle(toggle).backgroundPosition
    for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish()
  }
  const read = (toggle) => {
    const style = getComputedStyle(toggle)
    const { width, height } = toggle.getBoundingClientRect()
    return {
      checked: toggle.matches(':checked'),
      width,
      height,
      // The smallest corner, so one square corner on a pill counts.
      radius: Math.min(...['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((corner) => parseFloat(style[`border${corner}Radius`]))),
      tick: getComputedStyle(toggle, '::before').content,
      knob: style.backgroundImage,
      at: `${style.backgroundPositionX} ${style.backgroundPositionY}`,
      fill: style.backgroundColor,
      // What a state paints besides the knob and the fill: the edges, the shadow and the pointer.
      look: [style.borderTopColor, style.borderBottomColor, style.borderBottomStyle, style.boxShadow, style.cursor].join(' | '),
      eased: style.transitionDuration.split(',').some((duration) => parseFloat(duration) > 0),
    }
  }

  const measured = []
  for (const state of states) {
    toggles.forEach((toggle, at) => {
      toggle.disabled = state === 'disabled'
      fields[at].setAttribute('data-state', state === 'invalid' ? 'invalid' : 'valid')
    })
    for (const theme of themes) {
      for (const sheet of sheets) sheet.setAttribute('data-formancy-theme', theme)
      for (const toggle of toggles) {
        // One element has the keyboard at a time, so each toggle is given it in turn and read there.
        if (state === 'with the keyboard on it') toggle.focus()
        const readings = {}
        for (const checked of [false, true]) {
          toggle.checked = checked
          settle()
          readings[checked ? 'on' : 'off'] = read(toggle)
        }
        measured.push({
          state,
          theme,
          sheet: sheets.indexOf(toggle.closest('[data-formancy-theme]')),
          // Whether the keyboard on it is shown as the keyboard's, which is the state a theme paints.
          keyboard: state === 'with the keyboard on it' ? toggle.matches(':focus-visible') : null,
          ...readings,
        })
      }
    }
  }

  if (toggles.includes(document.activeElement)) document.activeElement.blur()
  toggles.forEach((toggle, at) => {
    toggle.checked = held[at].checked
    toggle.disabled = held[at].disabled
    if (held[at].state === null) fields[at].removeAttribute('data-state')
    else fields[at].setAttribute('data-state', held[at].state)
  })
  sheets.forEach((sheet, at) => sheet.setAttribute('data-formancy-theme', was[at] ?? ''))
  return { toggles: toggles.length, sheets: sheets.length, measured }
}

/**
 * What is wrong with one toggle's off and on in one state, or nothing. `knob: false` leaves the knob
 * out, for forced colours, where the browser draws none.
 */
function problems({ off, on }, { knob = true } = {}) {
  const found = []
  for (const [name, reading, expected] of [
    ['off', off, false],
    ['on', on, true],
  ]) {
    // The measurement's own premise: a toggle read as on that the browser did not take as checked
    // would let a switch that ignores `:checked` pass as one that moves.
    if (reading.checked !== expected) found.push(`${name} is ${reading.checked ? '' : 'not '}:checked, so it was not the state measured`)
    if (!(reading.width > reading.height && reading.radius >= reading.height / 2 - 0.5)) {
      found.push(`${name} is ${reading.width.toFixed(1)}×${reading.height.toFixed(1)}px with corners of ${String(reading.radius)}px, a box rather than a pill`)
    }
    if (reading.tick !== 'none' && reading.tick !== 'normal') found.push(`${name} draws ${reading.tick} in ::before, the checkbox's tick`)
    if (knob && reading.knob === 'none') found.push(`${name} has no knob: background-image is none`)
  }
  if (knob && off.knob !== 'none' && on.knob !== 'none' && off.at === on.at) found.push(`the knob stays at ${off.at} when it is turned on`)
  if (off.fill === on.fill) found.push(`its fill is ${off.fill} on as off`)
  return found
}

export async function checkToggleSwitch(browser, url, check) {
  console.log('\na toggle drawn as a switch in every theme and state — 1180×820')
  const themes = themeNames()
  check('the themes are found, so there is something to put on the form', themes.length > 1 ? null : `${String(themes.length)} themes found`)
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForSelector('[data-formancy-part="field"] [data-formancy-part="toggle"]', { timeout: 30_000 })
    const renderer = (sheet) => (sheet === 0 ? 'React' : 'Angular')

    const { toggles, sheets, measured } = await page.evaluate(measure, { themes, states: STATES })
    // One sheet per renderer, in the order the page draws them, as the signature case reads them.
    check(
      'both renderers draw a toggle inside a field on the playground',
      toggles === 2 && sheets === 2 ? null : `${String(toggles)} toggles on ${String(sheets)} sheets, expected one per renderer`,
    )
    const rest = new Map(measured.filter(({ state }) => state === 'at rest').map((entry) => [`${entry.theme} ${String(entry.sheet)}`, entry]))
    for (const entry of measured) {
      const found = problems(entry)
      if (entry.keyboard === false) found.push('the keyboard on it does not show as :focus-visible, so it was not the state measured')
      // Disabled and invalid say something a toggle must not hide by standing above the rules that say it.
      const resting = rest.get(`${entry.theme} ${String(entry.sheet)}`)
      if (
        (entry.state === 'disabled' || entry.state === 'invalid') &&
        resting !== undefined &&
        entry.off.look === resting.off.look &&
        entry.off.fill === resting.off.fill
      ) {
        found.push(`it is painted as at rest, ${entry.off.look}, so the field's ${entry.state} rule does not reach it`)
      }
      check(`${entry.theme}, ${renderer(entry.sheet)}’s toggle ${entry.state} is a switch`, found.length === 0 ? null : found.join('; '))
    }

    /*
     * Under forced colours the system chooses the colours, and each theme hands the switch to its
     * pair by a rule of its own, the on state in Highlight. A rule that lost to the toggle's own left
     * the on state in an author colour the system replaces with its Canvas, the colour off is shown
     * on. So on is asked to be the system's Highlight, as the browser resolves it, and off not to be:
     * comparing the two fills alone passed Paper's lost rule, whose off is the Canvas made transparent
     * and so differs from its on as text while looking the same.
     *
     * The knob is not asked about: forced colours take a gradient out of `background-image`, as the
     * colour-adjust specification says they do for any image but a `url()`, so Chromium draws no knob
     * there whatever a theme writes, and the fill alone says on or off (D7b's residual).
     */
    await page.emulateMedia({ forcedColors: 'active' })
    const forced = await page.evaluate(measure, { themes, states: ['at rest'] })
    const highlight = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.backgroundColor = 'Highlight'
      document.body.append(probe)
      const resolved = getComputedStyle(probe).backgroundColor
      probe.remove()
      return resolved
    })
    for (const entry of forced.measured) {
      const found = problems(entry, { knob: false })
      if (entry.on.fill !== highlight) found.push(`on is filled ${entry.on.fill}, not the system's Highlight, ${highlight}`)
      if (entry.off.fill === highlight) found.push(`off is filled with the system's Highlight, ${highlight}, as on is`)
      check(`${entry.theme}, ${renderer(entry.sheet)}’s toggle under forced colours is a switch`, found.length === 0 ? null : found.join('; '))
    }
    await page.emulateMedia({ forcedColors: 'none' })

    /*
     * The knob glides across, by the toggle's own `transition`: the checkbox's `transition: none`
     * stopped it in every toggle until the toggle's rules won. Reduced motion is not asked about. On
     * this page it cannot fail: every theme stops every transition under it with a rule of its own,
     * and the playground's stylesheet does too, `0.001ms !important`, so a theme whose toggle rule
     * lost there would still be measured still (tried: Pop with its own rule taken out and the
     * toggle's at its old weight passed).
     */
    for (const entry of measured.filter(({ state }) => state === 'at rest')) {
      check(
        `${entry.theme}, ${renderer(entry.sheet)}’s toggle glides from off to on`,
        entry.on.eased ? null : 'its knob jumps: the transition in effect is none, the checkbox’s',
      )
    }
  } finally {
    await page.close()
  }
}
