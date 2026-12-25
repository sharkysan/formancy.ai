import { seen } from './toggle-seen-browser-test.mjs'
import { themeNames } from './shipped-themes.mjs'

/**
 * A field drawn with `widget: "toggle"` is a switch, in every shipped theme, on both renderers'
 * sheets, in every state a theme paints it in and in both reading orders.
 *
 * The toggle is a checkbox with `data-formancy-part="toggle"` on it, and both renderers draw it
 * inside its field. So every rule a theme writes for a field's checkbox reaches it, as does the rule
 * every control in a field shares, and those weigh a field and an attribute: (0,3,1) and (0,3,0).
 * Each theme's toggle rule weighed (0,2,0), so it lost every property the two also set: the switch
 * was drawn as the checkbox, a square with the tick in its `::before`. In Blueprint, Dusk and Paper
 * the checkbox's `background` shorthand also took the knob away, so the toggle was a checkbox. In Pop
 * the knob stayed, a dot filling the box while it was off, and slid almost wholly out of the box when
 * it was turned on: a control showing the state it is not in (hazard D7b). Measured in Chromium on the
 * stylesheets of 0.2.0, the first release with the toggle, and of 0.15.0: 28px square in Pop, 20 in
 * Blueprint and Paper, 22 in Dusk, and a tick in every one. jsdom applies no CSS, so the question is
 * asked here.
 *
 * Once the toggle won its own rules, its knob was still erased wherever a rule that reaches it said
 * `background`, which also clears the image the knob is drawn in: Blueprint's and Dusk's checked
 * checkbox, Paper's checkbox with the keyboard on it, and Blueprint's and Dusk's disabled control.
 * And a toggle that was on then stood above the field's disabled and invalid rules, and hid them. So
 * the switch is judged in four states, since a theme paints each with rules of its own: at rest, with
 * the keyboard on it, disabled, and invalid; in each, off and on; and each left to right and right to
 * left. In every one it is a pill, wider than it is tall with its ends rounded through half its
 * height; its `::before` draws nothing, the tick being the checkbox's; and its knob, at least half as
 * wide as the pill is high, lies inside it, at the start of the line when it is off and at the end
 * when it is on, the start being the right when the form is read right to left, as a platform's
 * switch mirrors. At rest and with the keyboard on it, its fill also says which, as each theme's
 * comment says it must. Disabled and invalid, it is painted otherwise than at rest, off against off
 * and on against on, and on with whatever the state paints it with off, since a toggle standing
 * above those rules would hide what they say; there the state's paint may replace the on colour, and
 * the knob still says which. Disabled or invalid, an on switch casts the shadow an off one does;
 * disabled, it has the edges a chosen checkbox has disabled, so it does not read as live beside one.
 * Disabled and invalid at once, read in the computed pass alone, it keeps everything invalid paints
 * on it, which a rule for disabled as heavy as the invalid one and after it takes away. Then the
 * pill and the knob again under forced colours, where the system's colours replace a theme's and
 * take its gradient knob away, and each theme draws the knob as a box of its own, with on asked to
 * be Highlight, or GrayText disabled; the state paint is not compared there, since the system replaces most of it, and
 * what survives is the drawn pass's question. And in a theme's colours the knob glides, by a transition of the property that
 * moves it, which a colour eased beside a jumping knob is not.
 *
 * The knob is found from the computed values, not from the stylesheet's wording: in a theme's own
 * colours it is the circle in `background-image`, placed by `background-position`, and under forced
 * colours it is the `::after` box, placed by its margin. A knob moved past the pill's end, which
 * comparing two positions as text passed, is out of the pill here.
 *
 * The playground's toggle is the consent at the foot of the starter; it is never disabled there, nor
 * invalid as the page opens. So it is disabled, made invalid and turned on the way a theme reads each,
 * by the element's `disabled` and `checked` and its field's `data-state`, and the reading order by the
 * document's `dir`, for the measurement, and all of it put back in the same task, as
 * `field-beside-browser-test.mjs` makes a field invalid. Not held here: a toggle under the pointer,
 * which lifts in Pop, since a theme switched under a resting pointer is not reliably hovered again;
 * and whether the switch *reads* as one, a judgement of the eye that a shape, a knob and a fill only
 * approach.
 */

/** The states a theme paints a toggle in with rules of its own, in the order they are measured. */
const STATES = ['at rest', 'disabled', 'invalid', 'with the keyboard on it']

/**
 * Disabled and invalid at once, read in the computed pass alone: a rule for one state as heavy as
 * the other's and after it takes what it sets from the other, which comparing each state with rest
 * cannot see.
 */
const BOTH = 'disabled and invalid'

/**
 * The themes whose switch, disabled and on, keeps an edge other than the one a chosen checkbox has
 * disabled, each with its reason. Elsewhere the two are the same, so a disabled switch does not read
 * as live beside a disabled box. A theme named here fails once the two are the same.
 */
const OWN_EDGE = {
  dusk: 'a switch keeps the edge it has off in every state, never the signal (D7b), so disabled it has a disabled control’s; a chosen box’s edge was the signal, and is drawn in the muted ink',
}

/**
 * The knob's least width, as a share of the pill's height inside its edges. The shipped knobs span
 * 0.70 to 0.75 of it, in a theme's colours and under forced colours alike, measured on 2026-12-21.
 * Half leaves each room to be drawn smaller and refuses a speck: a knob 3px across, of the right
 * colour, passed the contrast read at its centre, and is a sixth.
 */
const KNOB_SPAN = 0.5

/**
 * Each theme put on every sheet in turn, and each toggle read in each reading order and state, off
 * and on. Runs in the page.
 */
function measure({ themes, states }) {
  const toggles = [...document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]')]
  const sheets = [...new Set(toggles.map((toggle) => toggle.closest('[data-formancy-theme]')))]
  const was = sheets.map((sheet) => sheet.getAttribute('data-formancy-theme'))
  const fields = toggles.map((toggle) => toggle.closest('[data-formancy-part="field"]'))
  const held = toggles.map((toggle, at) => ({ checked: toggle.checked, disabled: toggle.disabled, state: fields[at].getAttribute('data-state') }))
  const order = document.documentElement.getAttribute('dir')

  /*
   * A theme eases the knob across, so read straight after a change the knob is where the last state
   * left it. Reading a property first makes the browser start the transitions the change asks for,
   * and they are then ended.
   */
  const settle = () => {
    for (const toggle of toggles) void getComputedStyle(toggle).backgroundPosition
    for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish()
  }

  /*
   * Where the knob's centre lies across the padding box, and its radius, from the computed values.
   * As a box, under forced colours: `::after`, a block placed from the content box's start edge by
   * its inline-start margin. As a circle, in a theme's colours: the first `circle at <x>px` in
   * `background-image`, whose first stop is its radius, moved by `background-position`. The gradient
   * is the size of the padding box, as no theme gives it a `background-size`, so a percentage
   * position moves it by nothing. Null where neither is drawn.
   */
  const knobOf = (toggle, style) => {
    const after = getComputedStyle(toggle, '::after')
    if (after.content !== 'none' && after.content !== 'normal' && after.display !== 'none') {
      const size = parseFloat(after.width)
      const start =
        style.direction === 'rtl'
          ? toggle.clientWidth - parseFloat(style.paddingRight) - parseFloat(after.marginRight) - size
          : parseFloat(style.paddingLeft) + parseFloat(after.marginLeft)
      return { centre: start + size / 2, radius: size / 2 }
    }
    const circle = /circle at (-?[\d.]+)px[^,]*,(.*)$/.exec(style.backgroundImage)
    if (circle === null) return null
    const radius = parseFloat(/([\d.]+)px/.exec(circle[2])?.[1] ?? 'NaN')
    const moved = style.backgroundPositionX.endsWith('px') ? parseFloat(style.backgroundPositionX) : 0
    return { centre: moved + parseFloat(circle[1]), radius }
  }

  /*
   * Whether the knob's own movement is eased: a positive duration paired with a property that moves
   * it. Each property takes the duration at its index, the list repeating as CSS repeats it. A colour
   * eased beside a knob that jumps is not a glide.
   */
  const glides = (style) => {
    const durations = style.transitionDuration.split(',').map((duration) => parseFloat(duration))
    return style.transitionProperty
      .split(',')
      .map((property) => property.trim())
      .some((property, at) => ['all', 'background', 'background-position', 'background-position-x'].includes(property) && durations[at % durations.length] > 0)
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
      knob: knobOf(toggle, style),
      room: toggle.clientWidth,
      inner: toggle.clientHeight,
      // Whether it has the keyboard on it, which only the keyboard state may.
      focused: toggle.matches(':focus'),
      fill: style.backgroundColor,
      // What a state paints: the fill, the edges and the shadow. Not the pointer, which is a cursor
      // and not paint, and which the disabled rule changes whatever else it fails to.
      look: {
        fill: style.backgroundColor,
        'top edge': style.borderTopColor,
        'bottom edge': style.borderBottomColor,
        'bottom edge style': style.borderBottomStyle,
        shadow: style.boxShadow,
      },
      glides: glides(style),
    }
  }

  const measured = []
  for (const direction of ['ltr', 'rtl']) {
    document.documentElement.setAttribute('dir', direction)
    for (const state of states) {
      // The last toggle given the keyboard keeps it into the next state unless it is taken away.
      if (state !== 'with the keyboard on it' && toggles.includes(document.activeElement)) document.activeElement.blur()
      toggles.forEach((toggle, at) => {
        toggle.disabled = state === 'disabled' || state === 'disabled and invalid'
        fields[at].setAttribute('data-state', state === 'invalid' || state === 'disabled and invalid' ? 'invalid' : 'valid')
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
          /*
           * Disabled, the edges of the box a checkbox field draws, chosen: the toggle with its part
           * name off is that markup, as `checked-browser-test.mjs` reads it.
           */
          if (state === 'disabled') {
            toggle.removeAttribute('data-formancy-part')
            settle()
            const style = getComputedStyle(toggle)
            readings.box = { 'top edge': style.borderTopColor, 'bottom edge': style.borderBottomColor }
            toggle.setAttribute('data-formancy-part', 'toggle')
          }
          measured.push({
            direction,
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
  }

  if (toggles.includes(document.activeElement)) document.activeElement.blur()
  if (order === null) document.documentElement.removeAttribute('dir')
  else document.documentElement.setAttribute('dir', order)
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
 * What is wrong with one toggle's off and on in one state, or nothing. `colour` asks the fill to say
 * on or off as well as the knob.
 */
function problems({ direction, off, on }, { colour }) {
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
    const knob = reading.knob
    if (knob === null || !(knob.radius > 0)) {
      found.push(`${name} has no knob: no circle in background-image and no ::after box`)
      continue
    }
    if (knob.radius * 2 < reading.inner * KNOB_SPAN) {
      found.push(`${name}, its knob is ${(knob.radius * 2).toFixed(1)}px across, under half the ${String(reading.inner)}px inside the pill`)
    }
    const span = `its knob spans ${(knob.centre - knob.radius).toFixed(1)}–${(knob.centre + knob.radius).toFixed(1)}px`
    // Half a pixel either way: a resolved length is fractional, and the comparison is not about rounding.
    if (knob.centre - knob.radius < -0.5 || knob.centre + knob.radius > reading.room + 0.5) {
      found.push(`${name}, ${span}, outside the pill's ${reading.room}px`)
    }
    // The start of the line is the left read left to right and the right read right to left.
    const atStart = direction === 'rtl' ? knob.centre > reading.room / 2 : knob.centre < reading.room / 2
    if (atStart !== !expected) {
      found.push(
        `${name}, ${span} of ${String(reading.room)}px, at the ${atStart ? 'start' : 'end'} of the line, where ${name} belongs at the ${expected ? 'end' : 'start'}`,
      )
    }
  }
  if (colour && off.fill === on.fill) found.push(`its fill is ${off.fill} on as off`)
  return found
}

export async function checkToggleSwitch(browser, url, check) {
  console.log('\na toggle drawn as a switch in every theme, state and reading order — 1180×820')
  const themes = themeNames()
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 } })
  try {
    await page.goto(url, { waitUntil: 'load' })
    /*
     * Both renderers' toggles, not the first: Angular mounts from an effect after React's commit, so
     * the first toggle on the page can be React's alone. Two or more, so a page drawing a third still
     * reaches the count below and is named there.
     */
    await page
      .waitForFunction(() => document.querySelectorAll('[data-formancy-theme] [data-formancy-part="field"] [data-formancy-part="toggle"]').length >= 2, null, {
        timeout: 30_000,
      })
      .catch(() => undefined)
    const renderer = (sheet) => (sheet === 0 ? 'React' : 'Angular')
    const where = ({ theme, sheet, direction }) => `${theme}, ${renderer(sheet)}’s toggle, ${direction === 'rtl' ? 'right to left' : 'left to right'},`

    /*
     * Every theme the playground offers is one this measures: the list it offers is the data, and the
     * pattern that finds a theme in its stylesheet could miss one quietly.
     */
    const offered = await page
      .getByRole('combobox', { name: 'Theme', exact: true })
      .evaluate((select) => [...select.options].map((option) => option.value), null, { timeout: 30_000 })
      // A chooser not found is reported below by name, as offering nothing, rather than ending the run.
      .catch(() => [])
    // Blueprint's compact density is a choice there and no theme: the same stylesheet, whose rules for it say where
    // a switch stands and nothing of how it is drawn (0299).
    const unmeasured = offered.map((choice) => (choice === 'blueprint-compact' ? 'blueprint' : choice)).filter((theme) => !themes.includes(theme))
    check(
      'every theme the playground offers is measured',
      offered.length === 0 ? 'the playground offers no theme' : unmeasured.length === 0 ? null : `${unmeasured.join(', ')} offered and not measured`,
    )

    const { toggles, sheets, measured } = await page.evaluate(measure, { themes, states: [...STATES, BOTH] })
    // One sheet per renderer, in the order the page draws them, as the signature case reads them.
    check(
      'both renderers draw a toggle inside a field on the playground',
      toggles === 2 && sheets === 2 ? null : `${String(toggles)} toggles on ${String(sheets)} sheets, expected one per renderer`,
    )
    const key = ({ theme, sheet, direction }) => `${theme} ${String(sheet)} ${direction}`
    const rest = new Map(measured.filter(({ state }) => state === 'at rest').map((entry) => [key(entry), entry]))
    const invalid = new Map(measured.filter(({ state }) => state === 'invalid').map((entry) => [key(entry), entry]))
    const ownEdge = Object.keys(OWN_EDGE).filter((theme) => !themes.includes(theme))
    check('every theme named as keeping its own edge disabled is one measured', ownEdge.length === 0 ? null : `${ownEdge.join(', ')} named and not measured`)
    for (const entry of measured) {
      const shown = entry.state === 'at rest' || entry.state === 'with the keyboard on it'
      const found = problems(entry, { colour: shown })
      if (entry.keyboard === false) found.push('the keyboard on it does not show as :focus-visible, so it was not the state measured')
      if (entry.state !== 'with the keyboard on it' && (entry.off.focused || entry.on.focused))
        found.push('it has the keyboard on it, so it was not the state measured')
      /*
       * Disabled and invalid say something a toggle must not hide by standing above the rules that
       * say it. Each is painted otherwise than at rest, off against off and on against on. And what
       * the state paints on a toggle that is off it paints on one that is on: a lost fill passed the
       * first question wherever the state also changed a shadow, as Pop's disabled does.
       */
      const resting = rest.get(key(entry))
      if (!shown && resting !== undefined) {
        for (const name of ['off', 'on']) {
          if (Object.keys(resting[name].look).every((part) => entry[name].look[part] === resting[name].look[part])) {
            found.push(`${name} is painted as at rest, ${Object.values(entry[name].look).join(' | ')}, so the field's ${entry.state} rule does not reach it`)
          }
        }
        for (const [part, painted] of Object.entries(entry.off.look)) {
          if (painted !== resting.off.look[part] && entry.on.look[part] !== painted) {
            found.push(`its ${part} is ${painted} off and ${entry.on.look[part]} on, so the ${entry.state} rule does not reach it on`)
          }
        }
        /*
         * And an on toggle casts the shadow an off one does. A shadow is what says a control is lit or
         * raised, and the state draws its own there, Dusk's ring and Pop's pink, or takes it away; the
         * knob and the fill say on. Dusk's disabled switch kept the glow of a lit one.
         */
        if (entry.on.look.shadow !== entry.off.look.shadow) {
          found.push(`on, it casts ${entry.on.look.shadow}, and off ${entry.off.look.shadow}: being on casts a shadow over being ${entry.state}`)
        }
      }
      /*
       * Disabled, an on switch's edges are a chosen checkbox's, disabled: an edge in the colour that
       * says on, Blueprint's signal or Pop's yellow, read as live beside a box drawn faded.
       */
      if (entry.state === 'disabled' && entry.box !== undefined) {
        const differs = ['top edge', 'bottom edge'].filter((part) => entry.on.look[part] !== entry.box[part])
        const reason = OWN_EDGE[entry.theme]
        if (reason === undefined) {
          for (const part of differs) {
            found.push(`on, its ${part} is ${entry.on.look[part]}, and a chosen checkbox's disabled is ${entry.box[part]}: it reads as live beside one`)
          }
        } else if (differs.length === 0) {
          found.push(`on, its edges are a chosen disabled checkbox's, where it is named as keeping its own, ${reason}: take it off that list`)
        }
      }
      /*
       * Disabled and invalid at once, each part invalid paints is painted still, off and on. In Dusk the
       * rule that takes the glow off a disabled switch weighed what the invalid rule weighs and came
       * after it, so on it took the invalid ring away as well.
       */
      const alone = invalid.get(key(entry))
      if (entry.state === BOTH && resting !== undefined && alone !== undefined) {
        for (const name of ['off', 'on']) {
          for (const [part, painted] of Object.entries(alone[name].look)) {
            if (painted !== resting[name].look[part] && entry[name].look[part] !== painted) {
              found.push(`${name}, its ${part} is ${entry[name].look[part]}, where invalid paints ${painted}: being disabled hides being invalid`)
            }
          }
        }
      }
      check(`${where(entry)} ${entry.state}, is a switch`, found.length === 0 ? null : found.join('; '))
    }

    /*
     * What is drawn, as distinct from what is computed: `toggle-seen-browser-test.mjs` says why. The
     * smallest margin each question passed by is printed whether it passes or not, so a drift shows
     * before it fails, and so are the cells it does not read.
     */
    const drawn = ({ found: colours, smallest, unread, stale }, mode) => {
      for (const [where, found] of colours) {
        const [theme, sheet, ...state] = where.split(' ')
        check(`${theme}, ${renderer(Number(sheet))}’s toggle ${state.join(' ')}${mode}, as drawn, is seen`, found.length === 0 ? null : found.join('; '))
      }
      check(`every cell named as drawn fainter${mode} is one measured`, stale.length === 0 ? null : `${stale.join(', ')} named and not measured`)
      console.log(`  smallest margins${mode}: ${smallest.join('; ')}`)
      console.log(`  not read in pixels${mode}, drawn fainter than 2:1 on purpose: ${unread.join(', ')}`)
    }
    drawn(await seen(browser, page, { themes, states: STATES, measured, toggles, forced: false }), '')

    /*
     * Under forced colours the system chooses the colours, and each theme hands the switch to its
     * pair by a rule of its own, the on state in Highlight, and disabled in the system's GrayText, as
     * a disabled box or circle is (D7d): Highlight on a disabled switch said it was on and live. A
     * rule that lost to the toggle's own left the on state in an author colour the system replaces
     * with its Canvas, the colour off is shown on. So on is asked to be the system's Highlight, or
     * GrayText disabled, as the browser resolves each, and off not to be: comparing the two fills
     * alone passed Paper's lost rule, whose off is the Canvas made transparent and so differs from
     * its on as text while looking the same.
     *
     * Forced colours take a gradient out of `background-image`, as the colour-adjust specification
     * says they do for any image but a `url()`, so a theme's knob is not drawn there. Each theme draws
     * it as an `::after` box instead, and the knob is asked for as it is everywhere else: inside the
     * pill, at the start when off and the end when on.
     */
    await page.emulateMedia({ forcedColors: 'active' })
    const forced = await page.evaluate(measure, { themes, states: STATES })
    const [highlight, grey] = await page.evaluate(() =>
      ['Highlight', 'GrayText'].map((colour) => {
        const probe = document.createElement('i')
        probe.style.backgroundColor = colour
        document.body.append(probe)
        const resolved = getComputedStyle(probe).backgroundColor
        probe.remove()
        return resolved
      }),
    )
    drawn(await seen(browser, page, { themes, states: STATES, measured: forced.measured, toggles, forced: true }), ', under forced colours')
    await page.emulateMedia({ forcedColors: 'none' })
    for (const entry of forced.measured) {
      const found = problems(entry, { colour: false })
      const [want, named] = entry.state === 'disabled' ? [grey, 'GrayText'] : [highlight, 'Highlight']
      if (entry.on.fill !== want) found.push(`on is filled ${entry.on.fill}, not the system's ${named}, ${want}`)
      if (entry.off.fill === want) found.push(`off is filled with the system's ${named}, ${want}, as on is`)
      check(`${where(entry)} ${entry.state}, under forced colours, is a switch`, found.length === 0 ? null : found.join('; '))
    }

    /*
     * The knob glides across, by the toggle's own `transition`: the checkbox's `transition: none`
     * stopped it in every toggle until the toggle's rules won. Reduced motion is not asked about. On
     * this page it cannot fail: every theme stops every transition under it with a rule of its own,
     * and the playground's stylesheet does too, `0.001ms !important`, so a theme whose toggle rule
     * lost there would still be measured still (tried: Pop with its own rule taken out and the
     * toggle's at its old weight passed).
     */
    for (const entry of measured.filter(({ state }) => state === 'at rest')) {
      check(`${where(entry)} glides from off to on`, entry.on.glides ? null : 'its knob jumps: no transition with a duration moves background-position')
    }
  } finally {
    await page.close()
  }
}
