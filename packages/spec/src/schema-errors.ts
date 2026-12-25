/**
 * What the validator says, by code, in English.
 *
 * Every reason a document is refused has a stable code and the values its sentence
 * names, and this is the English for each. The sentences were written inline where
 * each rule is checked; they live here so that something other than English can be
 * said for them — a builder speaking its author's language translates by code and
 * fills in the same values ([0122](../../../docs/decisions/0122-a-validator-error-has-a-code.md)).
 * A `SchemaError` still carries its English `message`, so nothing that read one
 * before reads anything different now.
 *
 * Placeholders are `{name}`, as in the builder's catalogue. A sentence that names a
 * thing names it through a value, never by being a variant of another sentence: one
 * code per sentence, so a translation is a sentence and not a fragment.
 */
export const SCHEMA_ERRORS = {
  // ------------------------------------------------------------ document
  'document.tooDeep':
    'This document is nested more than {most} levels deep, counting each list and each object. Put fewer groups or layout nodes inside one another.',

  // -------------------------------------------------------------- fields
  'repeater.nested': 'A repeater cannot sit inside another repeater. Move it out of the outer repeater, or make it a group.',
  'page.nested': 'A page can only sit at the top level of a form. Move it out of "{key}", or make it a group.',
  'grid.rowNotFlat':
    'A grid\'s rows are flat, and "{key}" holds fields of its own. Give each of those fields a column of its own, or take the grid off this repeater and its rows will be stacked.',
  'grid.columnUnknown': 'No field of this grid has the key "{field}", so the column would show nothing. Name one of its own fields.',
  'grid.columnTwice': 'Two columns both show "{field}". One answer cannot fill two columns.',
  'bounds.crossed': 'The earliest allowed value "{earliest}" is after the latest allowed "{latest}", so no answer could be accepted. Swap them, or remove one.',
  'bounds.width':
    'This bound is not written the way this field\'s answers are, and a bound is compared with an answer as text, so it would order wrongly. Write it exactly as an answer is written, like "{expected}".',
  'bounds.noSuchDay':
    '"{bound}" falls on a day the calendar does not have. A field with a precision refuses such a day as an answer, so a bound written on one is no answer it could have. Write a day that exists.',
  'key.taken': 'Another field already uses the key "{key}". A key identifies one answer, so two fields cannot share one.',
  'key.reserved': '"{key}" is reserved: it is how a repeater row carries its identity, so no field can be called that.',
  'key.unstorable': '"{key}" cannot name an answer: every JavaScript object already has it, so an answer stored under it would be lost. Choose another name.',
  'rename.self': 'This field says it was renamed from itself. Drop "renamedFrom", or set it to the key this field used to have.',
  'rename.keyInUse':
    'The key "{key}" is still in use by a field in this form, so this is a copy rather than a rename. Two fields cannot claim the same answers.',
  'rename.claimed': 'Another field already says it was renamed from "{key}". Old answers can only move to one place.',
  'pattern.invalid': 'This is not a valid regular expression: {reason}.',
  'option.imageInDropdown': 'A dropdown cannot show a picture, so this image would never be seen. Make the field a radio group, or remove the image.',
  'option.imageInChips':
    'A tag picker shows its options as chips, which cannot show a picture, so this image would never be seen. Take the tag picker off, or remove the image.',
  'option.imageNotDrawn':
    'A ranking and a matrix draw their options with no room for a picture, so this image would never be seen. Pictures are shown on radio buttons and checkboxes; remove this one.',
  'ranking.duplicateOption':
    'Two options of this ranking share the value "{value}". A ranking stores values, so it could not say which of the two was put first — give each option a value of its own.',
  'matrix.duplicateRow':
    'Two rows of this matrix share the value "{value}". A matrix stores each answer under its row, so it could not say which row was answered — give each row a value of its own.',
  'matrix.duplicateColumn':
    'Two columns of this matrix share the value "{value}". A matrix stores the column chosen, so it could not say which of the two was — give each column a value of its own.',
  'option.exclusiveNotAList':
    'Only an option of a list of ticks can be chosen on its own: in a radio group or a dropdown every option already is, and a ranking or a matrix uses them all. Remove "exclusive", or make the field a list of ticks.',
  'mask.noPositions': 'This mask has nowhere to type, so the field could take no answer. Use 9 for a digit, a for a letter or * for either.',
  'number.displayOnWidget':
    'A "{widget}" widget draws the answer on a scale and does not write it out, so "{property}" would never be seen. Take the widget off, or remove "{property}".',
  'optionsReads.unknown':
    'No field has the data path "{entry}", so the source would never be told an answer for it. Name a field the model defines, as a rule\'s target names it.',
  'optionsReads.notAnAnswer': '"{entry}" is a {type} field, which has no answer of its own to tell the source. Name a field that collects one.',
  'optionsReads.self':
    '"{entry}" is this field. Its own answer is what is being chosen, so a list narrowed by it would be asked for again by every choice. Remove it.',
  'optionsReads.otherRows':
    '"{entry}" is in the rows of "{repeater}", which this field is not in, so there is no row to read it from. Name a field in this field\'s own row, or one outside every repeater.',
  'optionsReads.cycle':
    'Reading "{entry}" closes a loop: {loop}. A choice from a list is cleared whenever a person changes an answer the list reads, so the lists in a loop clear each other and can never all be answered. Narrow one of them by something else.',

  // -------------------------------------------------------------- logic
  'rule.skipNoPages': 'A skip rule walks past a page, and this form has no pages. Give it a "page" field first, or remove the rule.',
  'rule.skipNotAPage':
    '"{target}" is not a page. A skip rule names the key of a page — {pages} — rather than a data path, because a page carries no answer of its own.',
  'rule.unknownTarget': 'No field has the data path "{target}". A rule can only apply to a field the model defines.',
  'rule.runsOn':
    'Only a validate or check rule can choose where it runs. A {kind} rule that behaved differently in the browser and on the server would leave the server unable to check what the browser did.',
  'rule.duplicate':
    'Another {kind} rule already applies to "{target}". A field can carry one rule per kind, and of offered rules one per option, because two would have no defined winner.',
  'rule.codeShared':
    'Another rule on "{target}" already reports "{code}", and one of them has a message. One code on a field is said one way, so give this rule a code of its own.',
  'rule.suggestInRow':
    'A suggest rule cannot be aimed at "{target}", a field in a repeater\'s rows: whether somebody has answered it is kept for one field, not for each row. Aim it at a field outside the repeater.',
  'rule.suggestOnContainer':
    'A suggest rule cannot be aimed at "{target}", a {type}: it holds other fields\' answers rather than one of its own, and typing into them would not stop the suggestion writing over them. Aim it at a field inside.',
  'rule.suggestOnStatic': 'A suggest rule cannot be aimed at "{target}", which shows text and collects no answer, so there is nothing to suggest.',
  'rule.suggestWithDefault':
    '"{target}" has a default, and a suggestion fills a new form too, so one of the two would be overwritten unseen. Remove the default or the suggest rule.',
  'rule.suggestOnComputed':
    '"{target}" also has a computed rule, which writes the field whatever is typed, so nobody could ever answer the suggestion. Keep one of the two.',
  'rule.unknownOption':
    '"{target}" offers no option "{option}" of its own to choose, so this rule would withdraw nothing. An offered rule names one of the options a dropdown, a radio group or a list of ticks with no source lists in the document: not a row a source provides, and not one of a ranking\'s or a matrix\'s, which use them all.',
  'rule.offeredInRow':
    'An offered rule cannot be aimed at "{target}", a field in a repeater\'s rows: an option is offered or not on a field of the form, not row by row. Aim it at a field outside the repeater.',
  'rule.suggestInComputed':
    'A suggest rule cannot be aimed at "{target}", inside "{computed}", which a computed rule writes whole: that rule would write over the suggestion and over whatever is typed. Remove one of the two.',

  // ------------------------------------------------------- translations
  'i18n.noDefaultCatalogue': 'There is no "{locale}" catalogue, so the language everything falls back to has no words in it.',
  'i18n.noSection': '"{id}" refers to a translation, but this form has no i18n section.',
  'i18n.unknownMessage': 'No message called "{id}" in the "{locale}" catalogue.',

  // ----------------------------------------------------------- layouts
  'layout.nameTaken': 'Another layout is already called "{name}". A layout is asked for by name, so two cannot share one.',
  'layout.spanOutsideTable': '"span" says how many of a table\'s columns to take, and this node is not in a table. Put it in a table node, or remove the span.',
  'layout.spanTooWide': 'This spans {span} columns in a table that has {columns}. Use "all" for the full width, so it stays right if the column count changes.',
  'layout.codeUnknownPath': 'No field has the data path "{path}", so this code would encode nothing.',
  'layout.codeNeedsLabel':
    'This code needs a label saying what it is. The picture cannot be read aloud and the value under it is a bare string, so the label is the only thing a screen reader has to go on.',
  'layout.unknownPath': 'No field has the data path "{path}", so this layout places nothing here.',
  'layout.placedTwice': '"{path}" is already placed in the "{layout}" layout. A field has one place in an arrangement.',
  'layout.placedInGroup':
    '"{path}" is in the group "{group}", which the "{layout}" layout places whole. A field has one place in an arrangement: place the group or its fields, not both.',
  'layout.tabNotSection':
    'A tabs node holds sections, one per tab, and this one holds a "{kind}". Wrap it in a section and give the section a label — that label is the tab\'s name.',
  'layout.tabUnnamed': 'This tab has no name, so nobody can tell what is behind it. Give the section a label.',
  'layout.tabsEmpty': 'A tabs node with no tabs shows nothing at all.',
  'layout.columnsWhole': "A table's column count has to be a whole number.",

  // ----------------------------------------------- spec versions
  'version.widget':
    'A "{widget}" widget needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.bound':
    'A "{bound}" bound needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.step':
    'A "step" needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.mask':
    'A "mask" needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.property':
    'A "{property}" needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.optionImage':
    'An option\'s image needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.optionsSource':
    'An "optionsSource" needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.fieldType':
    'A "{type}" field needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.ruleKind':
    'A "{kind}" rule needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  'version.layoutKind':
    'A "{kind}" layout node needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',
  // Said by `callVersionErrors` in `@formancy/core/authoring`, which reads a rule's CEL as this
  // package cannot, and by the gates that run it — publish, the MCP check, a model's run (0255).
  'version.call':
    'A call to {call} needs specVersion "{version}". This document says "{declared}". Change it to "{version}" — everything already in the document keeps working, because a later version only adds.',

  // ------------------------------------- the shape, as the JSON Schema checks it
  'options.twoSources':
    'This field both lists its options and names a source for them, and there is no rule for which wins. Keep the list, or keep the source and remove the list.',
  'shape.notAllowed': 'This is not allowed here.',
  'shape.object': 'Must be an object.',
  'shape.array': 'Must be a list.',
  'shape.string': 'Must be text.',
  'shape.number': 'Must be a number.',
  'shape.integer': 'Must be a whole number.',
  'shape.boolean': 'Must be true or false.',
  'shape.null': 'Must be null.',
  'shape.type': 'Must be {type}.',
  'shape.required': 'Missing required property "{property}".',
  'shape.childFields': 'Only group, page and repeater fields can hold child fields.',
  'shape.unknownProperty': 'Unknown property "{property}". Check the spelling, or remove it.',
  'shape.const': 'Must be {value}.',
  'shape.notOneOf': '{found} is not one of the allowed values: {allowed}.',
  'shape.fieldKey': '{found} is not a usable field key. Start with a letter or an underscore, then use only letters, digits and underscores.',
  'shape.formId': '{found} is not a usable form ID. Start with a letter or a digit, then use only letters, digits, dots, dashes and underscores.',
  'shape.dataPath':
    "{found} is not a data path. Write a field's key, with a dot before the key of a field inside a group and [] after a repeater's key for a field in its rows: country, address.country, addresses[].country.",
  'shape.checkName':
    '{found} is not a usable check name. Name the check and let the deployment say where to ask — an address here would be a deployment detail frozen into a published form, and a way to make a server inside a private network fetch something.',
  'shape.imageSource':
    '{found} is not an image address this form can use. Use an https:// address, a path starting with / on the site that shows the form, or a data:image/ address — not http://, which a secure page blocks.',
  'shape.pattern': '{found} does not match the required pattern {pattern}.',
  'shape.maxLength': 'Must be {limit} characters or fewer.',
  'shape.empty': 'Must not be empty.',
  'shape.minLength': 'Must be at least {limit} characters.',
  // ajv's own wording, for a keyword with no sentence of ours. Terse but accurate,
  // and the one sentence a translation cannot reach, because ajv wrote it.
  'shape.other': '{detail}',
} as const

export type SchemaErrorCode = keyof typeof SCHEMA_ERRORS

/** The values a sentence names, filled into its `{placeholders}`. */
export type SchemaErrorValues = Readonly<Record<string, string | number>>

/** One reason a document is refused: where, which sentence, and that sentence in English. */
export interface SchemaError {
  /** JSON Pointer to the offending value, e.g. `/model/fields/1/key`. */
  path: string
  /** What the form author has to change, in their words rather than the validator's. English. */
  message: string
  /**
   * Which sentence `message` is — stable, so a caller can translate it, or act on
   * it, without matching the English (0122).
   */
  code: SchemaErrorCode
  /** The values `message` names, by the placeholder that names them. */
  values: SchemaErrorValues
}

/** The names a sentence's `{placeholders}` use, read off the sentence's own type. */
type PlaceholdersIn<Sentence extends string> = Sentence extends `${string}{${infer Name}}${infer Rest}` ? Name | PlaceholdersIn<Rest> : never

/** Exactly the values a code's sentence names. */
type ValuesFor<Code extends SchemaErrorCode> = {
  readonly [Name in PlaceholdersIn<(typeof SCHEMA_ERRORS)[Code]>]: string | number
}

/**
 * One error, its English sentence rendered from its code and values.
 *
 * Generic over the code so that the compiler holds every call to its sentence: a
 * value the sentence names and the call forgets is a compile error, not a "{key}"
 * shown to an author, and so is a value nothing names. A sentence without
 * placeholders takes no values at all.
 */
export function schemaError<Code extends SchemaErrorCode>(
  path: string,
  code: Code,
  ...[values]: keyof ValuesFor<Code> extends never ? [] : [ValuesFor<Code>]
): SchemaError {
  const given: SchemaErrorValues = values ?? {}
  return { path, code, values: given, message: renderSchemaError(SCHEMA_ERRORS[code], given) }
}

/** A sentence with its placeholders filled, a missing value left visible. */
export function renderSchemaError(template: string, values: SchemaErrorValues): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (values[name] === undefined ? whole : String(values[name])))
}
