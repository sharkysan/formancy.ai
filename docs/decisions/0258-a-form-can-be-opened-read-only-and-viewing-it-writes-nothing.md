# 0258 — A form can be opened read-only, and viewing it writes nothing

- **Status:** accepted
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0216](0216-a-computed-answer-is-read-not-operated.md)'s *a computed field
  whose options come from a source is said by its stored value*: the answer in words now asks the
  source for the name of what is stored, in a computed field as in a form opened read-only
- **Extends:** [0218](0218-a-computed-repeater-is-the-rules-row-by-row.md), whose held rows are now
  every list's in a form opened read-only, [0197](0197-a-default-is-where-something-fresh-starts.md), whose
  defaults a read-only form never gets, since it is never new, and
  [0181](0181-a-computed-value-is-the-engines.md), whose computed value a read-only form shows as
  stored, running no rule
- **Verified by:**
  - **`packages/core/src/read-only-form.test.ts`**, three blocks. *A form opened read-only*: every
    field's and every list's snapshot read-only, none unless asked, the member a compile error to
    assign (a `@ts-expect-error`), no write taken — a root write included — no row added, removed
    or moved and `canAddRow` and `canRemoveRow` false, a computed total shown as stored and not
    worked out again, a field hidden by a rule over the stored answers, and `submit` throwing.
    *Viewing a record writes nothing into it*: the value is the record; the day it was recorded and
    an age shown as stored on a later clock; no computed value written into a branch a rule hides;
    no suggestion and no default, with nothing handed and with `null`; no list padded to its
    minimum, one a rule shows not given its first rows, a hidden answer kept, a row handed without
    an id given one past those the list holds, in a list a rule computes too, and a row that is
    not an object or whose `_id` is not a string replaced as the editable form replaces it. *Shows no error and holds no page*: nothing
    touched, so no `aria-invalid` and no visible error where the editable form has both;
    `validate()` still reporting; the wizard leaving a page with a required field empty. The cases
    written with the first version of this change failed before it, but one that held a total
    worked out, which an ordinary engine did too; each part of it was reverted alone and failed
    its cases: the `readonly` modifier (TS2578, the directive unused), the empty record, the
    hiding's guard, the held rows, the minted ids, `setValue`, `touch`, the wizard's page check,
    `submit`, the snapshot's flag and the member's value. The first version of this change worked
    the computed values out again, and four cases failed against it: 12 for a stored total of 99,
    `2026-09-19` and 36 for a record of `2024-03-01` and 34, `extra.fee` written into the hidden
    group, and the record held with a total it never had. *Still decides what is drawn by the
    stored answers* holds what every engine does, over the record's answers. *Decides what is drawn
    by the viewer's clock* pins the residual below: a field a date shows is shown by the day it is
    viewed, and the record held either way; it failed with the rules that decide what is drawn left
    unrun. The list a rule computes failed with its rows numbered by position read-only too: the
    second took the first's `r2`. The malformed row, which pins what the editable form does, failed
    with such rows left untouched.
  - **`packages/core/src/replay.test.ts`**, *a record opened read-only holds what was stored*: for
    every form the replay's walks cover, the body a browser hands over at the end of a random walk,
    with answers left out, rows with their ids, without, or some with and some without, and a value
    of its own type for each field a rule computes, is held exactly when opened read-only, every id
    handed kept, one minted for each row without, none the same as another in its list, and nothing
    else. Against the engine that worked the computed values out again it failed on all nine forms
    with a computed rule; the five without one passed either way. With ids mixed row by row it also
    failed with the counter not moved past the ids a list holds, a minted id the same as one
    handed.
  - **`packages/conformance/fixtures/read-only-form.json` and `read-only-form-editable.json`**, run
    by `packages/react/src/conformance.test.tsx`, `packages/angular/src/conformance.test.ts` and
    `packages/angular/material/src/conformance.test.ts`: the record opened read-only offers no
    submit, add or remove, every box read-only, the total as stored, 15, where its rule makes 12 of
    the answers, the choice said in words, the one row it was handed and no error; the same record
    opened to edit offers all three, boxes that take answers, the total worked out to 12 and the
    second row its list asks for. The first failed under Angular before that binding's change,
    under each binding with its end of the form put back or its driver's `readOnly` dropped, and
    under React against the engine that worked the total out again, which showed 12.
  - **`packages/renderer-suite/src/behaviours/read-only.ts`**, run against each renderer: no check-answers step where the host asks for one, a wizard's pages read through
    to a last page with no submit, no control in a list of two rows, and a sourced choice said by
    the source's name, asking once for names and never searching, or said as stored where the
    source names nothing. Four of the five failed before the change; the list's passed on arrival,
    held by the engine's rows. Reverted alone, each part failed its case: React's flat end of the
    form and its wizard's, Angular's one end of the form, the search left on for a read-only field
    and the source's names left unused in each binding, and React's move buttons drawn on a
    read-only list. In `packages/react/src/read-only-form.test.tsx`, *closes the review when a read-only engine replaces the one it
    checked*, flat and paged, failed while the review was a flag that outlived the swap and ended
    in a Submit that threw; Angular is handed its engine once, by `provideFormancy`, and has no swap.
    Beside it, *says a sourced choice by its name under StrictMode* failed while a value was marked as
    asked before its request: StrictMode's rehearsal aborted it, and the box said `de` for good.
    *Asking for a name while what it names changes*, in `packages/react/src/options-source.test.tsx`,
    rendered by React's own scheduler with real timers and a source that answers late, ignores its
    signal and names nothing, failed on the first version of that fix with 20 requests in a second
    where two are asked, and 21 under StrictMode where three are: the aborted request's late answer
    set a new map of names, which asked again. *Says the name its own request gave* failed with that
    answer read, an older name said over the newer.
  - **`packages/conformance/fixtures/read-only-hidden-and-static.json` and `computed-hidden.json`**,
    under every driver, and *draws static text as its words and a hidden field as nothing* in
    `packages/renderer-suite/src/behaviours/read-only.ts`, run against each renderer: a hidden field draws nothing and static text its words, read
    only or computed, never an answer box. `packages/core/src/computed-answer.test.ts` holds
    `hasReadOnlyControl` answering so for both types. Every case failed before the fix, in both
    bindings and under Material: the first version of this change drew a hidden field's value and
    static text as an empty box, and a hidden field a rule computes had been drawn since 0.10.0.
  - **`packages/conformance/fixtures/number-display-read-only.json`**, under every driver, and
    *of a form opened read-only, rounds only what a rule computes* in
    `packages/core/src/review.test.ts`: a person's stored 12.345 keeps its places under a field that
    shows two, and only the computed value is rounded. Both failed while the boxes and the review
    rounded by `readOnly` — React and Angular drew `12,35`, the review said `1,000.13` for
    1000.125. *Says apart which fields a rule computes*, *is read-only for any value that says so*
    and *refuses to be built for the server*, in `read-only-form.test.ts`, failed before the
    snapshot's `computed`, the truthy flag and the refusal.
  - **`packages/conformance/src/runner.test.ts` and `validate.test.ts`**: `readOnly` reaching the
    driver's mount and absent when not asked; `expectOffered` and `expectReadOnly` passing, failing
    with both sides named and failing for a driver without `offers` or `readOnlyOf`; the validator
    refusing a `readOnly` that is not a boolean, a step pressing a control a read-only form does
    not draw, and a command or a path nothing answers to. All fourteen failed before the change.
    Two more failed before the validator read what `activate` presses and where Next is drawn:
    `activate` of `#submit` or a row's add or remove in a read-only fixture, which validated and
    crashed the driver, and `expectOffered` of `#next` or `#back` on a form without pages. One
    more failed before it refused `set` in a read-only fixture, which validated though no box there
    takes an answer, and on a choice drawn as its answer sends the driver looking for a group that
    is not drawn.
  - **`apps/playground/src/two-renderers.test.tsx`**, *the Read-only switch*: both previews opened
    read-only with the answer typed into each, read-only, with no check-answers step, and to edit
    again with the same answer. It failed before the switch. *Draws no Clear beside the country of
    a form opened read-only* passed on arrival — a select read-only is drawn as its answer, which
    draws no host content beside it — and failed with React's answer box drawing that content.
    Each binding's *draws the host's content under a field* holds that content under a field is
    drawn read-only, which the start pages tell a control in it to consult `readOnly` for; each
    passed on arrival and failed with its binding's shell leaving it out when read-only. Each
    binding's *a choice from a source a rule computes, in a form opened to edit* holds the change
    outside read-only: the name asked for once, as `labels`, and said; each passed on arrival and
    failed with its answer box saying the key.
  - **`apps/docs/src/bundles.test.ts`**, *hold every budget they have*: core, measured 19.013 kB
    on the first version of this change and 19.123 kB on the last, failed against the 19 kB §9.3
    gave it until the limit was raised to 20.

## Context

A form a host fills is also the form it shows a record in. A record a person submitted is opened
again by somebody who may read it and not change it: a reviewer, an auditor, the person who sent
it. Until now the host had two ways to do it, and both were wrong. It could open an ordinary form
over the record and hide the submit with CSS, and the boxes still took answers, which a later save
stored. Or it could disable every control, which takes the answers out of the tab order and greys
them out, the thing [0181](0181-a-computed-value-is-the-engines.md) refused for a computed value.

The first is worse than it looks, because opening an ordinary form writes. Handed a record, it
pads a list holding fewer rows than its minimum with empty ones (0184), gives a list a rule shows
its first rows (0248), and clears the answer of a field a rule hides (0013). Handed nothing — no
record stored yet, or a host passing `undefined` for one it could not find — it is a new form, and
fills in the document's defaults (0197) and its suggestions (0249), a date suggested as today's.
Each is right for a person answering. Over a stored record, each changes it with nobody having
typed anything, and a host saving what the form holds — an autosave, a "close" that writes back —
stores a record nobody submitted.

## Decision

`FormEngineOptions.readOnly` opens the form to be looked at, and `FormEngine.readOnly` says so,
fixed when the engine is built.

- **Nothing can change it.** Every field's and every list's snapshot is read-only; `setValue`,
  `touch` and `addRow`, `removeRow` and `moveRow` do nothing; `canAddRow` and `canRemoveRow` answer
  false; and `submit` throws `A read-only form offers no submit`. Any truthy `readOnly` opens it
  so, failing closed for a flag read from somewhere untyped, and with `mode: 'server'` the engine
  refuses to be built: the server's replay clears what a hiding clears, and read-only would keep it.
- **Read-only is not computed.** A field's snapshot says `readOnly` when it takes no answer, and a
  new `computed` when a rule writes it, which until now `readOnly` alone had said. A number is
  rounded to its places where it is shown by `computed` (0254), in both renderers' boxes and in the
  review, so a person's answer in a form opened read-only keeps every digit. `computed` is required
  on `FieldSnapshot`, and a snapshot a host builds by hand does not compile until it gives one.
- **Viewing shows what was stored, and writes nothing.** No computed rule runs: a computed field
  shows the value stored for it, and its snapshot still says `computed`, so a number is rounded
  where it is shown as any computed one is (0254). Nothing is written: no value worked out again,
  no suggestion, no default, no first or minimum rows for a list, and no answer cleared by a
  hiding. The rules that decide what is drawn — `visible`, `disabled`, `required` and a page's
  `skip` — run over the stored answers. A read-only form is never new, so opened with nothing, or
  with `null`, it is an empty record. The one thing it adds is an id for a row handed without one,
  minted past the ids the list holds, in a list a rule computes too — identity, not an answer
  ([0041](0041-repeater-row-identity.md)) — so `value()` is what it was handed and those ids. A row
  that is not an object, or whose `_id` is not a string, is no row a renderer can key and none a
  formancy engine writes: it is replaced as the editable form replaces it, by an object with a
  minted id and the row's other members.
- **No error is drawn.** Nothing is touched, so no field shows an error, and the wizard leaves a
  page without judging it. `validate()` still answers, for a host that asks.
- **The renderers draw nothing that would change it.** React and Angular end the form in nothing —
  no submit, and no check-answers step where the host asks for one — on a flat form and on a
  wizard's last page, whose Next and Back still move between pages. React's review is of the
  engine it checked, so an engine a host swaps in, read-only or not, is not shown as reviewed. A list draws no add, remove or
  move control. A field that takes an answer is drawn as its read-only control, or as its answer in
  words where it has none (0216); static text is drawn as its words and a hidden field as nothing,
  as in any form, since neither has an answer to operate — drawn as an answer box, a hidden field
  would show a value the document never shows. A choice from a source is said by the source's
  name for what is stored: asked for once and never searched, a key the source does not name said
  as stored. Asked once more when its request is taken back before it answers — StrictMode's
  rehearsal, the value changed while it was out — and the answer to a request taken back is not
  read.

## Consequences

**What it buys.** A record opened to be read is the record, its computed values as they were
worked out when it was stored: a host that saves what the form holds after showing it saves what
it opened, with an id for a row stored without one, and a row no engine writes (not an object,
or an `_id` that is not a string) replaced as the editable form replaces it. One option on the engine, so both renderers
and a third party's read the same flag, and the conformance suite holds them to it with two new
steps, `expectOffered` and `expectReadOnly`, and a read-only fixture with an editable companion —
without the companion, a driver that could find no control at all would pass the first.

**What it costs.**

- **A read-only form cannot also suggest.** A host wanting a view that fills in what a new form
  would — a preview of a blank form, say — opens the ordinary form, or hands
  `withDefaults(schema, {})` as the answers for the defaults. Suggestions it has no way to ask for.
- **It is a view, not access control.** The flag lives in the browser, where anybody can open the
  same form without it. A server still refuses every write it did not authorise, and decides who
  may read the record at all (SAFETY-ANALYSIS B15 and C2); the flag stops a write happening by
  accident, not one somebody means to make.
- **A record stored without its computed values shows them empty.** The view shows what was
  stored, and a record imported, or written by something other than a formancy engine, may hold no
  computed value: its total is empty, not worked out. A host that wants what the current rules
  make of the answers opens the form to edit, where they run and nothing is stored unless the host
  stores it, or replays the answers on the server.
- **A rule deciding what is drawn reads the viewer's clock.** A `visible`, `disabled` or `required`
  rule, or a page's `skip`, that asks `now()` or `today()` decides by the day the record is viewed,
  not the day it was stored, since those rules run in the view and are given the viewer's
  capabilities. It writes nothing by it: the record is held either way, and only what is drawn
  differs (§11.2, B15).
- **A hidden answer is kept, and the rules deciding what is drawn read it.** A record a formancy
  engine wrote holds no answer a hiding cleared, but one imported, or written under another
  version, can: the view then shows or hides a field by an answer the editable form would have
  cleared (§11.2).
- **A list may show fewer rows than its minimum, and a required field may be empty**, with no error
  said, since none is drawn. A record the server accepted under the same version has neither.
- **A third party's conformance driver without `offers` and `readOnlyOf` fails the two read-only
  cases**, saying so, rather than passing controls it never looked for, as one without `shownOf`
  fails the number display case (0254).
- **Core grows by 0.181 kB, to 19.123 kB brotli, measured 2026-12-13, past the 19 kB §9.3 gave
  it.** The owner raised the budget to 20 kB that day, for this and the three changes planned after
  it — an option a rule withdraws, a document's rules compiled once and shared between engines, and
  a rule asking the viewer's role — rather than shrink code unrelated to any of them; 0.877 kB is
  left. Like 0250's, the figure is chosen, not set at what this measured. `@formancy/react` grows by
  0.120 kB to 17.729 kB, against a budget §11.2 says is not settled. `engine.ts` does not grow: a
  field's walk node is now the one type a repeater's was in `rows.ts`, `FieldNode`, which had the
  same shape, and that pays for the snapshot's `computed` and the refusal of `mode: 'server'`.

**What it forecloses.** A form some of whose fields are read-only for one viewer and not another:
`readOnly` is the whole form. A field read-only for everybody is a `disabled` rule or a computed
one; read-only by who is looking is for the rule asking the viewer's role, planned after this.

## Alternatives considered

**`setValue` throws on a read-only form.** Loud, and a renderer would have to guard every write it
makes — a blur that normalises, a control that writes back what the engine just gave it — or crash
the page. A write that does nothing is what a read-only control already gets from a computed field
(0181), and the conformance suite and the engine's tests hold that nothing was written.

**A `readOnly` in the document, per field or per form.** A record is read-only because of who opens
it and why, not because of what the form asks; the same published version is filled by one person
and read by another. In the document, it would need a second version to show a record, and a
version is immutable once published (0025).

**A read-only view that still pads lists, or still suggests when opened with nothing.** It would
show a record that is not the one stored, and a host saving it would store the difference — the
failure this exists to prevent. Shown, a suggestion in a read-only box is also indistinguishable
from an answer the person gave.

**Draw every error as a submit does.** The reader cannot change anything, so an error is a
statement about the record nobody there can act on; and since the view pads nothing, a list below
its minimum would say `minItems` of a record the server accepted with the rows it had. `validate()`
answers a host that wants to know.

**Read-only in the renderer, a prop on the form.** The engine would still fill suggestions,
defaults and rows as the form opened, which is where the writes happen; and each renderer, a third
party's among them, would have to know every command to refuse.

**Keep a computed sourced choice said by its key.** The key is what the record holds and not what a
person reads, and a read-only form draws every choice that way, so a whole record of sourced
choices would read as codes. Asking for the name once is what the live chooser already does for
what it holds.

**Each renderer works out from the document which fields a rule computes**, with the read-back's
`computedIn`, and `FieldSnapshot` stays as it was, with no host's test to change. The engine already
knows, `FormEngine.schema()` says a renderer recomputes nothing from the document that it can ask
the engine, and a third party's renderer would have to know to do it — or round by `readOnly`, which
shows a person's 12.345 as 12.35 in a form opened read-only and passes every case that opens none.

**A view that works the computed values out again.** The first version of this change ran the
computed rules over the stored answers, so the view showed what they made of them. It showed
something other than the record: a rule asking `today()` or `now()` showed the day it was viewed as
the day recorded, and an age as of that day; one asking `random()` drew a new value each time it
was opened; a rule changed since the record was stored showed the new rule's total; and a computed
field in a branch a rule hides, whose stored answers a view keeps, was written there, a value under
a field nobody was shown. A host saving what the form held stored each of them as the record. A
host that wants what the current rules make of the answers has the editable form and the server's
replay for it.

**Draw static text and hidden fields as themselves in each renderer's dispatch.** Two renderers
would implement one decision, what a read-only field is drawn as, which `hasReadOnlyControl` in
core already makes for both and for the field's props. Answered there, the two cannot come to draw
a hidden field differently, and a third party's renderer asking it gets the same answer.
