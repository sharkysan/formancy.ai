/**
 * The pictures on the starter's delivery options (0126), kept out of `starter.ts`, which is the
 * schema itself and at its size budget: these change when the drawing does, not the form.
 */

/**
 * An option's picture, carried inside the document as a `data:image/svg+xml` address,
 * so the demo needs no image host and tells no third party who opened it (0126). A
 * mid-grey stroke, because a picture in an `<img>` does not inherit the page's colour
 * and has to read on a light theme and a dark one alike.
 */
const picture = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 36" fill="none" stroke="#8a94a6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

/** A parcel, and the same parcel moving. */
export const DELIVERY_PICTURES = {
  standard: picture('<rect x="12" y="10" width="24" height="18" rx="2"/><path d="M12 16h24"/>'),
  express: picture('<rect x="18" y="10" width="24" height="18" rx="2"/><path d="M18 16h24M4 14h9M7 20h7M4 26h9"/>'),
}
