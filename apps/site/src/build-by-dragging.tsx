import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ComponentType, ReactElement } from 'react'
import dragged from './pictures/dragged.webp'
import dragging from './pictures/dragging.webp'

/** What `scripts/site-pictures.mjs` takes of a question that is dragged, in the picture's own pixels. */
const DRAG = { width: 994, height: 504 }

/** Where two questions stand side by side and a pointer drags one there. `start.css` keeps the room for it by the same words. */
const ROOM = '(min-width: 64rem) and (any-pointer: fine)'

function onRoom(changed: () => void): () => void {
  const room = window.matchMedia(ROOM)
  room.addEventListener('change', changed)
  return () => room.removeEventListener('change', changed)
}

/**
 * The builder, at work on the page's own form.
 *
 * Fetched once the page is there, and only by a window that can use it: a finger scrolls what it moves over, and on a phone two questions side by
 * side stand under each other. There, without a script, and should the builder not arrive, two pictures say how it is done.
 */
export function BuildByDragging(): ReactElement {
  const room = useSyncExternalStore(
    onRoom,
    () => window.matchMedia(ROOM).matches,
    () => false,
  )
  const [Builder, setBuilder] = useState<ComponentType | 'missing' | undefined>(undefined)
  const wanted = room && Builder === undefined

  useEffect(() => {
    if (!wanted) return undefined
    let left = false
    import('./live-builder.js').then(
      ({ LiveBuilder }) => {
        if (!left) setBuilder(() => LiveBuilder)
      },
      () => {
        if (!left) setBuilder('missing')
      },
    )
    return () => {
      left = true
    }
  }, [wanted])

  const pictures = (
    <div className="drag">
      <figure>
        <img
          src={dragging}
          width={DRAG.width}
          height={DRAG.height}
          loading="lazy"
          alt="The ticket form in the builder. Email is held by the pointer over the right edge of Name, where a bar shows that it will stand beside it."
        />
        <figcaption>Email is dragged to the edge of Name.</figcaption>
      </figure>
      <figure>
        <img src={dragged} width={DRAG.width} height={DRAG.height} loading="lazy" alt="The same form after that. Name and Email stand side by side." />
        <figcaption>Let go there, and it shares the row.</figcaption>
      </figure>
    </div>
  )
  if (Builder === undefined || Builder === 'missing') {
    return (
      <div className="building" data-missing={Builder === 'missing' ? 'true' : undefined}>
        {pictures}
      </div>
    )
  }
  return (
    <div className="building">
      {/* Hidden and not taken away in a window that was made narrow, or what somebody has built would be gone when it is wide again. */}
      <div className="building-live" hidden={!room}>
        <Builder />
      </div>
      {room ? null : pictures}
    </div>
  )
}
