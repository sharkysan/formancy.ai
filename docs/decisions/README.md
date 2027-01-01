# Architecture decision records

Every decision here was actually made, in the order the numbers suggest, while
building formancy. They are written after the fact from the real history —
commits, review findings and the arguments that changed direction — and not
reconstructed to look tidier than the work was. Where a decision was reversed
or narrowed later, the record says so and points at the one that superseded it.

## Why these exist

Three audiences, in decreasing frequency:

1. **Contributors**, who need to know why the obvious simpler thing was not
   done, so they do not helpfully undo it.
2. **Evaluators**, deciding whether to build on formancy, who want the
   reasoning and not just the result.
3. **Manufacturers** incorporating formancy into a regulated product, who need
   design rationale traceable to design outputs. See
   [`../regulatory/MDR-CONTEXT.md`](../regulatory/MDR-CONTEXT.md) for what this
   documentation set is and — importantly — what it is not.

## Format

[MADR](https://adr.github.io/madr/)-shaped, trimmed to what is load-bearing:

```markdown
# NNNN — Title in the imperative

- **Status:** accepted | superseded by NNNN | reversed
- **Date:** YYYY-MM-DD
- **Deciders:** who
- **Verified by:** the tests, gates or files that hold this decision in place

## Context

The forces. What was true when the decision was made.

## Decision

What was decided, in one or two sentences.

## Consequences

What this buys, what it costs, and what it forecloses. The cost paragraph is
not optional: a record with no downside is marketing, not a decision.

## Alternatives considered

Each with the reason it lost.
```

**Status** means:

| Status | Meaning |
|---|---|
| `accepted` | In force. The code does this. |
| `superseded by NNNN` | Replaced. The old record stays, because the reasoning is still how we got here. |
| `reversed` | Tried and undone. Kept so nobody tries it again without reading why. |

**Verified by** is the field that distinguishes a decision record from an
opinion. If a decision is load-bearing, something in the repository fails when
it is violated — a test, a lint rule, a CI gate, a database constraint. A
record whose only enforcement is "we remember" says so plainly.

## Index

### Product and scope

| # | Decision | Status |
|---|---|---|
| [0001](0001-purpose-built-spec.md) | Write a new schema spec rather than adopt form.io's | accepted |
| [0002](0002-apache-2-0.md) | Apache-2.0 for everything, no dual licensing | accepted |
| [0003](0003-open-core-line.md) | Give away the engine, sell operating the platform | accepted; its sold list as only operating the platform, and its "nothing to buy", superseded in part by 0179 |
| [0179](0179-the-paid-modules-are-named-as-not-free.md) | Two modules built on formancy are sold, and the landing page names them as not free | accepted; extended by 0241, which links them from every page's footer as well, and by 0242, which gives each a product page and a card on the landing page, and by 0275, which names them right after the README's pitch and links only their product pages from there; its licence section's list of the modules superseded in part by 0280, which keeps the section's paragraph and shows the modules once, as the cards |
| [0180](0180-formancy-health-is-named-before-its-first-release.md) | Formancy Health is named beside the other paid modules, before its first release | accepted |
| [0241](0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md) | The sitemaps name the paid modules' pages, and every page's footer links them, from one list | accepted; extended by 0242, whose footer links each module to its product page, and whose bar has one link to the modules that names none of them; amended by 0280, after which the footer's and the cards' are the landing page's only links to a module |
| [0242](0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md) | Each paid module has a product page on formancy.ai, sent as static HTML, and the landing page shows what each makes | accepted; extended by 0243, which sends the landing page, the templates gallery and the Angular page as static HTML by the same step; Report's example with its QR-bill's code undrawn superseded in part by 0244; the product pages' *What it does not do yet* superseded in part by 0245; each page dated by its own reading, and the release it names checked daily, by 0273; its product page's *What it makes* and *Status* as parts of their own superseded in part by 0280, which puts the example beside the words in the hero and the status in its offer |
| [0244](0244-reports-example-draws-its-samples-own-swiss-qr-code-encoded-as-report-encodes-it.md) | Formancy Report's example draws its sample's own Swiss QR Code, encoded as Report encodes it | accepted |
| [0245](0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md) | A product page says what its module makes and does, and leaves what it does not do yet to the module's own pages | accepted; its *Status* across the page amended by 0280, which puts it in the hero's offer |
| [0275](0275-the-readme-names-the-paid-modules-after-its-pitch-and-sends-a-buyer-only-to-their-product-pages.md) | The README names the paid modules right after its pitch, and sends a buyer only to their product pages | accepted |
| [0280](0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md) | A part of the site opens on its heading, the landing page shows the paid modules once, and a product page opens on what its module makes | accepted; changed by 0324 |
| [0282](0282-the-running-submission-steps-aside-where-it-would-cover-something-and-no-band-keeps-a-lane-for-it.md) | The running submission steps aside where it would cover something, and no band keeps a lane for it | superseded by 0316 |
| [0316](0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md) | The landing page has the engine make its argument, and the site stands in the light room | accepted; changed by 0320 and 0324 |
| [0320](0320-the-bar-has-what-everybody-looks-for-and-the-builder-is-shown-by-a-drag.md) | The bar has what everybody looks for, and the builder is shown by a drag | accepted; changed by 0321 |
| [0321](0321-the-footer-has-a-quickstart-for-each-framework-and-leaves-the-name-to-one-page.md) | The footer has a quickstart for each framework, and leaves the name to one page | accepted |
| [0324](0324-the-landing-page-opens-on-one-order-in-a-table-a-form-and-an-invoice.md) | The landing page opens on one order in a table, a form and an invoice, and the rules at both ends come second | accepted |

### Architecture

| # | Decision | Status |
|---|---|---|
| [0004](0004-headless-core.md) | A headless isomorphic core with framework-native bindings | accepted |
| [0005](0005-not-web-components.md) | Do not distribute the renderers as Web Components | accepted |
| [0006](0006-one-engine-build.md) | One engine build runs in the browser and on the server | accepted |
| [0007](0007-react-and-angular-first.md) | React and Angular first; Vue deferred | accepted; Vue's deferral ended by 0305 |
| [0008](0008-layered-packages.md) | Layer the packages and enforce the dependency direction | accepted; its "no linter at all" made untrue by 0225, which adds no boundary rule; who declares `@types/node` corrected in a dated note, 2026-12-16 |

### The spec

| # | Decision | Status |
|---|---|---|
| [0009](0009-independent-spec-version.md) | Version the spec independently of the packages | accepted |
| [0010](0010-canonical-hash.md) | Canonically serialise and hash every schema | accepted |
| [0011](0011-declared-renames.md) | Field keys are identity; renames are declared | accepted |
| [0012](0012-pages-scope-nothing.md) | Pages scope nothing; groups and repeaters scope paths | accepted |
| [0013](0013-hidden-field-semantics.md) | Specify what happens to a hidden field's answer | accepted; for a page the answers walk past narrowed by 0246; a computed field in a branch it clears keeps nothing while hidden, 0247 |
| [0014](0014-presentation-sections.md) | Keep words and arrangement in optional sections | accepted |
| [0015](0015-diff-before-server.md) | Build `diffSchemas` before there is data to corrupt | accepted |
| [0041](0041-repeater-row-identity.md) | A repeater row carries its own identity | accepted |
| [0042](0042-freeze-the-spec.md) | Freeze the spec at version 1 | accepted; a document valid today staying valid, for one holding the key `__proto__`, which no release could store an answer under, narrowed by 0185; a form written now that keeps working, for a version whose computed rules loop field by field where top-level names saw none, narrowed by 0240; and by 0311 to 0314 and 0126 |
| [0043](0043-runs-on.md) | A validation rule says which side it runs on | accepted |

### The engine

| # | Decision | Status |
|---|---|---|
| [0016](0016-cel.md) | Use CEL for conditional logic and calculations | accepted |
| [0017](0017-expression-facade.md) | Wrap the CEL implementation behind our own facade | accepted; a pass has a budget too, by 0314 |
| [0018](0018-static-dependencies.md) | Extract dependencies statically and reject cycles at save time | accepted; its graph's nodes made fields, and its "a path computed at run time cannot be expressed" corrected, by 0240; its "a form that can loop is never persisted", for two suggestions reading each other alone in their loop, superseded in part by 0250 |
| [0019](0019-injected-capabilities.md) | Inject the clock and randomness; never read them ambiently | accepted |
| [0020](0020-identity-stable-snapshots.md) | Make snapshot identity the reactivity contract | accepted |
| [0021](0021-engine-owns-aria.md) | The engine owns element ids and ARIA composition | accepted; which element carries a field's control id, which it left to each renderer, decided by 0186 |
| [0022](0022-fail-open-fail-closed.md) | Fail open on metadata, fail closed on validation | accepted |
| [0023](0023-model-properties-in-engine.md) | Model properties are honoured by the engine, not by renderers | accepted; the removal below `minItems` it left to the renderers, refused by 0184; a list a rule hides is topped up when it is shown, 0248 |
| [0181](0181-a-computed-value-is-the-engines.md) | A computed value is the engine's: nothing else writes it, and its control is read-only | accepted; every other control drawn as before, superseded in part by 0216; a computed default somebody could change, superseded in part by 0249; what the rule last wrote standing while it cannot be evaluated, and the rejection of emptying the field, superseded in part by 0251 |
| [0184](0184-a-repeater-is-validated-as-a-field-is.md) | A repeater is validated as a field is, and no row is added or removed past its bounds | accepted |
| [0185](0185-an-answer-is-what-the-value-holds-as-its-own.md) | An answer is what the value holds as its own, and `__proto__` names none | accepted |
| [0186](0186-a-fields-control-id-names-its-group-or-its-control.md) | A field's control id names its group or its control, and focus moves into the group | accepted; the signature's typed box carrying the id alone and keeping its own name, superseded in part by 0212; the way to a field it left unexported, decided by 0213 |

### The server

| # | Decision | Status |
|---|---|---|
| [0024](0024-postgres-over-mongodb.md) | Postgres with JSONB, not MongoDB | accepted |
| [0025](0025-immutability-in-the-database.md) | Enforce version immutability with a database trigger | accepted |
| [0026](0026-bind-by-fk-and-hash.md) | Bind a submission to its version by foreign key and by hash | accepted |
| [0027](0027-lazy-draft-migration.md) | Migrate drafts lazily on resume, never eagerly | accepted |
| [0028](0028-server-core-split.md) | Separate the use cases from the HTTP framework | accepted |
| [0029](0029-rest-and-openapi.md) | REST with OpenAPI, not tRPC and not GraphQL | accepted |
| [0030](0030-never-trust-client-state.md) | Recompute every derived value on the server | accepted; a value sent for a computed field it could not recompute, which it stored as sent, decided by 0181 |
| [0031](0031-enumeration-resistant-login.md) | Make a failed login indistinguishable from an unknown user | accepted |
| [0328](0328-an-admin-can-end-a-key-or-an-account-without-sql.md) | End a key or an account without SQL, and judge a session against the account as it is now | accepted |
| [0329](0329-the-challenge-is-on-for-a-public-form.md) | The challenge is on for a public form, and it prices a draft and a file offer | accepted |
| [0331](0331-an-address-that-names-another-isolation-or-timeout-is-refused-on-postgres-js-4-4.md) | An address that names another isolation or timeout is refused on postgres.js 4.4 | accepted |
| [0032](0032-csv-formula-neutralisation.md) | Neutralise formulas in exported CSV | accepted |
| [0044](0044-access-outside-the-document.md) | Who may submit is a property of the deployment, not of the document | accepted; its check on the access, which a database first made by `0.1.0` never had, given to every database by 0274 |
| [0045](0045-reject-backtracking-patterns.md) | Refuse a pattern that can be made to backtrack | accepted; analysed without the `u` the engine runs it with until 0226; extended by 0312 |
| [0046](0046-keyboard-before-drag.md) | Build the builder UI keyboard path before its drag surface | accepted |
| [0047](0047-layouts-render.md) | Render layouts, with the DOM as the arrangement | accepted |
| [0048](0048-webhook-delivery.md) | Deliver webhooks from a transactional outbox, to an address we checked | accepted |
| [0049](0049-one-polling-worker.md) | Drain the outbox from one polling worker, and say so | accepted |
| [0050](0050-arrange-in-two-places.md) | Edit the arrangement in two places, over one document | accepted |
| [0051](0051-spec-2-adds-types.md) | Spec 2 adds field types; spec 1 documents keep working | accepted |
| [0052](0052-richtext-is-not-html.md) | A formatted-text answer is not HTML | accepted |
| [0053](0053-the-page-is-the-product.md) | The landing page renders a real form, and no effect is load-bearing | accepted; changed by 0316 |

### Verification

| # | Decision | Status |
|---|---|---|
| [0033](0033-one-suite-n-drivers.md) | Specify behaviour once as data, run it through every implementation | accepted |
| [0034](0034-accessible-name-only.md) | Conformance drivers resolve elements by role and accessible name only | accepted |
| [0035](0035-publish-the-suite.md) | Publish the conformance suite so others can self-certify | accepted |
| [0036](0036-pin-the-cel-corpus.md) | Run the official CEL corpus and pin the result | accepted |

### Tooling and distribution

Decision numbers are global across this index, not per section; 0041–0053 and
0179 are listed under the sections they belong to above.

| # | Decision | Status |
|---|---|---|
| [0037](0037-turborepo-over-nx.md) | pnpm workspaces with Turborepo, not Nx | accepted; the boundary rule it anticipated not added by 0225, which brings ESLint for other rules |
| [0038](0038-esm-only.md) | Publish ESM only | accepted |
| [0039](0039-pin-typescript.md) | Pin TypeScript to the range Angular accepts | accepted |
| [0040](0040-no-eval.md) | No `eval` and no `new Function`, anywhere | accepted |
| [0054](0054-expressions-that-never-work.md) | Refuse an expression that compiles and then never works | accepted; its *the previous value stands until the inputs make sense* superseded in part by 0251 |
| [0055](0055-files-are-claimed.md) | A file belongs to a submission, or it is rubbish | accepted; its *collector that removes the bytes of the files it read as unclaimed* and its *claim that throws when it matches fewer files than it names* superseded in part by 0270; its *collected after a day*, counted from the offer whatever a saved draft named, superseded in part by 0271 |
| [0056](0056-agents-get-the-checks.md) | An agent gets the checks, not just the API | accepted |
| [0057](0057-the-audit-log-records-reads.md) | The audit log records reads, and never the data | accepted; extended by 0279, which made a change of access, appended after the fact and not named here, commit its row with it |
| [0058](0058-a-breaker-per-destination.md) | A breaker per destination, and a way to replay what died | accepted |
| [0059](0059-proof-of-work-not-a-captcha.md) | Proof of work, not a captcha service | accepted; its sweeper started whether or not challenges are handed out, by 0268; signed whole and for one form, by 0310; its *Unset is a supported state* as it applied to a start of the image superseded in part by 0329 |
| [0060](0060-documentation-is-checked.md) | Documentation claims are checked by tests, not by care | accepted |
| [0061](0061-tiptap-over-the-closed-grammar.md) | A TipTap editor over the closed grammar, not instead of it | accepted; the editor told what changes after it is made by 0304 |
| [0062](0062-a-draft-carries-its-own-key.md) | A draft carries its own key | accepted; the draft sweeper it named as the token's bound, which did not exist, delivered by 0271 — a bound on what the token reads, not on what it writes |
| [0063](0063-a-compose-file-for-the-published-image.md) | A compose file for the published image, and no default version | accepted; its bare-key spelling of the challenge secret superseded in part by 0329 |
| [0064](0064-an-object-store-behind-the-same-interface.md) | An object store behind the same interface, and our own signer | accepted |
| [0065](0065-a-widget-is-authored-not-registered.md) | A widget is authored, not registered | accepted |
| [0066](0066-a-widget-may-be-configured.md) | A widget may be configured, and `datagrid` stays one | accepted |
| [0067](0067-a-temporal-answer-is-one-fixed-width-string.md) | A temporal answer is one fixed-width string | accepted; its one width per type and its "never a fractional part", for a field that declares a `precision`, superseded in part by 0238 |
| [0068](0068-a-row-keeps-its-own-state.md) | A row keeps its own state | accepted |
| [0069](0069-contributions-under-a-cla.md) | Contributions under a CLA | accepted |
| [0070](0070-a-code-is-an-arrangement-not-a-field.md) | A code is an arrangement, not a field | accepted |
| [0071](0071-a-scanner-is-supplied-not-built.md) | A scanner is supplied, not built | accepted |
| [0072](0072-a-typeahead-is-a-combobox-over-the-same-answer.md) | A typeahead is a combobox over the same answer | accepted; its active option scrolled into view by 0227 |
| [0073](0073-a-host-element-is-not-a-layout.md) | A host element is not a layout | mechanism superseded by 0079 |
| [0074](0074-a-table-child-may-span.md) | A table child may span | accepted |
| [0075](0075-a-datagrid-is-drawn-not-tabulated.md) | A datagrid is drawn, not tabulated | accepted |
| [0076](0076-an-answer-is-one-of-the-options.md) | An answer is one of the options | accepted |
| [0077](0077-options-may-come-from-a-named-source.md) | Options may come from a named source | accepted; what a source may answer beyond its rows, and what a sourced control says and when, decided by 0177; its guarantee that a stored value was confirmed a member of the source's list, for a field that reads other answers, superseded in part by 0252, which decides what a source is told of them and what `members` is asked with |
| [0078](0078-a-grid-row-is-flat.md) | A grid row is flat | accepted |
| [0079](0079-a-host-is-undone-without-a-stylesheet.md) | A host element is undone without a stylesheet | accepted; the builder's hosts, left boxes, undone by 0174 |
| [0080](0080-a-choice-control-dresses-its-own-states.md) | A choice control dresses its own states | accepted |
| [0081](0081-a-page-absorbs-the-form-it-joins.md) | The first page absorbs the form it is added to | accepted |
| [0082](0082-the-draft-flow-is-demonstrated-in-the-admin.md) | The draft flow is demonstrated in the admin | accepted |
| [0083](0083-a-signature-is-points-or-a-name.md) | A signature is points, or a name | accepted |
| [0084](0084-a-translation-is-authored-not-imported.md) | Extraction is the command; an orphaned message is kept | accepted |
| [0085](0085-a-tag-picker-is-a-widget-and-a-widget-has-a-version.md) | A tag picker is a widget, and a widget has a version | accepted |
| [0086](0086-a-check-is-named-and-answered-elsewhere.md) | A check is named here and answered elsewhere | accepted |
| [0087](0087-a-page-can-be-walked-past.md) | A page can be walked past, and its questions go with it | accepted; how its answers stay out of the submission is 0246 |
| [0088](0088-spec-3-freezes-with-four-constructs.md) | Spec 3 freezes with four constructs, not one | accepted |
| [0089](0089-a-page-is-unwrapped-into-its-neighbour.md) | A page is unwrapped into its neighbour, not onto the top level | accepted |
| [0090](0090-a-check-defaults-to-the-server.md) | A check defaults to the server, and the page says which default it gets | accepted |
| [0091](0091-a-second-builder-is-a-binding.md) | A second builder is a binding, not a second builder | accepted |
| [0092](0092-publishing-declares-what-it-opened.md) | Publishing declares what it opened, and declaring is optional | accepted; its comparison, made before the write rather than in it, made good by the write in 0266 |
| [0093](0093-a-rule-follows-the-path-it-reads.md) | A rule follows the path it reads, by splicing spans the parser reports | accepted; extended by 0322 |
| [0094](0094-the-second-builder-reaches-parity.md) | The second builder reaches parity, and the drop geometry is shared rather than copied | accepted |
| [0095](0095-one-schema-two-renderers.md) | One schema, two renderers, on one page — and an engine may be told its id namespace | accepted; the playground showing both renderers at once superseded in part by 0308 |
| [0096](0096-two-builders-one-session.md) | Two builders over one session, and a package that could not be imported | accepted |
| [0097](0097-a-publish-may-warn.md) | A publish may warn, because refusing would break the reader contract | accepted; extended by 0236 |
| [0098](0098-the-cla-is-checked-in-the-repository.md) | The CLA is checked in the repository, not by a bot with a token | accepted; extended by 0284, which adds Dependabot to the machines |
| [0099](0099-coverage-is-reported-per-package-and-never-gated.md) | Coverage is reported per package, and gated nowhere | accepted |
| [0100](0100-a-pane-boundary-is-dragged.md) | A pane boundary is dragged, and the row's template is a custom property | accepted |
| [0101](0101-a-control-is-operable-without-a-theme.md) | A control owns what it needs in order to work; a theme owns how it looks | accepted |
| [0102](0102-what-jsdom-cannot-see-is-checked-in-a-browser.md) | What jsdom cannot represent is checked in a real browser, and not with screenshots | accepted; its *not screenshots* narrowed by 0277, which reads pixels against a number or a picture of the same run, and never against a kept baseline; extended by 0281, whose module reads the site's layout, and by 0283, whose module reads the documentation's |
| [0103](0103-a-theme-editor-edits-what-a-theme-declares.md) | A theme editor edits what a theme declares, discovered from its stylesheet | accepted |
| [0104](0104-spec-4-opens-with-a-widget-not-a-type.md) | Spec 4 opens with two widgets and a property, not a type | accepted |
| [0105](0105-templates-are-documents-with-examples.md) | Keep templates as documents with executable examples and an independent gallery | accepted |
| [0106](0106-one-shell-for-every-page-of-the-site.md) | One shell for every page of the site, and the two pages are compared in a browser | accepted |
| [0107](0107-layout-text-is-read-in-the-engines-locale.md) | Layout text is read in the engine's locale, and the suite can mount in one | accepted; the renderers' own words, left English here, decided by 0171 |
| [0108](0108-the-diff-reports-everything-that-changed.md) | The diff reports everything that changed, and never answers nothing | accepted |
| [0109](0109-an-ai-edit-is-reviewed-before-it-lands.md) | An AI edit is reviewed before it lands, and a stale one is refused | accepted; the stand-in model superseded by 0160; MCP's refusal, made by MCP a round trip before the write, handed to the server by 0264, whose own read-to-write window 0266 closes |
| [0110](0110-a-form-is-checked-against-examples.md) | A form is checked against examples, and the runner is published | accepted |
| [0111](0111-a-scenario-panel-names-what-stopped-holding.md) | A scenario panel names what stopped holding, and the scenarios are the host's | accepted |
| [0112](0112-the-mcp-server-says-what-its-tools-do.md) | The MCP server says what its tools do, answers in structure, and ships the order of operations | accepted |
| [0113](0113-a-theme-is-written-in-reading-order.md) | A theme is written in reading order, and something fails when it is not | accepted |
| [0114](0114-the-builder-speaks-the-authors-language.md) | The builder speaks the author's language, from one catalogue both builders read | accepted |
| [0115](0115-a-library-writes-nothing-to-its-hosts-console.md) | A library writes nothing to its host's console | accepted; the gate it found missing for `pnpm lint` added by 0225, which runs no `no-console` |
| [0116](0116-what-a-builder-says-is-decided-once.md) | What a builder says after a command is decided once, and checked for English left behind | accepted |
| [0117](0117-the-arrangement-pane-offers-the-same-in-both-builders.md) | The arrangement pane offers the same things in both builders | accepted |
| [0118](0118-an-editor-is-handed-its-language.md) | An editor is handed its language, and the two list editors have one shape | accepted |
| [0119](0119-a-sentence-in-builder-core-comes-from-the-catalogue.md) | A sentence in builder-core comes from the catalogue, and the compiler is asked | accepted |
| [0120](0120-a-sessions-language-is-fixed-for-its-lifetime.md) | A session's language is fixed for its lifetime, as an engine's locale is | accepted |
| [0121](0121-the-specs-words-are-translated-beside-it.md) | The spec's words are translated beside it, keyed by the English it writes | accepted |
| [0122](0122-a-validator-error-has-a-code.md) | A validator error has a code, and a builder translates it by that code | accepted |
| [0123](0123-the-builder-reads-right-to-left.md) | The builder reads right to left, and the bundler is told the browsers it is for | accepted |
| [0124](0124-a-theme-preset-is-the-patch-read-back.md) | A theme preset is the patch, read back through the editor's own rule | accepted |
| [0125](0125-a-mask-stores-what-was-typed.md) | A mask stores what was typed, and one function decides where a character lands | accepted |
| [0126](0126-an-option-may-carry-a-picture.md) | An option may carry a picture, shown only where it can be seen | accepted; an address with `/\` refused since 2026-12-26 |
| [0127](0127-a-condition-nests-one-level.md) | A condition nests one level, compares by the field's kind, and asks before it reads | accepted |
| [0128](0128-a-form-says-why-a-field-is-hidden.md) | A form says, rule by rule, why a field is hidden now | accepted; rows without a verdict superseded by 0147 |
| [0129](0129-a-row-rule-is-written-in-the-row.md) | A rule on a field in a repeater row is written in the row's scope | accepted |
| [0130](0130-each-file-is-its-own-upload.md) | Each file is its own upload, and belongs to its row rather than its control | accepted; its words, English here, decided by 0171 |
| [0131](0131-an-upload-is-scanned-before-it-is-kept.md) | An upload is scanned before it is kept, and refused when it cannot be | accepted |
| [0132](0132-material-draws-what-it-has-an-equivalent-for.md) | Angular Material draws what it has an equivalent for, and is held to the same fixtures | accepted; changed by 0325 |
| [0133](0133-the-angular-starter-is-the-builder-and-the-form.md) | The Angular starter is the builder and the form, side by side | accepted |
| [0134](0134-the-versions-it-says-are-the-versions-it-runs.md) | The versions formancy says it supports are the versions it runs | accepted; extended by 0256, which holds the lowest Node to what every package the engine and the server install declares |
| [0135](0135-a-block-is-a-field-with-its-rules.md) | A block is a field with its rules and its words, and the host keeps it | accepted |
| [0136](0136-the-angular-page-runs-the-starter.md) | The Angular page runs the starter, and dates what it says about others | accepted; comparison reversed by 0141, changed by 0320 |
| [0137](0137-a-paged-forms-layout-is-drawn-a-page-at-a-time.md) | A paged form's layout is drawn a page at a time | accepted |
| [0138](0138-a-ranking-stores-the-order-chosen.md) | A ranking stores the order chosen, starts empty, and is put in order with buttons | accepted; its words, English here, decided by 0171 |
| [0139](0139-a-matrix-answers-one-question-per-row.md) | A matrix answers one question per row, and stores the rows answered | accepted |
| [0140](0140-spec-4-freezes-with-the-two-types-it-opened-for.md) | Spec 4 freezes with the two types it was opened for, and nothing opens version 5 yet | accepted; version 5 opened by 0194 |
| [0141](0141-the-angular-page-compares-with-no-other-product.md) | The Angular page compares formancy with no other product | accepted; extended to all documentation by 0188 |
| [0142](0142-the-angular-starter-is-dressed-in-materials-tokens.md) | The Angular starter is dressed in Material's tokens, and loads the face they name | accepted |
| [0143](0143-the-workbench-dresses-every-part-a-builder-draws.md) | The workbench dresses every part a builder draws | accepted |
| [0144](0144-one-mark-and-the-sites-favicon-is-it.md) | One mark, and the site's favicon is it | accepted |
| [0145](0145-a-version-for-everything-a-document-can-say.md) | A version for everything a document can say | accepted |
| [0146](0146-a-drop-between-two-nodes-is-read-from-where-they-were-drawn.md) | A drop between two nodes is read from where they were drawn | accepted |
| [0147](0147-a-rule-in-a-repeater-row-is-explained-row-by-row.md) | A rule in a repeater row is explained row by row | accepted |
| [0148](0148-the-arrange-surfaces-marks-follow-the-dom.md) | The arrange surface's marks follow the DOM, not its own render | accepted |
| [0149](0149-a-material-date-keeps-the-platforms-calendar-button.md) | A Material date keeps the platform's calendar button | accepted |
| [0150](0150-every-field-an-arrangement-places-names-itself.md) | Every field an arrangement places names itself on the preview | accepted; the placed group decided by 0151 |
| [0151](0151-a-group-placed-whole-is-drawn-as-its-fields.md) | A group placed whole is drawn as its fields | accepted |
| [0152](0152-a-merged-branch-is-deleted.md) | A merged branch is deleted | accepted |
| [0153](0153-a-file-is-received-by-one-request-at-a-time.md) | A file is received by one request at a time | accepted |
| [0154](0154-the-website-makes-no-request-to-any-other-site.md) | The website makes no request to any other site, and a browser gate says so | accepted; extended by 0234, and by 0283, which gives the documentation faces of its own |
| [0155](0155-the-object-store-is-timed-on-its-silence.md) | The object store is timed on its silence, not on the whole request | accepted |
| [0156](0156-a-proxy-is-trusted-by-its-address.md) | A proxy is trusted by its address, and by nothing else | accepted |
| [0157](0157-a-models-turn-can-be-stopped.md) | A model's turn can be stopped, and an unreachable model is not a document that failed | accepted; the playground’s stand-in dialog superseded by 0160; a pane going away stopping a run the host holds superseded in part by 0163 |
| [0158](0158-a-model-may-decline.md) | A model may decline, and a decline ends the run after one turn | accepted; the playground’s stand-in dialog superseded by 0160 |
| [0159](0159-a-proposal-is-checked-against-the-forms-examples.md) | A proposal is checked against the form's examples before it lands | accepted |
| [0160](0160-a-person-carries-the-models-turn.md) | On the website a person carries the model's turn, and the relay is decided once in builder-core | accepted; a refused second turn ending `unreachable` superseded by 0162; a turn living as long as the prompt pane, and a turn found waiting taking the focus to Copy, superseded by 0163; the pane's one sentence about what leaves, for every request, superseded by 0167 |
| [0161](0161-a-model-translates-only-what-is-missing.md) | A model translates only what is missing, answers with the catalogue file, and is reviewed message by message | accepted; the run ending with its review part, for a run the host holds, superseded in part by 0164 |
| [0162](0162-an-example-is-drafted-from-what-the-author-said.md) | An example is drafted from what the author said, judged by the engine, and kept one at a time | accepted; leaving Fields stopping the prompt pane's run in the playground superseded by 0163; a draft living as long as its part and its session, for a run the host holds, superseded in part by 0164 |
| [0163](0163-a-models-run-belongs-to-the-host.md) | A model's run belongs to the host, and outlives the pane that asked | accepted; the translations pane's run and the drafting part's not being carried superseded in part by 0164 |
| [0164](0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md) | A translation is held for its language, and a draft for its form | accepted |
| [0165](0165-a-deployments-model-is-asked-through-its-server.md) | A deployment's model is asked through its server, and the server writes the briefing | accepted; its limit counted per process superseded by 0170; `GET /model`'s `404` for a deployment with no model superseded by 0183 |
| [0166](0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md) | A deployment keeps a form's examples, and runs them at publish | accepted |
| [0167](0167-the-relay-says-what-each-request-carries.md) | A request to a model names its kind, and the relay pane says what that kind carries | accepted |
| [0168](0168-the-log-is-built-from-a-list-of-fields.md) | The server keeps a log, and a line is built from a list of fields | accepted; a `500` answering with the error's message, which it left, decided by 0172 |
| [0169](0169-a-response-is-stored-once.md) | A response is stored once, under the id it was handed | accepted |
| [0170](0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md) | A limit is counted once, in the database every replica shares | accepted; a file's bytes, which it left without a limit, limited by 0172; its connections asking for their isolation level as they start, and refusing an address giving that or its timeout another value, by 0267 |
| [0171](0171-the-renderers-words-are-the-forms-language.md) | The renderers' own words are in the form's language, from one catalogue both renderers read | accepted |
| [0172](0172-a-5xx-says-nothing-of-what-was-thrown.md) | A 5xx says its status and nothing of what was thrown; an id a `uuid` column cannot hold names no row | accepted; a value a `text` column cannot hold, which it left a `500`, decided by 0173; an error thrown while a reply's headers were written, and a fault answered under a 4xx, decided by 0175 |
| [0173](0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md) | A NUL character names nothing, and a body with one is refused | accepted |
| [0174](0174-the-builders-hosts-take-no-part-in-layout.md) | The builder's hosts take no part in layout, and the two builders are measured part by part | accepted |
| [0175](0175-a-name-goes-into-a-header-encoded.md) | A name goes into a header encoded, and an error's reply drops a header that cannot be written | accepted |
| [0176](0176-the-npm-token-is-a-secret-of-the-npm-environment.md) | The npm token is a secret of the `npm` environment, which only release tags reach | accepted; the token the fallback to trusted publishing since 0230 |
| [0177](0177-a-source-may-say-its-list-goes-on.md) | A source may say its list goes on, and a sourced control says only what the person can act on | accepted; its active option scrolled into view by 0227 |
| [0178](0178-the-rooms-palette-is-published.md) | The admin's palette is published, and the admin imports it like anybody else | accepted |
| [0182](0182-a-list-is-filled-row-by-row.md) | A scenario fills a list row by row, and a path that is not one answer says what it is | accepted; `errors` and `visible` at a list's own path, which it refused, let through by 0184 |
| [0183](0183-no-model-is-an-answer.md) | A deployment with no model says so in a 200, not a 404 | accepted |
| [0187](0187-the-sbom-describes-what-a-consumer-installs.md) | The SBOM describes what a consumer installs, and is checked before anything is published | accepted; made and checked by two jobs, by 0309 |
| [0188](0188-the-documentation-names-no-other-product.md) | The documentation names no other form product | accepted |
| [0189](0189-every-answer-has-the-shape-its-type-says.md) | Every answer has the shape its type says, and the format says it once | accepted; a computed result of another shape left unwritten over what the field held, superseded in part by 0251 |
| [0190](0190-a-form-has-a-type.md) | A form has a type, printed from the table the engine enforces | accepted |
| [0191](0191-an-error-is-said-not-coded.md) | An error is said, not coded, and the catalogue says it | accepted |
| [0192](0192-a-field-can-be-copied-and-its-kind-changed.md) | A field can be duplicated with its rules, and its kind changed with what still applies | accepted |
| [0193](0193-a-submission-is-read-back-in-words.md) | A submission is read back in words, through the version it was made on | accepted |
| [0194](0194-spec-5-opens-with-a-fields-description.md) | Spec 5 opens with a field's description, for a batch that lands together | accepted |
| [0195](0195-a-field-says-what-its-answer-is-for-autofill.md) | A field says what its answer is, for autofill, from a list without passwords or cards | accepted |
| [0196](0196-a-placeholder-is-an-example-never-the-label.md) | A placeholder is an example of the answer, never the label | accepted |
| [0197](0197-a-default-is-where-something-fresh-starts.md) | A default is where something fresh starts, and the field checks it as an answer | accepted |
| [0198](0198-a-rule-says-its-own-message.md) | A rule says its own message, in the form's language, for its code on its field | accepted |
| [0199](0199-an-option-can-be-chosen-only-on-its-own.md) | An option can be chosen only on its own, and one function ticks it | accepted |
| [0200](0200-options-can-be-shown-in-a-shuffled-order.md) | Options can be shown in a shuffled order, chosen once by the engine, and the answer keeps the written one | accepted |
| [0201](0201-spec-5-freezes-with-the-batch-it-opened-for.md) | Spec 5 freezes with the batch it was opened for, and nothing opens version 6 yet | accepted; version 6 opened by 0238 |
| [0202](0202-other-please-specify-is-a-command.md) | "Other, please specify" is a builder command, composed from what the format has | accepted |
| [0203](0203-a-limit-is-counted-while-typing.md) | A field with a limit counts while somebody types, and speaks only when they pause | accepted |
| [0204](0204-answers-can-be-checked-before-they-are-sent.md) | The answers can be checked before they are sent, in words, from one list | accepted; a question nobody answered having no line, superseded in part by 0214 |
| [0205](0205-a-summary-link-goes-to-its-questions-page.md) | An error summary's link goes to its question's page | accepted |
| [0206](0206-a-forms-responses-are-summarised-by-question.md) | A form's responses are summarised question by question, for the version they answered | accepted; counting in the browser, superseded in part by 0223, and drawing the summary above the submissions by 0302 |
| [0207](0207-a-versions-document-can-be-read.md) | A version's document can be read by its number, so older submissions are read through it | accepted |
| [0208](0208-the-published-javascript-carries-no-jsdoc.md) | The published JavaScript carries no JSDoc, and core's budget is a gate | accepted |
| [0209](0209-the-image-carries-githubs-build-provenance.md) | The image carries GitHub's build provenance, as the documents said it did | accepted |
| [0210](0210-a-disabled-field-has-nothing-to-operate.md) | A field a rule disables has nothing in it a person can operate, over every type and widget | accepted |
| [0211](0211-every-id-a-field-names-is-drawn.md) | A tag picker is one control, and every id a field names is drawn | accepted |
| [0212](0212-a-signatures-box-says-what-its-field-says.md) | A signature's typed box carries what its field says, and is named after it | accepted |
| [0213](0213-a-host-can-take-a-person-to-a-question.md) | A host can take a person to a question, by the function the summary and the review use | accepted |
| [0214](0214-the-review-names-a-question-left-unanswered.md) | The review names a question left unanswered, from the walk a submission read back takes | accepted |
| [0215](0215-a-list-of-ticks-draws-its-sources-rows.md) | A list of ticks draws its source's rows, as tick boxes or as a tag picker | accepted |
| [0216](0216-a-computed-answer-is-read-not-operated.md) | A computed field with no read-only control is drawn as its answer in words | accepted; a computed repeater, superseded in part by 0218; a computed choice from a source said by its stored value, superseded in part by 0258 |
| [0217](0217-what-no-form-runs-leaves-the-engine-barrel.md) | What only an author's tools run leaves the engine's barrel, for `@formancy/core/authoring` | accepted |
| [0218](0218-a-computed-repeater-is-the-rules-row-by-row.md) | A repeater a computed rule writes is the rule's, row by row | accepted |
| [0219](0219-focus-follows-a-row-a-person-adds-removes-or-moves.md) | Focus follows a row a person adds, removes or moves | accepted |
| [0220](0220-a-full-repeater-says-so.md) | A full repeater says so where its Add button was | accepted |
| [0221](0221-a-field-with-no-control-is-reached-at-its-sentence.md) | A field drawn with no control is reached at the sentence that says why | accepted |
| [0222](0222-submissions-are-listed-a-page-at-a-time.md) | A form's submissions are listed a page at a time, from where the last page ended | accepted |
| [0223](0223-responses-are-summarised-on-the-server.md) | A form's responses are summarised on the server, and the admin reads them a page at a time | accepted; reading every submission, superseded in part by 0224 |
| [0224](0224-a-summary-is-counted-a-response-at-a-time.md) | A summary is counted a response at a time, and the server reads a page of them at once | accepted |
| [0225](0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md) | The four formancy repositories lint and format by one set of rules, published here as `@formancy/code-style`, and CI fails a change that breaks either | accepted; Formancy Health and Formancy Data pin the package exactly from 0.12.0, so a rule is changed here |
| [0226](0226-a-pattern-is-analysed-as-it-runs.md) | A pattern is analysed as it runs, from the one definition of how it runs | accepted |
| [0227](0227-the-row-arrowed-to-is-scrolled-into-view.md) | The row arrowed to in a typeahead's list is scrolled into view, the page with it if it must | accepted |
| [0228](0228-an-expression-can-be-asked-to-be-reproducible.md) | An expression can be asked to be reproducible, and then reads neither the clock nor a random source | accepted |
| [0229](0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md) | A compiled program says which functions it calls and where its arithmetic is not exact | accepted; extended by 0255, whose calls say the type of each argument they are handed |
| [0230](0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md) | Every package trusts the release workflow, in the `npm` environment, to publish it | accepted; not yet used by a release, 0.19.0 included; set again on the day of a tag, and asked for by the release, since 0318 |
| [0231](0231-a-variable-may-be-declared-by-member.md) | A variable may be declared by member, and is then read one member at a time | accepted |
| [0232](0232-the-website-keeps-nothing-in-a-browser-the-privacy-notice-does-not-name.md) | The website keeps nothing in a browser the privacy notice does not name | accepted |
| [0233](0233-a-host-may-add-content-under-a-field.md) | A host may add content of its own under a field, inside the field's wrapper | accepted |
| [0234](0234-the-website-is-served-under-a-policy-for-each-section.md) | The website is served under a content security policy for each of its sections, which the build writes and the browser gate serves it under | accepted; changed by 0320 |
| [0235](0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md) | A date and time in a condition is the instant its author chose, written as every answer is | accepted; extended by 0236 |
| [0236](0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md) | A date or time compared with text not written as its answers are is named at publish, not refused | accepted; extended by 0238, which refuses such a comparison on a field with a precision, and corrects its `has()` for a field at the top |
| [0237](0237-a-host-may-add-content-beside-a-fields-control.md) | A host may add content of its own beside a select's or a typeahead's box, on the box's line | accepted |
| [0238](0238-a-time-or-an-instant-declares-its-precision.md) | A time or an instant declares its precision, and every answer to it has that width | accepted |
| [0239](0239-spec-6-freezes-with-the-property-it-opened-for.md) | Spec 6 freezes with the property it was opened for, and nothing opens version 7 yet | accepted; version 7 opened by 0249 |
| [0240](0240-a-computed-rule-depends-on-the-fields-it-reads.md) | A computed rule depends on the fields it reads, not on their top-level names | accepted; extended by 0250, which allows one loop, two suggestions reading each other |
| [0243](0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md) | Every page of the site's own build is sent as static HTML, and the browser takes it over as it was sent | accepted; extended by 0281, whose two notices the same step writes and no script takes over |
| [0246](0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md) | A skipped page's answers are left out of what is stored, not out of what is judged | accepted |
| [0247](0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md) | A pass runs again over an answer a hiding cleared, at most once more for each place a rule runs | accepted |
| [0248](0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md) | A list a rule hides as the form opens is given its first rows when it is shown | accepted |
| [0249](0249-a-field-can-suggest-a-value-until-somebody-answers-it.md) | A field can suggest a value until somebody answers it, and spec 7 opens for it | accepted; its refusal of two suggestions reading each other, and its field released for good, superseded in part by 0250; its first-pass residual superseded in part by 0251, which closes it |
| [0250](0250-two-suggestions-that-read-each-other-are-a-pair.md) | Two suggestions that read each other are a pair, the one loop a form may have | accepted |
| [0251](0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md) | A computed rule that cannot be worked out holds nothing | accepted |
| [0252](0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md) | A list from a source can be told the answers it depends on | accepted; its choice left standing when the answers that narrowed it change superseded in part by 0253 |
| [0253](0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md) | A choice is cleared when a person changes an answer its list reads | accepted |
| [0327](0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md) | Enter takes only a row that was found for the text in the box | accepted |
| [0254](0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md) | A number field shows grouping and places, and stores the number | accepted; changed by 0325 |
| [0325](0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md) | A number is typed in a box of text, and Enter sends a form that stands in a `<form>` | accepted; changed by 0326 |
| [0326](0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md) | A number in the builder is written with a point, and text that is none changes nothing | accepted |
| [0255](0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md) | A double becomes an exact decimal, and rounding takes a mode | accepted |
| [0256](0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md) | The lowest Node is one every package the engine and the server install declares | accepted; the image at the floor superseded by 0257, which runs it on an exact 22 at its digest |
| [0257](0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md) | The image runs an exact Node 22 at its digest, the newest when it was pinned | accepted; the line and its tie to `verify` superseded by 0259 |
| [0258](0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md) | A form can be opened read-only, and viewing it writes nothing | accepted |
| [0259](0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md) | The image runs an exact Node 26, the active LTS, and the node job runs the server on it | accepted; its CI and release on 22 superseded by 0285, which runs them on 26; extended by 0284, under which a pull request offers the image's next Node 26 on the same Alpine |
| [0260](0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md) | A document's rules are compiled once and shared by every engine | accepted |
| [0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md) | A rule can ask who is filling the form in, and a host that cannot say is refused | accepted; `@formancy/server` composing no roles and so refusing every document that calls `hasRole`, superseded in part by 0263; the playground's starter not demonstrating it, superseded in part by 0265 |
| [0262](0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md) | A rule can withdraw an option, and a value already chosen stays | accepted; `@formancy/server` refusing such a document for want of roles, and the admin's fill pane building its engine with none, superseded in part by 0263 |
| [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md) | The server asks the deployment for the sender's roles, and hands the browser the same list | accepted |
| [0264](0264-mcps-server-tools-are-tested-against-the-real-server.md) | MCP's server tools are tested against the real server, and send the key, and the version an edit was based on, where the server reads them | accepted; the server's window it left open closed by 0266 |
| [0265](0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md) | The playground is viewed as somebody, and another viewer is another pair of engines | accepted; the pair of engines superseded in part by 0308 |
| [0266](0266-a-publish-moves-a-form-only-from-the-version-it-read.md) | A publish moves a form only from the version it read, and one overtaken starts again from a fresh read | accepted; its level, named on the publish's transaction alone, superseded in part by 0267, which has every connection the server writes on ask for it as it starts — held now only where that request reaches PostgreSQL and nothing sets the level after it |
| [0267](0267-the-servers-connections-start-at-read-committed.md) | The server's connections start at `READ COMMITTED`, so a database's default level changes no answer | accepted; its check reading only the driver's merge superseded in part by 0331 |
| [0331](0331-an-address-that-names-another-isolation-or-timeout-is-refused-on-postgres-js-4-4.md) | An address that names another isolation or timeout is refused on postgres.js 4.4 | accepted |
| [0268](0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md) | What the server runs beside its routes is started by one function, which the image and a host both call | accepted |
| [0269](0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md) | Spec 7 freezes with the rule kinds, properties and calls it gained, and nothing opens version 8 yet | accepted |
| [0270](0270-the-collector-takes-a-file-before-it-removes-its-bytes.md) | The collector takes a file before it removes its bytes, and a claim that finds it taken is refused | accepted; its *a file is taken a day after it was offered, whether or not a saved draft names it* closed by 0271; its two first starts at once both starting corrected by 0272, which makes every start take turns |
| [0271](0271-a-saved-draft-holds-its-files-and-a-draft-expires.md) | A saved draft holds the files it names, and a draft expires | accepted |
| [0272](0272-starts-that-make-the-schema-at-once-take-turns.md) | Starts that make the schema at once take turns | accepted |
| [0273](0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md) | A product page is dated by its own reading, and a daily check compares the release it names with its module's latest | accepted; its *from the page formancy.ai serves* narrowed by 0278, which reads the release from the page's file here and compares the served page with it only where it can be read |
| [0274](0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md) | An upgraded database checks a form's access as a new one does, and a start that cannot add the check is refused | accepted |
| [0276](0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md) | CodeRabbit reviews a pull request and decides nothing | accepted |
| [0277](0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md) | Pixels are compared with a number or with a picture of the same run, never with a kept baseline | accepted |
| [0278](0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md) | A product page's release is read from its file here, and the page formancy.ai serves only where it can be read | accepted |
| [0279](0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md) | A change of a form's access is audited with what it replaced, in the same commit | accepted |
| [0281](0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md) | The site's pages share one shell, one content edge and one spacing scale | accepted |
| [0283](0283-the-documentation-takes-the-sites-accent-and-faces-and-a-wide-table-scrolls-in-a-named-box.md) | The documentation takes the site's accent and faces, and a wide table scrolls in a named box | accepted |
| [0284](0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md) | Dependabot opens the pull request for a dependency's advisory, and merges nothing | accepted; its week's wait superseded for the image's Node by 0285 |
| [0285](0285-ci-the-release-and-the-image-run-node-26-and-the-lowest-a-host-may-run-stays.md) | CI, the release and the image run Node 26, and the lowest a host may run stays | accepted |
| [0286](0286-the-release-signs-with-a-cosign-it-names-and-stays-on-2-until-3-has-signed-without-a-key.md) | The release signs with a Cosign it names, and stays on 2 until 3 has signed without a key | accepted |
| [0287](0287-a-pass-of-the-collector-goes-past-a-file-the-store-refuses-and-stops-once-refusals-have-taken-a-minute.md) | A pass of the collector goes past a file the store refuses, and stops once refusals have taken a minute | accepted |
| [0288](0288-a-translated-text-is-reworded-in-place.md) | A translated text is reworded in place, and its other languages keep their words | accepted |
| [0289](0289-every-command-of-a-tree-has-a-button.md) | Every command of a tree has a button, and the legend is where it stands | accepted |
| [0290](0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md) | The validator is compiled from the schema rewritten to be checked once, and the published schema stays as it is | accepted |
| [0291](0291-the-server-serves-the-admin.md) | The server serves the admin, at `/admin/`, unless it is told not to | accepted |
| [0292](0292-the-room-is-light-and-has-one-accent.md) | The room is light and has one accent, under the names it had | accepted |
| [0293](0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md) | The server says which answered questions a form no longer asks, in their words | accepted |
| [0294](0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md) | One match says which field is which, and a draft's answers follow it | accepted |
| [0295](0295-the-name-is-a-trademark-and-one-page-says-what-may-be-done-with-it.md) | The name is a trademark, and one page says what may be done with it | accepted; changed by 0321 |
| [0296](0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md) | A form has three places in the admin, and what concerns the server stands outside it | accepted; its *nothing asks before the page itself is closed*, and that Try it shows the published form and no other, superseded in part by 0301 |
| [0297](0297-what-was-begun-in-the-admin-outlives-the-session.md) | What was begun in the admin outlives the session it was begun in, and only for the same account | accepted; its *nothing holds the page back* superseded in part by 0301 |
| [0298](0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md) | A new form in the admin is named, starts from a template, and replaces no other | accepted; changed by 0317 |
| [0299](0299-blueprint-has-a-compact-density-that-a-host-chooses.md) | Blueprint has a compact density, that a host chooses and a form does not | accepted |
| [0300](0300-the-renderers-are-driven-by-one-driver.md) | The renderers are driven through the shared suite by one driver | accepted |
| [0301](0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md) | The admin says what came of something where it was done, and asks before work is lost | accepted |
| [0302](0302-responses-are-read-one-by-one-first-and-counted-a-press-away.md) | Responses are read one by one first, and counted a press away | accepted |
| [0303](0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md) | What a form does with somebody at it is held by one set of cases for every renderer | accepted |
| [0304](0304-a-hosts-editor-is-told-what-changes-by-one-call-it-may-leave-out.md) | A host's editor is told what changes, by one call it may leave out | accepted |
| [0305](0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md) | The Vue renderer is single-file components, bound to the engine by computed refs | accepted |
| [0306](0306-publishing-says-first-what-it-comes-to.md) | Publishing says first what it comes to | accepted |
| [0307](0307-a-host-says-which-of-its-buttons-under-a-field-is-the-main-one.md) | A host says which of its buttons under a field is the main one | accepted |
| [0308](0308-the-playground-draws-one-form-and-a-switch-says-with-what.md) | The playground draws one form, and a switch says with what | accepted |
| [0309](0309-a-release-is-published-by-a-job-that-runs-nothing-of-a-dependencys.md) | A release is published by a job that runs nothing of a dependency's | accepted; its `release` job is four since 0318 |
| [0310](0310-a-challenge-is-signed-whole-for-one-form.md) | A challenge is signed whole, for one form | accepted |
| [0311](0311-a-document-is-nested-a-hundred-levels-at-most.md) | A document is nested a hundred levels at most | accepted |
| [0312](0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md) | A rule writes its pattern out, and it is analysed | accepted |
| [0313](0313-a-list-holds-at-most-a-thousand-rows.md) | A list holds at most a thousand rows | accepted |
| [0314](0314-the-rules-of-a-form-share-one-budget-a-pass.md) | The rules of a form share one budget a pass | accepted |
| [0315](0315-a-response-is-kept-as-the-answers-to-its-form.md) | A response is kept as the answers to its form | accepted |
| [0317](0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md) | A new form asks for its language first, and what is to do in it stands apart from what is good to know | accepted |
| [0318](0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md) | npm is asked to take the release's own identity, and what signs, pushes and publishes is a job each | accepted |
| [0319](0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md) | A question that is added is on the form, and dragging says that it can be done | accepted; extended by 0322 |
| [0322](0322-a-rule-follows-a-column-it-reads-through-its-list.md) | A rule follows a column it reads through its list | accepted |
| [0323](0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md) | A validate rule about a group is asked, and `required` on one is not offered | accepted |
