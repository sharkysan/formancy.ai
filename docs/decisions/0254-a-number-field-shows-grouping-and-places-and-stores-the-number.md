# 0254 — A number field shows grouping and places, and stores the number

- **Status:** accepted; changed by [0325](0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md): every number field is that text box, and what one that says nothing of its look takes
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/spec/src/number-display.test.ts`**: the digits a number is shown with — grouping,
    places padded and never cut for a person's answer, a computed value rounded on its decimal text
    half away from zero (1.005 at two places is 1.01, where `toFixed` gives 1.00; a carry through
    the groups; no `-0.00`), the exponent written out (1e21, 1.5e-7, `Number.MAX_VALUE`); the
    strict reading of an entry (groups of three or none, after a first that is not zero, and none
    at all in a field that does not group; the look-alikes of the group separator; a comma where
    the decimal separator is a point read as no number; an emptied box, a sign or a decimal
    separator alone as `null`), round-tripped against what is shown; where a selection in the text
    shown falls in the plain text; the decimal keypad only where `min` rules a negative out; a
    locale's separators in Latin digits; a
    host's refused where an entry could not tell them apart; the two properties accepted at
    version 7 and refused before it, out of range, on another type and beside a widget; and no
    `Intl` formatter made as the module loads. It failed with the module missing. Each of these
    mutations fails named cases and was put back: rounding through `toFixed`, rounding a person's
    entry, leaving the exponent, taking no look-alikes, dropping the refusal beside a widget, a
    group of any length, a comma read as the decimal separator, an empty box read as zero, and a
    formatter made at load. The review of the pull request found `0.125` in a German form stored
    as 125, `0,005` in an English one as 5, `2.500` in a German field without grouping as 2500, and
    a lone `-` stored as text; each case failed until the reading changed.
  - **`packages/core/src/answers-in-words.test.ts`**, *a number in words*: 0.0001, -0.0004, 12.3456,
    1e21 and 1.5e-7 said with every digit, a field that says nothing grouped by the language and one
    that turns grouping off not, a person's answer padded and never cut, a computed one rounded at
    the top, in a row and in a group a rule writes whole, and the form's separators. The first
    three failed on `main`, said "0", "-0" and "12.346". **`error-words.test.ts`**, *a bound is said
    with every digit it has* and *a bound is said as its field shows a number*, which failed on
    `main` with "Enter 0.001 or more." **`review.test.ts`**, *a number to review*: the review and
    the read-back say every number alike, which fails against a read-back that never rounds and one
    that misses a row's computed field, and against a review that never rounds; *written whole
    into a list or a group* holds the read-back's test of a path against a computed rule's target
    to the engine's `readOnly`, and fails against a read-back that misses a whole list.
    **`summary.test.ts`** and **`apps/admin/src/responses-summary.test.tsx`**: a number question's
    range said with every digit and its mean rounded on its decimal text, in the document's
    separators. The admin's cases failed on the summary as it was drawn, "Lowest 1e-7", "mean 1"
    for 1.005, "mean 999999999999999900000" for 1e21.
    **`words.test.ts`**, *the separators a form writes numbers with*: the region's where the words
    are its language's, the language's when the locale cannot be read, the host's, and a host's
    refused; each fails against its own mutation.
  - **`packages/core/src/number-entry.test.ts`**: the engine stores text handed to a number field as
    typed and reports it as `type`, and stores a number without places — the contract both boxes
    rest on. It passed before this change, which relies on it rather than adding it.
  - **`packages/renderer-suite/src/behaviours/number-field.ts`**, run against each renderer: grouped blurred and plain
    focused; `1'234.5` typed stored as 1234.5; `12,5` stored as typed and refused; `1.05`, `-0.5`
    and `1'234'567` typed a character at a time; a value written into the focused box shown over
    the draft; an emptied box as no answer; `grouping: false` alone and neither property leaving the
    browser's number input; a computed value rounded, focused too, and kept whole; and the locale's
    separators in the box and in its error; `0.125` and `2.500` in German refused rather than read
    as thousands, and a minus alone no answer; everything selected before the box takes focus still
    selected in the plain text, and a caret a press placed still between the same digits; and the
    decimal keypad only where `min` rules a negative out. Each binding was run against mutations —
    a draft that always wins, a box shaped while typing, a computed value unrounded, text that is
    no number dropped, the host's separators ignored, a read-only box showing the draft, the
    selection not put back, the draft begun as a press takes focus — and each failed.
  - **`scripts/number-entry-browser-test.mjs`**, in `pnpm test:browser`, because jsdom has no caret
    and no keyboard focus: in Chromium, the starter's `Unit price` in both renderers, Tab from the
    quantity selecting all of `1234.5` so that a 9 typed replaces it, and a press between the 3
    and the 4 of `1,234.50` leaving the caret between them in `1234.5`. Against the boxes before
    they put the selection back it failed six of its checks: Tab left the caret at the end and the
    9 made 1234.59 in both, and the press left it after the 4 in React and at the end in Angular.
  - **`packages/angular/material/src/controls.test.ts`**, *a number shown grouped or with places is
    the default control, and stores the number*, which failed while Material drew its own number
    input, and *a number shown grouped asks for the decimal keypad only where it cannot be
    negative*, which failed while the default control always asked for it.
  - **`packages/conformance/fixtures/number-display.json`**, under the React, Angular and Material
    drivers: mounted in German, `1.234,50` shown and 1234.5 stored, a person's `0,12345` kept, a
    computed value shown `333,33` and sent whole. Its `expectShown` steps failed against React
    drawing the browser's number input (step 1) and against a computed value shown unrounded
    (step 6). `expectShown` itself is held by *expectShown* in `packages/conformance/src/runner.test.ts`,
    a driver without `shownOf` failing rather than passing among it.
  - **`packages/builder-core/src/properties.test.ts`**, *a number field gets its grouping as a tick
    and its places as a count from 0 to 20*, which failed against the schema on `main`; and
    `schema-words.test.ts`, which fails until both descriptions are German and French.

## Context

A number field was the browser's number input: it showed `1234.5`, a price as `12.5`, and nothing
else. Forms that collect amounts, prices and concentrations are read by people who write
`1'234.50`, `1.234,50` or `1,234.50`, and an author had no way to say so. Three things constrain
how it can be said.

**The answer must not move.** Submissions never migrate, and the server replays every computed
rule from the answers sent; a display that reached the stored value — a price rounded to two
places as a person leaves the box, a total stored as shown — would change what is kept, or make the
browser and the server judge different numbers.

**Every place a number is read must agree.** Two renderers draw the box, and the answers checked
before sending, a submission read back and the error under a field say numbers too. One look
implemented in each would be the divergence [0091](0091-a-second-builder-is-a-binding.md) exists
to prevent.

**A number had already been said wrongly.** The review, a submission read back and the error words
said every number through `Intl.NumberFormat` with its defaults, which keep three places: 0.0001
was said "0", -0.0004 "-0", 12.3456 "12.346", and a `min` of 0.0005 "Enter 0.001 or more" (Node
24.21, ICU 78.3). And a double cannot be rounded honestly as a double: the one nearest 1.005 lies
below it, so `(1.005).toFixed(2)` is `1.00` where the person typed 1.005.

## Decision

**A `number` field may say `grouping` and `decimals` (spec 7), which change how its answer is
shown and typed and never what is stored; every number answer or bound written out for a person —
in a field's box, in a sentence the form says, in the admin's summary — is shown by one function in
`@formancy/spec`, with one set of separators per form.** A rating's steps and a slider's read-out
are the scale a widget draws, and are not.

- **`grouping: true`** writes the whole part in groups of three; **`decimals`**, 0 to 20, the places
  after the separator.
- **The digits are the double's shortest round-trip text**, `String`'s, the exponent written out,
  and a rounding is done on that decimal text, half away from zero — never through `toFixed` or
  `Intl` on the double. `formatNumberForDisplay` does it, for both renderers' boxes, the review, a
  submission read back, the error words and the range and mean of a number question in the
  admin's summary of responses, which printed them as `String` writes a double and rounded the
  mean on the double.
- **A person's answer is never shown with a digit dropped.** `decimals` pads — 12.5 is shown
  `12.50` — and never cuts: 12.345 stays `12.345`. It does not limit what can be typed; a `validate`
  rule refuses a third place where one must.
- **Only a value a computed rule writes is rounded**, to exactly the field's places, in its
  read-only box, in the review and in a submission read back — the field the engine marks
  `readOnly` ([0181](0181-a-computed-value-is-the-engines.md), [0216](0216-a-computed-answer-is-read-not-operated.md)),
  and for a stored submission, a field a computed rule targets, worked out from the document. The
  engine keeps, sends and computes with every digit.
- **One set of separators per form, on its words.** `FormText.separators` is the host's —
  `numberSeparators` on React's `FormancyProvider`, `provideFormancyNumberSeparators` in Angular,
  checked when the words are made — or those `Intl.NumberFormat` gives, in Latin digits, for the
  locale the form is read in, and for the words' language where `Intl` cannot read it. The box, its
  errors, the review and the read-back all read that one value.
- **An entry is read strictly**, by `parseNumberEntry`: an optional sign, the whole part, the
  decimal separator and digits. In a field that groups, the whole part is in groups of three after
  a first group that is not zero, or has none: `0.125` in German is not 125 and `0,005` in English
  is not 5. In a field that does not group it has no group separator at all: `2.500` in a German
  field showing places is not 2500. The group separator's look-alikes count as it — a space, a
  no-break space and a narrow one; a straight and a typographic apostrophe. An emptied box is no
  answer, and so is a sign or a decimal separator alone, the first key of a number, which the
  browser's number input stored as no answer too. Text that is no number is handed to the engine
  as typed, which refuses it as `type`: `12,5` where the decimal separator is `.` is neither 125
  nor 12.5.
- **The box.** With neither property the field is the browser's number input, as it was. With
  either it is a text box: blurred, the answer as the field shows it; focused, the text being
  typed, shaped only once the person leaves, and replaced by a value the engine writes while they
  are in it. A computed one is a read-only text box showing its rounded value, focused too.
  Material hands such a field to the default control.
- **The selection survives the rewrite.** Taking focus rewrites `1'234.50` to `1234.5`, and a
  rewritten value moves the browser's selection to its end, so a keyboard's select-all was lost
  and a digit typed to replace the answer was appended to it. Each box begins its draft from the
  selection the browser made — a keyboard's as it takes focus, a press's when the press ends,
  since the caret a press places is not there when focus arrives — and puts it back between the
  same digits, sign and decimal separator once the plain text is drawn, by `plainSelection`;
  everything selected stays everything.
- **The decimal keypad only where `min` rules a negative out.** MDN describes that keypad on iOS
  as having no minus key and its decimal key as following the device's locale, so a field that may
  be negative asks for no keypad and gets the full keyboard, which has a minus. No device was
  checked: the choice rests on MDN's description.
- **Refused beside a widget.** A rating or a slider draws the answer on a scale and writes it out
  nowhere, so `grouping: true` or `decimals` beside one is refused with `number.displayOnWidget`, in
  English, German and French; `grouping: false` is accepted.
- **Words.** A field that says nothing is said grouped by the form's separators, as `Intl` grouped
  it, now with every digit; one that says either property is said in its own look, so its box and
  its line in the review agree; one that only turns grouping off is not grouped.
- **Conformance** gains `expectShown`, the exact text a control shows, read by a driver's optional
  `shownOf`; a case asking a driver without it fails, saying so, and a driver with no DOM skips
  the case by name.

## Consequences

**What it buys.** A price reads as a price, in the reader's separators or the host's, in both
renderers alike and in every sentence the form says about it; a reviewer reads every digit a dose
holds; a computed total is shown to its places while the number sent is the one the server
computes. And the three-place cut in the words, which no test had seen, is gone.

**What it costs.**

- **A computed value is shown rounded**: 333.33 where the form sends 333.3333333333333, and a value
  nearer zero than half the last place as zero with no minus — -0.004 at two places is `0.00`.
  A field whose reader must see every digit of a computed value declares no `decimals`.
- **A grouped field is a text box.** Its role is textbox, not spinbutton; it has no spinner and no
  stepping by the arrow keys. A field without a `min` of zero or more asks for no keypad, so a
  phone offers its full keyboard where the number input offered a numeric one.
- **A refused entry is said only as `type`'s sentence.** "0.125" in German, "12,5" in English and
  "1'2" are all refused with the one generic error a number field has; nothing says which
  separator was wrong. A code of its own would need words in the engine's bundle, which had
  0.089 kB left.
- **Text that can never be a number is stored as typed until it is corrected.** The engine refuses
  it as `type`, but meanwhile a rule reading the field errors on a string and fails open ([0022](0022-fail-open-fail-closed.md)) —
  a field it hides is shown — and a source that reads the field through `optionsReads` is handed
  the string. Only a sign or a decimal separator alone, the first key of a number, is no answer
  instead.
- **A typed number past a double's precision is shown as stored**, on blur: `9007199254740993` as
  `9007199254740992`. The box tells the truth about what is kept, which is not what was typed.
- **Every number in words is Latin digits in groups of three with an ASCII minus.** A language a
  host adds loses its own digits, its own grouping — Spanish and Polish leave four digits
  ungrouped, Indian English groups in lakhs — and U+2212, which `Intl` gave the words before. A
  reader in a region, `de-CH`, now reads the region's separators in the words, `1'500` on Node
  24.21, where the language's, `1.500`, were said.
- **A submission read back outside a form** — the admin, the response summaries — uses the
  document's default language's separators, since no host's reach them.
- **A summary's mean is padded to its places**: a mean of 3 reads `3.00` where it read `3`, since
  it is rounded to the field's places, or two, and shown as a field with places shows a number.
- **The read-back's test of a path against a computed rule's target is the engine's written
  again.** Moving the engine's `withinTarget` into the chunk the words share measured 0.027 kB more
  on the engine's barrel; the two share `templateWire` and are held together by the review's cases,
  which compare them for a field, a row's field, a whole list and a whole group.
- **Material draws such a field with the default control**, outside a Material form field.
- **`FormText` has a member more.** A `FormText` a host builds by hand, in its own tests, needs
  `separators`; one from `createFormText` has it.
- **The diff calls a change to either property lossy**, as it calls a widget: it has no rule for a
  display property.
- **`@formancy/spec` grows by 1.559 kB**, to 21.705 kB brotli, from 20.146 kB; `@formancy/core/words`
  by 0.219 kB, to 10.589 kB; `@formancy/react` by 0.412 kB, to 17.609 kB; `@formancy/core` not at
  all, at 18.911 kB of its 19 kB — measured 2026-12-13, after the review's fixes. The first version
  measured spec 21.414, words 10.632 and react 17.445; the stricter entry, the selection, the
  keypad and the sentence's rule moved into the spec made the difference. The summary says its
  numbers by that rule rather than by importing `numberInWords`, which split the words' code into
  a chunk of its own: the words' entry, which every renderer loads, measured 11.080 kB that way.

**What it forecloses.** A display property that rounds or limits a person's answer; separators
chosen per field by the author rather than per form by the host or the reader's locale.

## Alternatives considered

**Round a person's entry to `decimals` as they leave the box.** It shows a tidy `12.35` and stores
it, so a dose typed as 12.345 is sent as another number, with nothing on screen to say so. A display
property that changes answers is a validation rule nobody wrote.

**Store the computed value rounded.** The server replays a computed rule from the answers and would
compute the whole number, so it would disagree with the browser; and a rule reading the rounded
value would compute from another number than one reading the whole. The rounding belongs where it
is shown.

**A mask.** A mask is fixed positions of text ([0125](0125-a-mask-stores-what-was-typed.md)): a
number varies in length and sign, and a mask stores what was typed, not a number.

**`Intl.NumberFormat` from the locale, with `maximumFractionDigits`.** It rounds the double, not
what was typed, and its defaults are the three-place cut this change removed; its digits and
separators are the runtime's locale data, which an entry must then read back — Arabic-Indic digits
no Latin entry matches — and a host whose printed records use their own separators could not say
so.

**Refuse more places than `decimals` on entry.** The property would become a constraint, and
changing how a number is shown would change which stored answers are valid. A `validate` rule says
it where it is wanted.

**Honour the properties beside a widget.** A rating or a slider writes the number out nowhere, so
the property would validate and do nothing — the documented-but-inert failure the validator refuses
an option's picture for ([0126](0126-an-option-may-carry-a-picture.md)).

**Carry the separators beside the words rather than on them**, a context or token of their own that
each control and each sentence asks. Two values the box and its error read separately can be given
two answers; one value on the words cannot.

**Keep the text shown while the box has focus.** Nothing would move the selection, but an edit
inside the groups — a digit typed into `1'2|34.50` — leaves groups the strict reading refuses, so
the person would be told their number is no number for an edit the box invited.

**Let the browser place a press's caret in the plain text.** React rewrote the box before the
press placed its caret, so the caret landed at the same pixel in a shorter text: a different digit
once a separator before it was gone, and Angular, which rewrote after, put it at the end. Carrying
the selection by the digits on either side gives both the same answer.

**A code of its own for a misplaced separator**, so "0.125" in German could say that `.` groups and
`,` is the decimal. It needs a sentence in three languages and its decision in the engine's bundle,
which had 0.089 kB left; `type`'s sentence says the entry is no number, which is true.
