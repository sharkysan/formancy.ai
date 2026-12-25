/** A stored instant, `YYYY-MM-DDTHH:MM:SSZ`, as a box of the browser's shows it: the reader's own clock, to the minute. */
export function instantAsLocal(stored: string): string {
  const instant = new Date(stored)
  if (stored === '' || Number.isNaN(instant.getTime())) return ''
  // Local parts, not `toISOString()`: that would show UTC in a box the browser labels as local, an hour the reader did not type.
  const pad = (part: number): string => String(part).padStart(2, '0')
  const day = `${String(instant.getFullYear())}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`
  return `${day}T${pad(instant.getHours())}:${pad(instant.getMinutes())}`
}

/** What a box of the browser's hands out for a date and a time, on the reader's clock, as the instant that is stored. */
export function localAsInstant(local: string): string | null {
  const instant = new Date(local)
  // A box can hand out something unreadable in the middle of an edit. No answer rather than a malformed one, so what is stored is always either.
  return local === '' || Number.isNaN(instant.getTime()) ? null : `${instant.toISOString().slice(0, 19)}Z`
}
