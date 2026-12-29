# 9. Quality requirements

Each requirement here is stated so that it can fail. A quality goal that cannot
be measured is a preference.

## 9.1 Quality tree

```
formancy
├── Correctness
│   ├── client and server never disagree          ← goal 1
│   ├── a submission joins to its exact schema    ← goal 2
│   └── the renderers behave identically
├── Safety
│   ├── a form that could loop is never saved,
│   │   but for a pair of suggestions (0250)
│   ├── expressions terminate
│   └── data is never silently lost
├── Accessibility
│   ├── every control reachable by role and name
│   └── zero axe violations
├── Performance
│   ├── keystroke latency
│   └── cold graph compilation
└── Maintainability
    ├── layer boundaries hold
    └── a contributor understands the repo in ten minutes
```

## 9.2 Scenarios, with how each is verified

| # | Scenario | Measure | Status |
|---|---|---|---|
| Q1 | A client is modified to skip validation and posts directly to the API | The submission is rejected with the same errors the client would have produced | Integration test against real PostgreSQL |
| Q2 | A payload carries a value in a branch the server considers hidden | The stored row does not contain it | Integration test |
| Q3 | The same fixture runs through React, Angular and Vue | Identical observable behaviour, **no framework-specific skips** | Conformance suite, every driver |
| Q4 | A form defines a dependency cycle | Refused at save time with a trace; never persisted — but for two suggestions reading each other, alone in their loop, which are a pair ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)) | Unit tests in `core` |
| Q5 | A field is hidden and then shown again | The value returns if and only if `clearOnHide` is `false` | Property-based test, `fast-check` |
| Q6 | A repeater row is added then removed | The value is identical to before | Property-based test |
| Q7 | A published version is updated by any path into the database | The write is rejected | Database trigger; integration test |
| Q8 | A keystroke on a form of 500 fields with 200 conditionals | **< 1 ms** | Measured **≈0.54 ms** by `packages/core/bench/perf.mjs`, a store of 5,000 subscribed fields, re-measured 2026-10-19 (§9.3) |
| Q9 | Cold graph compilation for the same form | **< 30 ms** | Measured **2.1–3.1 ms** over three runs on 2026-11-22, ≈1.7 ms before: `buildGraph` alone over 5,000 synthetic nodes, in `packages/core/bench/perf.mjs`. Deriving the edges from a form's rules is not in that figure (§9.3) |
| Q10 | A renderer emits markup that a screen reader cannot navigate | The conformance suite cannot drive it, so it fails | Structural, by [0034](../decisions/0034-accessible-name-only.md) |
| Q11 | Any mount, and any DOM-mutating state change | Zero axe-core violations | In the conformance run |
| Q12 | A package is published with a broken exports map | `publint` and `attw` fail the build | `pnpm check:pkg` |
| Q13 | An isomorphic package acquires a Node dependency | Typecheck fails, because there is no `@types/node` | `pnpm typecheck` |
| Q14 | The expression evaluator regresses against the CEL specification | The pinned corpus counts change and the test fails | [0036](../decisions/0036-pin-the-cel-corpus.md) |

## 9.3 Budgets

| Budget | Limit | Actual |
|---|---|---|
| Keystroke, large conditional form | 1 ms | ≈0.54 ms, the median of seven runs re-measured 2026-10-19; 0.34 on the same machine before [0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md) |
| Cold graph compile | 30 ms | 2.1–3.1 ms for `buildGraph` over 5,000 synthetic nodes, three runs of `bench/perf.mjs` on 2026-11-22; ≈1.7 ms before, undated. Not in it: deriving the edges from the rules, which compares each read with every computed field under its top-level name ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)) and took 25 ms for a chain of 3,000 top-level rules and 315 ms for the same chain inside one group, measured the same day |
| Building an engine over one document | — | Measured 2026-12-14 on Node 24.21 by `packages/core/bench/prepared.mjs` (`pnpm bench:prepared` in `packages/core`, after a build), against the built package, warm, the median of nine runs of 200 engines, in three runs: over the five rules of `templates/healthcare-administration/patient-registration.form.json`, 0.63–0.64 ms an engine compiling its own rules and about 0.05 ms one built from a prepared form, preparing it once for the 200 included, 0.47–0.55 ms to prepare it; over the 102 rules of the document the script generates, 13.6–14.3 ms, 0.80–0.86 ms and 12.3–12.8 ms. The script prints and exits 0, so no CI job runs it. Building and the first pass over no answers only: not a keystroke, a validation or memory, and no other runtime ([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)). Re-measured, not gated |
| `@formancy/core` bundle | 21 kB brotli | **20.8 kB** — the index and every chunk it imports, re-measured 2026-12-29 once tsdown 0.23.11 came to hand what files share on under its own name, not a letter: 20.782 kB unrounded, which leaves 0.218 kB of the budget; 21.0 kB on 2026-12-27 once a rule about a whole group came to be asked: 20.951 kB unrounded, 0.952 kB above the 19.999 kB before it and past the 20 kB budget it had, so the budget was raised to 21 kB with it, by the owner's decision, which left 0.049 kB ([0323](../decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)); 20.0 kB on 2026-12-25 once a rule that had too much to look at was told from one that says no (0314), 19.991 kB unrounded; 19.9 kB before it, once what a check finds wrong came to count and each row's and each group's was asked ([0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md)): 19.916 kB unrounded, which leaves 0.084 kB of the budget. It measured 20.408 kB on the way. What went for it is what no form ran, three functions for arrays, the graph's `dirtyClosure` and the touch state's `reset`, and what stood there twice: the loop that runs a rule once or for each row, the lookup of a row's list, the store's write outside a transaction; 19.9 kB on 2026-12-14 once a rule could withdraw an option: 19.859 kB unrounded, 0.324 kB above the 19.535 kB before it, which leaves 0.141 kB of the budget, and the same after the review's fixes, none of which is in the engine. Measured again with `withoutWithdrawn`'s export taken out of the source, the offered rules' evaluation, the snapshot's `withdrawn` and the engine's wiring are 0.237 kB, and the one function both renderers draw a control's options by is 0.087 kB, 0.016 kB less than its first spelling; the template walk moved out of `engine.ts` to pay for the wiring's lines is not separately measured ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)); 19.5 kB earlier the same day once a rule could ask who is filling the form in: 19.535 kB unrounded, 0.151 kB above the 19.384 kB before it, which leaves 0.465 kB for the change still planned under the budget, an option a rule withdraws. Taken out of the built package one at a time and measured, the refusal of a host with no roles and its sentence are 0.063 kB, of which the sentence's reason, after the colon, is 0.024 kB, and the cheapest wording that keeps a reason; reading once whether the document calls `hasRole` 0.026 kB; the move of the capabilities refusal out of `engine.ts` into a function of its own, `capability-check.ts`, 0.058 kB; and the empty list of roles `engineRefusal` checks with 0.004 kB. The function takes a count and a flag, which keeps the engine's destructuring of the preparation as it was, where an object built for the call measured 0.012 kB more ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)); 19.4 kB earlier the same day once a document's rules could be compiled once and shared by every engine built over it: 19.384 kB unrounded, 0.261 kB above the 19.123 kB before it, which leaves 0.616 kB for the two changes still planned under the budget, an option a rule withdraws and a rule asking the viewer's role; the refusal of a prepared form that is not the schema's own is one sentence for both ways it can be wrong, about 0.05 kB, the type's brand measured nothing, counting a form's skips among the rules that need capabilities 0.003 kB, and the schema walk stayed inside `prepareForm` because a function of its own measured 0.032 kB more ([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)); 19.1 kB on 2026-12-13 once a form could be opened read-only, viewing it writing nothing and showing what was stored, with static text and a hidden field drawn by their type, a snapshot saying `computed` apart from `readOnly` and such a form refused on the server: 19.123 kB unrounded, 0.181 kB above the 18.942 kB before it and 0.123 kB past the 19 kB budget it had, so the budget was raised to 20 kB with it, by the owner's decision, to let this and the three changes planned after it in — an option a rule withdraws, a document's rules compiled once and shared between engines, a rule asking the viewer's role — rather than shrink code that has nothing to do with them, which leaves 0.877 kB; 19.127 kB earlier the same day, before a list a rule computes, opened read-only, came to mint a record's row an id past those it holds; 19.111 kB while such a form still worked its computed values out again; 19.013 kB before the first review's fixes ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)); 18.9 kB earlier the same day once the engine came to compile a document's rules for the version it declares, so that a version 6 document's `dec` of a number fails as on 0.14.0: 18.942 kB unrounded, 0.040 kB above the 18.902 kB before it, which leaves 0.058 kB, the cost of handing the version to the compiler at the three places it compiles a rule ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)); 18.9 kB earlier the same day once a version 6 document calling what version 7 added came to be refused at publish: 18.902 kB unrounded, 0.009 kB below the 18.911 kB before it. The check is the authoring entry's, and the engine runs no new code; the chunk it shares with that entry hands it one more name, `bagType` ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)); 18.9 kB earlier the same day once a number field could show grouping and places, and unchanged by it: 18.911 kB unrounded, which leaves 0.089 kB, since what shows and reads a number is `@formancy/spec`'s and what says one is the words' entry's; the read-back's test of a computed rule's target stayed written twice because sharing the engine's measured 18.938 kB ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)); 18.9 kB on 2026-12-12 once a person's change of an answer a list reads came to clear the choice made from that list, wherever the list is, with a gap a write leaves in a list passed over rather than read as a row: 18.911 kB unrounded, 0.221 kB above the 18.690 kB before it, which leaves 0.089 kB; 18.908 kB earlier the same day, before the gap was passed over and a check the schema already makes taken out ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)); 18.7 kB earlier the same day once a computed rule that cannot be worked out came to hold nothing: 18.690 kB unrounded, 0.011 kB above the 18.679 kB before it, which leaves 0.310 kB ([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)); 18.7 kB earlier the same day once a write to the whole form came to tell every field: 18.679 kB unrounded, 0.013 kB above the 18.666 kB before it, which leaves 0.321 kB; 18.7 kB earlier the same day once two suggestions that read each other became a pair: 18.666 kB unrounded, 0.312 kB above the 18.354 kB before it and 0.166 kB past the 18.5 kB budget it had, so the budget was raised to 19 kB with it, which leaves 0.334 kB; taken out alone, measured on 18.679 kB the same day, finding the pairs is 0.181 kB and keeping one of each written 0.100 kB ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)); 18.4 kB earlier the same day once a field could suggest a value until somebody answers it: 18.354 kB unrounded, 0.264 kB above the 18.090 kB on main before it, which leaves 0.146 kB of the budget ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)); 18.1 kB earlier the same day once which fields a write reaches left the engine for a module of its own: 18.090 kB unrounded, 0.027 kB above the 18.063 kB before it, the cost of compressing it apart from the closure it was, which leaves 0.410 kB; 18.1 kB earlier the same day once a list the first pass of the rules hides came to give back the rows it was topped up with, and what that pass clears from a value handed over to be given back as it was handed, where its field ends shown, with every list topped up in one write: 18.063 kB unrounded, 0.161 kB above the 17.902 kB on main before it. The limit was 18 kB, set long before the gate that holds it; it was raised to 18.5 kB the same day to let that fix in rather than leave the replay refusing answers, which leaves 0.437 kB — a figure chosen, as 0208 said the next raise would be ([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)); and to 19 kB later the same day, by the owner's decision, to let a pair of suggestions in rather than shrink code that has nothing to do with it to make room — chosen too, and rounded up to leave room for the next change rather than set at what the pair measured ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)); 17.9 kB on 2026-12-11 once a pass came to run again over an answer a hiding cleared, at most once more for each place a rule runs, and to keep nothing it computed into a branch a rule hides and clears: 17.902 kB unrounded, 0.151 kB above the 17.751 kB on main before it, which left 0.098 kB of the budget ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)); 17.8 kB on 2026-11-27 once what a page the answers walk past holds came to be left out of what a response stores, apart from what a `visible` rule hides: 17.751 kB unrounded, 0.22 kB above the 17.533 kB on main before it, which left 0.25 kB of the budget ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)); 17.5 kB on 2026-11-22 with the computed order on top of the null-list reading, once the order came to take the free rule with the least key first, a rule taking the place of the rules of its rank that wait for it: 17.533 kB unrounded, 0.96 kB above the 16.574 kB after the null list alone and 1.10 kB above the 16.433 kB on main before either, the 16.4 kB this row gives for 0.14.0 ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)); 17.4 kB earlier the same day, 17.380 kB unrounded, once the order came to take the earliest-placed rule free to run first; 17.0 kB earlier the same day, once a row rule's whole read inside a group kept the order and the place it had and a rule writing inside a field computed whole came to wait for it; 16.9 kB earlier the same day once a computed rule came to depend on the fields it reads, with the reading of a row's path it shares with the authoring checks moved out of them so that they stayed out of the barrel ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)); 16.6 kB earlier the same day after a list stored as null came to read as no rows in every rule, at the top and inside a group, which added about 0.14 kB against main (16.433 to 16.574 kB, unrounded); 16.4 kB on 2026-11-16 for 0.14.0, after the builders came to write a time's and an instant's precision; 16.5 kB earlier the same day with that precision in the engine ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)); 16.1 kB on 2026-10-29 once what only an author's tools run left it for `@formancy/core/authoring` ([0217](../decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)); 17.97 kB before, 0.03 kB inside its budget once a computed field was drawn as its answer in words ([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)); 17.88 kB before that; 17.8 kB on 2026-10-28, within its budget for the first time once the published JavaScript carried no JSDoc ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)); 25.8 kB the day before with it, after spec 5's defaults, rule messages, `ticked`, the shuffled order, the character count and the review |
| `@formancy/spec` bundle | — | 22.9 kB for the whole barrel — the index and the chunk it shares with `/validate` — re-measured 2026-12-29 once a number came to be typed in a box of text and Enter to press the form's button ([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)): 22.895 kB unrounded; 22.5 kB earlier that day for the same reason as the engine: 22.460 kB unrounded; 22.9 kB on 2026-12-25 once a document had a depth (0311), 22.6 kB on 2026-12-24 once one match said which field is which (0294), and 22.3 kB on 2026-12-14 once a rule could withdraw an option, with the kind and its `option` in the schema's validator, `offerableOptions`, the check of what an offered rule names and where, its two sentences in the shared catalogue, and a diff naming the option in each change's path and sentence: 22.281 kB unrounded, 0.574 kB above the 21.707 kB before it; 22.168 kB before the review's fixes, of which the diff's was 0.113 kB ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)); 21.7 kB on 2026-12-13 once a call version 7 added came to be named as a version error, its sentence in the shared catalogue: 21.707 kB unrounded, 0.002 kB above the 21.705 kB before it ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)); 21.7 kB earlier the same day once a number field could show grouping and places, with the one function every box and every sentence shows a number by, the strict reading of an entry, where a selection falls once focus rewrites the box, which keypad it asks for, how a sentence shows a number, the separators of a locale and the refusal beside a widget: 21.705 kB unrounded, 1.559 kB above the 20.146 kB before it; 21.414 kB earlier the same day, before the review's fixes, of which the functions were 1.105 kB, measured by taking them out of the chunk ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)); 20.1 kB on 2026-12-12 once lists from a source that read one another came to be refused, with the loop named in the shared catalogue of what the validator says: 20.146 kB unrounded, 0.067 kB above the 20.079 kB before it ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)); 20.1 kB earlier the same day once a list from a source could be told the answers it depends on, with the functions both renderers and the server resolve them by, the frozen copies of the answers they hand out and their comparison by content, and what the validator says of them: 20.079 kB unrounded, 0.773 kB above the 19.306 kB before it, of which the copies and the comparison are 0.209 kB ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)); 19.3 kB earlier the same day once spec 7 opened with the `suggest` rule kind, whose six refusals are said in the shared catalogue of what the validator says: 19.306 kB unrounded, 0.427 kB above the 18.879 kB on main before it ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)); 18.9 kB on 2026-11-16 once every temporal shape was compiled at load, so that no `RegExp` is built from a document's value; 18.7 kB the same day, when it held the typed entry for a time or an instant with a precision, the one decision every control makes about a paste, and a bound's width and day ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)); 16.8 kB the day before, with `precision` in the schema only, and with no JSDoc in the JavaScript ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)); 30.1 kB with it |
| `@formancy/react` bundle | 4 kB brotli | **18.5 kB** for the whole barrel, re-measured 2026-12-29 once a number came to be typed in a box of text and Enter to press the form's button ([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)): 18.497 kB unrounded; 18.1 kB on 2026-12-25 once a refused form came to know the list of errors that is its own: 18.061 kB unrounded; 17.9 kB on 2026-12-16 once its choice controls left out an option a rule withdraws, and a list of ticks handed the focus of a box that goes to the one beside it, or with none left to its group: 17.887 kB unrounded, 0.158 kB above the 17.729 kB before it; 17.862 kB on 2026-12-14 before the group took the focus, and 17.750 kB before the review's fixes, so the focus is 0.137 kB ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)); 17.7 kB on 2026-12-13 once a form could be opened read-only, ending in no submit and no check-answers step, saying a sourced choice by its source's name for what is stored, and holding a review as the engine it checked: 17.729 kB unrounded, 0.120 kB above the 17.609 kB before it; 17.714 kB earlier the same day, before the answer to a request taken back was left unread; 17.693 kB before the first review's fixes ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)); 17.6 kB earlier the same day once a number field could show grouping and places, with the text box that shows them, keeps the selection a person made across the rewrite focus makes and asks for the decimal keypad only where a negative is ruled out, and the host's separators on the provider: 17.609 kB unrounded, 0.412 kB above the 17.197 kB measured before it on the main it branched from; 17.445 kB earlier the same day, before the review's fixes ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)); 17.1 kB on 2026-12-12 once a sourced field came to tell its source the answers it reads, and to put away the rows asked for with other answers as soon as one changes: 17.149 kB unrounded, 0.338 kB above the 16.811 kB before it, of which putting the rows away is 0.049 kB ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)); 16.8 kB on 2026-11-16 for 0.14.0, once it exported the typed control the builders' condition editors use; 16.7 kB earlier the same day with both the typed control for a time or an instant with a precision ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) and a host's content beside a select's or a typeahead's box ([0237](../decisions/0237-a-host-may-add-content-beside-a-fields-control.md)); 16.6 kB the same day with the typed control alone; 16.2 kB on 2026-11-04 once a host could add content under a field ([0233](../decisions/0233-a-host-may-add-content-under-a-field.md)), 16.0 kB before, and on 2026-10-29 once focus followed a row a person adds, removes or moves ([0219](../decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)), 15.74 kB before, and once a computed field was drawn as its answer in words ([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)), 15.52 kB before that, and 15.25 kB before a list of ticks and the tag picker drew a source's rows ([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)). 15.2 kB on 2026-10-28 with no JSDoc in the JavaScript ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)); 26.1 kB with it, after the descriptions, the character count and the review |
| `@formancy/core/words` bundle | — | 10.9 kB with the chunk it shares with the index, re-measured 2026-12-29 once a number that is refused was shown how to be written (0325); 10.8 kB on 2026-12-25 once a rule could have too much to look at (0314) — the renderers' words in English, German and French, every error said, a submission read back and the answers to review before sending, a question left unanswered among them — an entry of its own, re-measured 2026-12-13 once static text and a hidden field came to be drawn by their type and the review to round by `computed` rather than `readOnly`: 10.602 kB unrounded, 0.013 kB above the 10.589 kB before it ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)); 10.6 kB earlier the same day once every number was said with every digit, as its field shows it, and a computed one rounded to its places, with the separators the form's words carry: 10.589 kB unrounded, 0.219 kB above the 10.370 kB before it; 10.632 kB earlier the same day, before the rule a sentence shows a number by moved into `@formancy/spec`, where the admin's summary reads it too — read through the words' own function, the summary split their code into a chunk of its own and this entry measured 11.080 kB ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)); 10.4 kB on 2026-11-16 for 0.14.0, once the error under a date and time with a precision gave its example as the person types it; 10.3 kB earlier the same day with an error and an answer said at a time's or an instant's precision ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)); 9.9 kB on 2026-10-29 with a computed field's answer in words ([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)), 9.82 kB before it and 9.75 kB before a list of ticks' words over a source ([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)); and 9.5 kB before the review named unanswered questions ([0214](../decisions/0214-the-review-names-a-question-left-unanswered.md)). Measured on 2026-10-28 with no JSDoc in the JavaScript ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)), and 13.1 kB with it |
| `uqr`, the QR encoder | — | 6.6 kB brotli, **external** rather than bundled, measured 2026-09-27 |

The performance gate is written to fail on a regression greater than 15%,
which converts "fast on large conditional forms" from a claim into a test.

**Since 2026-10-28 the JavaScript carries no JSDoc, and core's budget is a gate.** The bundler had
kept every JSDoc comment in what it emitted — the documentation of each exported function, which
the declarations already carry for an editor — and it was about a third of every figure above.
Every package built with tsdown now drops it, keeping legal comments and pure annotations, and
`bundles.test.ts` fails when core measures more than its Limit in this table; React's is excused,
by name, for the reason §11.2 gives ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)). The figures dated before
then include the comments.

**There is no bundle gate, and this column said "gate configured".** Nothing in the
repository runs `size-limit` — [0038](../decisions/0038-esm-only.md) says so plainly in
its *Verified by* line, and three other documents said the opposite, including the
regulatory evidence table. The figures above are `brotliCompressSync` over each built
`dist/index.mjs` and every chunk it imports, each compressed on its own as it is served,
dated because they are re-measured rather than incremented.

**The spec row was 5.2 kB short, for the reason the next paragraph warns about.**
`@formancy/spec` has two entries, the barrel and `/validate`, and `tsdown` puts what both
import in a shared chunk. The guard measured `index.mjs` alone and so did the figure: 14.0 kB
"for the whole barrel" when the barrel loaded 19.3. Found 2026-10-09, when the validator's
English sentences moved into that chunk
([0122](../decisions/0122-a-validator-error-has-a-code.md)) and the figure did not move. The
guard now follows the barrel's imports, so a build that changes shape cannot shrink a row.

**The core bundle is over its budget, and that is the honest word for it.** 17.8 kB
became 18.7 against a stated 18 when `runScenarios` landed in it — the runner that
checks a form against written-down examples
([0110](../decisions/0110-a-form-is-checked-against-examples.md)). A browser rendering
a form never runs a scenario, so the obvious answer was a second entry point. It was
tried and reverted: `tsdown` code-splits a two-entry build, after which
`dist/index.mjs` is a file of re-exports measuring 2.8 kB and this row would have
reported a 15 kB improvement that is pure accounting. **A measurement that improves
because the build changed shape is worse than a number over budget.**

That was before the guard measured a barrel's whole import closure. Since it does, a split moves
nothing it does not take out, and on 2026-10-29 `runScenarios`, `expressionProblems` and
`unknownReferences` left for `@formancy/core/authoring`
([0217](../decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)): the barrel, the engine
now a chunk the new entry shares, measures 16.06 kB where it measured 17.97.

So the figure was the truth and the budget was breached. What makes it tolerable rather
than urgent is that the package declares `sideEffects: false`, so a consumer that never
imports `runScenarios` does not ship it — this row is the package, not what a renderer
pulls. What would actually fix it is measuring an entry point's dependency closure
rather than one file, which is a change to the guard rather than to the code, and is
not being made in the same change that broke the number.

**It went further over with the upload queue, and this time a renderer pays it.** 18.7 became
20.1 when each file became its own upload, decided in the core so both renderers read one
queue rather than keeping two ([0130](../decisions/0130-each-file-is-its-own-upload.md)), and
the React barrel went from 21.6 to 22.8 with the control that draws it. Unlike `runScenarios`,
the file field is in each renderer's default controls, so a form with no file field ships the
queue too. That is the cost of the decision living in one place; the alternative was the
measured row defect, made identically in both renderers.

**The engine's error codes arrived as a type, and cost it nothing.** `BuiltInErrorCode`, the
vocabulary a model drafting examples is told, is a union the validators are typed against
and nothing more ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).
Re-measured on 2026-10-10 the figure did not move, and the built `dist/index.mjs` was
byte-identical to the one before the change. The fix that followed in the same change does
reach the bundle — `runScenarios` reads an `absent` path through the path rather than as a
top-level key, a few lines and an import — and re-measured after it, also on 2026-10-10, the
figure still rounds to 20.8 kB.

**Every answer's shape, checked, cost 1.2 kB, and most of it is prose.** 22.7 became 23.9
kB when the engine began checking each answer, each group and each answer a rule hid but kept
against the format's own table, and storing a computed result only in its field's shape
([0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)). Measured on
2026-10-26 with the doc comments stripped from `dist/index.mjs`, the same build went from
15.7 to 16.1 kB: the code is 0.4 kB, and the rest is the comments the build keeps. The row
counts them because a consumer's bundler receives them, and stripping them only for the
figure would be the accounting this section refuses.

**Every error said cost the words entry 3.3 kB, and every renderer pays it.** 6.5 became 9.8
kB when each of the engine's codes got a sentence in English, German and French and the
function that fills one from the field
([0191](../decisions/0191-an-error-is-said-not-coded.md)). All three languages ship with every
renderer for the reason the entry already gave: which one a form is read in is known only when
it is. The React barrel moved 0.2 kB, for one `ErrorText` where six copies of the error markup
were.

**A submission read back is in the words entry, and a renderer does not ship it.** 9.8 became
11.3 kB with `answersInWords` and its four words
([0193](../decisions/0193-a-submission-is-read-back-in-words.md)). It lives beside the words it
says its answers with, and no renderer calls it: the package declares `sideEffects: false`, so a
renderer's bundler leaves it out, and the row is the entry, not what a form pulls.

**The type printer is in the spec's barrel, and a renderer does not ship it.** 28.0 became
29.7 kB with `answersTypeScript` ([0190](../decisions/0190-a-form-has-a-type.md)): measured
on 2026-10-26 without the doc comments, 14.6 became 15.7, so 1.1 kB is code. It sits in the
barrel rather than behind an entry of its own because the package declares `sideEffects:
false`, so a renderer that never imports it does not carry it — the row is the package, not
what a form pulls — and a third entry is the build-shape change this section once watched
report an improvement that was only accounting.

**The renderers' words arrived as a second entry, and cost the engine's figure nothing.**
Next, Back, Submit, a row's buttons and every live region's sentences, in three languages,
moved out of the two bindings into `@formancy/core/words`
([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)). It imports nothing
from the engine, so `dist/index.mjs` was byte-identical after the second entry was added —
checked, because a two-entry build is how this row once nearly reported an improvement that
was accounting — and the core row did not move. The 5.1 kB is a row of its own because a
renderer loads it and neither the core row nor the React row would see it: the React barrel
imports it from another package. That row went from 24.6 to 24.7 kB, the binding's half — a
provider, a hook and a function call where each literal was. Every renderer carries all three
languages, because which one a form is read in is known only when it is: the price of the
reader's language never depending on the host remembering to import it. Choosing that language
by the catalogue the document is read in rather than by the engine's locale as asked put
`resolvedLocale` into the spec barrel, which moved from 25.5 to 25.8 kB; the React row did not
move.

**What a source may answer, and what a sourced control says, moved three rows and not the
engine's.** A source may answer one page that says its list goes on, and what a control says
about it is decided once for both renderers
([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). Measured on 2026-10-16 on the
code before and after the change, each built the same way: the spec barrel went from 25.8 to
26.8 kB with `acceptRemoteAnswer` and `capRemoteAnswer`; `@formancy/core/words` from 5.1 to
6.5 kB with six sentences in three languages and `optionsStatus`; the React barrel from 24.7 to
24.9 kB, a hook that hands the decision over and two controls that call it. Most of the first
is comment: with every comment taken out of both builds by esbuild, the spec barrel grew 0.3 kB
and the words entry 0.9 kB. The engine's `dist/index.mjs` was byte-identical, and its row did not
move.

**A computed value became the engine's, and the engine paid for it.** The fields a `computed` rule
writes are collected once; `setValue` refuses them, the initial value loses them, and the snapshot
says `readOnly` ([0181](../decisions/0181-a-computed-value-is-the-engines.md)). Measured on
2026-10-18 on the code before and after the change, each built the same way: 20.8 to 21.2 kB.
Most of that is comment. With every comment taken out of both builds by esbuild the barrel went
from 14.0 to 14.2 kB. The React barrel did not move, since the change there is one attribute on
six controls.

**Saying what a path names cost 0.9 kB.** 21.2 became 22.1, re-measured on 2026-10-18, when
`runScenarios` stopped telling an example that names a list, a group, a row or a page that the
form has no such field, and said what it names instead
([0182](../decisions/0182-a-list-is-filled-row-by-row.md)). It is a walk over the document and
a sentence per finding, in a module nothing outside the package calls, so its comments are
block comments, which the bundler drops, rather than JSDoc, which it keeps: written as JSDoc
first, the figure was 22.0. As with the runner itself, a consumer that never imports
`runScenarios` does not ship it.

**A repeater's bounds moved the engine's row 0.3 kB, and its code more than that.** A
repeater is validated as a field is — its `maxItems`, its `minItems`, `required` on it and the
rules aimed at it — and a row past either bound is refused, in the engine, where both renderers
and the server's replay read it; and the scenario runner lets an example expect what the engine
says at a list itself ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)).
Measured on 2026-10-18 on the code before and after the change, each built the same way: 22.1
to 22.4 kB. With comments and whitespace taken out of both builds by esbuild the code went from
13.8 to 14.3 kB; the difference is that the row machinery left `engine.ts` for a module of the
package's own, whose comments are block comments the bundler drops, as 0182's are, where in the
engine they were JSDoc it keeps. Written as JSDoc, that module put 0.7 kB more into the figure. The React barrel went from 24.9 to 25.0 kB,
24.89 to 24.98 — a hook asking two questions and a section drawing one error.

**Reading an answer as the value's own moved the engine's row 0.3 kB, and the spec's 0.3.** A
path is walked through what a value holds as its own, the deployment's checks and lists and a
catalogue's messages are looked up the same way, and `__proto__` is refused as a key, by the
validator and by the path model ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). Measured on
2026-10-19 on the code before and after the change, each built the same way, with Node 24 on
one Windows machine: the engine 22.43 to 22.69 kB and the spec barrel 26.81 to 27.07. With
comments and whitespace taken out of each file by esbuild, the engine's code went from 14.33 to
14.46 kB and the spec's from 13.29 to 13.42; the rest is the JSDoc the bundler keeps on what
each package exports. The helpers nothing outside their package calls carry block comments,
which it drops: written as JSDoc first, the engine's figure was 0.08 kB higher.

**And it made a keystroke slower, inside its budget.** The store asks every subscribed field
whether its value changed by reading it through the path, so a keystroke on a large form is
thousands of reads, and each now asks `Object.hasOwn` and `Array.isArray` at every segment.
`packages/core/bench/perf.mjs`, run on 2026-10-19 seven times each way, alternately, against the
engine built before and after the change on one Windows machine with Node 24 and other sessions
running: a keystroke over 5,000 subscribed fields went from 0.32–0.38 ms to 0.49–0.60 ms, and to
0.91 ms in one run of the seven after. In four of those rounds a build asking `Object.hasOwn`
alone measured 0.51–0.56 ms, so the list rule costs nothing this bench can tell apart.
`Object.hasOwn` was the cheapest of the own-property tests tried; reading first and asking the
prototype only when it answered was slower. The figure in the keystroke row above was 0.38 ms
from 2026-09-20 and was not dated.

**The spec figure moved 4.3 kB in one change, and the reason is worth the line.**
`diffSchemas` stopped comparing only a field's identity, its type and its `required`
flag: it now also reports options, constraints, rules, catalogues, layouts and anything
it has no comparator for
([0108](../decisions/0108-the-diff-reports-everything-that-changed.md)). That is the
function four readers trust to say what changed between two published versions, and it
used to answer `[]` for two materially different documents.

This row is the **barrel**, which is the honest number to quote and not the one a
renderer ships: the package declares `sideEffects: false`, so a bundler drops the diff
from a consumer that never imports it. Note what that sentence does not say — there is
no `./diff` entry point. `exports` has `.` and `./validate`, so a consumer wanting only
the diff takes the barrel and relies on tree-shaking rather than on an entry, which is
weaker than the per-entry design [0038](../decisions/0038-esm-only.md) describes. Worth
a second entry if anybody measures it mattering; written down here rather than assumed
either way.

**The React figure needs reading carefully rather than reporting as a breach.** 4 kB was
written for a tree-shaken entry — the design is per-entry `exports` so that
`@formancy/react/fields/date` pulls only what it needs — and the figure in the table is the
*whole barrel*, every field type, the error summary, the resume notice and the wizard
included. Those are not the same number, and which one the budget meant cannot be settled without running a
bundler over a realistic import, which nothing here does.

**The React figure moves when a control is added, and it has three times in a day.**
13.2 kB before `widget: "typeahead"`, 14.8 kB after it, 16.2 kB after
`widget: "datagrid"`, and 17.6 kB after `optionsSource` — which is not a control at all
but the async lifecycle behind two of them: debouncing, superseding by abort, naming a
stored answer, and one status region. Each is in the barrel because each is the control
for a type somebody already uses.

It also moves when the SOURCE does. Stripping the decision essays out of the comments took
it from 17.7 to 17.5 kB, which is the guard catching a change nobody thought was a change
to the bundle.

**And again with spec 4: 20.0 kB to 21.1 kB** for the `rating` and `slider` controls. 1.1 kB
for two controls is the ordinary price of this list growing, and worth recording because the
pattern is now five data points long: every control a type gains lands in the barrel, because
the barrel is what a consumer importing `@formancy/react` gets. The answer when this stops
being affordable is the per-entry split the 4 kB figure was written for — not a smaller
control.

**21.3 kB with the input mask**, measured 2026-10-09: 0.2 kB for the binding alone. Where a
typed character lands is `editMasked` in `@formancy/spec`, which this package imports
rather than bundles, so the arithmetic is counted in the spec row and not twice
([0125](../decisions/0125-a-mask-stores-what-was-typed.md)).

**21.6 kB with pictures on options**, measured the same day: 0.3 kB for drawing a picture in
two controls and asking the format's rule before loading it
([0126](../decisions/0126-an-option-may-carry-a-picture.md)).

**22.8 kB with each file its own upload**, measured the same day: 1.2 kB for drawing the
queue — a row per file with its bar, cancel, retry and order, and a thumbnail decoded onto a
canvas. The queue's decisions are `@formancy/core`'s and counted in that row
([0130](../decisions/0130-each-file-is-its-own-upload.md)).

**`@formancy/core` was once 17.8 kB against an 18 kB budget, and that was tight enough to
say out loud.** The last 0.5 kB was `unknown-paths.ts`, a publish-time check that reports a
rule reading a path the model does not define
([0097](../decisions/0097-a-publish-may-warn.md)). No browser runs it. It is in `core` because
`core` is the lowest layer that can see both the spec's model and the expression walker, and
because the server and the builder's authoring check both want it — but it is measured here,
in the browser engine's figure, which is the honest place for a cost a renderer pays for
something it does not use. The per-entry `exports` map means a consumer importing
`@formancy/core` for the engine alone does not ship it; the figure in the table is the whole
barrel, as the React note above explains. This note then asked that the next thing added to
the package be smaller than 0.2 kB or arrive with a decision about splitting the barrel.
`runScenarios` arrived without one and took the package over its budget, where the table and
the notes above it still have it.

The figure is re-measured rather than incremented, which is what `apps/docs/src/bundles.test.ts`
is for. It has now failed on two consecutive changes before the number was updated — and the
second time it failed **in CI rather than locally**, because it measures the built output and
CI builds before it tests. Run `pnpm build` before `pnpm test:coverage` or the figure you
check is the one from last time.

**`@formancy/spec` is listed because it nearly doubled without anybody noticing.** One
module imported `formancy.schema.json` to read a single integer — the longest value an
option may carry — and the bundler inlined all 40.6 kB of it: the package went from 8.7 kB
brotli to **16.4**, then back to 9.6 once the constant was written down and the derivation
moved into a test, where reading the schema costs nothing. Found by review rather than by a
gate, which is why the figure is now tracked here with the others.

**The barrel grew 0.5 kB when the controls became separate files**, and that is the cost
of splitting `form.tsx` — 2,154 lines holding every control — into one file per control.
Measured both ways: dropping the re-export hop from `form.tsx` changed nothing, so the half
kilobyte is module boundaries rather than indirection this could remove. It was found by
`apps/docs/src/bundles.test.ts` on the same commit that made it, which is the guard doing
exactly what it is for: a refactor that improves how the code reads is still allowed to cost
something, and the number says how much rather than the change being waved through.

**The QR encoder is listed separately because it is not in the bundle.** Drawing a code
needs `uqr`, and the build leaves it external — so a consumer with no `qrcode` node pays
for it in install size and not in their application bundle, and one who has a code node
pays 6.6 kB brotli for a dependency with none of its own. The 0.4 kB the barrel grew is
the drawing component, not the encoder.

So the honest position is: **the budgets are measured, and none is enforced.** The core
figure is over its budget, the React figure cannot be read against its own until somebody
settles which number 4 kB meant, and nothing fails when either grows. Writing a
`size-limit` threshold now would mean choosing a number that passes, which is a guard
written green — the one shape this repository refuses. It is listed as debt in
[§11](11-risks-and-debt.md) instead.

## 9.4 Quality attributes deliberately not pursued in v0.1

Stated because an unstated non-goal reads as an oversight:

- **Horizontal scalability.** The rate limits are no longer what stops it: every
  limit counts in the database the replicas share
  ([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
  The outbox worker still is — it takes no row lock, so more than one replica
  delivers a webhook once per replica ([0049](../decisions/0049-one-polling-worker.md)).
- **Multi-tenancy.** Absent entirely; it is on the commercial side of the open-core
  line ([0003](../decisions/0003-open-core-line.md)).
- **Localised validation messages.** The engine emits error *codes*; turning a
  code into a sentence is the application's job. The `i18n` section covers the
  form's own words, not the engine's.
- **Offline submission.** Drafts exist; a disconnected client does not.
- **Manual accessibility audit and a published VPAT.** Automated checking is a
  floor, and the documentation says so rather than rounding it up to a claim.
