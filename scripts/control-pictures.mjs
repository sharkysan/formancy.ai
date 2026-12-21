import { COUNTED, FOCUS, INK, STATE, installReader } from './seen-in-pixels.mjs'

/**
 * Pictures of one control on the playground, each taken with the premises it was taken under, and
 * read against another of the same run by `seen-in-pixels.mjs` (0277): how the checks that read a
 * control's pixels take them, kept in one place so that two of them cannot come to take them
 * differently. `checked-browser-test.mjs`, `rating-browser-test.mjs` and
 * `forced-chosen-browser-test.mjs` take theirs here, and `typeahead-browser-test.mjs` reads its own
 * here.
 *
 * Each check puts what it knows about its controls on the page under a name of its own, `api`, and
 * these functions find it there: `controlsOf()`, each renderer's sheet's controls by name;
 * `targetOf(control, name)`, what is pictured, the control unless the check says otherwise;
 * `textOf(control, name)`, where the check reads a text in the picture, the element holding it;
 * `set(name, control, cell, all)`, which puts one control in one cell, a theme, a state and a value;
 * and `premisesOf(control, cell, name)`, what was not as the cell says. A function handed to the page
 * carries nothing it closes over, which is why the check's knowledge is looked up there by name.
 */

/** How many times a picture, or a reading the pointer is moved for, is taken before the premises it lost are reported. */
export const ATTEMPTS = 3

/**
 * One control alone in its field, the rest of what holds it hidden so a label that changes with the
 * state is not counted, in one cell, settled. The theme's fonts are loaded first, since a face that
 * arrives after the picture moves the control within it; and the cell is set only then, since a
 * renderer that draws the control again while the page waits puts its `checked` back. Runs in the
 * page.
 */
async function put({ api, at, name, cell, AROUND, names }) {
  const { controlsOf, targetOf, textOf, set } = globalThis[api]
  const found = controlsOf()
  const control = found[at][name]
  const target = targetOf?.(control, name) ?? control
  const all = found.flatMap((sheet) => names.map((each) => sheet[each]))
  for (const sibling of target.parentElement.children) sibling.style.visibility = sibling === target ? '' : 'hidden'
  for (const sheet of document.querySelectorAll('[data-formancy-theme]')) sheet.setAttribute('data-formancy-theme', cell.theme)
  void target.getBoundingClientRect()
  await document.fonts.ready
  set(name, control, cell, all)
  /*
   * Scrolled only when it and the room around it do not fit in the window, or something else is
   * what the window shows at its middle: the playground's bar over the foot of its pane, or the
   * edge of a scroller. Not every time, so a state that thickens one edge does not move the control
   * between its picture and the one it is compared with. At once, not smoothly as a page may ask, so
   * the box read next is where the picture finds it. What is pictured may hold what the window
   * shows, as a rating step holds its number.
   */
  const shown = () => {
    const { top, left, bottom, right } = target.getBoundingClientRect()
    const fits = top >= AROUND && left >= AROUND && bottom <= innerHeight - AROUND && right <= innerWidth - AROUND
    return fits && target.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
  }
  if (!shown()) target.scrollIntoView({ block: 'center', behavior: 'instant' })
  const { x, y, width, height } = target.getBoundingClientRect()
  // The box of the glyphs themselves, not of the element holding them, which a grid may stretch.
  const holder = textOf?.(control, name)
  const range = document.createRange()
  if (holder) range.selectNodeContents(holder)
  const text = holder ? range.getBoundingClientRect().toJSON() : null
  return { x, y, width, height, radius: parseFloat(getComputedStyle(target).borderTopLeftRadius), shown: shown(), text }
}

/**
 * Whether the control is still in the cell its picture was taken in, and where it was: a picture
 * that missed it is caught here rather than read as a control that changed nothing. Runs in the page.
 */
function still({ api, at, name, cell, box }) {
  const { controlsOf, targetOf, premisesOf } = globalThis[api]
  const control = controlsOf()[at][name]
  const { x, y } = (targetOf?.(control, name) ?? control).getBoundingClientRect()
  const moved =
    Math.abs(x - box.x) > 0.5 || Math.abs(y - box.y) > 0.5
      ? [`it moved from ${box.x.toFixed(1)},${box.y.toFixed(1)} to ${x.toFixed(1)},${y.toFixed(1)} as its picture was taken`]
      : []
  return [...premisesOf(control, cell, name), ...moved]
}

/**
 * A clip of whole pixels round a box and the room `around` it, so a pixel of the picture is a pixel
 * of the page and the box's corner lies where the box says.
 */
export function wholeClip({ x, y, width, height }, around = 0) {
  const clip = { x: Math.floor(x) - around, y: Math.floor(y) - around }
  return { ...clip, width: Math.ceil(x + width) + around - clip.x, height: Math.ceil(y + height) + around - clip.y }
}

/** A text's box in whole pixels inside it, within a clip, so its edge's blend with what surrounds it is not read. */
export function innerBox({ left, top, right, bottom }, clip) {
  return { left: Math.ceil(left) - clip.x, top: Math.ceil(top) - clip.y, right: Math.floor(right) - clip.x, bottom: Math.floor(bottom) - clip.y }
}

/**
 * One control's picture in one cell, with the room `around` it, where its box lies in the picture,
 * and what was lost while it was taken. The renderer owns `checked`: whenever the form draws itself
 * again, for an answer a source or a check sends back or a timer of its own, it puts back the value
 * its model holds, at a moment the page does not choose. So a picture whose premises were lost while
 * it was taken is taken again, a few times at most, and only the last is kept, with what it lost.
 */
export async function shoot(page, { api, at, name, cell, names, around }) {
  let box, clip, lost, shot
  for (let attempt = 0; attempt < ATTEMPTS && (lost === undefined || lost.length > 0); attempt++) {
    box = await page.evaluate(put, { api, at, name, cell, AROUND: around, names })
    clip = wholeClip(box, around)
    shot = (await page.screenshot({ clip })).toString('base64')
    lost = await page.evaluate(still, { api, at, name, cell, box })
    if (!box.shown) lost.push('something else is drawn where it is, so its picture is not of it')
  }
  const origin = { x: box.x - clip.x, y: box.y - clip.y }
  const text = box.text && innerBox(box.text, clip)
  return {
    shot,
    lost,
    size: box,
    box: { left: origin.x, top: origin.y, right: origin.x + box.width, bottom: origin.y + box.height },
    text,
  }
}

/**
 * Each picture against the one it is compared with, or marked as moved where the two differ in size;
 * or, for a job that names a text and nothing to compare with, the ink of that text. Runs in a page
 * of its own.
 */
async function analyse({ shots, jobs }) {
  const { picture, changes, ink } = globalThis.seenInPixels
  const results = {}
  for (const job of jobs) {
    const shown = await picture(shots[job.shot ?? job.key])
    if (job.against === undefined) {
      results[job.key] = ink(shown, job.text)
      continue
    }
    const against = await picture(shots[job.against])
    results[job.key] =
      shown.width === against.width && shown.height === against.height ? changes(shown, against, { shape: job.shape, box: job.box }) : { moved: true }
  }
  return results
}

/**
 * Every job's picture read against the one it names, `{ key, against, shape, box }`, or for the ink
 * of a text in it, `{ key, shot, text }`, in a page of its own, so nothing the form's page does
 * reaches the reading.
 */
export async function readPictures(browser, { shots, jobs }) {
  const reader = await browser.newPage()
  try {
    await reader.evaluate(installReader, { FOCUS, STATE, INK, COUNTED })
    return await reader.evaluate(analyse, { shots, jobs })
  } finally {
    await reader.close()
  }
}

/** The smallest of some readings, with where it was read, for the log. */
export function least(readings) {
  return readings.reduce((low, reading) => (low === null || reading.value < low.value ? reading : low), null)
}

/** The smallest margin each question passed by, for the log. */
export function smallestMargins(margins) {
  return Object.entries(margins)
    .map(([asked, list]) => {
      const low = least(list)
      return `${asked} ${low === null ? 'not read' : `${low.value.toFixed(2)}× at ${low.where}`}`
    })
    .join('; ')
}
