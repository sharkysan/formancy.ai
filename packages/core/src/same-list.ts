/** Whether two lists hold the same, in the same order: for one that is made anew each time and mostly says what the last one said. */
export const sameList = (a: readonly unknown[], b: readonly unknown[]): boolean =>
  a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
