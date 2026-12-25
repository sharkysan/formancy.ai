import type { PageRenderer } from '../page-driver.js'
import { describeFiles } from './files.js'
import { describeRichText } from './rich-text.js'
import { describeRichTextEditor } from './rich-text-editor.js'
import { describeRowFocus } from './row-focus.js'
import { describeRowGrid } from './row-grid.js'
import { describeScanner } from './scanner.js'
import { describeSignature } from './signature.js'

/**
 * What a form does with somebody at it, beyond what the shared fixtures of `@formancy/conformance` can say: files on their way, a
 * signature drawn, a caret in formatted text, where the focus goes with a row. The same cases for each of formancy's renderers.
 */
export function describeBehaviours(renderer: PageRenderer): void {
  describeFiles(renderer)
  describeSignature(renderer)
  describeRichText(renderer)
  describeRichTextEditor(renderer)
  describeScanner(renderer)
  describeRowGrid(renderer)
  describeRowFocus(renderer)
}
