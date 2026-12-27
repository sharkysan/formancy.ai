---
title: Conformance
description: One behaviour suite, many renderers — and why a renderer that cannot be queried by accessible name fails it.
---

formancy ships more than one renderer. The obvious risk is that they drift: a
fix lands in React, Angular keeps the bug, and nobody notices for months.
`@formancy/conformance` exists to make that impossible.

## One suite, N drivers

A behaviour is written down **once**, as data:

```jsonc
{
  "name": "a conditional field appears when its condition turns true",
  "schema": { /* a real form */ },
  "steps": [
    { "set": { "country": "CH" } },
    { "expectVisible": ["canton"] },
    { "expectHidden": ["state"] },
    { "submit": true },
    { "expectErrors": { "canton": ["required"] } }
  ]
}
```

The same file then runs against **every renderer**: React, Angular, Angular with Material’s controls, and Vue, each drawing the
form in jsdom with the engine under it. The server's replay is not among them: it runs the same engine, and
has tests of its own.

A renderer adapts itself to the suite through a small driver interface —
`mount`, `fill`, `activate`, `visibleFields`, `valueOf`, `errorsFor`,
`currentPage`, `ariaSnapshot`, `submit`, `shownOf` for the text a control shows, and
`offers` and `readOnlyOf` for whether a control is drawn and whether a box takes an answer, and
`optionsOf` for the options a choice draws —
and then:

```ts
import { describeConformance } from '@formancy/conformance'
import { describe, test } from 'vitest'

describeConformance(() => createMyDriver(), { test: { describe, test } })
```

The test framework is passed as data rather than imported, so the suite runs
under Vitest, Jest or Jasmine without the package depending on any of them.

## The rule

> **A driver resolves a field by accessible name and role. Nothing else.**

`getByRole('textbox', { name })`, `getByLabelText(name)`. Never a test id, never
a CSS selector, never a component instance.

The consequence is the entire point: **a renderer whose markup cannot be queried
by role and accessible name fails conformance.** An input with no label, a
combobox built from unlabelled divs, an error message not associated with its
control — none of them can be driven, so none of them can pass. Accessibility
stops being a workstream somebody schedules and becomes a structural property of
a passing test run.

### An error is said, and its code travels with it

A fixture asserts error *codes* — `required`, `minLength` — never wording, so it runs under any
language. A person reads a sentence instead ("Enter at least 5 characters."), so the code cannot
be read from the words: each sentence carries it as `data-formancy-code`, inside the error
element the control's `aria-describedby` points at. The driver finds that element through the
accessibility relation, as before, and reads the code where it is rather than parsing prose
([0191](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0191-an-error-is-said-not-coded.md)).

What the suite does assert about the words is only this: a message whose text is its own code
fails, because that is a renderer drawing the engine's vocabulary instead of saying it.

There will be a moment when a renderer is awkward to query and `data-testid`
looks like the pragmatic unblock. That escape hatch deletes the guarantee: the
suite would then pass over markup no screen reader can use, and it would keep
passing for years. If a control cannot be found by name and role, the bug is in
the renderer.

The fixture format backs this up mechanically — a case whose visible fields lack
labels is rejected by the validator, so every runnable case *carries* the
accessible names a driver must resolve by.

A fixture may also name the `locale` to mount in and the `layout` to draw the form with,
and a driver may ignore neither. The validator refuses one the document does not have: a
renderer falls back to the default locale, or to model order, and the case would then pass
while asserting nothing about either.

The renderer's own controls — Next, Back, Submit, a row's remove button, a ranking's
buttons — carry no name in the fixture. The built-in drivers press them by the words the
renderer draws, read from `@formancy/core/words` in the locale the form was mounted in, so a
German form is driven through "Weiter" and "Absenden" and a renderer drawing "Next" there
fails. A driver for your own renderer reads whatever words your renderer draws
([0171](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).

### What a control shows, and what it holds

`expectValue` reads an answer back through its control, as a person reads it, and compares
the answer. That cannot tell two looks of one number apart: a number field that groups and
shows places holds 1234.5 whether its box shows `1.234,50` or `1234.5`. `expectShown` compares
the text itself, read by the driver's `shownOf`, so React, Angular and Vue are held to the same
text and not only the same number
([0254](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

`shownOf` is optional in the interface, so a driver written before it still compiles. A case
asking a driver without it **fails**, saying so, rather than passing. A driver with no DOM has
nothing shown, and is to skip that case by name with its reason, which `describeConformance`
prints; a renderer whose driver has not implemented it is not certified for a look nobody
checked.

### A form opened read-only

A fixture may say `"readOnly": true` to mount the form as a stored record shown to be read, and a
driver may ignore it no more than the locale. Two steps say what a person can do with what is
drawn: `expectOffered` whether the control a command path names is there to press — `#submit`,
`#next`, `#back`, `lines#add`, `lines[0]#remove` — found as `submit` and `activate` would press it,
and `expectReadOnly` whether a field's box takes an answer, a `readonly` box or an
`aria-readonly` control saying it does not. The validator refuses a read-only fixture with a step
that presses a control such a form does not draw — `submit`, `addItem`, `removeItem`, or `activate`
of `#submit` or a row's add or remove — since the driver would crash looking for it, and one that
gives an answer with `set`, which no box there takes: a choice is drawn as its answer in words, and
the driver would look for the group it replaced. It refuses `expectOffered` of `#next` or `#back`
on a form without pages, where `false` asserts nothing
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

### What a choice offers

`expectOptions` names, for a select, a radio group or a list of ticks, the option values a person
can choose from, exactly and in the order drawn: `{ "status": ["draft", "approved"] }`. The driver's
`optionsOf` finds them by role inside the control its accessible name finds — a select's options
but its empty one, the group's radios or boxes — and reads each by its own accessible name, said as
the value the document gives that label, never by the value the element stores: a renderer that
put one option's name on another's box would otherwise pass. An option an `offered` rule withdraws
is not among them, and one the field already holds is. The validator refuses the step for any other
kind of field, which has no options to leave out, and for a choice drawn as a typeahead or a tag
picker, or listed by a source, which draw no list a driver can read by the document's names: an
empty list there would assert nothing. A driver asked anyway throws, and one without `optionsOf`
fails the case, saying so, as one without `shownOf` does
([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

A `false` from `offers` is only worth something next to a `true` for the same control, so the
read-only case ships with an editable companion, mounted with the same record, that finds every
control the first does not. Both methods are optional, as `shownOf` is, and a case asking a driver
without them fails, saying so.

## What the shipped fixtures cover

Each encodes semantics the engine and the renderers must implement, and
`apps/docs/src/conformance-doc.test.ts` holds this table to the fixtures directory:

| Fixture | What it pins |
| --- | --- |
| required field | submit blocked until a value exists |
| conditional visibility | a field appears and disappears with its condition |
| calculated value | a computed field tracks its inputs, and a value handed in for it is not shown or submitted |
| computed hidden | a hidden field a rule computes draws nothing, where both renderers drew it as its answer, showing a value the document keeps out of sight |
| clear on hide | whether a hidden field's answer is dropped or kept |
| repeating group | per-row validation, and re-indexing when a row is removed |
| repeater bounds | a repeater's own error — too many rows for its `maxItems`, none where it is required — drawn on the repeater and read off its group by its legend |
| wizard page validation | next validates only the current page; submit validates everything and returns to the first page with a problem |
| wizard with layout | a paged form drawn with a layout shows the page somebody is on, arranged as the layout says, and leaves out what the layout leaves out |
| placed group | a group a layout places whole is drawn as its fields, on the page they are on — where both renderers threw |
| masked answer | a mask fills every position, and the answer holds only what was typed |
| number display | a number field that groups and shows places shows `1.234,50` in German and stores 1234.5, keeps every place of a person's answer, rounds only what a computed rule writes, and sends that value whole (spec 7) |
| number display read only | the same numbers opened read-only over a record an engine stored: a person's 12,345 keeps every place under a field that shows two, where both renderers rounded it to 12,35 for being read-only, and only the computed value, as stored, is rounded |
| temporal precision | a time or an instant with a `precision` keeps every digit it was given, byte for byte, stores typed digits at its width, and refuses an entry that stops short |
| read only form | a stored record opened read-only offers no submit and no row control, every box read-only, and shows and writes nothing but the record: the total is the one stored, not what its rule makes of the answers now, and the list keeps the one row it was handed, below its minimum (spec 7) |
| read only form editable | the same record opened to edit offers the submit and the row controls and boxes that take answers, and works the total out again, so a control missing from the read-only case is the renderer's doing and not the driver's |
| read only hidden and static | a form opened read-only draws a hidden field as nothing and static text as its words, neither as an answer box: both renderers drew the hidden value, and the text as an empty box named by it |
| select boxes | several answers from one list, stored in the list's own order |
| suggested value | a suggestion fills a new form and follows what it reads until somebody answers the field, so a control that writes its value back on its own, answering it for the person, is caught (spec 7) |
| suggested pair | two suggestions that read each other fill each other whichever is typed, again after the first was answered, and the form sends both as answers (spec 7) |
| offered option | an option an `offered` rule withdraws is not offered by a select, a radio group or a list of ticks, comes back when the rule holds, and stays listed, chosen, on a field that already holds it; once the radio group is answered otherwise or the box unticked it goes, and an answer holding a withdrawn value is sent and accepted (spec 7) |
| ranking | the order chosen is the answer, and an untouched ranking holds nothing |
| matrix | a group per row of radios named by column, the answer per row, and a required one needs every row |
| translated labels | a form written in message references renders in its default locale |
| translated mounted locale | a form mounted in another locale renders in that one |
| renderer words mounted locale | a form mounted in another locale says Next, Back, Submit and a row's and a ranking's buttons in it too |

## Failures are meant to be read by strangers

A failure names the fixture, the step index, expected versus actual, and
attaches an accessibility-tree snapshot taken at the moment it failed — because
the person reading it is usually debugging a renderer they did not write and
cannot see the screen. A driver that *throws* is reported as a crash, distinct
from an assertion failure: one means the renderer behaves differently, the other
means it broke.

## Certifying your own renderer

The package is published for exactly this. Implement the driver, run
`describeConformance`, and you have the same evidence the built-in renderers
have — that a Svelte or Solid renderer really does behave like the others,
rather than merely looking like it does.

Skips are deliberately loud: a skipped case either registers through the test
framework's own skip, or fails. A renderer must not be able to advertise
conformance it does not have.
