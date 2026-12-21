/**
 * When a pixel of a picture of a control counts as changed, which side of the control it lies on, and
 * how many must change for a state to be seen: what the checks that read pictures of a control decide
 * by, kept in one place so that two of them cannot come to disagree about it unnoticed.
 * `toggle-seen-browser-test.mjs` reads a switch with it, `checked-browser-test.mjs` a checkbox and a
 * radio, `rating-browser-test.mjs` a rating step, and `forced-chosen-browser-test.mjs` every chosen
 * control under forced colours.
 *
 * What each shares, exactly. All four read pixels by `installReader` and its thresholds, and hold the
 * keyboard to a line along every side by `focusProblems`, and a list of faint cells to the cells they
 * measure by `staleFaint`. The checkbox's, the rating step's and the forced-colours check's hold a
 * state to a line along a side, chosen to `PLAINLY` of not chosen, and a faint cell to under that
 * line, by `seenProblems`, and print what they do not read by `printFaint`, and hold a control chosen
 * to a line along a side against it not chosen by `chosenProblems`; the first two look their faint
 * cells up by `faintOf`, since the forced-colours check names a theme's state for every control
 * and a control's state for every theme. The switch's state is its own: it counts the pixels of the
 * whole pill against its straight edge, and names a faint cell as changing none, so it keeps
 * `stateProblems` and what it prints to itself, and `PLAINLY` is shared. All four hold the pixels a
 * state or chosen is seen by to changing clearly, by `decisiveProblems`, the switch's those of its
 * pill.
 *
 * Every comparison is a contrast between the luminance of two pixels, as WCAG measures one, and a
 * picture is compared only with a number or with another picture taken in the same run, never with
 * one kept from before (0277).
 */

/**
 * With the keyboard on a control, a pixel counts when it changes from rest by 3:1, WCAG 2.4.13's
 * contrast for a focus indicator, a criterion at AAA; and each side is held to as many such pixels
 * as a line a pixel wide along it has, half the area 2.4.13 asks for.
 */
export const FOCUS = 3

/**
 * For disabled and invalid, a pixel counts when it changes from rest by 2:1, and so does one that
 * chosen changes against not chosen under forced colours. Measured, not taken from a standard, on
 * 2026-12-21: the on toggles that hid their state changed no pixel by more than 1.42:1 in Paper or
 * 1.58:1 in Dusk's invalid, and the faintest change a theme draws on purpose that this counts,
 * Paper's invalid line on a switch from ink to vermilion, is 2.404:1.
 */
export const STATE = 2

/**
 * A pixel of a text counts as ink where it stands out by 3:1 from the commonest colour inside the
 * text's box, the ground the glyphs are drawn on, whatever paints it: a fill, or the plate a browser
 * draws behind text under forced colours. 3:1 is the least contrast WCAG asks of any text, large text
 * under 1.4.3; under forced colours the palette chooses the colours, so this asks only that a glyph is
 * drawn in something other than its ground. A text drawn in its ground's colour has no ink, however
 * much the plate behind it changes the picture.
 */
export const INK = 3

/**
 * A state a control shows when not chosen, it still shows when chosen, by at least half as many
 * pixels changed by STATE: being chosen does not hide what being disabled or invalid shows. A chosen
 * control has its own colour to give up, so the change on it is not the same change, only no fainter
 * than half of it.
 */
export const PLAINLY = 0.5

/**
 * A state seen, or a control seen chosen, is seen by a line's worth of pixels that change by STATE; the
 * pixel that makes their number reach the line, the line's-th strongest, is the one the answer turns
 * on, and it changes by at least CLEARLY × STATE. A cell whose decisive pixels change by a hair over
 * 2:1 passes on rounding, and a small shift in how a colour is drawn would fail it: Dusk's disabled
 * chosen box was told from one not chosen by its fill, 2.09:1 from the well, 1.04× the 2:1 counted.
 * The mirror of a faint cell, whose strongest change is printed against the same 2:1.
 */
export const CLEARLY = 1.05

/** How many of a picture's changed pixels are kept, strongest first, to find the decisive one by: more than any line along a side is long. */
export const COUNTED = 512

/**
 * With the keyboard on a control, whether each side changes by FOCUS over a line along it, for each
 * value `lines` names, off or on or both, each picture against the same control without the
 * keyboard: the problems, with every side's margin put in `margins.focus`. `lines` holds, by value,
 * the line along each side.
 */
export function focusProblems(reading, lines, margins, where) {
  const found = []
  for (const [value, line] of Object.entries(lines)) {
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
 * Whether the pixels a cell is seen by change clearly, where enough of them change to be seen at all:
 * the line's-th strongest by at least CLEARLY × STATE, its share of STATE in `margins.decisive`.
 * `counted` is the contrast of each pixel changed by STATE, strongest first, `changed` how many there
 * are; `what` is what is seen.
 */
export function decisiveProblems({ changed, counted }, line, margins, { where, what }) {
  const needed = Math.ceil(line)
  if (changed < needed) return []
  if (needed > counted.length) throw new Error(`${where}: a line of ${String(needed)} pixels is longer than the ${String(counted.length)} kept`)
  const decisive = counted[needed - 1]
  margins.decisive.push({ value: decisive / STATE, where })
  if (decisive >= STATE * CLEARLY) return []
  return [
    `${what} is seen by ${String(needed)} pixels changed by ${String(STATE)}:1, the weakest of them by ${decisive.toFixed(2)}:1, ${(decisive / STATE).toFixed(3)}× the ${String(STATE)}:1 a pixel is counted at and under ${String(CLEARLY)}×: a little less contrast and it is not seen`,
  ]
}

/**
 * Whether a state is seen against what it is read against, for each value `lines` names: at least as
 * many pixels change by STATE as a line a pixel wide along one side has, which a state drawn on one
 * edge reaches. Where a theme draws a value fainter on purpose, `faint` names it with the reason, and
 * it must still be fewer: a faint cell drawn plainly fails, so a list of them cannot keep one nobody
 * needs. And on, at least PLAINLY as many as off, wherever both were pictured. Every margin goes in
 * `margins`, a faint cell's as how far below the line it lies, so a cell on the edge of either answer
 * is printed. `lines` holds the line along one side by value; `shows` is what the change says.
 */
export function seenProblems(reading, lines, margins, { where, shows, faint }) {
  const found = []
  for (const [value, line] of Object.entries(lines)) {
    const changed = reading[value].changed
    if (faint[value] !== undefined) {
      margins.faint.push({ value: line / Math.max(changed, 1), where: `${where} ${value}` })
      if (changed >= line)
        found.push(
          `${value}, ${String(changed)} pixels change by ${String(STATE)}:1, a line along a side, ${line.toFixed(0)}, where it is named as drawn fainter, ${faint[value]}: take it off that list`,
        )
      continue
    }
    margins.seen.push({ value: changed / line, where: `${where} ${value}` })
    if (changed < line)
      found.push(
        `${value}, ${String(changed)} pixels change by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: being ${shows} is not seen`,
      )
    found.push(
      ...decisiveProblems(reading[value], line, margins, { where: `${where} ${value}`, what: `being ${shows}` }).map((problem) => `${value}, ${problem}`),
    )
  }
  if (reading.off === undefined || reading.on === undefined) return found
  const { off, on } = { off: reading.off.changed, on: reading.on.changed }
  if (off > 0) {
    margins.plainly.push({ value: on / (off * PLAINLY), where: `${where} on` })
    if (on < off * PLAINLY) found.push(`on, ${String(on)} pixels change by ${String(STATE)}:1, off ${String(off)}: being chosen hides that it is ${shows}`)
  }
  return found
}

/**
 * Whether a control chosen is told from the same control not chosen, in one state: at least as many
 * pixels change by STATE as a line a pixel wide along one side has, the margin in `margins.chosen`.
 * `why` says what it means where they do not.
 */
export function chosenProblems(reading, line, margins, { where, why }) {
  margins.chosen.push({ value: reading.changed / line, where })
  if (reading.changed >= line) return decisiveProblems(reading, line, margins, { where, what: 'chosen' })
  return [`${String(reading.changed)} pixels change from not chosen by ${String(STATE)}:1, fewer than a line along a side, ${line.toFixed(0)}: ${why}`]
}

/**
 * The values of one cell a list names as drawn fainter on purpose, each name `<cell> <value>`: for
 * off and on, the reason it is not read, or nothing.
 */
export function faintOf(list, cell) {
  return Object.fromEntries(['off', 'on'].flatMap((value) => (Object.hasOwn(list, `${cell} ${value}`) ? [[value, list[`${cell} ${value}`]]] : [])))
}

/** The names on a list of faint cells that name nothing measured: each is a name kept for nothing. `measured` holds every name a cell measured would have. */
export function staleFaint(list, measured) {
  const names = new Set(measured)
  return Object.keys(list).filter((name) => !names.has(name))
}

/**
 * Prints each value of a cell not read in pixels, with its reason and the strongest change of any
 * pixel read beside it, as a share of the STATE a pixel is counted at: a faint cell whose strongest
 * change comes near STATE is one a little more contrast would count whole, on the edge of failing as
 * drawn plainly, and that is printed where it can be seen.
 */
export function printFaint(named, faint, reading) {
  for (const [value, why] of Object.entries(faint)) {
    const strongest = reading[value]?.strongest
    const against =
      strongest === undefined
        ? ''
        : `; its strongest change ${strongest.toFixed(2)}:1, ${(strongest / STATE).toFixed(2)}× the ${String(STATE)}:1 a pixel is counted at`
    console.log(`  skip  ${named} ${value}: not read in pixels, ${why}${against}`)
  }
}

/**
 * A text marked, a step chosen or a row arrowed to, keeps at least half the ink it has unmarked, and
 * at least as many pixels of it as its box is tall: a glyph's strokes cross its line, so a text that
 * can be read has a column of ink at the least, where eleven pixels anywhere in a box would pass half
 * of a small unmarked reading.
 */
export const LEGIBLY = 0.5

/**
 * Whether a text marked, `on`, can still be read against the same text unmarked, `off`, each as
 * `ink` reads it in a picture of the same run: the problems, and the margin it passed by. A reading
 * that is missing is a problem, not a pass: a text the check no longer finds has no ink job, and the
 * control would pass on what else it draws.
 */
export function legibility({ on, off }) {
  if (on === undefined || off === undefined) return { problems: ['its text was not found, so its ink was not read'] }
  if (off.ink === 0) return { problems: [`unmarked, its text has no ink by ${String(INK)}:1 in a box of ${String(off.box)} pixels, so this measures nothing`] }
  const [half, floor] = [off.ink * LEGIBLY, on.height]
  const problems = []
  if (on.ink < half)
    problems.push(`${String(on.ink)} of its text’s pixels stand out from their ground by ${String(INK)}:1, under half the ${String(off.ink)} unmarked`)
  if (on.ink < floor) problems.push(`${String(on.ink)} of its text’s pixels stand out by ${String(INK)}:1, fewer than its box is tall, ${String(floor)}`)
  if (problems.length > 0) problems.push('it cannot be read')
  return { problems, margin: on.ink / Math.max(half, floor) }
}

/**
 * A line a pixel wide along each side of a control, by its shape. A pill's sides are its straight
 * top and bottom and a half-circle at either end. A box's, or a circle's, are its four sides, each a
 * straight run and a quarter of the arc of each corner it meets.
 */
export function lineAlong(shape, { width, height, radius = 0 }) {
  if (shape === 'pill') {
    const straight = width - height
    const end = (Math.PI * height) / 2
    return { top: straight, bottom: straight, start: end, end }
  }
  const corner = Math.min(radius, width / 2, height / 2)
  const arc = (Math.PI * corner) / 2 - 2 * corner
  return { top: width + arc, bottom: width + arc, left: height + arc, right: height + arc }
}

/**
 * Puts the functions that read pictures on a page of their own, as `seenInPixels`: a function handed
 * to a page carries nothing it closes over, so they are put there once and called by name. Runs in
 * the page.
 */
export function installReader({ FOCUS, STATE, INK, COUNTED }) {
  /** A picture's pixels, from the PNG a screenshot returns. */
  async function picture(png) {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, image.width, image.height)
  }

  const channel = (value) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)

  /** The relative luminance of the pixel at a place, which may fall between pixels. */
  function luminance({ data, width }, x, y) {
    const at = (Math.floor(y) * width + Math.floor(x)) * 4
    return 0.2126 * channel(data[at]) + 0.7152 * channel(data[at + 1]) + 0.0722 * channel(data[at + 2])
  }

  function contrast(a, b) {
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }

  /**
   * Which side of a control the pixel whose corner is at x, y lies on, by its centre. A pill: the
   * end whose half-circle it lies across, and otherwise the top or the bottom by the half it lies in.
   * A box or a circle: the side it lies nearest, its distance from the middle measured in halves of
   * the box across and down, so a corner's pixels split between the two sides it joins.
   */
  function sideOf(shape, { left, top, right, bottom }, x, y) {
    if (shape === 'pill') {
      const half = (bottom - top) / 2
      return x + 0.5 < left + half ? 'start' : x + 0.5 > right - half ? 'end' : y + 0.5 < top + half ? 'top' : 'bottom'
    }
    const across = (x + 0.5 - (left + right) / 2) / ((right - left) / 2)
    const down = (y + 0.5 - (top + bottom) / 2) / ((bottom - top) / 2)
    return Math.abs(across) >= Math.abs(down) ? (across < 0 ? 'left' : 'right') : down < 0 ? 'top' : 'bottom'
  }

  /**
   * A picture against the same control at rest, the two the same size: how many pixels change by
   * STATE inside the control's box and over the whole picture, the room around the box included, how
   * many change by FOCUS on each side, and the strongest change of any pixel; and the contrast of the
   * COUNTED strongest of those that change by STATE, over the whole picture and inside the box.
   */
  function changes(shown, rest, { shape, box }) {
    let inBox = 0
    let changed = 0
    let strongest = 1
    const [counted, countedInBox] = [[], []]
    const sides = shape === 'pill' ? { top: 0, bottom: 0, start: 0, end: 0 } : { top: 0, bottom: 0, left: 0, right: 0 }
    for (let y = 0; y < shown.height; y++) {
      for (let x = 0; x < shown.width; x++) {
        const step = contrast(luminance(shown, x, y), luminance(rest, x, y))
        strongest = Math.max(strongest, step)
        if (step >= FOCUS) sides[sideOf(shape, box, x, y)]++
        if (step < STATE) continue
        changed++
        counted.push(step)
        if (x + 0.5 >= box.left && x + 0.5 < box.right && y + 0.5 >= box.top && y + 0.5 < box.bottom) {
          inBox++
          countedInBox.push(step)
        }
      }
    }
    const strongestFirst = (steps) => steps.sort((a, b) => b - a).slice(0, COUNTED)
    return { inBox, changed, sides, strongest, counted: strongestFirst(counted), countedInBox: strongestFirst(countedInBox) }
  }

  /**
   * How many pixels inside a text's box stand out by INK from the box's commonest luminance, its
   * ground, with the box's area and height; the box in whole pixels of the picture, inside the text
   * so no edge of what holds it is counted as a stroke.
   */
  function ink(shown, { left, top, right, bottom }) {
    const counts = new Map()
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const key = luminance(shown, x, y).toFixed(4)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    if (counts.size === 0) return { ink: 0, box: 0, height: 0 }
    const ground = Number([...counts.entries()].reduce((most, entry) => (entry[1] > most[1] ? entry : most))[0])
    let found = 0
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) if (contrast(luminance(shown, x, y), ground) >= INK) found++
    return { ink: found, box: (right - left) * (bottom - top), height: bottom - top }
  }

  globalThis.seenInPixels = { picture, luminance, contrast, changes, ink }
}
