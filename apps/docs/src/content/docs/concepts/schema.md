---
title: The schema
description: How a formancy form document is shaped, why pages scope no data, and what makes a field's identity.
---

A form is one JSON document. Four things live in it, kept apart on purpose:

```jsonc
{
  "specVersion": "1",
  "id": "order",
  "title": "Order",
  "model":  { "fields": [ /* what the form collects */ ] },
  "logic":  { "rules":  [ /* how it behaves */ ] }
}
```

`model` is the **data contract**. `logic` is **behaviour**. They are separate so
that a rule can be reviewed on its own, and so the same data model can
eventually carry different behaviour per deployment. (Presentation and text get
their own sections at spec v1 — see the note at the end.)

## Structure decides data shape

Three field types hold other fields, and each has a different effect on the
submission:

| Type | Effect on the data | A child's path |
| --- | --- | --- |
| `group` | nests an object | `address.city` |
| `repeater` | holds rows | `items[0].name` |
| `page` | **nothing at all** | `email` |

That third row is the one worth internalising. **A page scopes no data.** If it
did, moving a field from step two to step three of a wizard would rewrite the
shape of every submission already collected — a data migration caused by a
purely cosmetic decision. So pages are presentation, the payload stays flat
across them, and a form author can reorganise steps freely.

A paged form may also have a layout, and then each step is the layout holding that page's
fields: a section, row, table or tab with nothing on the current page is not drawn, and a
field the layout leaves out stays out on every page
([0137](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0137-a-paged-forms-layout-is-drawn-a-page-at-a-time.md)).

## The answer shape each type stores

Most types store one value. Some do not, and the difference matters more than
the control does — it is what a consumer reading the submission gets.

**Every answer is checked for this shape**, in the browser and when the server replays a
submission, whether or not the field has a constraint: an object posted for a `text` field
is refused as `type`. An unanswered field is an absent key. Where the last column says
`null`, a cleared control writes that too; a list is empty as `[]` and never `null`, and an
empty string is an answer only to a field whose answer is text. A `static` field stores
nothing, and a value handed in for one is dropped
([0189](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)).

| Type | Answer | Added in | Unanswered |
| --- | --- | --- | --- |
| `text`, `textarea`, `hidden` | a string | 1 | absent, `null` or `''` |
| `date` | a `YYYY-MM-DD` string | 1 | absent or `null` |
| `number` | a number | 1 | absent or `null` |
| `checkbox` | a boolean — a required one is a consent gate, so only a tick satisfies it | 1 | absent or `null` |
| `select`, `radio` | the chosen option's `value` | 1 | absent or `null` |
| `selectboxes` | the chosen values, **in the options' declared order** so two people who choose the same answers store the same array | 2 | absent or `[]` |
| `time`, `datetime` | one fixed-width string — a wall clock with no zone, or an instant in UTC | 2 | absent or `null` |
| `file` | `{ id, name, size, contentType, storageKey }` per attachment — never the bytes | 2 | absent or `[]` |
| `richtext` | a string in the [formatted-text grammar](#formatted-text-is-not-html) | 2 | absent, `null` or `''` |
| `signature` | `{ drawn }`, the strokes as points, or `{ typed }`, a name — never both, and never stroke timing | 3 | absent or `null` |
| `ranking` | the chosen values **in the order chosen**, most preferred first — an option nobody ranked is not in it ([0138](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0138-a-ranking-stores-the-order-chosen.md)) | 4 | absent or `[]` |
| `matrix` | `{ row: column }` for each row answered, under the rows' values — `{}` untouched; a required one needs every row ([0139](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0139-a-matrix-answers-one-question-per-row.md)) | 4 | absent or `{}` |

A `file` answer is written by the upload endpoints rather than typed: the
client asks `POST /f/:path/files` where to put a file, PUTs the bytes to the
URL it gets back, and puts the reply in the submission. The server claims those
files inside the submission's own transaction, so a submission exists if and
only if the files it names belong to it, and a file nobody claims is deleted a
day later ([0055](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0055-files-are-claimed.md)).

`minItems` and `maxItems` bound the list types, the same two properties a
repeater uses: "how many" is one question however it is asked. An empty list is
not an answer, so `required` is what makes a choice compulsory rather than a
minimum of one. On a repeater they bound its rows, with the same codes: it opens
with `minItems` rows — one a rule hides, when it is shown
([0248](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md))
— and offers no button to remove one below it, offers no add
button at `maxItems` and says it is full where that button was
([0220](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0220-a-full-repeater-says-so.md)), and refuses a submission
with more. A repeater without `maxItems` holds 1000, which is the most it can say
([0313](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0313-a-list-holds-at-most-a-thousand-rows.md)); `required` on a repeater
asks for a row
([0184](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md)). On a ranking they bound how many options are put in order: "your
top three" is `maxItems: 3`, and a complete order is `minItems` set to the number of
options. A ranking starts empty rather than in the options' written order, because an
order nobody chose is not an answer.

An option of a `selectboxes` field may be one chosen alone — "None of these":

```json
{ "value": "none", "label": "None of these", "exclusive": true }
```

Ticking it clears the others and ticking another clears it, and a list holding it with
anything else is refused with `exclusive`, on the server too. It is how a list says *none*
as an answer, which an empty list cannot: that is also what somebody who skipped the
question leaves. Spec version 5
([0199](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0199-an-option-can-be-chosen-only-on-its-own.md)).

A radio group, a list of ticks or a ranking can show its options in a shuffled order, so the
first is not chosen for being first:

```jsonc
{ "key": "channel", "type": "radio", "label": "How did you hear of us?", "shuffle": true,
  "options": [ { "value": "friend", "label": "A friend" }, { "value": "press", "label": "The press" },
               { "value": "other", "label": "Other", "keepPlace": true } ] }
```

The engine chooses the order once, from the `random()` it is given — so a shuffled form needs
`capabilities` even without rules — and keeps it while the form is filled in; an option with
`keepPlace` stays where it is written. Only presentation: what is ticked is stored in the order
written above, so two people choosing the same answers store the same list. Spec version 5
([0200](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0200-options-can-be-shown-in-a-shuffled-order.md)).

An option on a `radio` or `selectboxes` field may carry a picture, which changes
nothing about the answer:

```jsonc
{ "value": "express", "label": "Express", "image": { "src": "/img/express.svg", "alt": "A parcel, moving fast" } }
```

The picture is drawn inside the option's label, so pressing it chooses the
option, and `alt` joins the option's name. Leave `alt` out when the label says
everything: the picture is then decoration. A `select` cannot show a picture,
nor can a tag picker's chips, a ranking or a matrix, so a document asking for one there is refused
rather than quietly showing nothing. `src` is an `https://` address, a path on
the site that shows the form, or the picture itself as a `data:image/` address —
and an address on another site tells that site who opened the form. Spec version 4
([0126](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0126-an-option-may-carry-a-picture.md)).

## A time or a date and time to the second, or finer

A `time` answer is `09:30`, and a `datetime` answer ends in whole seconds behind a control that
shows minutes. Where a minute is too coarse — a test run's start and end and the steps between, a
reading from a device's log — a field declares `precision`: how many digits follow the seconds,
0 to 9, counted as a database counts them in `timestamp(p)`. Spec version 6
([0238](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

```jsonc
{ "key": "startedAt", "type": "datetime", "label": "Started", "precision": 3 },  // "2026-10-08T09:30:00.123Z"
{ "key": "lap", "type": "time", "label": "Lap", "precision": 0, "earliest": "08:00:00" }  // "08:03:27"
```

Every answer to the field has that one width, every digit always written, so two answers compare
as text in the order they happened. On a `datetime`, `0` stores whole seconds, as no precision
does; what changes is the control, the checks a field with a precision makes, below, and how an
answer is said: its error, which gives an answer at the width, a date and time as the person types
it (`2026-10-08 09:30:00.000`), and asks for a day that exists; its read-back, to the second rather
than the minute; and the type `formancy types` prints for it.

**The control is typed.** A field with a precision is a text box in its own shape — `__:__:__.___`
for a time to the millisecond — showing and taking every declared digit. A date and time is typed on the person's own clock,
`YYYY-MM-DD HH:MM:SS` and the digits, and stored in UTC with its fraction copied digit for digit.
The control writes only when somebody types, so an answer a host supplied and nobody touched is
submitted exactly as it came. An entry that stops short is refused as `shape`, never filled in with
zeros. A field without a precision keeps the browser's control, to the minute; Angular Material
draws a time with a precision with the default control, as it draws a masked text. The typed
control has no clock picker, and its shape is fixed rather than the person's locale.

**A paste, or a drop.** A whole time, or a whole instant with `Z` or an offset (`+01:00`,
`+0100`, `+01`) and a `T` or a space, pasted anywhere in the box is the answer, at any width; an instant is stored
in UTC. One at another width is brought to the field's where that is exact — zeros added, or only
zeros taken off — and otherwise kept as it was, which the field refuses as `shape`. Digits that fit, or text with each
separator where the box writes it, are typed as the keys would be. Anything else, and a paste of
nothing, changes nothing. Text dragged and dropped into the box is read the same way, as if pasted
over everything in it, wherever it was dropped.

**What is checked.** The answer, at the field's width, in the browser and again on the server. On
a date and time with a precision, a day the calendar does not have — 30 February, month 13 — is
refused as `shape` too; a field without a precision accepts it, as version 5 always has. A bound is
written at the field's width, `"08:00:00"` above rather than `"08:00"`, and on a day that exists,
or the document is refused. A `default` of another width keeps the form from opening. A computed
date and time is written padded to the width, and not at all when a digit other than zero would
fall beyond it: never rounded. A rule computes to the millisecond, so above precision 3 the digits
past it are zeros added, not measured: one second after `…:56.789012Z` is stored `…:57.789000Z`.

**In a rule**, compare it with text at its width, or with a field whose answers have the same
shape: a field of the same type and precision, or, for a `datetime` at precision 0, one without a
precision. A `time` and a `datetime` of one precision are two shapes. A publish refuses a
comparison with any other text, or with a temporal field of another shape, and says what to do;
one through `timestamp()` it leaves alone, and that compares to the millisecond. `timestamp()`
takes a date and time only: on a time or a date it is an error, and a `visible` rule that errors
shows its field.
One comparison it cannot see is through a list rule's own variable —
[Logic](/docs/concepts/logic/#a-time-or-an-instant-with-a-precision) says which, and what to do.

**Changing a field's precision** changes the width of every answer from then on. Submissions
already stored keep the width they were written in, so an export across the change holds both, and
the diff calls the change lossy.

In a builder, the field's `earliest`, `latest` and `default`, and every text a rule compares it
with, come along: each is written at the new width when that names the same moment. Widening adds
zeros, `08:00:00` becoming `08:00:00.000`; narrowing takes off only zeros; and a time that loses its
precision becomes `HH:MM` when its seconds are zero, since `HH:MM` has always meant seconds 00. A
value that would move is not guessed at. `08:00:00.250` cannot become precision 0, so the change is
refused and the form is left as it was, for you to change what holds it first: a bound with the
sentence any misshapen bound gets, shown at that bound and asking for it written like an answer at
the new width; a default with a sentence naming the field and its default; and a text a rule
compares the field with, with a sentence naming the rule and the text. A rule comparing two such
fields with each other, `opens < closes`, is right only while both have one shape, so a change that
would give them two is refused, naming the other field: remove the rule, change both fields, and
write the rule again. To go from one precision to another, type over the number; clearing the box
first removes the precision, which is refused if anything written at the field's width has digits
that would be dropped. A comparison through a list rule's own variable, and the form's saved
examples, are not rewritten.

## A number shown grouped, or to a number of places

A `number` field shows `1234.5` with the decimal separator of the form's language, and takes a number
written with a point or a comma. Where its readers write numbers otherwise — a price, an amount, a concentration — the field may say how its
answer is shown: `grouping`, the whole part in groups of three, and `decimals`, the places after the
separator, 0 to 20. Spec version 7
([0254](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

```jsonc
{ "key": "unitPrice", "type": "number", "label": "Unit price", "grouping": true, "decimals": 2 },  // shown 1'234.50, stored 1234.5
{ "key": "lineTotal", "type": "number", "label": "Line total", "grouping": true, "decimals": 2 }   // computed, shown rounded
```

**The answer is the number.** Neither property changes what is stored, checked or sent: 1234.5 is
1234.5 whether its box shows `1'234.50` or `1234.5`.

**A person's answer is never shown with a digit dropped.** `decimals` pads — 12.5 is shown `12.50` —
and never cuts: an answer typed as 12.345 is shown `12.345`, since showing `12.35` would show a
number other than the one stored. It does not limit what can be typed either; to refuse a third
place, write a `validate` rule.

**Only a value a computed rule writes is rounded**, to exactly the field's places, half away from
zero: in its read-only box, in the answers a person checks before sending, and in a submission read
back. The form keeps, sends and computes with every digit, so 1000 ÷ 3 is shown `333.33` and sent
as 333.3333333333333. The rounding is done on the number's decimal digits, not on its binary
double, so 1.005 at two places is `1.01`. A computed value nearer zero than half the last place is
shown as zero. A form opened read-only works nothing out and shows the value stored for a computed
field, rounded the same way, and a person's answer there keeps every digit as anywhere else
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

**The separators are the reader's, or the host's.** By default, those of the locale the form is read
in — `1,234.50` in English, `1.234,50` in German, and in Swiss German with the apostrophe the
browser's locale data gives — in Latin digits. A
host whose readers write numbers otherwise gives them once, for the whole form: see the React,
Angular and Vue guides. The errors under the field and every number the form says in words use the same
ones.

**The control.** A number field is a text box, with or without either property, and not the
browser's number input, which leaves out a key it does not take and says nothing: `500,50` became
50050 in an English Chrome, and in a German one on a Windows set to Switzerland, in every release through `0.20.0`
([0325](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)).
It has no arrows and does not count by the arrow keys, and assistive technology announces a text
box. Blurred, it shows the answer as the field says; focused, the text being typed, shaped once
the person leaves — so `1.` and `1'234` can be typed on the way to `1.05` and `1'234'567`. What
was selected as it took focus stays selected: a Tab into the box selects the whole answer, so
typing replaces it, and a click leaves the caret between the digits it was put between. It asks
a phone for the decimal keypad only where the field's `min` rules a negative out, since that
keypad is described (MDN) as having no minus key on iOS; elsewhere the full keyboard.

**What is read as a number.** In a field with neither property, a number written with a point or a
comma, as long as only one can be meant: `500,50` and `500.50` are 500.5 in every form, and
`1,234.50` and `1'500` are read with their groups. So are the digits and the
minus of a Japanese, an Arabic or a Persian keyboard. `1,234` can be two numbers. It is 1.234 where the
comma is the form's decimal separator, and refused where it is not.

A field with either property is read in the form's separators only. A person may type the groups or
leave them out, in a field that groups: groups of three, after a first group that is not zero. A
field that does not group takes no group separator, and `12,5` where the decimal separator is `.` is
neither 125 nor 12.5.

Anything else is kept as typed and refused as `type`, with a sentence that shows how to write a
number, never read as some other one. Until it is corrected, a rule reading the field reads text,
which fails open, and shows a field it hides. A sign or a decimal separator alone, the first key of
a number, is no answer yet.

**Not beside a widget.** A rating or a slider draws the answer on a scale and writes it out
nowhere, so `grouping: true` or `decimals` beside one is refused. `grouping: false` asks for
nothing, and is as though it were not there.

## Formatted text is not HTML

A `richtext` answer is stored in a small closed grammar — paragraphs, bullet
and numbered lists, `**bold**`, `*italic*` and `[links](https://example.ch)`
— and nothing else. It is parsed once into a typed tree and rendered as
elements, so no consumer is ever handed a string to interpret.

That is a security decision. A form answer is written by anyone who can reach
the form and read later by an administrator, which is the exact shape of a
stored cross-site scripting bug. Storing HTML would make correctness the
responsibility of every consumer forever — this renderer, the other renderer,
a CSV export, a PDF, somebody's own dashboard — and one of them would get it
wrong.

A link may use `http:`, `https:` or `mailto:`. Anything else renders as the
literal text somebody typed: visible, harmless and honest, where dropping it
would leave a reader wondering where their link went.

### The editor over it

Nobody has to type the markers. The field renders a toolbar — **bold**,
*italic*, link, bulleted and numbered lists, with <kbd>Ctrl</kbd>+<kbd>B</kbd>
and <kbd>Ctrl</kbd>+<kbd>I</kbd> — and it toggles: pressing **Bold** on text
that is already bold takes the markers off again. Underneath the box is a live
preview, rendered by the same parser that will render the stored answer.

That is a toolbar over a `<textarea>`, which is the default and needs nothing
installed. The control stays something every assistive technology already
understands, the value cannot express anything the grammar cannot, and all
renderers run the same transformation — it lives in `@formancy/spec`, so a
**Bold** button cannot mean one thing in React and another in Angular.

**If you want a real editing surface, install one.** `@formancy/tiptap` is a
TipTap editor configured from this grammar, so it cannot produce a construct the
grammar has no way to store — and because ProseMirror's document is JSON rather
than markup, nothing ever holds a string of HTML. It is a separate package you
opt into, because ProseMirror is larger than the renderer and most forms have no
rich-text field. See **[Rich text](/docs/concepts/rich-text/)** for the two lines that
switch it on, and for the interface if you would rather supply your own editor.

```ts
import { parseRichText, richTextToPlain } from '@formancy/spec'

parseRichText('**urgent** — see [the notes](https://example.ch)')
richTextToPlain('**urgent**') // 'urgent', for a CSV cell or a search index
```

## A label names, a description explains

```json
{ "key": "name", "type": "text", "label": "Full name", "description": "As on your passport." }
```

The label is the control's accessible name — what a screen reader says when the control is
reached, and what a person scanning the form reads. Help text written into it makes every one of
those a paragraph. A `description` is drawn under the question and named in the control's
`aria-describedby`, so it is read out after the name rather than as part of it; on a group, a
page or a repeater it describes the whole set. It is text or a reference into the catalogue, like
the label, and the builder extracts it for translation with the rest. It needs spec version 5,
which is frozen: a version 4 document carrying one is refused by name
([0194](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0194-spec-5-opens-with-a-fields-description.md)).

A field that asks about the person filling the form in can also say what its answer is, for a
browser to fill and their own tools to mark — WCAG 1.3.5's input purposes, as `autocomplete`:

```json
{ "key": "email", "type": "text", "label": "Email", "autocomplete": "email" }
```

On text, long text, number and date fields and on a select, from a closed list that leaves out the
password and payment-card purposes on purpose: a form platform keeps its answers, and a hint that
invites a browser to put a card number into a stored submission is not one to offer. Spec
version 5 ([0195](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0195-a-field-says-what-its-answer-is-for-autofill.md)).

A text, long text or number field can show an example of its answer in the empty box:

```json
{ "key": "phone", "type": "text", "label": "Mobile", "placeholder": "079 123 45 67" }
```

An example, never the question: it disappears as soon as somebody types, and many screen readers
never announce it, so what the question asks stays in the label and how to answer it goes in the
`description`. On a masked field it replaces the shape the control would otherwise draw. Text or a
catalogue reference, extracted for translation with the rest; spec version 5
([0196](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0196-a-placeholder-is-an-example-never-the-label.md)).

A field that holds one answer, or a list of ticks, can start answered:

```json
{ "key": "delivery", "type": "radio", "label": "Delivery", "default": "standard", "options": [ … ] }
```

The default is where **something fresh** starts — a form opened with nothing handed in, a row
added to a repeater, a field shown again after a rule hid and cleared it — and nothing else. A form
opened read-only is never fresh, so it shows no default even opened with nothing
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)). A
resumed draft, a prefill and the server's replay of a submission start exactly as they were
handed in, so a default never puts back an answer somebody cleared or stores one nobody sent. A
host whose prefill should start as a new form would asks for that:

```ts
import { createFormEngine, withDefaults } from '@formancy/core'

const engine = createFormEngine({ schema, initialValue: withDefaults(schema, { email }) })
```

A default is an answer, so it is of the answer's own type, it is not translated, and the form
refuses to open with one its field would refuse — not an option, out of bounds, not a date. It is
submitted unless somebody changes it, and nothing records that it was left alone: make it the
answer most people give, and give a question whose answer must be considered none. Spec version 5
([0197](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0197-a-default-is-where-something-fresh-starts.md)).

## A key is an identity, forever

```jsonc
{ "key": "email", "type": "text", "label": "Email", "required": true }
```

`key` is how an answer is addressed in the submission, in an export column, and
in every logic rule. Changing it is not an edit — it is a migration:

```jsonc
{ "key": "workEmail", "type": "text", "renamedFrom": "email" }
```

Declare `renamedFrom` in the same edit that changes the key, and the answers
already collected follow the field across. Omit it, and the change is correctly
read as *one field deleted, another created* — which is what it looks like from
the outside. formancy refuses to guess: a wrong guess silently moves one
field's answers into a different field.

Two guards back this up. The old key must be gone from the form (otherwise you
have made a copy, not a rename), and two fields may not both claim to be
renamed from the same dead key — old answers can only move to one place.

Two keys are refused. `_id` is how every repeater row carries its identity, so a
field of that name would collide with it in every row. `__proto__` is a name
every JavaScript object already has: an answer written under it replaces the
object's prototype instead of being stored, so `validateSchema` refuses it as a
field's key and as a matrix row's value, with the code `key.unstorable`. Every
other name an object inherits — `constructor`, `toString`, `valueOf` — is a key
like any other, and its answer is read as the submission's own
([0185](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

## Clearing on hide

When a rule hides a field, what happens to what the person already typed?

```jsonc
{ "key": "canton", "type": "text", "clearOnHide": true }   // the default
```

On (the default), the answer is removed from the submission, so a hidden branch
cannot carry data. Off, the answer is kept and returns when the field reappears.

A rule reading the removed answer reads it removed in the same answer: a field it
showed is hidden with it, a value computed from it is computed without it, in the
browser as on the server. A computed field in a branch its hiding clears is
still computed, and read by the rules, but holds nothing in the value while it
is hidden; so does a field a host's `setValue` writes into while it is hidden.
A chain of hidings settles at once. A form whose rules reach what they
change themselves — a field shown only while it does not hold its own default —
stops after a bounded number of re-evaluations, in whichever state that leaves,
and the server may judge that state differently, so write the condition on
something else
([0247](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)).

It lives on the **model** rather than in logic because it decides the shape of
the stored data, and the server applies the same reading it does — stripping
values under branches *its own* evaluation says are hidden.

A page a `skip` rule walks past reads `clearOnHide` too, in one place only: what
is stored. Its answers stay in the form's value while the page is away, so every
rule still reads them, the server judges what the browser judged, and walking
back into the page finds them; `engine.submission()`, which the server stores,
leaves out each field, group and list on the page unless it says `false`
([0246](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)).

## Built-in validation

Beyond `required`, the model carries the checks that need no expression:

```jsonc wrap=false
{ "key": "qty",   "type": "number", "min": 1, "max": 100 }
{ "key": "name",  "type": "text",   "minLength": 2, "maxLength": 50 }
{ "key": "code",  "type": "text",   "pattern": "[A-Z]{3}" }
{ "key": "email", "type": "text",   "format": "email" }
{ "key": "phone", "type": "text",   "mask": "(999) 999-9999" }
```

Three things are deliberate here:

- **Emptiness is `required`'s job alone.** An empty optional field trips no
  bound, so an author never writes "unless it is empty" into a rule.
- **A pattern matches the whole answer**, not a substring — otherwise
  `[A-Z]{3}` quietly accepts `xxABCxx`.
- **`format` is a closed list** (`email`, `url`, `uuid`). Each is one
  well-tested check rather than a regular expression pasted into every form.
  And a `pattern` that does not compile fails the *author* when they save, not
  the person filling in the form mid-keystroke.
- **A mask stores what was typed, not what was shown.** `9` takes a digit, `a`
  a letter and `*` either; any other character — the brackets, the space, the
  dash — is written by the control, and a backslash before `9`, `a` or `*` makes
  the control write it (`+4\9` writes the 9 of +49). The answer above is `5551234567`, so
  changing how the mask is drawn never orphans a stored answer, and the server
  receives the number rather than one spelling of it. An answer that leaves a
  position empty is refused with the code `mask` — by the engine, so a payload
  posted straight at the server is held to it too. Spec version 4
  ([0125](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0125-a-mask-stores-what-was-typed.md)).

## Validation happens when you save

`validateSchema` from `@formancy/spec/validate` is the gate, and the server runs
it before anything is persisted. It enforces what JSON Schema alone cannot:
duplicate keys, the `renamedFrom` rules above, the two refused keys, and
repeaters nested inside repeaters.

```ts
import { validateSchema } from '@formancy/spec/validate'

const result = validateSchema(document)
if (!result.valid) {
  for (const error of result.errors) console.log(error.path, error.message)
}
```

Messages are written for a form author, not a compiler. Each error also carries a `code`
naming which sentence it is and the `values` that sentence names — `{ code: 'key.taken',
values: { key: 'email' } }` beside *Another field already uses the key "email"* — so it can
be said in another language without reading the English back. The English for every code
is `SCHEMA_ERRORS` in `@formancy/spec`; `@formancy/builder-core` ships German and French
(`SCHEMA_ERRORS_DE`, `SCHEMA_ERRORS_FR`), and the server's `422` for an invalid schema
returns `code` and `values` with each error as well. Rewording a sentence is free; a code is renamed
only with a changelog entry
([0122](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0122-a-validator-error-has-a-code.md)).

## Words: `i18n`

Anywhere a person reads something — a field's `label`, an option's `label`, a
heading in a layout — the document may carry either the words themselves or a
reference into a catalogue:

```jsonc
{
  "model": {
    "fields": [{ "key": "email", "type": "text", "label": { "$t": "email.label" } }]
  },
  "i18n": {
    "defaultLocale": "en",
    "messages": {
      "en": { "email.label": "Email address" },
      "de": { "email.label": "E-Mail-Adresse" }
    }
  }
}
```

The section is optional, and a plain string stays a plain string, so a
monolingual form never has to think about it.

Two rules make this safe rather than merely possible. Every reference must
resolve in the **default locale** — `validateSchema` refuses a document whose
label points at a message nobody wrote, because the failure mode is
`email.label` appearing in front of a customer. And a **missing translation in
some other locale falls back to the default** rather than showing the id: an
untranslated label is a small problem, a message id on screen is a large one.

You can see this in the playground: its demo form is written entirely in
references, and its language switcher includes a deliberately half-finished
French catalogue so the fallback is visible rather than described. The builder's
**Translations** tab shows the same catalogue from the translator's side: choose
French there and every message nobody has translated yet is marked, beside the
English a reader is shown instead.

The property panel edits the default locale. On a form with several languages its boxes show
what each text says there, a change goes to that language, and the others keep their words — so
after rewording a question, look at its translations too: nothing marks one as out of date.
Empty a box and leave it, and the text is gone in every language, save one the
form cannot do without, such as a choice's label. A text that several places refer to changes only where you edit it, and gets a message
of its own there
([0288](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0288-a-translated-text-is-reworded-in-place.md)).

The tab can also ask a model for what is missing. Choose French, and a button above the
table asks a model for every message with no French yet. The request holds those
messages, the English each translates, where the form uses each — *label of a select
question "Country"*, *option of "Country"* — and the French the form already has, so the
register matches. It holds nothing else: no rule, and not the document. On the website
you carry the request to a chat of your own and paste the answer back, as for describing
a change in words. The answer is the same catalogue file a translator downloads, and it
is reviewed message by message before anything lands: the English beside what was there
and what is proposed, a mark where a translation was made from English that has since
changed or is the same as its English, and the form as it would read in French. Apply
writes it as one undo step. Only messages nobody has translated are asked for or written,
so a translation somebody made is never replaced. The review is only as good as your
French: a fluent translation that asks a different question passes every check
([0161](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0161-a-model-translates-only-what-is-missing.md)).

Resolution happens in the engine, not in each renderer:

```ts
const engine = createFormEngine({ schema, locale: 'de' })
engine.getFieldSnapshot(['email']).label // "E-Mail-Adresse"
engine.text({ $t: 'email.label' })       // the same, for anything else
```

That is the same reasoning that put ids and ARIA wiring in the engine: React
and Angular cannot disagree about what a field is called if neither of them
decides. The locale is fixed when the engine is built — snapshots are
identity-stable, and a locale that moved underneath them would leave every
cached snapshot quietly wrong — so switching language means building a new
engine.

The words a form says that its author did not write — Next, Back, Submit, a repeater's Add
and Remove and which row a button acts on, the required hint, the error summary's heading,
what a field announces while a file is sent — follow the questions. They are not in the
document: they are the renderers', in `@formancy/core/words`, shipped in English, German and
French, and every renderer alike reads them in the catalogue the questions are read in — the
engine's locale where the document has a catalogue for it, its default where it has not, as
`resolvedLocale` in `@formancy/spec` says. So a form whose reader chose German says *Weiter*
and *Absenden* around its German questions, a reader who chose French on a form with no French
reads its default language in both, and the playground's Language switch changes both. The browser's language never decides them; a host adds a
language or changes a word through its renderer — see the
[React](/docs/start/react/#the-forms-own-words-in-its-language),
[Angular](/docs/start/angular/#the-forms-own-words-in-its-language) and
[Vue](/docs/start/vue/#the-forms-own-words-in-its-language) quickstarts. What stays
in one language: a repeater's `addLabel` and `removeLabel` are plain strings, so a form that
sets them says them as written
([0171](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
A field's errors follow the form's language: the engine reports a code and the field says a
sentence with its own limit in it ([0191](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0191-an-error-is-said-not-coded.md)).

## Arrangement: `layouts`

A layout places fields somewhere other than model order, and a form may have
several over the same data:

```jsonc
{
  "layouts": [
    {
      "name": "web",
      "nodes": [
        { "kind": "section", "label": { "$t": "about.you" }, "children": [
          { "kind": "row", "children": [
            { "kind": "field", "path": "firstName" },
            { "kind": "field", "path": "lastName" }
          ] }
        ] }
      ]
    }
  ]
}
```

Nodes address fields by **data path**, the same paths everything else in
formancy uses. A layout may leave a field out — a print layout that omits the
consent checkbox is doing its job — but it may not place one twice, and it may
not name a path the model does not define. `unreferencedPaths(schema, 'web')`
tells a builder what a given arrangement is not showing.

A node may name a **group**, which places it whole: it is drawn as its fields, in
the order the model declares them, under the group's label the way a labelled
section is. Its fields are then placed, so none of them may be placed again
beside it — place the group or its fields, not both.

Layouts are optional too. Without any, fields render in the order the model
declares them, which is what the renderers did before this section existed and
still do.

Version 2 adds three more kinds, one of them the [`qrcode`](/docs/reference/spec/) that shows a value as a code. A **`tabs`** node shows one child section at a
time, each section's heading supplying its tab's name — presentation only, so
a field in a closed tab is still validated and still submitted, unlike one on a
page the reader has not reached. A **`table`** node declares a column count and
lines its cells up across rows, which stacked rows cannot do because each row
sizes itself independently.

Because addressing is by data path, an arrangement is a *view* of the model and
cannot outlive it: deleting a field removes it from every layout, and renaming
one repoints every layout at the new path. The builder does both as part of the
command, since a layout node naming a field that does not exist is invalid — so
without it, a field could not be deleted or renamed at all once it had been
arranged.

A layout node has no key of its own. It is addressed by position — the second
thing inside the third thing — and every insert or removal renumbers its
neighbours. That is why the builder keeps layout navigation apart from model
navigation, and why a tool editing arrangements has to be careful in a way that
editing fields does not require.

## Why these are separate sections

Labels could have stayed strings and layout could have been implied by nesting.
Keeping words and arrangement out of the model is what lets the same model be
published in five languages and two arrangements without duplicating the thing
that defines what the data *is* — and it is what makes `diffSchemas` able to
say that a translation changed and the data did not.
