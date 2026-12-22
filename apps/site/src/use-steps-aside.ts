import { useEffect, useState } from 'react'

/**
 * Whether the running submission steps aside: whether a part of the page passing under it has
 * something there it would cover.
 *
 * The panel is fixed to the screen's corner, and no band keeps a lane for it: reserved on every
 * band, the lane left a seventh of the screen at 1920 to a third at 768 empty the whole way
 * down, which [0053](../../../docs/decisions/0053-the-page-is-the-product.md) took out once
 * already. So the panel moves for the page instead of the page for the panel (0282). Two
 * questions, asked at the two rates they change at:
 *
 * - **Does a part reach the panel's column?** The geometry of its words and of what it draws,
 *   asked when a part or the panel changes size and when the window does, and never per frame.
 *   The faces are in by then: the panel is drawn only once the hero has been read past. A
 *   heading or a paragraph whose measure ends left of the panel does not reach it; a grid of
 *   cards, a transcript or a code window does.
 * - **Which parts are in the panel's rows now?** An `IntersectionObserver` whose root is the
 *   viewport cut down to those rows, so the browser says when a part enters or leaves them and
 *   nothing runs per scroll, for the reason `useJourney` gives.
 *
 * The rows reach 3rem beyond the panel above and below it, so a part coming into them has
 * started the panel's fade before it reaches the panel's box. A panel's height, the first
 * reach tried, took in most of the screen, and the panel was drawn on 2 to 19 of every 100
 * steps of the guard's reading of the page.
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
    let rows: IntersectionObserver | undefined
    let frame = 0

    const decide = (): void => {
      setAside([...under].some((part) => reaching.has(part)))
    }

    const measure = (): void => {
      frame = 0
      rows?.disconnect()
      under.clear()
      reaching.clear()
      const box = panel.getBoundingClientRect()
      // Not drawn: below the width the panel is drawn from, it is `display: none`.
      if (box.width === 0) return
      const width = document.documentElement.clientWidth
      const height = document.documentElement.clientHeight
      const ahead = 3 * parseFloat(view.getComputedStyle(document.documentElement).fontSize)
      // The panel's inset from the screen's edge, kept as the gap a band's content keeps before it.
      const edge = box.left - (width - box.right)
      for (const part of parts) if (reaches(part, edge)) reaching.add(part)
      rows = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) under.add(entry.target)
            else under.delete(entry.target)
          }
          decide()
        },
        { rootMargin: `${String(-Math.round(box.top - ahead))}px 0px ${String(-Math.round(height - box.bottom - ahead))}px 0px` },
      )
      for (const part of parts) rows.observe(part)
    }

    const schedule = (): void => {
      if (frame === 0) frame = view.requestAnimationFrame(measure)
    }

    const sizes = new ResizeObserver(schedule)
    for (const part of parts) sizes.observe(part)
    sizes.observe(panel)
    view.addEventListener('resize', schedule)

    return () => {
      view.cancelAnimationFrame(frame)
      view.removeEventListener('resize', schedule)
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
