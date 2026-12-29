# 0325 — A number is typed in a box of text, and Enter sends a form that stands in a `<form>`

- **Status:** accepted; changed by [0326](0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md): the builders' own boxes for a number are boxes of text too
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Changes:** [0254](0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md): a field that says neither `grouping` nor `decimals` is a text box too, and so is every number under Angular
  Material, whose number box is Material's again. [0132](0132-material-draws-what-it-has-an-equivalent-for.md): a grouped number is no longer handed back to the default control.
- **Verified by:** `packages/spec/src/number-display.test.ts`, *in a field that says nothing of its look*: what an entry is read as in an English and a German form, what can be two numbers, what is none, and that a number shown is read back as
  itself. `packages/renderer-suite/src/behaviours/number-field.ts`, *a number field with neither*, and `enter-key.ts`, both run against React, Angular and Vue; each failed against every one of them before. The cases on Enter fail as well where a button
  lets the browser send the form itself. `packages/angular/material/src/controls.test.ts`: Material's box takes a decimal comma, and its label makes room for a number that comes from elsewhere. `scripts/number-entry-browser-test.mjs`,
  in `test:browser`: `500,50` typed a key at a time, the wheel over the box, and Enter, in Chromium.

## Context

**A number was stored that nobody typed.** A number field was the browser's `<input type="number">`. Which decimal mark that takes is decided by neither the page nor the form in Chromium, but by the browser's own language, and on Windows, where the
region set there has the same language, by how that region writes a number. **So a German Chrome drops the comma as well on a Windows set to Switzerland**, which writes a point, and an English one everywhere. Firefox goes by the language of the page. Typed a key at a time, measured on 2026-12-29
with Playwright's builds on Windows, so WebKit and not Safari, the German column with Windows set to the United States:

| typed | Chromium in English | Chromium in German | Firefox, page in English | WebKit |
| --- | --- | --- | --- | --- |
| `500,50` | 50050 | 500.50 | nothing | 50050 |
| `1'500` | 1500 | 1500 | nothing | 1500 |
| `12abc` | 12 | not asked | nothing | 12 |

Chromium and WebKit leave a key out that they do not take, and report the box as good: nothing in the page can know that a comma was pressed. Firefox keeps the text and hands out an empty value, which the renderers stored as no answer, so a question that
has to be answered said "This question needs an answer." to somebody looking at the answer. And in Chromium the mouse wheel counts the number up and down while the box has the focus.

**Enter did nothing.** The browser presses the first submit button of a `<form>` for somebody who presses Enter in a box. The renderers' own buttons were `type="button"`, so there was none. In a form with a single box, which a browser sends without a
button, the browser sent it itself: the page was left, the host was handed nothing, and the answer stood in the new page's address.

## Decision

- **Every number field without a rating or a slider is the text box of 0254**, in the three renderers and under Material. The text typed is kept, so what is wrong with it can be said.
- **A field that says nothing of its look takes a number written either way, where only one can be meant.** `500,50` and `500.50` are 500.5 in every form. So are groups with a second mark or a second group to go by: `1,234.50`, `1'500`.
  `1,234` is a thousand and more to one reader and one and a bit to the next: it is 1.234 in a form whose decimal separator is the comma, as `1.234` is in one whose separator is the point, and in the other form it is
  refused. One mark is for the groups and another for the places, or `1.234 567`, a number of six places to a scientist, would be a million and
  more. Nothing is left out to make a number. The digits, the minus and the marks of a Japanese, an Arabic or a Persian
  keyboard are what they are on a Latin one, as they were to the browser's box.
- **What was read stands in the box once the person leaves it**, with the form's decimal separator, for them to see.
- **A field with `grouping` or `decimals` is read as before**, strictly in the form's separators.
- **A number field's `type` error says how to write one**: "Enter a number, such as 1234.5.", as its own box shows one, since `25,000` would look like an example with a group in it
- **The buttons that send, go on and open the check are submit buttons**, and their click stops the browser's own sending. So Enter does in a `<form>` what the button does, and nothing leaves the page. The renderers
  draw no `<form>` of their own: whether there is one is the host's to say, and a form cannot stand in a form.
- **Enter sends nothing that the box does not show.** A press on the button leaves the box first, which puts a typeahead back to the answer it holds, and Enter does not. So over text that is no answer yet, in a typeahead or a tag
  picker, it shows the list instead. An emptied typeahead is no answer, as when it is left. And where the text is the
  name of one option, typed in full, Enter takes it, or the list would open and close over it for as long as somebody presses.
- **A key held down counts once**, whatever has the focus by then.
- **A page turned by Enter puts the person in its first question**, since the box they were in went with the page before. Never on a button, "Remove" or "Bold", which the next Enter would press: a question that is all
  buttons, a ranking or an empty list, takes the focus itself.
- **In Angular the box is a directive**, `FormancyNumberEntry`, since the default control's box and Material's are one. A host's own number control can use it.

## Consequences

**What it costs.** The box has no arrows and does not count by the arrow keys, and assistive technology says a text box and no longer a spin button. Where a field has no `min`, or one below nought, a phone offers its full keyboard, on which the digits
are a key further away; with a `min` of nought or more it offers digits. A host's test or stylesheet that looks for `spinbutton` or `input[type="number"]` finds nothing. `1,234` typed in an English form is refused, where an English Chrome made 1234 of
it.

**A few numbers are read otherwise than a Chrome that drops the comma read them.** `1,234` in a form whose decimal separator is the comma was 1234 there and is 1.234 now, as Firefox and a Chrome that takes a comma read it.

**Enter sends a form that a host has put in a `<form>`**, from this change on. A scanner that types a code ends it with Enter as a rule, and would send such a form, or go to its next page. What has to be answered is asked for first, as with the button. A host that does not want it leaves out
the `<form>`. And a form without a button of ours, one opened read-only or with `hideSubmit`, is still the browser's to send where it has a single box: the guides stop that on the host's `<form>`.

The builders' own boxes for a number, a bound, a width, a value in a condition, were left as they were here, and followed in [0326](0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md).

## Alternatives considered

**Ask the browser's box whether it holds something it cannot read** (`validity.badInput`). It says so in Firefox alone. Chromium and WebKit have left the comma out by then and call the rest good.

**Catch the key before the browser drops it.** Every way of typing, pasting, dropping and dictating would have to be caught, in a box whose caret a page may not ask for.

**Keep the role of a spin button** on a text box, with the arrow keys counting. It would keep hosts' tests, and with them the counting by accident.

**Read `12,5` in no form whose separator is the point, as 0254 does.** Nothing wrong would be stored. But the browser's box took a point in every form, so forms in German and French would refuse what they took, and one number is all `12,5` can be where no groups are shown.

**Draw a `<form>` round every form.** Enter would send without the host doing anything. A host that has one already would have two, one in the other, which HTML does not allow.
