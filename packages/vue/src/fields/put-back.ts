import { nextTick } from 'vue'

/**
 * Lets a control say what the engine says, once all that follows from what a person did to it is over.
 *
 * Vue writes a control only where it draws another answer than before. A tick that the host took back at once was never drawn, so
 * the box stayed ticked and the engine said no. React puts a control back by itself.
 */
export function putBack(write: () => void): void {
  void nextTick(write)
}
