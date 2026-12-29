import type { PageRenderer } from '../page-driver.js'
import { describeChrome } from './form-chrome.js'
import { describeFormStructure } from './form-structure.js'
import { describeErrorSummary } from './error-summary.js'
import { describeTypes } from './types.js'
import { describeReadOnly } from './read-only.js'
import { describeRuleMessage } from './rule-message.js'
import { describeControlId } from './control-id.js'
import { describeWords } from './words.js'
import { describeAnnouncedWords } from './words-announced.js'
import { describeResumeNotice } from './resume-notice.js'
import { describeDrawnFields } from './drawn-fields.js'
import { describeFieldPath } from './field-path.js'
import { describeOptionsSource } from './options-source.js'
import { describeOptionsStatus } from './options-status.js'
import { describeOptionsDisabled } from './options-disabled.js'
import { describeLayout } from './layout.js'
import { describeOptionsReads } from './options-reads.js'
import { describeSourcedTicks } from './sourced-ticks.js'
import { describeReview } from './review.js'
import { describeSummaryAcrossPages } from './summary-across-pages.js'
import { describeRepeaterBounds } from './repeater-bounds.js'
import { describeRowOrder } from './row-order.js'
import { describeOffered } from './offered.js'
import { describeShuffle } from './shuffle.js'
import { describePlaceholder } from './placeholder.js'
import { describeOptionImage } from './option-image.js'
import { describeMatrix } from './matrix.js'
import { describeTypedTemporal } from './typed-temporal.js'
import { describeNumberField } from './number-field.js'
import { describeEnterKey } from './enter-key.js'
import { describeEnterWhileSearching } from './enter-while-searching.js'
import { describeExclusiveOption } from './exclusive-option.js'
import { describeDescription } from './description.js'
import { describeComputedField } from './computed-field.js'
import { describeCharacterCount } from './character-count.js'
import { describeAutocomplete } from './autocomplete.js'
import { describeCode } from './code.js'
import { describeTemporalControls } from './temporal.js'
import { describeMaskedText } from './masked-text.js'
import { describeToggle } from './toggle.js'
import { describeRanking } from './ranking.js'
import { describeScales } from './scales.js'
import { describeTagPicker } from './tag-picker.js'
import { describeTypeahead } from './typeahead.js'
import { describeFiles } from './files.js'
import { describeRichText } from './rich-text.js'
import { describeRichTextEditor } from './rich-text-editor.js'
import { describeRowFocus } from './row-focus.js'
import { describeRowGrid } from './row-grid.js'
import { describeScanner } from './scanner.js'
import { describeSignature } from './signature.js'

/**
 * What a form does with somebody at it, beyond what the shared fixtures of `@formancy/conformance` can say: files on their way, a
 * signature drawn, a caret in formatted text, a list from a source, where the focus goes. The same cases for each of formancy's
 * renderers.
 */
export function describeBehaviours(renderer: PageRenderer): void {
  describeFiles(renderer)
  describeSignature(renderer)
  describeRichText(renderer)
  describeRichTextEditor(renderer)
  describeScanner(renderer)
  describeRowGrid(renderer)
  describeRowFocus(renderer)
  describeTypeahead(renderer)
  describeTagPicker(renderer)
  describeScales(renderer)
  describeRanking(renderer)
  describeToggle(renderer)
  describeMaskedText(renderer)
  describeTemporalControls(renderer)
  describeCode(renderer)
  describeAutocomplete(renderer)
  describeCharacterCount(renderer)
  describeComputedField(renderer)
  describeDescription(renderer)
  describeExclusiveOption(renderer)
  describeNumberField(renderer)
  describeTypedTemporal(renderer)
  describeMatrix(renderer)
  describeOptionImage(renderer)
  describePlaceholder(renderer)
  describeShuffle(renderer)
  describeOffered(renderer)
  describeRowOrder(renderer)
  describeRepeaterBounds(renderer)
  describeSummaryAcrossPages(renderer)
  describeReview(renderer)
  describeSourcedTicks(renderer)
  describeOptionsReads(renderer)
  describeLayout(renderer)
  describeOptionsSource(renderer)
  describeOptionsStatus(renderer)
  describeOptionsDisabled(renderer)
  describeWords(renderer)
  describeAnnouncedWords(renderer)
  describeResumeNotice(renderer)
  describeControlId(renderer)
  describeRuleMessage(renderer)
  describeReadOnly(renderer)
  describeTypes(renderer)
  describeErrorSummary(renderer)
  describeDrawnFields(renderer)
  describeFieldPath(renderer)
  describeFormStructure(renderer)
  describeChrome(renderer)
  describeEnterKey(renderer)
  describeEnterWhileSearching(renderer)
}
