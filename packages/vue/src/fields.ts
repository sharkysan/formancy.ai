import type { FieldType } from '@formancy/spec'
import CheckboxField from './fields/checkbox-field.vue'
import DateField from './fields/date-field.vue'
import DateTimeField from './fields/datetime-field.vue'
import FileField from './fields/file-field.vue'
import MatrixField from './fields/matrix-field.vue'
import NumberSwitch from './fields/number-switch.vue'
import RadioGroupField from './fields/radio-group-field.vue'
import RankingField from './fields/ranking-field.vue'
import type { FieldComponent } from './fields/registry.js'
import RichTextField from './fields/rich-text-field.vue'
import SelectBoxesSwitch from './fields/select-boxes-switch.vue'
import SelectSwitch from './fields/select-switch.vue'
import SignatureField from './fields/signature-field.vue'
import StaticField from './fields/static-field.vue'
import TextField from './fields/text-field.vue'
import TextareaField from './fields/textarea-field.vue'
import TimeField from './fields/time-field.vue'

/**
 * Which component draws which field type.
 *
 * `null` means the type draws nothing here: a hidden field is carried in the submission and never shown, and the container
 * types are laid out by the form's own walk rather than by a leaf.
 */
export const DEFAULT_COMPONENTS: Record<FieldType, FieldComponent | null> = {
  text: TextField,
  textarea: TextareaField,
  number: NumberSwitch,
  checkbox: CheckboxField,
  date: DateField,
  time: TimeField,
  datetime: DateTimeField,
  select: SelectSwitch,
  radio: RadioGroupField,
  selectboxes: SelectBoxesSwitch,
  ranking: RankingField,
  matrix: MatrixField,
  static: StaticField,
  file: FileField,
  richtext: RichTextField,
  signature: SignatureField,
  hidden: null,
  group: null,
  page: null,
  repeater: null,
}
