# 5. Building blocks

## Level 1 — the layer cake

Dependencies point downward only. The boundary between L2 and L3 is where
platform dependencies become permissible.

```
L5  themes                       CSS only. Nothing depends on these.
    ├─ blueprint.css             light, technical, invalid = leading bar
    ├─ dusk.css                  dark, rounded, invalid = ring
    ├─ pop.css                   loud, outlined, hard shadow, invalid = sticker
    ├─ paper.css                 editorial, a line to write on, invalid = italic note
    ├─ workbench.css             the two builders, through --wb-*; not a form theme (0143)
    └─ room.css                  the admin's palette: custom properties on :root, no rule (0178)
─────────────────────────────────────────────────────────────────────
L4  unstyled component kits      semantic HTML, zero CSS, a11y-correct
    builder-react                the builder's own UI, on react
    tiptap                       optional editing surface, on spec only
─────────────────────────────────────────────────────────────────────
L3  react   angular   vue        reactivity adapter · registry · focus
─────────────────────────────────────────────────────────────────────
L2  core                         the engine — no framework, no DOM, no Node
─────────────────────────────────────────────────────────────────────
L1  expressions                  CEL parse · check · compile · evaluate · policy
─────────────────────────────────────────────────────────────────────
L0  spec                         types · JSON Schema · diff · canonical hash

    builder-core                 sits beside L2: spec, and expressions for the
                                 one thing a document engine cannot do by hand
    conformance                  sits beside L2: depends on spec only
    challenge                    sits beside L0: isomorphic, mint/solve/verify
    server-core                  depends on core, spec, and builder-core for the
                                 model's briefings (0165); no HTTP types
    server                       Fastify routes, PostgreSQL, auth runtime
    mcp                          an agent's view of a running server
    cli                          `formancy types`: depends on spec only

    code-style                   outside the cake: the lint rules and the format,
                                 which no package imports; a repository's
                                 ESLint and Prettier configuration does
```

**`tiptap` is at L4 and nothing depends on it.** It is the only package a
renderer uses without importing: the renderers declare an interface and the HOST
passes an implementation in, the same arrangement the `file` field uses for its
uploader and the `scanner` widget for its camera
([0071](../decisions/0071-a-scanner-is-supplied-not-built.md)). What changes about
the field afterwards, a renderer tells it through that interface too
([0304](../decisions/0304-a-hosts-editor-is-told-what-changes-by-one-call-it-may-leave-out.md)). That inversion
is what keeps ProseMirror — larger than the renderer that would have held it —
out of the default path for the forms that have no rich-text field, which is
most of them
([0061](../decisions/0061-tiptap-over-the-closed-grammar.md)). It depends on
`spec` and not on `core`, because converting between the stored grammar and an
editor document is a function of the format, not of a running form.

The rule that everything below L3 has no platform dependency is enforced by the
type system rather than by a lint rule: those packages have no `@types/node`,
so a Node import is a compile error ([0008](../decisions/0008-layered-packages.md)).

## Level 2 — inside each package

### `@formancy/spec` (L0)

The data contract, and nothing that evaluates it.

| Module | Responsibility |
|---|---|
| `types.ts` | The document's TypeScript shape |
| `formancy.schema.json` | JSON Schema 2020-12. Every property carries a title and description, enforced by a test |
| `validate.ts` | Structural validation via a precompiled ajv validator, then semantic rules ajv cannot express: duplicate keys, rename legality, nested repeaters, pages below top level, uncompilable patterns, a mask with nowhere to type, logic targets, unresolvable message references |
| `structural-errors.ts` | ajv's reports turned into one error per thing to fix, pointed at the property to edit. Left `validate.ts` when that file reached its size ceiling with a rule still to add: it changes when ajv or the schema's shape does, not when a rule about how fields relate does ([0125](../decisions/0125-a-mask-stores-what-was-typed.md)) |
| `rules.ts` | How a form behaves: the rule kinds and what a rule says. Left `types.ts` the way the layout vocabulary did, when an option's picture would not fit under that file's ceiling ([0126](../decisions/0126-an-option-may-carry-a-picture.md)) |
| `version-ledger.ts` | The spec version every construct arrived in — a document's keys, a field's, an option's, a rule's and a layout node's, every rule kind and layout kind — one table each, keyed by the TypeScript type that lists them, so a construct added without a version is a compile error ([0145](../decisions/0145-a-version-for-everything-a-document-can-say.md)) |
| `version-errors.ts` | What a document uses that the version it declares does not define, read from the ledger and named in the error. Left `validate.ts` at its size ceiling when spec 4 added fourteen constructs |
| `option-image.ts` | An option's picture: where it may come from (`isImageSource`, the schema's own pattern, held to it by a test) and where it can be shown (`optionImageRefusal`) — asked by the validator, the renderers and the builder ([0126](../decisions/0126-an-option-may-carry-a-picture.md)) |
| `options-source.ts` | What a deployment's own source may hand a control, checked once for the renderers. `acceptRemoteOptions` refuses a list whole for one bad row ([0077](../decisions/0077-options-may-come-from-a-named-source.md)); `acceptRemoteAnswer` reads every row or one page that says its list goes on and counts what it withholds, refusing a page whole for anything ambiguous, and `capRemoteAnswer` decides what a control can truthfully say about the rows it does not show ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). The flow they sit in, from the browser's search to the server's membership check, is [§6.16](06-runtime-view.md) |
| `options-reads.ts` | Which other answers a sourced field's source is told ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). `optionsReadPath` resolves an `optionsReads` entry for a reader, the nth `[]` taking the nth row index of the reader's path; `optionsAnswers` works the answers out from a reading function, keyed as written, leaving out a field nobody answered, each value a frozen copy so no source can write into the form's answers through it; `sameOptionsAnswers` says when two hold the same. The renderers and the server's membership check call these, so the browser's search and the server's check are told one thing. Here rather than in `@formancy/core`, which the renderers read too, because core's budget had 0.31 kB left |
| `options-reads-errors.ts` | What `validate.ts` asks of an `optionsReads` entry that the schema cannot: a field the form has, with an answer of its own, not the reader, in no repeater's rows the reader is not in, and not a list that reads the reader back, directly or through other lists, since lists in a loop clear one another ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)) — each refusal under a code of its own, a loop's with the loop named. Its own module because `validate.ts` was near its ceiling |
| `offered-errors.ts` | What `validate.ts` asks of an `offered` rule that the schema cannot: an `option` its field lists itself, on a dropdown, a radio group or a list of ticks with no source, and a target outside a repeater's rows; and `offerableOptions`, the options such a rule may name, which the builders' pickers read too, so neither offers what the other refuses ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)) |
| `mask.ts` | An input mask: whether an answer fills it, how the control shows it, and `editMasked` — where a typed, deleted or pasted character lands. Here because the engine and the renderers act on a mask and must agree ([0125](../decisions/0125-a-mask-stores-what-was-typed.md)) |
| `temporal.ts` | A temporal answer's shape for a type and a `precision`, an answer in it for sentences, and whether a day exists: the one function the schema's patterns, the validator, the engine and the publish check are held to ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) |
| `temporal-entry.ts` | Typing a time or an instant with a precision, on the mask core, drawn by `TypedTemporalInput` in `@formancy/react` and `FormancyTypedTemporalInput` in `@formancy/angular`, which the renderers' field and the builders' editors share: the mask, the conversion between a person's wall clock and the stored instant with its fraction copied digit for digit, and `pasteOutcome`, the one decision every control makes about a paste or a drop — an answer, typing, or nothing. Here because React's control and Angular's, which a Material form draws too, and both builders' condition editors, which use those controls, type into it and must agree ([0091](../decisions/0091-a-second-builder-is-a-binding.md)) |
| `temporal-bounds.ts` | What `validate.ts` asks of a temporal field's bounds: written at the field's width, and on a field with a precision, on a day that exists |
| `number-display.ts` | How a number is shown and typed, never how it is stored: `formatNumberForDisplay`, the one function the renderers' boxes and every sentence that says a number call, rounding on the double's shortest text and only a computed value; `numberDisplayInWords`, how a sentence and the admin's summary show one; `parseNumberEntry`, the reading of an entry that every box shares, strict where the field says how it is shown, and taking a point or a comma where it does not and only one number can be meant (0325); `plainSelection`, where a selection in the text shown falls once focus rewrites it, and `decimalKeypad`, whether a box asks for that keypad; `numberSeparators`, a locale's, and `checkNumberSeparators`, a host's checked; and the refusal of either property beside a widget. Here because two renderers and the words must agree, and `@formancy/core` had no room ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)) |
| `pattern.ts` | How a field's `pattern` runs: anchored to the whole answer, with the `u` flag. Here because the validator, the engine and the server's backtracking analysis must read one expression; the analysis read another until [0226](../decisions/0226-a-pattern-is-analysed-as-it-runs.md) |
| `depth.ts` | How deep a document may be nested, and whether one is deeper, counted without following it by calls ([0311](../decisions/0311-a-document-is-nested-a-hundred-levels-at-most.md)) |
| `schema-errors.ts` | Every reason a document is refused, by code, in English. An error carries its code and the values its sentence names beside the English, so a builder can say it in another language; `schemaError` takes exactly the values a code's sentence names, checked by the compiler ([0122](../decisions/0122-a-validator-error-has-a-code.md)) |
| `canonical.ts` | Deterministic serialisation. **Throws** rather than dropping undefined, NaN or Infinity ([0010](../decisions/0010-canonical-hash.md)) |
| `hash.ts` | sha256 over the canonical form, via `@noble/hashes` because the builder hashes in a browser |
| `diff.ts` | `diffSchemas` over **data paths**, classifying compatible / lossy / breaking ([0015](../decisions/0015-diff-before-server.md)) |
| `match-fields.ts` | `matchFields`, which field of one version is which of another, for the diff and for a draft's answers alike ([0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)) |
| `paths.ts` | The single walk of the model that everything else agrees with |
| `presentation.ts` | Message-reference resolution and layout path checks ([0014](../decisions/0014-presentation-sections.md)); `resolvedLocale`, the catalogue a document is read in, which `resolveText` reads through and the renderers' own words are made in ([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)) |
| `generated/document-validator.js` | The ahead-of-time ajv artefact, stamped with the schema hash so staleness is detectable ([0040](../decisions/0040-no-eval.md)), compiled from a copy of the schema that says the same and is checked in one pass ([0290](../decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md)) |

### `@formancy/expressions` (L1)

formancy's own facade over CEL. Nothing above this layer imports the CEL
library ([0017](../decisions/0017-expression-facade.md)).

`parse` · `check` · `compile` · `evaluate` are the surface. Around them sit the
things a thin pass-through would have nowhere to put: `limits.ts` (AST size and
depth), `metering.ts` (what an evaluation is charged beside its reads, and how the charging gets into an expression), `budget.ts` (the steps one evaluation, and all of a pass, may take, counted rather than timed, with a
wall-clock ceiling only for a caller that hands it a clock, which none here does, and the
metered view of the values an expression reads, which hands the library an
object holding its own `constructor` as a `Map`, since the library tells a map
by that member — [0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)), `kinds.ts`
(the function allow-list per expression slot, so a `visible` expression cannot
perform a lookup, and the clock, chance and viewer's roles a caller asking for a reproducible
expression goes without, [0228](../decisions/0228-an-expression-can-be-asked-to-be-reproducible.md)), `capabilities.ts` (the injected clock and randomness, and the viewer's roles, [0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)),
`references.ts` (the static variable extraction the dependency graph needs), `program-facts.ts`
(the functions a checked program calls, with the type of each argument, and where it computes
through a double or divides integers, which a caller that must refuse either reads instead of
probing the source,
[0229](../decisions/0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md)),
`rewrite.ts` (replacing one data path with another in a condition) and
`decimal.ts` (scaled-integer money, so `price * 0.19` is a type error and
`price * dec("0.19")` is required; a double read as the decimal it prints as or to its first
significant digits, rounding by a mode or to significant digits, and every count a call is handed
checked before any work, since the step budget charges each of these functions one step whatever
it is handed,
[0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).

A variable may be declared by member, each member with its own type
([0231](../decisions/0231-a-variable-may-be-declared-by-member.md)): `cel.ts` registers it as the
library's `schema` and knows the name of the type the library makes for it, `check.ts` refuses it
read whole, and `values.ts` binds each member as its declaration says.

`references.ts` and `rewrite.ts` share one walk, in `chains.ts`, and that is the
point of having them here rather than in the builder: what counts as a field and
what is a local bound by a comprehension has to be **one** answer, because those
two answers are the dependency graph and the text of a rule
([0093](../decisions/0093-a-rule-follows-the-path-it-reads.md)). The rewrite
splices the source spans the parser reports rather than reprinting the AST, so an
author's spacing and notation survive a rename, and it verifies itself by asking
the result what it reads — which is what catches a replacement name that a
comprehension would capture.

`reads-through.ts` is another walk, for another question: where in the model a value comes from, a row or an answer in one, whatever name the rule gave it. Whoever
changes the model asks it, a builder that renames a column and a publish that looks for a column there is not. The engine's order does not: a rule that goes through a list waits
for all of it ([0322](../decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)).

### `@formancy/core` (L2)

| Module | Responsibility |
|---|---|
| `engine.ts` | `createFormEngine`. The rule passes over the answers, snapshot construction and caching, validation, submit; the document's walk and its rules compiled are the prepared form's |
| `prepared-form.ts` | `prepareForm`: a document compiled once for any number of engines — the schema walk, and the same walk of a repeater's template for one row, which the engine calls as rows come and go (0262), the top-level fields declared to the expressions, the row variables they reserve, every expression rule and `skip` compiled for the version the document declares, and the order of the computed and suggest rules with their pairs, from `computed-order.ts` — refusing what an engine refuses, in its words. An engine handed no `prepared` calls it, so there is one path. A `PreparedForm` shows only its `schema` and is frozen; what an engine reads is kept beside it in a module-private `WeakMap`, so a lookalike carries none, every list and entry in it frozen. `preparationFor` hands an engine that, refusing a prepared form not made by `prepareForm` from the very `schema` object, compared by identity. Nothing of an engine's is in it — answers, capabilities, locale, side, read-only — so one serves the client and the server, a view and an editor ([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)). Apart from the engine because what is compiled is a question about the document alone |
| `capability-check.ts` | Whether this engine's host can answer what the document's rules ask: a capabilities source for any rule or skip, and `roles` for a document whose preparation found a call to `hasRole` ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)). A concern of its own, the meeting of the two: what the document asks is the preparation's, read once, and what the host can answer is this engine's options — neither the engine's passes nor the preparation, which serves hosts with different sources |
| `engine-contract.ts` | Types only: `FormEngineOptions` and `FormEngine`, what a host hands the engine and gets back. Apart from `engine.ts`, which assembles it, because the contract changes when a host's needs do and the assembly when the document's semantics do, the seam `snapshot.ts` set for the renderer's half |
| `suggestions.ts` | Which fields a `suggest` rule still writes: in a new form every suggested field outside a repeater's rows that holds an answer, in a value handed over none; any `setValue` on the field, a container around it or the root releases it for good, and a field shown again after its hiding cleared it is the rule's again, but not while a value handed over first settles. Nothing is suggested into a field a hiding has cleared until it is shown, though the pass that hides it writes and reads it first, as it does a default ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)). Of a pair at most one is the rule's: in a new form the later, and a write to one takes the other back unless it holds both ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). Apart from the engine because ownership changes for reasons of its own; suggest rules run in the computed order |
| `persons-write.ts` | What a person's write does that no other write does — `setValue`, once the engine has let it through: it releases the suggestions it reaches (0249), and clears an answer chosen from a list whose source is told something else after the write than before, by `optionsAnswers` and `sameOptionsAnswers` from `@formancy/spec`, unless the write holds that answer too, wherever the list is — on another page, hidden or disabled — then whatever was chosen from that in turn, round by round until a round clears nothing, all in one transaction ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)). A rule's write, a value handed over, the server's replay and a row command clear nothing, which keeps the replay judging what the browser sent. Apart from the engine because a person's write changes for reasons of its own, and because `engine.ts` could not grow by the lines it took |
| `graph.ts` | The dependency DAG, topologically sorted, cycle-checked |
| `computed-order.ts` | What a computed rule depends on, and so the order of the computed pass and its cycle gate: a rule's node is the field it writes, a read is the field it names with every index `[]`, and a rule runs after every computed field one of its reads names, contains or lies inside, and after any field computed whole that it writes inside. A row rule in a repeater inside a group reading a list inside a group, or a group, whole waits for no row rule of a list inside a group, and such a rule runs after every top-level field's rules, as every release had it ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md)). Two suggestions reading each other, alone in their loop in the whole graph, are a pair: the earlier field's edge to the later is dropped before the gate, and the pairs are returned with the order ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). Apart from the engine because that changes for reasons of its own |
| `skips.ts` | Which pages the answers walk past, given each `skip` compiled by `prepared-form.ts`, and what leaves the engine without them: each field, group and list on a skipped page is hidden, apart from what a `visible` rule hides, and left out of `submission()`, what a response stores, whole by its own `clearOnHide`, while `value()` keeps it for every rule and for the server's replay ([0087](../decisions/0087-a-page-can-be-walked-past.md), [0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). Apart from the engine because that changes for reasons of its own |
| `row-reads.ts` | Which model path a read names from inside a row rule or outside one — `item.qty` in a rule on `items[].total` is `items[].qty`, and `items[0].qty` is `items[].qty` too — the one answer the computed order, the check of an unknown path and the checks of a temporal comparison read. Out of `unknown-paths.ts`, where it was written, so that the engine importing it brings no authoring check into the barrel every form loads ([0217](../decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md), 0240) |
| `store.ts` | Path-addressed value storage with change tracking |
| `path.ts` / `value.ts` | Parsing, formatting and traversal of data paths, reading only what a value holds as its own — a key only out of an object, an index only out of a list — and refusing `__proto__` as a key ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)) |
| `related-wires.ts` | Which fields a write reaches: the path written, anything under it and anything above it, a separator after a shared start. The engine's alone, so kept out of `path.ts`, which every entry of the package loads in a chunk they share |
| `props.ts` | Every ARIA attribute, composed centrally ([0021](../decisions/0021-engine-owns-aria.md)) |
| `read-only-control.ts` | `hasReadOnlyControl`: whether a field's own control can show a computed value read-only, which each renderer asks where it picks the field's component, drawing the answer in words where it cannot ([0216](../decisions/0216-a-computed-answer-is-read-not-operated.md)); static text and a hidden field are drawn by their type, read-only or not, so neither becomes an answer box ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)) |
| `ids.ts` | Deterministic, SSR-stable element ids |
| `model-validators.ts` | min, max, lengths, anchored patterns, and formats as explicit regular expressions because `URL` is unavailable |
| `error-codes.ts` | Types only: `BuiltInErrorCode`, every code the engine reports of its own accord, which the validators and the engine are typed against, and `ValidationReport` beside it. Nothing in the bundle ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)) |
| `interaction.ts` | Touched state, which decides when a message is shown |
| `wizard.ts` | Page navigation and per-page validation semantics |
| `rule-runs.ts` | Where a rule runs, once for the form or once for each row, what it is handed there, and which rules had too much to look at ([0314](../decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)). The engine says when, and does with what comes of it what each kind asks for |
| `server-errors.ts` | What the server found wrong with the answers it was sent, and which of it an edit answers: what was said of the old value, and at the other fields of a group what a rule about the group said (0323) |
| `validate-rules.ts` | What the `validate` rules find wrong over one set of answers, and where it is said: at the question or the list a rule is about, and for a rule about a group at each question and list in it, though it is worked out once ([0323](../decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)) |
| `rows.ts` | A repeater's rows: their identity ([0041](../decisions/0041-repeater-row-identity.md)), the seeding to `minItems`, each new row with its fields' defaults (0197), `addRow`, `removeRow` and `moveRow` refused past the bounds with `canAdd` and `canRemove` saying so first — and doing nothing to a computed list (0218) or to any list of a form opened read-only ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)), whose rows are held as given — `repeaterViolations`, what is wrong with the rows as a whole ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)), and `pruneStale`, which drops a row rule's hidden, required or disabled state for a row that no longer exists |
| `strip.ts` | `clearOnHide` pruning, applied identically on client and server |
| `summary.ts` | `summariseAnswers`, **a third entry, `@formancy/core/summary`**, which no renderer imports: a set of submissions read together against one version's document — how many answered each question, how many chose each option, a number's range and mean — which the admin draws under "Together", beside its responses one by one ([0206](../decisions/0206-a-forms-responses-are-summarised-by-question.md)) |
| `review.ts` | `answersToReview`, in the words entry: every question the form now asks, said by the walk `answersInWords` takes — an answer in words, or *Not answered* — with its page and control, the one list the renderers draw before sending ([0204](../decisions/0204-answers-can-be-checked-before-they-are-sent.md), [0214](../decisions/0214-the-review-names-a-question-left-unanswered.md)) |
| `counted.ts`, `count-words.ts` | Whether a field shows a character count — a text or a long text with a `maxLength` — asked by the engine for `aria-describedby` and by `countSentence`, in the words entry, which says the limit, what is left or how many too many, counting as the `maxLength` check counts ([0203](../decisions/0203-a-limit-is-counted-while-typing.md)) |
| `option-order.ts` | The order a shuffled field's options are shown in, chosen once from the injected `random()` with the anchored options in place, and `inOptionOrder`, which each renderer applies where it reads options ([0200](../decisions/0200-options-can-be-shown-in-a-shuffled-order.md)) |
| `offered-options.ts` | Which of a field's own options an `offered` rule withdraws now, worked out each pass after the rules that write and decide visibility, against the same values: a rule that errors withdraws nothing, and a field's list, one frozen empty one when nothing is withdrawn, is replaced only when it says something else, so its snapshot keeps its identity. And `withoutWithdrawn`, which every choice control in the renderers and Material draws by, keeping a withdrawn option the field holds ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)) |
| `ticked.ts` | What a list of ticks holds after one tick, in the options' order, with an exclusive option chosen alone — the one function every list and tag picker in the renderers and Material calls ([0199](../decisions/0199-an-option-can-be-chosen-only-on-its-own.md)) |
| `check-runs.ts` | The deployment's checks, asked about each answer that has changed or was handed over, once the rules are through, a row's by its rule's column and a group as a whole, and what they found wrong, which the engine reads wherever it asks whether an answer is right; the protocol is `checks.ts` ([0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md)) |
| `snapshot.ts` | Types only: `FieldSnapshot`, what a renderer is handed about one field — apart from the engine because it changes for the renderers' reasons ([0198](../decisions/0198-a-rule-says-its-own-message.md)) |
| `rule-messages.ts` | What each field's `validate` rules say for their codes, resolved once in the form's language and keyed by the rules' own target, with those of the groups a field is in, onto the snapshot as `messages`; `errorSentence` says them first ([0198](../decisions/0198-a-rule-says-its-own-message.md)) |
| `defaults.ts` | A field's `default`: the answers a new form, a new row and a field shown again after its hiding cleared it start with — never anything handed in — with `withDefaults` for a host's prefill, and the refusal of a document whose default its field would refuse, by `modelViolations` ([0197](../decisions/0197-a-default-is-where-something-fresh-starts.md)) |
| `computed-targets.ts` | The fields `computed` rules write, which nothing else may: refused by `setValue`, taken out of the initial value before the first pass — a resumed draft, a prefill, on the server the request body — and said as `computed` and `readOnly` on the snapshot, which the renderers draw ([0181](../decisions/0181-a-computed-value-is-the-engines.md); `computed` apart since a form opened read-only made every field `readOnly`, [0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)); and `instancePaths`, where a field written in a rule's form, `items[].total`, is in a value, which taking them out and clearing a choice in every row both read |
| `top-level-fields.ts` | The data fields at the top of the value, pages being transparent: the variables both the engine and `expressionProblems` declare, walked once |
| `words.ts` | **A second entry, `@formancy/core/words`**, which the engine never imports: the renderers' own words in English, German and French, and `createFormText`, which reads them in the locale the document is read in (`resolvedLocale`, from `@formancy/spec`) a message at a time over a host's ([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)), with the separators the form writes every number with, the host's or the locale's, which a field's box and every sentence read ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)); and, from `options-status.ts`, `optionsStatus`, the one sentence a sourced control says, decided once for the renderers ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)) |
| `uploads.ts` | A file field's uploads: one at a time, each waiting, sending with its progress, or refused; cancel and retry; kept with the form by the row's identity, so a row that moves keeps them; the thumbnail size the renderers draw at ([0130](../decisions/0130-each-file-is-its-own-upload.md)) |

### `@formancy/react`, `@formancy/angular` and `@formancy/vue` (L3)

Deliberately small, and structurally parallel. What the first two draw a control with:

| Concern | React | Angular |
|---|---|---|
| Reactivity | `useSyncExternalStore` over the engine's snapshots | signals, zoneless, `OnPush` |
| Field binding | `use-field.ts` | `field.ts` |
| Repeater | `use-repeater.ts` | `repeater.ts` |
| Wizard | `use-wizard.ts` | `wizard.ts` |
| Component resolution | `context.tsx` | `registry.ts`, `provide.ts` |
| Default controls | `fields.ts` | `fields.ts` |
| Error summary | `error-summary.tsx`, and `own-summary.ts`, by which a refused submit knows that its form has one in the page | `error-summary.ts`, and `own-summary.ts` as beside it |
| The form's own words | `useFormText()`, from `FormancyProvider` | `injectFormText()` and the `formancyText` pipe, from `provideFormancy`, which Material's groups use too |
| A design system's registry | — | `material/src/` — `@formancy/angular/material`, Angular Material for the types it has an equivalent for, the default control for the rest ([0132](../decisions/0132-material-draws-what-it-has-an-equivalent-for.md)) |
| File uploads, drawn | `fields/file-field.tsx` | `fields/file-field.ts`, `fields/file-thumbnail.ts` |
| Options from a source ([§6.16](06-runtime-view.md)) | `options-source.ts`, `use-sourced-options.ts`, and `use-options-answers.ts` for the answers it reads, a store `useSyncExternalStore` reads over exactly those fields ([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)) | `options-source.ts`, `sourced-options.ts`, and `options-answers.ts` for the answers it reads, a signal over exactly those fields |
| A time or an instant with a `precision`, typed ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | `fields/typed-temporal-field.tsx`, drawing the public `fields/typed-temporal-input.tsx` | `fields/typed-temporal-field.ts`, drawing the public `fields/typed-temporal-input.ts` directive, and drawn by Material too, as it draws a mask |
| The box of a number ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md), [0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)) | `fields/number-field.tsx`, a text box keeping the person's draft while focused, the selection put back in a layout effect, with the host's separators from `FormancyProvider`'s `numberSeparators` | `fields/number-entry.ts`, the same as a directive, which the default control and Material's put on their box, the selection put back after render, with the host's from `provideFormancyNumberSeparators` |
| The button that Enter presses ([0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)) | `enter-button.tsx`: it sends, goes on or opens the check, stops the browser's own sending, and counts a key held down once | `enter-button.ts`, a directive on those buttons |
| A host's content under a field [0233](../decisions/0233-a-host-may-add-content-under-a-field.md) | `field-addition.tsx`, by context from `FormancyForm` | `field-addition.ts`, by injection token from `formancy-form`, the template given the field's binding |
| A host's content beside a select's or a typeahead's box [0237](../decisions/0237-a-host-may-add-content-beside-a-fields-control.md) | `field-beside.tsx`, by context from `FormancyForm`, drawn by its `FieldControlRow` round the box | `field-beside.ts`, by injection token from `formancy-form`, read by the two controls' `beside`, which draw the box once as a template, alone or first in the row |
| How the suite's driver draws a form and waits for it | `conformance-driver.tsx` | `conformance-driver.ts` |

**`@formancy/vue`** is the third ([0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)),
with the same files under the same names where it has the same task, and there is no builder on it:

| Concern | Vue |
|---|---|
| Reactivity | `from-engine.ts`: a computed ref over the engine's snapshot. The engine's call only says that something is new, and what it is is asked where it is read |
| The engine's life | `formancy-provider.vue`: constant below it, and all inside drawn anew for another |
| What a host hands in | injection keys: `optionsSourcesKey` in `options-source.ts`, `uploaderKey` in `uploads.ts`, `scannerKey` in `scanning.ts`, `richTextEditorKey` in `rich-text-editor.ts` |
| A host's content under a field and beside its box | the slots `field-addition` and `field-beside` of `formancy-form.vue`, handed down by `host-content.ts` |
| Controls | one `.vue` file each in `fields/`, compiled before the package is published, so a page needs no compiler of Vue's |
| How the suite's driver draws a form and waits for it | `conformance-driver.ts` |

The driver itself is one for all of them, in `packages/renderer-suite`, which is not published: how a field is found by its
name, filled and read back is what the suite means by those words, and each renderer had a copy of it that came apart
([0300](../decisions/0300-the-renderers-are-driven-by-one-driver.md)). Beside it stand the cases for what a fixture has no words for — a
file on its way, a signature, the caret in formatted text, a list from a source, a key at a time in a number, where the focus goes —
which each renderer runs in its `behaviours.test.ts` ([0303](../decisions/0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md)).

None contains a CSS file. All resolve labels through the engine rather than
reading `def.label`, so they cannot disagree about what a field is called.

### `@formancy/builder-core`

`createBuilderSession` applies a command to a *copy* of the document, validates
the result, and commits only if it is legal. `validTargets` decides whether an
edit is permitted by **attempting it**, which is how the spec's missing
prohibition on nested pages was found. A rename declares `renamedFrom` against
the session baseline rather than the previous edit, so three renames in one
session produce one declaration rather than a chain
([0011](../decisions/0011-declared-renames.md)).

### `@formancy/conformance`

Published to npm so third-party renderers can self-certify
([0035](../decisions/0035-publish-the-suite.md)). `driver.ts` is the interface,
`runner.ts` executes a fixture against it, with what each step does and asserts in `steps.ts`
and answers compared by `compare.ts`'s equality, `validate.ts` refuses a fixture that
could not run honestly — including one whose field has no resolvable accessible
name, or that presses a control a form opened read-only does not draw or gives it an answer (0258) — with the
document's half of that in `validate-schema.ts`, and `builtin-fixtures.ts` is generated from `fixtures/*.json` with the
case list pinned in a test, so a case that silently stopped being embedded is
caught.

`core` also publishes `runScenarios`, from `@formancy/core/authoring` beside `expressionProblems`,
`unknownReferences`, `misshapenTemporalLiterals`, `requiredContainers` — `required` where it asks for nothing (0323) — and `crossWidthComparisons` — the rules a publish refuses for comparing a
time or an instant across widths ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) — and
`rulePatterns`, in `rule-patterns.ts`, the regular expressions its rules match with, which a publish analyses
([0312](../decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)),
`callVersionErrors`, in `call-versions.ts`, the validator's version errors for what a rule calls,
which `@formancy/spec` cannot read: a call that does not compile alone for the document's version,
handed the types the checker gave its arguments, as the engine compiles each rule for that version
without what `ADDED_CALLS` in `@formancy/expressions` says a later one added; run by the publish,
MCP's `validate_form` and a model's run
([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)): the entry an author's
tools import and no form loads ([0217](../decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)). It is the only answer this product has to a
condition that type-checks and is still the wrong business rule: an example with its
answer written down, run against the real engine in the mode asked for. It reports
rather than asserts, because the caller is sometimes a test and sometimes a panel. Every path
an example names is read through the path, `absent` included, so a field inside a group or a
repeater's row is checked where it is
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)). A path that is
not one answer — a list, a group, one row, a page — is a failure, and `scenario-paths.ts` says
what it names, walking the document as the engine scopes it, with a path the engine takes to
name instead; a list is filled one answer at a time, by the row's position
([0182](../decisions/0182-a-list-is-filled-row-by-row.md)). It
lives here rather than in a builder because a package is where the reason to change
lives — this changes when the engine's verdict surface changes, not when a palette does
— and the cost of that is in [§9.3](09-quality-requirements.md), where the bundle is
now over its budget
([0110](../decisions/0110-a-form-is-checked-against-examples.md)).

### `@formancy/mcp`

Nine tools and three prompts over the packages above, and a deliberately thin
wiring layer: every tool is a call into `tools.ts` and a conversion of the answer,
because a use-case reachable only through a transport is a use-case nobody tests
properly. Five of the tools need no server at all, which is what lets an agent write
a whole form and be told what is wrong with it before anything is deployed.

What the tools *say about themselves* is part of the product rather than metadata:
the annotations are the only thing a client has to decide whether a call needs a
person's agreement, the result envelope is one shape across all nine, and the prompts
carry the **order** of operations, which is most of what an agent gets wrong
([0112](../decisions/0112-the-mcp-server-says-what-its-tools-do.md)).

Its server tools are tested against the server they talk to, not only against stubs:
`real-server.test.ts` runs them through the protocol against `@formancy/server`'s
`createApp` on loopback, with a key the server minted. That makes the server and
server-core devDependencies of this package: an edge from a client to its server,
which no consumer installs. The stubs could only assert what MCP
believed, and for every release through 0.14.0 they asserted a bearer header the server
reads as a session token, never as a key
([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).
`publish_form` sends the hash an edit was based on as `x-formancy-schema-hash`, after holding
it to the shape of a schema hash, and lets the server refuse a publish that was overtaken
([0092](../decisions/0092-publishing-declares-what-it-opened.md)); it makes no comparison of
its own. The server's comparison is itself made before its write, so a publish landing while
the server works is not refused (§11). The devDependency stays a devDependency:
`apps/docs/src/shipped-imports.test.ts` fails when a file a package's build reaches imports a
package, formancy's own or a third party's, that the package does not depend on at runtime or take
as a peer, for every published package; and
MCP's `tsdown.config.ts` fails MCP's build when a package resolved from `node_modules` would be
bundled (`onlyBundle`) or when the output would import a package that is not a runtime
dependency (`neverBundle` of `@formancy/*` with `onlyImport`), which is the route a workspace
package, linked outside `node_modules`, takes.

### `@formancy/cli`

One command, `formancy types`, which prints the TypeScript type of what a form's
submissions hold. The type is `answersTypeScript` in `@formancy/spec`, printed from
`ANSWER_KINDS` — the table the engine refuses a submission against — so the command is that
function, a validation of the document first and a file write. It depends on the spec alone:
the engine is a test dependency, there to hold the printed type and the engine to the same
answers ([0190](../decisions/0190-a-form-has-a-type.md)).

### `@formancy/code-style`

The lint rules and the format the formancy repositories share, as one module,
`src/code-style.mjs`: `eslintConfig`, which makes a repository's ESLint configuration from
its paths, `prettierConfig`, and `EXTENSIONS` and `FILES`, the files both tools read. It names
no path of any repository; a reason that holds for one alone is written where that one calls
it. The module and its test were written for Formancy Health (formancy.ai-health 0017) and
moved here, and the test is the package's suite. This repository lints and formats itself with
it from the workspace. Formancy Health and Formancy Data pin a released version exactly, in place
of the copies they carried, so a rule is changed here and reaches them by a release and a bump
of each pin ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).

It is published as it is written: JavaScript, with no build, no `typecheck` and no types, so
`check:pkg` is publint alone, as for `themes`. Its dependencies are the rule sets and the
plugins it names. ESLint, Prettier and TypeScript are peers a repository brings, each range
starting at the version the suite runs, which the workspace catalog pins exactly; the install
gate installs the newest each admits beside the packed tarball and lints and formats a file
with it (`scripts/install-fixture/lint.mjs`).

### `@formancy/builder-core` and `@formancy/builder-react`

`builder-core` is the document engine: commands, undo/redo, and one rule that
shapes the rest — a session may never hold a document the validator rejects, so
every command is applied to a copy, validated, and committed only if it passes.
Legality is decided by *trying* an edit rather than by a second implementation
of the validator's rules, which would drift from it.

It holds what a builder's interface needs and a framework does not decide: the
compiler that turns a structured condition into CEL — one level of groups, comparisons
chosen by what the field holds, and every read guarded so an empty form does not fail
open (`conditions.ts`) — and the condition being written, with every edit to it and the
fields it may compare at the engine's paths — a rule in a repeater row its own row's too,
at `items[].qty` (`condition-draft.ts`,
[0127](../decisions/0127-a-condition-nests-one-level.md),
[0129](../decisions/0129-a-row-rule-is-written-in-the-row.md)); what a number typed in one of the builders' boxes is
(`number-box.ts`, [0326](../decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)); every rule in words and, given a
host's preview answers and clock, why each holds now — row by row for a rule in a repeater
row, bound as the engine binds the row (`rules-overview.ts`,
[0128](../decisions/0128-a-form-says-why-a-field-is-hidden.md),
[0147](../decisions/0147-a-rule-in-a-repeater-row-is-explained-row-by-row.md)); where a drop lands in each
of the two trees **and on the rendered form** (`arrange.ts`, which takes a
rectangle as plain numbers because this package compiles with no DOM, and reads the
space between two nodes from where they were drawn rather than from a target the
renderer emits — [0146](../decisions/0146-a-drop-between-two-nodes-is-read-from-where-they-were-drawn.md)), the
palette, the editable property list read out of the spec's own JSON Schema — which is also
what a field keeps when `retype.ts` changes its type, so the panel and the change cannot
disagree about a type's properties, and `reprecision.ts`, which writes a time's or a date and
time's bounds, default and the literals in its rules again when its `precision` changes, or refuses
when the same moment cannot be written at the new width — a bound in the validator's sentence, a
default and a rule in the builder's own, pointed at them — or when a rule compares the field with
another it would no longer share a shape with
([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)), while `duplicate.ts` places a copy the way a block is
placed ([0192](../decisions/0192-a-field-can-be-copied-and-its-kind-changed.md)) and
`other.ts` adds "Other, please specify" as an option, a text field and the rules on it, written
by the condition editor's own composition ([0202](../decisions/0202-other-please-specify-is-a-command.md)); in
`words-in-place.ts`, what a property panel shows of a translated text and where the words typed over it
go, so that the form's other languages keep theirs
([0288](../decisions/0288-a-translated-text-is-reworded-in-place.md));
in `placement.ts`, where an added or a moved field stands in each arrangement, and in `move.ts`, what a move takes along, which the command and the question where a field
may go both ask ([0319](../decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)); and
in `repath.ts`, what the rest of the document does when a path moves or goes. That last one is why this package depends on
`@formancy/expressions` at all: a field lives in the model, in the layouts that
arrange it, in the rules that read and target it, and in the metadata the logic
panel reopens from, and all four have to follow in the same edit. Three of them
are JSON; the condition is CEL, and rewriting it needs a parser
([0093](../decisions/0093-a-rule-follows-the-path-it-reads.md)). Those sat in `builder-react` while it was the only
builder, and none of them mentioned React — the same shape as `@formancy/core`
sitting under the renderers, one layer up. A binding is then the part that is
genuinely per framework, which is the components and nothing else.

It holds two addressing schemes that deliberately do not mix. A model field is
a key path (`['contact', 'email']`); a layout node is a position path
(`[0, 1]`), because an arrangement's nodes have no keys and every edit
renumbers their neighbours. `layout.ts` keeps the second one's navigation
apart from the first's for that reason
([0050](../decisions/0050-arrange-in-two-places.md)).

The two trees offer the same operations where the operation means the same thing, and
`unwrapField` beside `unwrapLayoutNode` is the case where it does not quite. Replacing a
container with its children is one splice in an arrangement, where a node has no meaning
beyond its position. In the model a container may carry the answer — a group's children are
addressed beneath it — or carry a step, and a question that leaves a page does not simply
move in the document: it changes which step it is asked on. So the model's command merges a
page into its neighbour and refuses a group a rule reads inside
([0089](../decisions/0089-a-page-is-unwrapped-into-its-neighbour.md)). A command that looks
like a transposition of a layout one is worth checking twice for exactly this.

It also holds what a **reviewed** edit means. `proposal.ts` is three things a
model's answer has to pass through before it is a change to a document:
`proposeEdit` holds the answer against the document it was written for and
carries the change list `diffSchemas` gives and whether any of it costs the
answers already collected; `applyProposal` refuses it when the form has moved
underneath it, when it changes nothing, or when the session itself says no. A
hash rather than a revision, because an undo-then-redo leaves a document
exactly as it was. Both panes and `@formancy/mcp`'s `propose_form_edit` read
those, so three surfaces cannot disagree about what counts as a change or when
a proposal has gone stale
([0109](../decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md)).
Given the form's examples, `proposeEdit` also runs them against both documents through
`core`'s `runScenarios` and `scenario-runs.ts`'s `comparedToLastRun`, and the proposal
carries which would stop holding and which would hold again. `proposalHeading` and
`proposalStatus` say so, so the two panes draw a verdict rather than reaching one
([0159](../decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)).

Before a proposal there is the asking. `answers.ts` holds what every request to a model
shares and nothing about forms. `readAnswer` takes the JSON object out of what a model
wrote, and reads one whose only key is the spec's `DECLINE_KEY` as the model declining.
One with no reason in it does not end the run; the caller's check is given it, to word the
complaint that asks for the reason. `askChecked` asks, checks, and asks again with only the
latest complaint. The run ends when an answer passes, when the attempts run out, when the
person stops it, when the host's model cannot be asked, when it is answering another request
— it rejected with `ModelBusyError`, as a relay does while another pane's turn waits
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)) — or when the
model declines, after that one turn. It resolves on each, with `ended` saying which. `declinedAnswer` writes a
decline for a host whose model service refuses a request itself
([0158](../decisions/0158-a-model-may-decline.md)). Each turn is raced against a `Stop`
from `createStop`, so a host that ignores `onCancel` cannot hold the run open, and an
answer arriving after the stop is discarded. The stop is a callback rather than an
`AbortSignal`, which this package's types do not have.
`authoring.ts` is the form's half: the briefing, the prompt, and the checks an answer has
to pass ([0056](../decisions/0056-agents-get-the-checks.md),
[0157](../decisions/0157-a-models-turn-can-be-stopped.md)).
`relay.ts` is a model whose turn a person carries, for a page that may not call one —
formancy.ai's own ([0160](../decisions/0160-a-person-carries-the-models-turn.md)).
`createRelay()` gives an `AskModel` and the turn it is waiting on, as a snapshot with a
subscription, the shape a session has: a builder's pane shows the request and hands back
what was pasted. The three rules a pane would otherwise decide are here — one turn at a
time, a paste with no object in it held back without costing an attempt, and a stop
clearing the turn — so the React and Angular relay panes are markup, the clipboard, the
focus and a subscription. Moving the focus to a turn as it arrives is done in each pane,
because it is the DOM's, and both panes' tests hold them to the same — a turn found waiting
when a pane is drawn moves none (0163). It names no service and holds no sentence; the chat a pane links to is the host's. Which of the catalogue's sentences says what leaves with a turn is `relayLeaves`, by the kind the run set on its prompt, because a form's edit, a translation and a request for examples carry different things ([0167](../decisions/0167-the-relay-says-what-each-request-carries.md)).
`prompt-run.ts` is the prompt pane's run, held wherever the host holds it
([0163](../decisions/0163-a-models-run-belongs-to-the-host.md)). `createPromptRun()` gives
the instruction, whether a run waits, the words the last run was asked with, what it came
to, the proposal held for review and Apply's refusal, as a snapshot with a subscription, and the pane's buttons as calls:
`write` is `authorForm` with a stop of its own, then `proposeEdit` with the examples in
force. A pane given one leaves it running when it goes, so a turn outlives the pane that
asked it; a pane given none makes its own and stops it when it goes (0157). Both builders'
prompt panes are markup, the focus and a subscription over it.
`translation-run.ts` and `draft-run.ts` hold the other two runs the same way
([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)). `createTranslationRun()` is held for a language: it keeps the language asked
for, the proposal and *Translate the rest*'s basis, and `translationOn` decides what a
translations part drawn on a language shows of it — the run under its own, only where it
waits under any other, and its Stop or its Discard under every one once its language has left
the form. `createDraftRun()` is held for a form, by its id: `draftsOn` shows its
drafts over any session of that form and none over another, and Keep refuses there. What the
three holders share — the snapshot, its listeners, a stop for every run, and an ending that
lands only on the run still in flight — is `run-holder.ts`, written once and not exported.
`translate.ts` is the third thing asked of a model this way: the messages a language is
missing ([0161](../decisions/0161-a-model-translates-only-what-is-missing.md)).
`translate-prompt.ts` builds the request from a `FormSchema` alone: the rows of the
catalogue file the export gives, `catalogueFile` in `translation.ts`, with a target still
empty, each with where the form uses it, found by a walk shaped like the one that finds the
live ids. `translateCatalogue` asks and checks on `askChecked`, and keeps the sources it
sent beside the answer. `proposeTranslation` filters the answer to what is still missing and
imports it into a scratch session, each message with the source the request sent, so the
import's rules decide what is written and what is stale. It returns an `EditProposal` for
`applyProposal` with a row for every message. `translationToReview`, `translationHeading`
and `translationStatus` decide what is held for review and what is said, for both builders'
review parts.

`scenario-runs.ts` holds the other thing both builders must agree about: what counts
as a **regression**. A panel reporting that three of five scenarios fail is a number
somebody reads once; what was holding before this edit and is not now is the sentence
that gets acted on, and two builders deciding that separately would tell two people
different things about one edit
([0111](../decisions/0111-a-scenario-panel-names-what-stopped-holding.md)).

`scenario-drafts.ts` and `scenario-prompt.ts` write examples where a form has none. A model
is asked, through `askChecked`, for examples of what the author says the form should do, and
`scenario-prompt.ts` is everything it is told: the form's title; the fields an example can
name, by the data path `core`'s `formatPath` writes, their types, labels and options; the
engine's error codes — `BUILT_IN_ERROR_CODES`, which satisfies `core`'s `BuiltInErrorCode` —
and those the form's rules name, by name alone; where examples start, the names already
taken and the author's words, and never a rule's condition, a pattern, a bound or which
fields are required. Shown the rule, a model writes the example the rule passes. It is
model-facing English, as `authoring.ts` is. `scenario-drafts.ts` reads the answer item by item
— each through `scenario-shape.ts`'s `readScenario`, the reader a server keeping a form's
examples uses too (0166) — judges a draft with
`runScenarios` and the scenario pane's own options (`draftVerdict`), decides what may be kept
(`keepDraft`), says what came of a run in the catalogue's words (`draftStatus`,
`draftProblems`), and which of the model's own words are quoted beneath it (`draftQuotes`). Both builders' drafting parts, drawn inside their scenario panes, are
markup over these ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)),
and over the run `draft-run.ts` holds (0164).

`messages.ts` holds the builder's **words**: one catalogue, English with a complete
German and French, which a session carries and both builders read — so a refusal, a move target
and a layout node's name are worded once, in the language of the person building,
rather than inline in English twice. Whole sentences per noun rather than a noun slotted
into a template, because German agrees an adjective with its noun; `Intl` decides
plural forms and how a list is joined
([0114](../decisions/0114-the-builder-speaks-the-authors-language.md)). Every surface of
both builders reads it, and a session's language is fixed for its lifetime
([0120](../decisions/0120-a-sessions-language-is-fixed-for-its-lifetime.md)). A property's own title and
description are the spec's JSON Schema's words, and the validator's sentences are the
validator's: neither is worded here, and both are translated beside the builder's words —
`schema-words-de.ts` and `-fr.ts` keyed by the English the schema writes
([0121](../decisions/0121-the-specs-words-are-translated-beside-it.md)), `schema-errors-de.ts`
and `-fr.ts` by the code each error carries
([0122](../decisions/0122-a-validator-error-has-a-code.md)).

`spoken.ts` holds what a builder **says** after a command on the structure tree — the
command and the sentence together, because the sentence needs what was true before the
command and a caller handed that job does it twice. Both builders had written the same
sentences and the same counting by hand, and consolidating them found the copies wrong
together: a drag named the row it landed on, and unwrapping a group in a paged form called
it a page. `pseudo.ts` is how a builder proves it has no English left: every message
marked, the rendered tree walked, anything unmarked that is not the document's own words
named. One judgement for both builders' guards
([0116](../decisions/0116-what-a-builder-says-is-decided-once.md)).

`tree-commands.ts` is what the two trees can be told: which key is which command, and what the legend
says of it, in one table for the key handlers and for the legends, whose rows are the commands'
buttons ([0289](../decisions/0289-every-command-of-a-tree-has-a-button.md)).

`arrangement.ts` is the same for the arrangement pane, and more: what its add palette
offers, what a new node is, and what may be wrapped with what, as well as what each
command says. The two panes had answered the first of those separately and differently —
the Angular one listed the fields an arrangement leaves out and gave no way to place one —
so the offer is decided here and both panes render it
([0117](../decisions/0117-the-arrangement-pane-offers-the-same-in-both-builders.md)).
`messages-de.ts` is the German catalogue, apart from the English it translates.
`editors.ts` holds what the two property editors had each decided — the choice "Add a
choice" adds, and what the layout panel calls a node — and the editors are handed the
session's language rather than finding it, because it belongs to one session and two
builders on a page can speak two
([0118](../decisions/0118-an-editor-is-handed-its-language.md)).
`navigate.ts` holds finding things — a field by key path, a container, a layout node
by position — which left `session.ts` because none of it is a command. `translation.ts`
holds the translation commands — extracting a form's words, the languages, the file a
translator works in — over the session's attempt-and-commit core, and left for the reason
the size budget names: one concern per file. No sentence in this package is a literal; the
compiler is asked ([0119](../decisions/0119-a-sentence-in-builder-core-comes-from-the-catalogue.md)).

`blocks.ts` holds a **block**: a field saved to use again with the rules that read only
inside it and the words it names. Inserting one is a rename and a move at once — a key the
form already uses becomes `city2`, a word id it says differently becomes `title2`, and every
rule the block carries is re-rooted and renamed through `repath.ts` — so it is one undoable
edit whose rules read what they read before. Where one may go is asked of a session with the
block's words already in the form and then tried with the real insert per container: asked
with the bare field, a translated label refused every place. The host keeps blocks; a builder
takes a list and hands back what is saved, and `builder-angular` draws the palette's blocks
and the naming dialog as components of their own (`blocks.ts`)
([0135](../decisions/0135-a-block-is-a-field-with-its-rules.md)).

There are two builder interfaces over it now, and the split is the same one
the renderers have: what decides anything is in `builder-core`, and a builder
package is markup and a subscription. `@formancy/builder-angular` carries every pane
`builder-react` does — the structure and arrangement trees, the drag surface on the
rendered form, the property and logic panels, the translations pane with a model's
translation under review inside it, the prompt and scenario panes, drafting examples
inside the scenario pane, and the relay pane beside the prompt — zoneless, `OnPush`, one
signal per session, `revision()` as the whole subscription
([0091](../decisions/0091-a-second-builder-is-a-binding.md)). Each of its components takes
its own element out of layout, so a theme places what it draws as it places the React
builder's markup ([0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md)). This paragraph
said "the rest of the panes remain React-only" for more than a week after they had all shipped.

`builder-react` is the interface: a structure tree, an arrangement tree, a
property panel generated from the spec's own JSON Schema, a condition editor
that compiles to CEL, and three drag surfaces — none of which is the only way
to reach anything ([0046](../decisions/0046-keyboard-before-drag.md)). One of
those surfaces is the rendered form itself, which works because the renderers
emit two inert attributes and this package reads them from the outside. The
dependency runs one way only: `@formancy/react` knows nothing about the builder.

### The applications

`apps/playground` and `apps/admin` are the two tools; `apps/docs` is the
reference; `apps/site` is formancy.ai; `apps/angular-starter` is an Angular application to
copy — the builder and the form it builds, drawn with Angular Material, with everything a
host decides in a file of its own ([0133](../decisions/0133-the-angular-starter-is-the-builder-and-the-form.md)),
and the rest of the page dressed in Material's tokens by its own stylesheet
([0142](../decisions/0142-the-angular-starter-is-dressed-in-materials-tokens.md)).

The documentation is Starlight's structure in the site's accent and faces. `src/styles/docs.css`
is everything it changes of the look; `src/components` overrides two of Starlight's components, the
title, which leads to the site, and the icons beside it, which gain the playground; and
`src/markdown-plugins.ts` is what the build does to the Markdown, every table put in a named box
that scrolls and every link to the rest of the site kept from being prefetched, which the
documentation's policy would refuse. The playground's header links the documentation back
([0283](../decisions/0283-the-documentation-takes-the-sites-accent-and-faces-and-a-wide-table-scrolls-in-a-named-box.md)).

The playground carries **two** demo documents and the pair is the unit that is
held to covering the format. One is flat — every field type minus the two that
nest, so every control is visible at once — and a flat form cannot show a
stepper, a step being walked past, or a container for the builder's container
commands to act on. Splitting the obligation across two documents is what lets
each keep the shape that makes it useful, and `wizard.test.ts` derives the
obligation from the spec's own lists so neither carries an exclusion list that
can go stale. It also runs the second demo's rules against a real engine: a
demo whose logic does not fire is the documented-but-inert failure in the one
place a visitor would take it for the product.

The website is listed here rather than left out of the architecture because it
takes a real dependency on `@formancy/core` and `@formancy/react`. The landing page opens on one order in a table, a form and an invoice, `src/one-order.tsx`: the form is drawn by
`@formancy/react`, and what it takes is in the other two, which are drawn for the page
([0324](../decisions/0324-the-landing-page-opens-on-one-order-in-a-table-a-form-and-an-invoice.md)). Then comes a plan of one form, `src/line-plan.tsx`: a stop for each question of a
conference ticket, once for the browser's engine and once for the server's, and four people somebody can send through it. What it draws is what
`createFormEngine` says in each mode, read by `src/ticket.ts`, and the same document is there to be filled in further down, in the four themes
([0316](../decisions/0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md),
[0053](../decisions/0053-the-page-is-the-product.md)). That is
deliberate: a page for a form engine that shows screenshots
proves nothing, and one that imports the library breaks when the library does.
The code it shows is in `src/start-snippets.ts`, which `apps/docs/src/site-snippets.test.ts` holds to what the packages export. `prefers-reduced-motion` removes
its movement in the stylesheet rather than in script.

Its licence section, `src/licence.tsx`, says that the modules built on formancy are
sold rather than given away, each under a licence of its own, and where to ask
([0179](../decisions/0179-the-paid-modules-are-named-as-not-free.md)). It said it module by
module, each item with its own links, right under the cards that show the same three; it is a
paragraph now, linking none of them, and the cards are where the landing page shows the
modules, Formancy Health's with HL7's trademark sentence, because it names FHIR
([0180](../decisions/0180-formancy-health-is-named-before-its-first-release.md),
[0280](../decisions/0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md)). Every
page's footer links the three as well, each by its name and beside the same terms, from
`src/paid-modules.json`, and `scripts/build-web.mjs` holds the sitemaps to that list, which
names the pages each module's repository serves under formancy.ai for a search engine to find
([0241](../decisions/0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md)).

Each module also has a page of this site's own, `/products/data/`, `/products/report/` and
`/products/health/`, which the footer links each module to, and a card in the landing page's
`#modules` section, `src/modules.tsx`, just before the licence section
([0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).
The cards' words are in `src/module-cards.ts`, apart from the component, because the
repository's README names the modules in the same words and `src/readme.test.ts` holds it to
them
([0275](../decisions/0275-the-readme-names-the-paid-modules-after-its-pitch-and-sends-a-buyer-only-to-their-product-pages.md)).
The pages are one layout, `src/product-page.tsx`, over one file of words per module in
`src/products/`, which say what the module makes and does, its status and its terms, and leave
what it does not do yet to the module's own pages, which they link
([0245](../decisions/0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md)),
each dated by the day it was read; `scripts/product-releases.mjs`, run daily by
`.github/workflows/product-pages.yml`, compares the release each page's `index.html` names
with its module's latest, its repository read from `src/paid-modules.json`
([0273](../decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)), and the page formancy.ai serves with that file where the site
lets it be read ([0278](../decisions/0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md));
each card and each page draws the module's example with the same component in
`src/module-examples/`, in HTML and CSS, a `card` crop for the one and a `page` crop for the
other. Report's carries its sample's own Swiss QR Code, an SVG that `swiss-qr-code.tsx` encodes
from the sample's payment data with uqr 0.1.3, Report's encoder at Report's version and options,
when the page is rendered, and draws as Report's renderer does
([0244](../decisions/0244-reports-example-draws-its-samples-own-swiss-qr-code-encoded-as-report-encodes-it.md)). They were the first pages the site sent with their words in the HTML; every page of its
own build is sent so now, the landing page, the templates gallery and the Angular page with them
([0243](../decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md)).
After `vite build`, the site's `build` runs `vite build --ssr src/render.tsx` and `prerender.mjs`,
which renders each page `STATIC_PAGES` lists into its root, and in the browser each page's entry
takes the markup over through `mount` in `src/mount.tsx`, which hydrates the tree the server
rendered rather than drawing it again. Nothing on the pages reads the browser while it renders, so
the two agree, and `scripts/build-web.mjs` refuses a page whose root holds no page, or one whose
markup carries a style attribute, which the site's policy refuses and React would not write again.
On a product page, `?og` draws the module's share card instead, `src/product-og-card.tsx`, from which
`public/products/<id>/og.png` is taken, as `src/og-card.tsx` is the site's; each page's head names
its card, and the landing page's structured data names each module as its product page does.
Every link on them to a module sits in a group named by the terms of the module it leads to, and each
ends on the demonstration and a question about a production licence. The bar's one link to
the modules, "Paid modules", names none of them and goes to the landing page's section.

Its pages — the landing page, the templates gallery, the Angular form builder, the paid
modules' product pages and the legal and privacy notices — are drawn in one shell:
`src/shell.css` holds the tokens, the type scale and the actions, and `src/chrome.tsx` holds the bar, the footer and the mark that every page renders, drawn by `src/chrome.css`
([0106](../decisions/0106-one-shell-for-every-page-of-the-site.md)). The tokens include the
content's width and edge, which every page's content and the bar and footer share, and a spacing
scale with a minor and a major band padding; each sheet holds the reduced-motion cut for what it
draws. The notices are rendered by the build from `src/notices.tsx` and load no script
([0281](../decisions/0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md)). The colours are the light room's, from `@formancy/themes/room.css`, which the
admin and the modules' pages stand in too ([0292](../decisions/0292-the-room-is-light-and-has-one-accent.md)). The second
page — the templates gallery — shipped with its own palette, its own font stack
(naming a family nothing loads), its own navigation and its own footer, which is
two design systems inside a product whose argument is that a consumer's design
system owns the markup. The split is structural rather than a copied stylesheet:
the navigation is one list, so a page joins every page's bar by existing, and the
browser gate compares each other page's computed ground, families and bar against
**the landing page's** rather than against a literal. The faces come with that shell too,
from Fontsource's packages rather than a font service, and the playground serves its own
copy of Monaco's build. The same gate opens one of each kind of page the site serves and
aborts and names any request to another origin
([0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)). The playground's
model is therefore a person: both builders' prompt panes ask one relay, and the visitor
carries each turn to a chat of their own and back
([0160](../decisions/0160-a-person-carries-the-models-turn.md)). The page holds the prompt
pane's run beside the relay, so a turn outlives the tab, the builder and the *Schema* view
it was asked under, and either builder reviews its answer
([0163](../decisions/0163-a-models-run-belongs-to-the-host.md)). Both builders' scenario
panes ask the same relay for drafted examples, and a draft kept joins the open form's
examples ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)). The
page holds the translations pane's run and the drafting the same way, and discards all three
when another demo is chosen ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).
On the starter each of the three panes has something to try beside it, a demo's own list
(`starter-suggestions.ts`) that no other demo carries. Which are drawn beside which pane, when
one can be pressed and what pressing it does are decided once in `suggestions.ts`, over the
page's runs; each builder draws them with its own markup (`suggestions-list.tsx`,
`angular-suggestions-list.ts`), and `suggestions.test.tsx` compares the two drawings. A
suggestion with words fills in its box through the run; a translation's is its language, so
it asks, which puts the request on the relay and opens the translations pane again on that
language — and only where that pane's own Ask would ask for something, the language the form's
and something in it missing. Each list follows its run and the form, since Apply and Undo
change what is missing.

### `@formancy/server-core` and `@formancy/server`

`server-core` holds the use cases — publish, resolve, submit with replay, list,
export, save and resume drafts, keep a form's examples, authenticate, authorise,
and end a key or an account — and contains **no
HTTP types at all**. Storage arrives through a ports interface, which also
gives the tests an in-memory implementation.

`server` holds Fastify routes in two planes, the PostgreSQL adapter, the schema
including the immutability trigger, and the auth runtime (argon2id via
`@node-rs/argon2`, sessions via `jose`). A session token is verified there and
then judged against the user record (`actorFromSession`): the role, the
disabled flag and the credentials version are the row's, not the payload's
([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)).

Both sides are split **one use-case family per file**, and what forced it was
the size budget rather than taste: `use-cases.ts` and `app.ts` were where
everything went, and the ratchet in `apps/docs/src/size.test.ts` refused the
next thing added to each. Publishing came out first, because it is the family
with the most of its own vocabulary — `server-core/publishing.ts` holds
`publishForm` and the audit row it writes inside the same transaction,
`server/routes/publish.ts` is the matching Fastify plugin, and
`server/headers.ts` holds the one header name both the submission route and the
publish plugin read. Two spellings of one header is a bug nobody sees until a
client sends the other one. Files followed: `server/routes/files.ts` offers, receives and
serves them, and asks `screenUpload` in `server-core/uploads.ts` whether a file's bytes may
be kept, against the deployment's `Scanner` — `server/clamd-scanner.ts` speaks ClamAV's
INSTREAM, with no dependency ([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)).
Receiving is a Fastify context of its own, the only one whose body parser hands over bytes:
Fastify's own parsers would turn a `.txt` or `.json` file into a string or an object, and a
catch-all registered on the root handed raw bytes to every route. `server/upload-settings.ts`
holds the ceiling on a file, which `main.ts` reads from the environment and `createApp`
checks again, bounded by what `files.size` can record.
`ServerDeps`, what a deployment supplies, left `use-cases.ts` for `server-core/deps.ts` the
same way. Webhook health and delivery replay went to `server/routes/deliveries.ts` when
`app.ts` needed room to say which proxy it believes. That setting, `FORMANCY_TRUST_PROXY`, is
read by `server/trust-proxy.ts` rather than inline in `main.ts`, because its refusals are the
part worth testing and `main.ts` is a composition root no test imports. The challenge secret
is read the same way, by `server/challenge-settings.ts`: unset, an ephemeral one is generated
so the image starts with the challenge on, and `challenge-settings.test.ts` holds that.
`server/challenge-check.ts` is the spend-once check the submission, the start of a draft and
a file offer share.
Submitting followed when the token a response is sent with needed room
([0169](../decisions/0169-a-response-is-stored-once.md)): `server/routes/submissions.ts` reads
a form, mints its challenge and takes its submissions, and `server-core/submitting.ts` holds
`formToFill` — the form with its token — and `createSubmission`. The two keys the public plane
hands out, a draft's and a response's, are signed side by side in `server-core/signing.ts`, so
that what each is signed over can be read together and one cannot stand in for the other. Both
`app.ts` and `use-cases.ts` came under the budget with it, and left the size test's list.
The replay itself is `server-core/replaying.ts`: once with every check taken as passed, which is what
the document says by itself, and once more with the deployment's, for a response that is fine by the
document and asks about no more answers than `checksPerResponse`
([0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md)). What is judged and kept holds only answers
to the form's fields, by `server-core/declared-answers.ts`
([0315](../decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)), and a response with a list longer than any
list holds is refused before the replay, in `server-core/list-lengths.ts`
([0313](../decisions/0313-a-list-holds-at-most-a-thousand-rows.md)). `server/deployment-checks.ts` is
what the server puts round those checks: the bound each is waited for and the line in the log for one
that throws or stalls, with the faults of one that is missing or would be asked too often.
`server-core/response-summaries.ts` holds `summariseResponses`, a form's responses counted by
question per version with `@formancy/core/summary`, which the admin draws
([0223](../decisions/0223-responses-are-summarised-on-the-server.md)), read and counted a page
at a time ([0224](../decisions/0224-a-summary-is-counted-a-response-at-a-time.md)).
`server-core/submission-pages.ts` holds `listSubmissionPage`, a form's submissions a page at a time
from where the last page ended, and the cursor that names the place
([0222](../decisions/0222-submissions-are-listed-a-page-at-a-time.md)).
`server-core/options-membership.ts` holds `checkMembership`, which `createSubmission` asks after
the replay and before anything is written whether each sourced answer is one the deployment's
source offers for the answers its field reads, once for each source and set of answers
([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)), and
`sourceNamesIn`, which `publishForm` holds a document's lists to ([§6.16](06-runtime-view.md)).
What every limit counts
in is a port of the rate-limit plugin's own: `server/postgres-rate-limits.ts` is the store over
the database every replica shares, on connections it opens itself so that it cannot hold up
storage's, and the plugin's in-memory store the second implementation, which `createApp` counts
in when given none
([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
`server/rate-limits.ts` holds `limited`, which every route's limit is written with, so none can
be written without saying whether it falls back to this process or refuses when it cannot be counted.

The deployment's model is the newest family, and the port is the point of it
([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)).
`server-core/model.ts` holds `Completer` — one system part, one user part, a
`Cancellation`, and the text or a typed failure back — and `completeBuilderRequest`, which
refuses a kind formancy does not make and asks under `modelBriefing(kind)` from
`builder-core`, never under a system part from the request. `server/anthropic-completer.ts`
and `server/openai-completer.ts` are the adapters, over each provider's own SDK — the second
serves OpenAI and xAI at their base URLs — and `server/completers.ts` picks one by provider.
`server/model-settings.ts` reads the three variables and refuses half of them, for the same
reason `trust-proxy.ts` exists, and `server/routes/model.ts` is the plugin: the permission,
the body cap, the per-session limit, the browser going away as a cancellation, and the audit
row. Drafts left `app.ts` for `server/routes/drafts.ts` to make room for it. The edge from
the server to `builder-core` is downward, to an isomorphic package, and costs the image one
more workspace package.

A form's examples are the family after it, kept beside the form and run at publish
([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
`server-core/examples.ts` holds `readExamples` and `keepExamples`, which take the actor and
decide the permission themselves, read a list through `builder-core`'s `readScenario` — the
reader the drafting part reads a model's answer through, in `builder-core/scenario-shape.ts` —
on the way in and again on the way out, so a row edited around them is named rather than handed
on, and `examplesThatStopHolding`, which `publishing.ts` calls with the version the form has and the
one being published: `core`'s `runScenarios` in server mode from the kept sample, compared by
`builder-core`'s `comparedToLastRun`, each regression a sentence among the publish's warnings.
The port gained `getExamples` and `keepExamples`; `server/postgres-examples.ts` implements them
over the `form_examples` table `db.ts` creates on start, beside the audit row's conversion that
moved to `db.ts` so both storage files write it one way, and `server/routes/examples.ts` only
authenticates and carries. The form's access route left `app.ts` for `server/routes/access.ts`
to make room for registering it. In `apps/admin`, `app.tsx` is the list and what
is open, `workspace.tsx` one form in its places and views, and `json-pane.tsx`, `responses-pane.tsx` and `history-pane.tsx`
are three of those ([0296](../decisions/0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md)).
`publishing.ts` is the way from the button to the version, `publish-preview.tsx` what is shown on it, and `change-words.ts` the
sentence for each kind of change `diffSchemas` gives ([0306](../decisions/0306-publishing-says-first-what-it-comes-to.md)). `examples-pane.tsx` holds the form's
examples for its workspace — read once a form is published, saved back one save after another,
the server's list put back after a save that fails —
and draws `ScenarioPane` over them in server mode, with drafting through the server's model when
it has one; `build-pane.tsx` hands the same examples to the prompt pane. `api.ts` is the
management plane's client, and `public-plane.ts` the routes a respondent's browser calls, which the
fill-in pane calls the same way — reading the form, resuming a draft and sending the response signed
in, so a server naming its senders' roles names one person for all three (0263); they parted when paging the submissions needed lines `api.ts` had
no room for ([0223](../decisions/0223-responses-are-summarised-on-the-server.md)).

The webhook outbox shows the split at its sharpest. `server-core/outbox.ts` has
`afterAttempt` — pure, four arguments, the entire retry policy — and
`drainOutbox`, one batch that returns. `server/deliver.ts` has the part that
cannot be isomorphic: `node:dns`, an undici agent pinned to the address that
was checked, and a `URL`. `server/outbox-worker.ts` is the clock and nothing
else, which is why it fits on one screen. The address *classification* sits
back in `server-core/address.ts`, because deciding whether `::ffff:10.0.0.5` is
private needs no runtime at all — only parsing it into a `URL` does, and that
is why `webhookUrlProblem` lives in `server` while `isPrivateAddress` does
not.

The log is a module of its own, because what it may say is one decision
([0168](../decisions/0168-the-log-is-built-from-a-list-of-fields.md)). `server/server-log.ts`
holds the list of fields and events, the logger Fastify is handed, the `LogController` that
writes Fastify's own lines about a request through it, and the `frameworkErrors` handler for what
Fastify refuses before routing; `server/log-settings.ts` reads
`FORMANCY_LOG_LEVEL`, for the reason `trust-proxy.ts` exists. Writing an audit row left `app.ts`
for `server/audit-trail.ts` to make room, its failure being the log's business. What a failed
request answers is `server/error-replies.ts`, beside it rather than in it: the reply's rule
shares the log's for what a code looks like, and is not the log's to keep
([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)). `server/column-values.ts`
holds what a `uuid` column can be asked about, which the PostgreSQL storage checks a file's or a
delivery's id against before it asks, and what a `text` column can — no NUL character — which it
checks a form's path, a draft's id, an email and an API key's prefix against — moved out of `db.ts`
so that the upgrade 0271 makes on start can read with it while `db.ts` starts that upgrade, and
neither imports the other. A body with a NUL in it is refused by `server/nul-characters.ts`, one
hook on the root instance before any route
([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)). The
storage's users and API keys moved to `server/postgres-identities.ts` when that check would have
taken `postgres-storage.ts` past the size budget: who may sign in changes for its own reason, as a
form's examples do. The identity routes — listing, creating, revoking, disabling, changing a
password — are `server/routes/identities.ts`, one family, registered from `app.ts`. `server/isolation.ts` holds the level every connection the server writes on asks
for as it starts, `SESSIONS_AT_READ_COMMITTED`; the refusals of a pool that does not ask for it and
of an address that would replace what a pool asks for, which `postgres-storage.ts`,
`postgres-rate-limits.ts` and `open-database.ts` make before anything connects; and
`confirmReadCommitted`, the check at start that a connection got it. `server/open-database.ts` holds
`openDatabase`, the database as the server starts on it — the storage and the counter, refused
before anything connects, then the check, then the schema — which `main.ts` calls and a deployment
composing `createApp` itself can
([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)). The schema is
`bootstrapSchema` in `server/db.ts`, beside the tables it makes, which a start runs on a connection
it reserves, behind a lock every start waits on, so two starts at once take turns
([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).
`server/background-work.ts` holds `startBackgroundWork`, which starts the outbox worker, the file
collector, the challenge sweeper and the draft sweeper and stops them with one call: `createApp`
starts none of them, and one list that `main.ts` and such a deployment both call is one that cannot
differ between them
([0268](../decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md)).
Saved drafts went to `server/postgres-drafts.ts` when they gained the files they hold and an expiry
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)): `keepDraft`,
`getDraft` and `deleteExpiredDrafts`, over `drafts` and `draft_files`, by the reason they change —
what a draft keeps and for how long — and because `postgres-storage.ts` would otherwise have crossed
the size budget. `server/draft-sweeper.ts` is the hourly timer that asks for the deletion, the
challenge sweeper's shape; `server/draft-settings.ts` reads `FORMANCY_DRAFT_LIFETIME_DAYS`, which
`createApp` checks again as `draftLifetimeDays`, as `upload-settings.ts` does for its ceiling. In
`server-core`, `namedFileIds` in `uploads.ts` is the one reading of which files a set of answers
names, which a response's claim, a draft's save and the upgrade's backfill all call. The backfill is
`server/draft-files-upgrade.ts`, out of `db.ts` because it changes for its own reason — how a
database from before 0271 is brought to it — and runs once for a database where the rest of the
schema runs on every start: the table, the reading of every draft a page at a time, what one page
holds, and the keys that come last, each a function of its own. `server/form-access-upgrade.ts` is
out of `db.ts` for the same kind of reason: `constrainFormAccess` gives a database first made by
`0.1.0` the check on `forms.access_submit` a newer one has, in one statement, and
`UnknownFormAccessError`, exported for a host calling `bootstrapSchema`, is what a start refused by
it says — the forms, by path, and where to read what to do
([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)). `server/header-values.ts` makes a
response header's value from data — a file's name, a form's path — in what Node will write, and is
the only place a route may get one from
([0175](../decisions/0175-a-name-goes-into-a-header-encoded.md)).

`server/routes/admin.ts` serves the admin's build at `/admin/`: the files listed once at the start and looked up
by name, under a policy of the page's own. `server/admin-settings.ts` reads `FORMANCY_ADMIN` and finds the build beside
`dist`, for the reason `trust-proxy.ts` exists. The image has one there; the npm package has none, and a
host that wants one passes `createApp` an `adminDirectory`
([0291](../decisions/0291-the-server-serves-the-admin.md)).

Who sent a request on the public plane, in roles, is `server/sender-roles.ts`
([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)): `SenderRoles`, the function a deployment passes
`createApp` as `senderRoles`, given the principal `actorOf` verified and the request;
`rolesOfSender`, which asks it once, awaits it for at most `SENDER_ROLES_BOUND_MS` and keeps a
frozen copy, or throws `SenderRolesError`, so a wrong answer, a failure or a stall is never read as
no role; and `judgedAs`, the dependencies the publish plugin is handed, `judgedAs(deps, NOBODY)`,
when the option is set. The two route families that hand out a form to fill or replay one,
`routes/submissions.ts` and `routes/drafts.ts`, build for each request a function that asks it, and
hand that to the use case. The dependencies every route gets keep no roles.

When to ask is server-core's. `formToFill`, `resumeDraft` and `createSubmission` take the function as
an input, `ResolveSenderRoles`, and call it only for a form that asks, at the point nothing else can
refuse the request and before anything is written — the resume before it writes a draft's rebind,
whose report goes out with that resume alone. Whether a form asks is `who-is-filling.ts`, internal
to the package: `asksWhoIsFilling` builds an engine for the document without roles and, when that
is refused, one with none held, and a document refused by the first and not the second asks — the
engine's own answer (0261), kept by the stored schema hash, which only the use cases pair with its
document. What a request is stays in the composition: server-core is handed a function, never a
request.

## Starter template collection and gallery

`templates/` holds plain form documents, a discovery catalogue, fictional answer
objects and executable scenario expectations. It is application content, not a
new layer or npm package. The site builds `/templates/` as its own HTML entry;
preview and JSON download use the same document, and its edit links pass a known
template id and locale to the playground. No respondent answers cross that link.
The admin starts a new form from one of them (`apps/admin/src/templates.ts`,
[0298](../decisions/0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md),
[0317](../decisions/0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md)). All three applications read the
catalogue; none bundles the sample answers as form defaults. See [0105](../decisions/0105-templates-are-documents-with-examples.md).
