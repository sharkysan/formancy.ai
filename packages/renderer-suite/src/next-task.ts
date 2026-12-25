const later = globalThis.setTimeout

/** After whatever else is waiting for its turn, by the machine's clock: a case may have one of its own in place of `setTimeout`. */
export const nextTask = (): Promise<void> => new Promise((resolve) => later(resolve, 0))
