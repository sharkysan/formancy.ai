/**
 * Whether a box of the browser's own — a number, a date, a time — already says an answer, and so has to be left alone.
 *
 * `box` is what the box hands out, `answer` the engine's, written as text. Written into the box whenever the two differ,
 * the answer took away what somebody was in the middle of typing: "-0" is on the way to "-0.5" and was made "0", so the
 * sign was lost and 0.5 stored; and "1e", or a date with its month taken out, is nothing to the engine and was emptied.
 */
export function boxSays(box: string, answer: string): boolean {
  if (box === answer) return true
  // Neither is empty from here on: an empty text would count as nought.
  return box !== '' && answer !== '' && Number(box) === Number(answer)
}
