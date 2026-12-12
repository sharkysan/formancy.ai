# 0252 — A list from a source can be told the answers it depends on

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Amends:** [0077](0077-options-may-come-from-a-named-source.md)'s guarantee, which said a value
  was confirmed a member of the source's list; it is now confirmed a member of the list for the
  answers the field reads, where the deployment's `members` reads them
- **Verified by:**
  - **`packages/spec/src/options-reads.test.ts`**: where an entry is read for a reader at the top,
    in a group, in a row and from a group inside the row, and that a row of another repeater is
    nowhere; the answers keyed as the document writes them, a field nobody answered left out and an
    empty string kept, `{}` for no reads, an entry with no row to read left out without being read,
    the object frozen, `__proto__` an own key; and when two sets of answers are the same. It failed
    with the module missing.
  - **`packages/spec/src/options-reads-errors.test.ts`**: every refusal at its pointer, with its own
    code — a path no field has, a group, a repeater, a static field, the field itself at the top and
    in a row, a field in the rows of a repeater the reader is not in, from the top and from another
    repeater's row — and every acceptance: a field at the top, in a group, on a page, in the
    reader's own row and in a group in that row, on a list of ticks. Beside them the version gate,
    `optionsReads` without an `optionsSource` as `shape.required`, on a radio as an unknown
    property, empty, too long or repeating as a shape error, and six paths that are not data paths
    as `shape.dataPath`. Twenty-two of its cases failed before the module existed, and the six bad
    paths fail without the `dataPath` mapping in `structural-errors.ts`.
  - **`packages/react/src/options-reads.test.tsx`** and **`packages/angular/src/options-reads.test.ts`**,
    deliberate near-copies by case name ([0033](0033-one-suite-n-drivers.md)): the search told the
    answers keyed as written, `{}` for a field reading nothing, each row its own row's building, a
    changed answer asking again and aborting the search in flight, nothing asked again when a read
    field is touched, set to what it held or a field not read changes, and a stored value named once
    with the answers as they were and not again when one changes. Five of the six failed in each
    before the renderer told the answers; *asks nothing again* fails in each against a store that
    hands out a new object for every change of a read field.
  - **`packages/server-core/src/options-membership.test.ts`**, *a source told the answers its field
    reads*: each answer found with what its field reads in its own row, `members` asked once for each
    source and each set of answers, once for two fields told the same answers listed in another
    order, a room of another building refused with `option` at the row that carried it, and an
    adapter ignoring the answers accepting it, as before. Four failed before the walk worked the
    answers out, with three cases above them that now expect `answers: {}` on every sourced answer.
  - **`apps/playground/src/two-renderers.test.tsx`**, *offers only the points in the area chosen, in
    both renderers*, which fails with `optionsReads` taken out of the starter; and
    **`apps/playground/src/demo-capabilities.test.ts`**, where the demo's source told an area
    offers that area's points and told none, or one cleared, offers every point, which fail against
    a source that ignores the area or reads a missing or a cleared one as an area.
  - **`apps/docs/src/options-sources-page.test.ts`**, *names every field react hands a source*, and
    angular, which read `OptionsRequest` from each renderer's source and failed until the page's
    table named `answers`.
  - **`packages/builder-core/src/properties.test.ts`**, *a select and a list of ticks get the answers
    their source is told as a list of paths*, which failed while a list of `$ref` strings was offered
    as a line of text.

## Context

A list from a source often depends on another answer: the cantons of the country chosen, the rooms
of the building named in the same row. A source was told `kind`, `source`, `path`, `query`,
`values`, `locale`, `limit` and `signal`, and nothing of the other answers, so it could not narrow.

A host could get there only by reading the engine from inside its own `resolve`, which breaks in
three places. Nothing asked again when the country changed, since a control's search follows its own
query and nothing else, so the list on screen was the old country's until somebody typed. The server
has no engine to read: `members(values)` was asked about the values alone and checked them against
the whole list, so a canton of another country, chosen and then left standing when the country
changed, was stored as a member — the guarantee [0077](0077-options-may-come-from-a-named-source.md)
states, kept to the letter and missed in intent. And which answers a list depends on was written in
the host's code twice, browser and server, where nothing could see whether the two agreed: the
divergence [0091](0091-a-second-builder-is-a-binding.md) exists to prevent.

## Decision

**A sourced `select` or `selectboxes` may carry `optionsReads`, the data paths of the other answers
its source is told**, in spec version 7: each written as a rule's `target` is — `country`,
`address.country`, `sites[].building`. **Every request to the source carries `answers`**, an object
keyed by each entry exactly as the document writes it, holding what that field holds for the
requesting field's own row; a field nobody has answered is left out, one answered and emptied again
is told what it holds — `null`, for a cleared select or number box — and a field that reads nothing
is told `{}`. The nth `[]` of an entry takes the nth row index of the reader's own path, so an entry
may name a field outside every repeater or one in a repeater enclosing the reader, and nothing else.

**One function resolves an entry and one works the answers out**, `optionsReadPath` and
`optionsAnswers` in `@formancy/spec`, and the React renderer, the Angular renderer and the server
all call them. Not in `@formancy/core`, which both renderers read too, because its 19 kB budget has
0.31 kB left and the spec barrel has no budget to break.

**The search follows the answers; the names do not.** A change to what a read field holds asks the
source again, debounced as a keystroke is, and aborts the search in flight. A change that leaves
every answer as it was — a field touched, or set to the value it held — asks nothing, because each
renderer keeps the object it last handed out while every answer in it is the same value. A `labels`
request carries the answers as they are when it is asked and is not asked again when they change: a
stored value is named the same whatever the list is narrowed by.

**The server asks `members(values, answers)`**, with the answers worked out by `optionsAnswers` from
the value the replay judged, once for each source and each set of answers, grouped by their
canonical form. An adapter that reads them refuses a value outside the narrowed list with the same
`option` code as before; one that ignores them checks against its whole list, as before the argument
existed.

**The document says which answers, never what the source does with them.** It names paths; the
narrowing is the deployment's query.

The validator refuses an entry naming no field, a group, a repeater, a static field, the field
itself, or a field in the rows of a repeater the reader is not in, each under a code of its own; a
path that is not a data path; an `optionsReads` without an `optionsSource`, on any other type, empty,
over its ceiling or repeating an entry; and the property in a document declaring a version below 7.

**The guarantee 0077 states, amended:**

> A `select` or `selectboxes` with `optionsSource` stores values that the deployment's own source
> confirmed were members, for the answers its `optionsReads` names as they were submitted, at the
> instant the submission was accepted — or, where the deployment's `members` ignores those answers,
> members of its whole list; or, where it supplied no `members` function, that nothing checked at
> all.

## Consequences

**What it buys.** A list narrowed by another answer, in both renderers and on the server, with the
narrowing written once, in the deployment's own query, and which answers it reads written once, in
the document, where a builder shows it, the validator checks it and every reader resolves it by the
same function. The browser's search and the server's check ask the source the same question, so a
value is checked against the list the person was shown. A repeater of rows in one building still
asks `members` once.

**What it costs.**

- **A choice is not cleared when the answers that narrowed it change, not yet.** A canton chosen
  under Switzerland stays the field's answer when the country becomes Germany; the list offers
  Germany's, and the person finds out at submission, where a source reading the answers refuses it
  with `option`. Clearing it would need the renderer to know that a value is no longer offered,
  which only a search for it could say, and a list that is paged cannot say it at all.
- **An adapter that ignores `answers` keeps today's check**, against its whole list, and accepts a
  canton of another country. Nothing makes an adapter read them, and the port's second argument is
  optional to read, which is how existing adapters keep compiling and keep working.
- **`members` is asked once for each set of answers**, where it was once for each source: fifty
  rows in fifty buildings are fifty queries, which were one.
- **A read field that is typed into asks the source again as it is typed**, debounced as the
  search is: a room list reading a free-text building asks once per pause in the typing.
- **A name that depends on the answers is not asked again.** A source whose same code means another
  thing under another country shows the name it gave when the value was first named.
- **The two declarations of `OptionsRequest` gain a required member**, so a host that builds a
  request itself, in a test, has to give `answers`; and each entry `sourcedAnswers` returns carries
  `answers`. A host's `resolve` and `members` compile unchanged.
- **The spec barrel grows by 0.564 kB**, to 19.870 kB brotli, and React's by 0.289 kB, to
  17.100 kB, both measured 2026-12-12; `@formancy/core` does not move, at 18.690 kB.
- **Adding or removing `optionsReads` is reported as a lossy change to the field** by
  `diffSchemas`, by its rule for a property it has no direction for. Removing it widens the list
  and loses nothing; the report over-warns rather than under-warns.
- **An `optionsReads` without an `optionsSource` is now said as `shape.required`**, by mapping the
  schema's `dependentRequired` keyword, which also turns a rule's `message` without a `code` from
  ajv's English sentence into the same translated code.

**What it forecloses.** The document describing what the narrowing is — a filter, a parameter
name, a query — and a field reading another row than its own.

## Alternatives considered

**Filtering on the client**: the source answers every row, and the control drops those another
answer rules out, by a predicate in the document. A source exists for a list too long to send whole,
and once it pages, a page filtered after the fact says `more` about rows nobody will see; the
control would narrow on data the person cannot see, which 0077 refused; and the server would need
the same predicate to check what was stored.

**The source reads the engine itself**, through the `path` it is already told. It works in the
browser and nowhere else: no search is asked again when the country changes, the server's `members`
has no engine to read, and which answers a list depends on lives in host code twice, where nobody
finds out when the two disagree.

**A template in the source's name**, `cantons?country={{ data.country }}`. The name stops being a
name and becomes an address, which 0077 refused for a frozen document, and the template is a small
language with its own escaping, still needing every rule above for rows.

**Top-level keys only.** Simpler, and it misses the case that asked for this: the rooms of the
building in the same row, and any field in a group. A rule's target is a path grammar authors
already write and the validator already knows.

**Asking for the names again when an answer changes.** A stored value's name does not depend on
what the list is narrowed by, so it would be a request per change whose answer is already on screen.
