# 0253 — A choice is cleared when a person changes an answer its list reads

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0252](0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)'s
  *a choice is not cleared when the answers that narrowed it change, not yet*, which left whether
  and when a choice is cleared to a decision of its own: this one
- **Verified by:**
  - **`packages/core/src/dependent-answers.test.ts`**, *a person changing an answer a list reads*:
    the answer chosen cleared at the top, from a read field in a group, only in the row whose own
    country changed, and in every row when the answer read is outside the rows; a town chosen from
    the canton's list cleared in the same write as the canton, whichever order the document
    declares the three in; a country emptied clearing what was chosen under it, and an emptied
    canton, which a control writes as `null`, left as it is with the town under it; a list of ticks
    cleared by a change of the ticks it reads and not by a new list of the same ticks; a region
    keyed `countryRegion` cleared by a change of `country`; a canton in a row a write adds past the
    end of an empty list; and a required canton showing `required` once the form has been
    validated. Each failed against the engine before. The town declared before its canton fails
    against a clearing that goes once round the lists in document order, the emptied canton against
    one that takes out `null` as a choice, and the region against one that decides what a write
    holds by the text its path begins with. The row past the end threw a `TypeError` in this change
    as first written, which read the gap the write leaves in the list as a row.
  - The same file, *a choice off the screen is cleared too*: a canton on another page of the
    wizard, one hidden by a rule that keeps what it hides, and a required one disabled by a rule,
    which is then reported `required`. Each fails against the engine before, which cleared nothing,
    and passed against this change as first written, which already cleared wherever the choice is;
    so each was run against an engine that clears only a choice shown, enabled and on the page the
    person is on, and failed.
  - The same file, *a write clears nothing*: written as it was; holding the choice as well — a
    group, a row, the list and the whole form; a change a `computed` or a `suggest` rule makes to
    the answer read; a pair the form opens with, in the browser and on the server, whatever it
    holds; and a row added, moved or removed. Each passed against the engine before, which cleared
    nothing, so each was run against an engine that does what it refuses, and failed: the first
    against answers compared by identity, the second against a clearing that ignores what the write
    holds, the third against rules' writes going through a person's write, the fourth against a
    clearing that judges the pair as the form opens, and the last against a clearing on every
    change of the store, compared place by place, which fails the rules' case and the holding case
    too.
  - The same file, *the write and what it clears are one change*: no engine listener sees the new
    country beside the old canton, the canton's own listener is told, and a form with a rule runs
    one pass. It failed against the engine before, and against one that sets the value and then
    clears in a second change.
  - **`packages/core/src/replay.test.ts`**, two forms the walks take by random roads: a canton, a
    town and a stop chosen from lists the answers before them narrow, the stop's from a region a
    rule computes, the canton hidden by a rule and read by a fee and a requirement, walked from
    drafts too; and rows whose lists read their own row's country and ticks and a zone outside the
    rows. `select` and `selectboxes` join the answers a walk gives, a value no list offers and an
    emptied one among them. Every form agreed at 300 runs and once at 4,000, measured 2026-12-12.
    Against an engine whose rules' writes clear as a person's do, the first form fails, shrunk to a
    stop chosen and a box ticked: the replay, computing the region from nothing as it opens, cleared
    the stop the browser sent. Against one that judges the pair as the form opens, both fail.
  - **`packages/spec/src/options-reads-errors.test.ts`**, *sourced lists that read one another*: two
    that read each other, three in a ring and two in one row refused at each entry that closes the
    loop, with the loop named in the sentence. Each failed against the validator before, which
    accepted them. A chain that does not come back, one list reached twice in it, is accepted, and
    fails against a check that refuses any entry naming a list that reads anything and against a
    walk that takes a list reached twice for a loop; the ring fails against one that finds only a
    pair, and the row against one that leaves row entries out.
  - **`packages/core/src/scenarios.test.ts`**, *the changes an example makes are written as a person
    writes them, in the order written*: the country then the canton keeps the canton, and the canton
    then the country does not. It passed against the runner before, which writes in the order
    written, and fails against one that writes them in the order of their keys.
  - **`packages/react/src/options-reads.test.tsx`** and **`packages/angular/src/options-reads.test.ts`**,
    deliberate near-copies by case name ([0033](0033-one-suite-n-drivers.md)), *empties the answer
    chosen when a person changes an answer its list reads, and asks with the new one*: a country
    chosen, a canton chosen from its list, the country changed, and the canton's control shows
    nothing chosen while the next search is told the new country. Each failed against the engine
    before, with Zürich still selected. And *names a stored answer once…*, which this change left
    passing for the wrong reason — a country written alone now clears the canton, and a value
    nobody holds is named by nobody — now writes the country and the canton in one write.
  - **`apps/playground/src/two-renderers.test.tsx`**, *empties the point chosen when the area
    changes, in both renderers*, which failed against the engine before, with Bern Bahnhof still
    named under the box.
  - **Not in `@formancy/conformance`.** A fixture is JSON, and a source is a deployment's function a
    fixture cannot carry; the drivers mount no sources, and a sourced control with none draws a
    sentence where its control would be. The engine's cases above and the near-copies hold the
    renderers instead.

## Context

[0252](0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md) let a list from a source
read other answers — the cantons of the country chosen, the rooms of the row's building — and asked
again when one changed. It left the answer chosen where it was. A canton chosen under Switzerland
stayed the field's answer when the country became Germany: the control offered Germany's cantons
around an answer that was none of them, the person found out at submission, where a source reading
the answers refused it with `option`, and where an adapter ignores the answers nobody found out at
all. Cascading selects clear the dependent; a form that does not is one a person has to distrust.

Three things constrain where it is done. Two renderers draw every control, and one decision
implemented in each is the divergence [0091](0091-a-second-builder-is-a-binding.md) exists to
prevent. The server replays what the browser sent from a value handed over, never through
`setValue`, and computes every computed field from nothing as it opens, so a clearing that
followed every change would happen there too, on answers the browser never cleared. And the engine
does not talk to sources: it cannot know what the new list holds, only that what it reads changed.

## Decision

**When a person changes an answer that a sourced list reads, the engine clears the answer chosen
from that list, in the same change.** A person's change is a write through `setValue`, which is what
a control's typing and choosing become.

- **A change is a change of what the source is told**: the answers `optionsAnswers` works out for
  the list's own place, before the write and after it, compared by content with
  `sameOptionsAnswers` — the functions both renderers and the server already use (0252). The same
  value written again changes nothing and clears nothing; a changed one clears even a choice the
  new list may still hold.
- **Only a person's write clears.** A `computed` or `suggest` rule's write, a pass, a value handed
  over — a draft, a prefill, the server's replay — and a row added, moved or removed clear nothing.
  The browser sends what it holds after clearing, and the server judges that, so the replay agrees
  with the browser by construction.
- **A write that holds the choice clears nothing there**: a group, a row, a list or the whole form
  written at once, as a host restoring a draft writes it, supplies the choice with the answer.
- **It cascades.** Clearing the canton changes what the town's list reads, so the town is cleared
  in the same write, until nothing more changes; every comparison is against the form as it was
  before the write.
- **In rows, a list reads its own row**, as 0252 resolves it: a row's canton is cleared when that
  row's country changes, and every row's when a country outside the rows does.
- **Nothing chosen is nothing to clear**: a list holding `null`, an empty string or no ticks is left
  as it is.
- **Wherever the choice is.** A list on another page of the wizard, hidden by a rule that keeps what
  it hides, or disabled by a rule is cleared as one in front of the person is. A stale choice is
  stale wherever it sits, and one kept out of sight would be submitted, or shown again, under an
  answer it was not chosen for.
- **Lists that read one another are refused.** Under this clearing two lists that read each other
  clear each other: choosing the arrival clears the departure, choosing the departure again clears
  the arrival, and through their controls the two can never both be answered. So the validator
  refuses an entry that closes such a loop, directly or through other lists, as
  `optionsReads.cycle`, at each entry that closes it and naming the loop, in English, German and
  French. [0250](0250-two-suggestions-that-read-each-other-are-a-pair.md) lets two suggestions that
  read each other stand, as a pair, for a reason a list does not have: a write to one fills the
  other from it, converted, so the figure typed last stands and the other follows it, where a
  cleared list is emptied and nothing fills it.
- **One write, one change**: the value and every clearing land in one transaction, so a listener
  and the rules see the new country without the old canton, never beside it, and the cleared
  control is told as any field a write reaches is.

It lives in `packages/core/src/persons-write.ts`, which holds what a person's write does that no
other write does — the suggestions it releases (0249) and the choices it clears — and `setValue`
hands to it once the engine has let the write through.

## Consequences

**What it buys.** The list a control offers and the answer it holds agree as a person fills the
form in, in both renderers by one implementation. Where the control is in front of the person, they
see the choice go the moment its list changes: the control empties, and a required one says so once
the form has been validated, rather than at submission. The server never clears, so what it judges
is what the browser sent.

**What it costs.**

- **A choice still on the new list is cleared too.** The engine knows that what the list reads
  changed, not what the source answers for it, so a canton offered under both countries, or a room
  number every building has, is cleared and has to be chosen again.
- **A host that prefills by `setValue` field by field, the choice first and the answer it reads
  after, loses the choice**: the second write changes what the list reads and clears the first. A
  host prefilling passes `initialValue`, which nothing clears; or writes the answer read before the
  choice; or writes both in one write, a group or the whole form.
- **So does an example that writes them in that order.** `runScenarios` writes an example's
  `changes` through `setValue` in the order written, which was already its contract and already
  mattered to a pair of suggestions (0250): an example writing the canton before the country ends
  with no canton. `Scenario.changes`, the briefing a model drafting examples reads and the page for
  agents say to write the answer a list reads first; the order is kept rather than chosen by the
  runner, since an example that changes the country after the canton describes what a person can
  do.
- **A choice off the screen goes unseen.** A list on another page, hidden by a rule that keeps what
  it hides, or disabled by a rule is cleared where the person cannot see it happen; they meet the
  empty control when they reach it, or when it is shown again. **A required list a rule disables is
  left empty and fails `required`**, so the form cannot be sent, until the rule enables it and
  somebody chooses again. And *a disabled field keeps its answer*, which the schema said of the
  `disabled` rule, has this exception, which its description now says.
- **A change a rule makes does not clear.** A list reading a computed or a suggested field keeps its
  choice when the rule's answer changes, and so does one reading a field a rule hides and clears:
  0252's state, where the server refuses it at submission if its adapter reads the answers, and
  nothing does where it ignores them. A list that must follow a rule's answer reads what the rule
  reads instead.
- **A choice is gone for good.** Changing the country back does not bring the canton back.
- **Every write is a transaction now, and goes round the lists until a round clears nothing.** A
  round works out what the source is told twice, before the write and after it, for each place — in
  every row — of each list reading answers that holds a choice. A write that clears nothing takes
  one round, so a keystroke in any field of a form with such a list pays one full round whether or
  not it changes what a list reads; a cascade takes a round for each step and one more, up to its
  depth and one, each over every place still holding a choice. A form with no list reading answers
  loops over nothing.
- **`@formancy/core` grows by 0.221 kB**, to 18.911 kB brotli of its 19 kB, which leaves 0.089 kB,
  measured 2026-12-12: 18.908 kB as the clearing first landed, and 0.003 kB more once a gap in a
  list was passed over rather than read as a row, less a check the schema already makes.
  `@formancy/spec` grows by 0.067 kB, to 20.146 kB,
  with the refusal of a loop and its sentence. `engine.ts` does not grow: `setValue`'s body moved to
  `persons-write.ts` with the clearing.

**What it forecloses.** A list that keeps its choice across a change of what it reads, short of a
host writing both in one write; and two lists that read each other.

## Alternatives considered

**Keep the choice and let the server refuse it** — 0252's state. The person learns at submission,
from an error on a field whose control still showed the stale choice, and where the adapter ignores
the answers the stale choice is stored.

**Clear only when the source says the value is no longer offered.** It keeps a choice that is still
valid, which is the first cost above. But it is asynchronous, so the form holds the stale choice
until the source answers; it is the renderers' to do, since the engine does not talk to sources,
and so two implementations of one decision (0091); and a source that pages cannot say a value is not
on its list, only that its first page does not hold it.

**Clear on every change of what a list reads, a rule's included.** The replay computes every
computed field from nothing as it opens, so a list reading one was cleared there, a choice the
browser had sent and stored: the replay property found exactly that against such an engine. A
list reading a computed answer would be judged by another value on the server than in the browser.

**Clear in each renderer, when the control sees its answers change.** Two implementations of the
same decision, which nobody would notice disagreeing until one did; and a host writing through the
engine, with no control drawn, would not clear at all.

**Clear on any write to a field a list reads, without comparing.** A control that writes back what
it holds — on blur, on a re-render — would empty a choice a person had just made.

**Clear only what a person can see.** It keeps the promise that the control empties in front of
them, and keeps a stale choice out of sight instead: on the next page, behind a hiding that keeps
its answer, or in a control a rule has locked, to be submitted or shown again under an answer it was
not chosen for. And what is on screen is the renderers' to know, which a write in the engine does
not read.

**Let lists read one another and clear only one way**, the list declared later, say. Which list
empties would then follow the document's order rather than what the person changed, and the list
they had just chosen from could be the one emptied.

**Write an example's changes in an order of the runner's choosing**, the answers lists read first.
The order written is the runner's contract, and the one a pair of suggestions reads; and an example
that changes the country after choosing the canton describes something a person can do, with the
outcome a person would get.

**Judge the pair as the form opens.** A draft saved before the lists existed, a prefill, and the
body the server replays would lose answers nobody changed, and the replay would store another
answer than the browser sent.
