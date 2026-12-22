import { useEffect, useState } from 'react'

/**
 * Whether the running submission steps aside: whether a part of the page passing under it has
 * something there it would cover.
 *
 * The panel is fixed to the screen's corner, and no band keeps a lane for it: reserved on every
 * band, the lane left a seventh of the screen at 1920 to a third at 768 empty the whole way
 * down, which [0053](../../../docs/decisions/0053-the-page-is-the-product.md) took out once
 * already. So the panel moves for the page instead of the page for the panel (0282). Two
 * questions, asked at the two rates they change at, and never per frame:
 *
 * - **Does a part reach the panel's column?** The geometry of its words and of what it draws,
 *   asked of a part when it changes size, of every part when the panel's column moves, and of
 *   every part again once the faces are in, since a deep link or a reload halfway down draws
 *   the panel before they are. A heading or a paragraph whose measure ends left of the panel
 *   does not reach it; a grid of cards, a transcript or a code window does.
 * - **Which parts are in the panel's rows now?** An `IntersectionObserver` whose root is the
 *   viewport cut down to those rows, so the browser says when a part enters or leaves them and
 *   nothing runs per scroll, for the reason `useJourney` gives. Built again only when the rows
 *   move, when the panel or the window changes size: the panel grows a line with every answer,
 *   and no part's reach changes with it.
 *
 * The rows reach 3rem beyond the panel above and below it, so a part coming into them has
 * started the panel's fade before it reaches the panel's box. A panel's height, the first
 * reach tried, took in most of the screen, and the panel was drawn on 2 to 19 of every 100
 * steps of the guard's reading of the page.
 *
 * It does not step aside while focus is in it. Its code window scrolls, so Chromium lets it
 * take focus, and an element made inert drops its focus to the page's body: a reader who
 * clicked into the window to scroll it would lose their place at the next card.
 */
export function useStepsAside(panel: HTMLElement | null): boolean {
  // Aside until the first answer: a panel drawn and then withdrawn would flash over a card.
  const [aside, setAside] = useState(true)

  useEffect(() => {
    if (panel === null) return
    const document = panel.ownerDocument
    const view = document.defaultView
    const main = document.querySelector('main')
    if (view === null || main === null) return
    const parts = [...main.children, ...document.querySelectorAll('footer')].flatMap(partsOf)
    const reaching = new Set<Element>()
    const under = new Set<Element>()
    // What has changed since the last frame: the parts to ask again, and whether the rows moved.
    const stale = new Set<Element>(parts)
    let moved = true
    let column = Number.NaN
    let rows: IntersectionObserver | undefined
    let answered = false
    let held = false
    let frame = 0
    let live = true

    const decide = (): void => {
      // Until the rows have answered, nothing is known to be under it; while focus is in it,
      // stepping aside would take the focus with it.
      if (answered && !held) setAside([...under].some((part) => reaching.has(part)))
    }

    const watch = (box: DOMRect): IntersectionObserver => {
      const ahead = 3 * parseFloat(view.getComputedStyle(document.documentElement).fontSize)
      const height = document.documentElement.clientHeight
      // Not emptied of the last rows' answer: the first answer from these names every part, in
      // the rows or not, and until it comes the last one is a frame out rather than wrong.
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) under.add(entry.target)
            else under.delete(entry.target)
          }
          answered = true
          decide()
        },
        { rootMargin: `${String(-Math.round(box.top - ahead))}px 0px ${String(-Math.round(height - box.bottom - ahead))}px 0px` },
      )
      for (const part of parts) observer.observe(part)
      return observer
    }

    const measure = (): void => {
      frame = 0
      const box = panel.getBoundingClientRect()
      // Not drawn: below the width the panel is drawn from, it is `display: none`, and has no
      // column and no rows. Aside, so that drawn again it waits for an answer as it did at first.
      if (box.width === 0) {
        rows?.disconnect()
        rows = undefined
        answered = false
        under.clear()
        column = Number.NaN
        moved = true
        setAside(true)
        return
      }
      // The panel's inset from the screen's edge, kept as the gap a band's content keeps before it.
      const edge = box.left - (document.documentElement.clientWidth - box.right)
      if (edge !== column) {
        column = edge
        for (const part of parts) stale.add(part)
      }
      for (const part of stale) {
        if (reaches(part, column)) reaching.add(part)
        else reaching.delete(part)
      }
      stale.clear()
      if (moved) {
        moved = false
        rows?.disconnect()
        rows = watch(box)
      }
      decide()
    }

    const schedule = (): void => {
      if (frame === 0) frame = view.requestAnimationFrame(measure)
    }

    const sizes = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        if (target === panel) moved = true
        else stale.add(target)
      }
      schedule()
    })
    for (const part of parts) sizes.observe(part)
    sizes.observe(panel)

    // The window's width moves the column, which `measure` notices and asks every part about;
    // its height moves the rows of a panel fixed to its foot without changing the panel's size.
    const resized = (): void => {
      moved = true
      schedule()
    }
    view.addEventListener('resize', resized)

    // On a deep link with the faces held back, measured on 2026-12-22, two parts at 1000 and one
    // at 1440 reached the column once they arrived that had not before, and each changed size as
    // well, which the sizes above report. This is for a part whose lines move when its face
    // arrives and whose box does not, which nothing on the page was then.
    void document.fonts.ready.then(() => {
      if (!live) return
      for (const part of parts) stale.add(part)
      schedule()
    })

    const hold = (): void => {
      held = true
    }
    const release = (event: FocusEvent): void => {
      if (event.relatedTarget instanceof Node && panel.contains(event.relatedTarget)) return
      held = false
      decide()
    }
    panel.addEventListener('focusin', hold)
    panel.addEventListener('focusout', release)

    return () => {
      live = false
      view.cancelAnimationFrame(frame)
      view.removeEventListener('resize', resized)
      panel.removeEventListener('focusin', hold)
      panel.removeEventListener('focusout', release)
      sizes.disconnect()
      rows?.disconnect()
    }
  }, [panel])

  return aside
}

/**
 * The parts of a band the panel is asked about one at a time: a section's heading, its lede, its
 * grid, its card. Asked of whole bands, a band with one grid in it put the panel away for every
 * line of its heading and its lede too: the panel was drawn on 8 to 37 of every 100 steps of
 * the guard's reading of the page, and asked of parts on 19 to 48 (2026-12-22).
 */
function partsOf(band: Element): Element[] {
  const sections = band.matches('section') ? [band] : [...band.querySelectorAll(':scope > section')]
  return sections.length === 0 ? [band] : sections.flatMap((section) => [...section.children])
}

/** What the panel would cover besides words: what a band draws rather than writes. */
const DRAWN = 'img, canvas, video, iframe, input, select, textarea, svg:not([aria-hidden="true"])'

/**
 * Whether anything in `band` can be seen right of `edge`: a line of its words, or something it
 * draws, each cut by the ancestors that clip what overflows them, since a line of code scrolled
 * out of its window runs on past the window's edge where nobody can see it.
 *
 * Measured as drawn, transforms and all, at the scroll position it is asked at, and kept for
 * every other. The part of the landing page that moves as it scrolls is the stack's list, whose
 * strata `rise` from a tilt at 0.94 of their size; asked at every 50 pixels of the page on
 * 2026-12-22, it gave one answer at each width, reaching the column at 1000 and not at 1280,
 * 1440 or 1920, so where it was asked did not matter. Near the width where that answer turns,
 * or for a part a transform carries across the column, it would be answered for wherever the
 * page happened to be.
 */
function reaches(band: Element, edge: number): boolean {
  const clips = new Map<Element, number>()
  const seenTo = (element: Element): number => {
    const known = clips.get(element)
    if (known !== undefined) return known
    const style = getComputedStyle(element)
    const own = style.overflowX === 'visible' ? Infinity : element.getBoundingClientRect().right
    const right = Math.min(own, element === band || element.parentElement === null ? Infinity : seenTo(element.parentElement))
    clips.set(element, right)
    return right
  }

  const range = band.ownerDocument.createRange()
  const walker = band.ownerDocument.createTreeWalker(band, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement
    if (parent === null || (node.textContent ?? '').trim() === '') continue
    range.selectNodeContents(node)
    for (const line of range.getClientRects()) {
      if (line.width > 0 && Math.min(line.right, seenTo(parent)) > edge) return true
    }
  }
  for (const drawn of band.querySelectorAll(DRAWN)) {
    const box = drawn.getBoundingClientRect()
    if (box.width > 0 && Math.min(box.right, seenTo(drawn)) > edge) return true
  }
  return false
}
