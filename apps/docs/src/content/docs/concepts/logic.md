---
title: Logic and expressions
description: How conditional visibility, computed values and validation are written in CEL, and why the engine refuses some forms outright.
---

Behaviour lives in the `logic` section as a flat list of rules. Each names the
field it applies to; order does not matter, because evaluation order comes from
what depends on what.

```jsonc wrap=false
{
  "logic": {
    "rules": [
      { "target": "canton",   "kind": "visible",  "cel": "country == 'CH'" },
      { "target": "subtotal", "kind": "computed", "cel": "price * qty" },
      { "target": "reason",   "kind": "required", "cel": "vip == true" },
      { "target": "qty",      "kind": "validate", "cel": "qty == null || qty <= 100.0",
        "code": "tooMany", "message": "We take orders of up to 100 at a time." }
    ]
  }
}
```

## The kinds a field's rule can be

| Kind | While the expression is true |
| --- | --- |
| `visible` | the field is shown |
| `disabled` | the field is greyed out but keeps its answer — unless a person changes an answer its [list from a source](/docs/concepts/options-sources/) reads, which clears it as on any field |
| `required` | the field is required, on top of any fixed `required` |
| `computed` | the result is written into the field, and nothing else writes it ([below](#a-computed-field-is-read-only)) |
| `suggest` | the result is written into the field in a new form until somebody answers it, spec 7 ([below](#a-suggested-value-is-the-persons-once-they-answer)) |
| `offered` | the field's option named by `option` is on offer; while false it is withdrawn from what can be newly chosen, and a value already chosen stays, spec 7 ([below](#an-option-a-rule-withdraws)) |
| `validate` | *false* means the field carries the error named by `code` |
| `check` | it has no expression: a function of yours says what is wrong with the answer ([below](#asking-somebody-else-check)) |

A field may carry one rule per kind — two visibility rules would have no defined
winner, and silently picking one is worse than refusing. `validate` is the
exception: each is an independent check, so a field can have as many as it needs.
`offered` is one rule per option: a field can withdraw two options by two rules, each
with its own condition, and not one option by two.

## A rule about a whole group

A `validate` rule may be about a **group**, for what is a question about all of it: that one of two is answered, or that an end is not before its beginning.
On `contact`:

```json
{ "target": "contact", "kind": "validate", "code": "reachable", "message": "Give us a phone number or an email address.",
  "cel": "(has(contact.phone) && contact.phone != null && contact.phone != '') || (has(contact.email) && contact.email != null && contact.email != '')" }
```

What is wrong is said at each question of the group that is shown, since a group has no place of its own to say it, and goes from all of them once it is
mended. **Where the group is hidden, or each thing in it is, the rule is not asked**, as a rule on a hidden question is not. Where only a text or a hidden
answer is left, it is asked and said there, where nobody can mend it: show such a rule's questions, or let it pass while they are hidden.

The rule is asked of a group nobody has touched as well, and one that cannot be worked out refuses, so ask with `has(...)` first: `has(contact.phone)`, and for a group in a
group `has(trip.stay) && has(trip.stay.from)`. A rule that compares two answers lets an empty one pass. On `stay`, or on `stay.until` alone:

```
!has(stay.from) || stay.from == null || !has(stay.until) || stay.until == null || stay.until >= stay.from
```

:::caution[Required asks for nothing on a group]
`"required": true` on a group or a page asks for nothing, and neither does a `required` rule about a group: it could mean one of the questions, or each of them. The builder does not offer
it, and a publish warns of it. Mark the questions that have to be answered, or write a rule as above. **Through `0.19.0` a `validate` rule about a group is not asked either**
([0323](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)).
:::

## What a rule says

A `validate` rule's `code` is what the field carries and a submission's report holds — a word
for machines. What the person reads is the rule's `message`: text, or a reference into the
catalogue, said in the form's language under the field and in the error summary, and for the
same code when the server sends it back. Say what would be accepted, not only that something
is wrong.

A message needs a `code`, and no other rule on the field may share it. A rule without a message
has its code said as it is written, so give every rule a person can fail one. The builder asks
for it before it adds the rule. Spec version 5
([0198](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0198-a-rule-says-its-own-message.md)).

## Rules inside repeater rows

Target a row member and the rule runs once per row, with two extra names in
scope: `item` (the row) and `index` (its position).

```jsonc
{ "target": "items[].lineTotal", "kind": "computed", "cel": "item.price * item.qty" }
{ "target": "items[].qty", "kind": "validate", "cel": "item.qty == null || item.qty > 0.0",
  "code": "notPositive" }
```

Errors land on the instance that failed — `items[1].qty` — not on the template.

Target the repeater itself — `items`, without the brackets — and the rule is about the rows
as a whole. A `validate` rule reads them as a list, `size(items) <= 3`, and its error lands on
`items`; `required` asks for at least one row; `visible` and `disabled` take the rows with the
repeater. The repeater's own `minItems` and `maxItems` are checked the same way, with the
codes a `selectboxes` reports for the same questions, and a renderer offers no add button
past `maxItems` and no remove button at `minItems`
([0184](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md)).
Where the add button was, a full repeater says so, *No more can be added: 3 at most.*, in a
status region a screen reader hears as it fills
([0220](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0220-a-full-repeater-says-so.md)).

## A computed field is read-only

Only its rule writes a computed field. A value typed into it, set on it with
`setValue` or handed in with the form — a resumed draft, a prefill, and on the
server the request body — is not kept, so what is stored is always what the rule
wrote. While the expression cannot be evaluated — an input it reads is empty,
or not a number yet — or its result is not an answer the field holds, the field
is empty: what the rule wrote before is removed rather than kept, and the rules
after it in the same pass read it empty. So a total empties while an input it
reads is empty, and fills again once the input is answered. That is what keeps
the screen and the server in agreement: the server's replay of a submission
works out every computed value again from the answers sent, and holds nothing
where it cannot, so a value kept in the browser would be one the server never
stores, and a rule reading it would judge by another value there
([0251](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)).
For a total that counts an empty input as nothing, say so in the rule:
`(qty == null ? 0.0 : qty) * 10.0`.

A form opened read-only to show a stored record is the one exception. It runs no computed rule, and
a computed field shows the value stored for it — what the rule wrote when the record was stored, not
what it makes of the answers now, so a date written as `today()` is the day the record was made, not
the day it is read. A record stored without its computed values shows them empty. The rules that
decide what is drawn still run there over the stored answers, with the viewer's clock where they
ask for one
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

A rule reading a computed field reads it empty while it is, as on a form nobody
has touched yet. `total > 100.0` cannot be evaluated then, and a `visible` rule
that cannot be evaluated shows its field, as
[What it tolerates at runtime](#what-it-tolerates-at-runtime) says: a field
hidden while the total was 50 is shown again once the quantity is emptied, and
asked for if it is required. Where it should stay hidden while there is no
total, say so: `total != null && total > 100.0`. In a branch a rule hides and clears, a
computed field keeps nothing from one answer to the next, so there it is empty,
and read empty
([0247](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)).

The field snapshot says so with `computed` and `readOnly`, and every renderer draws the text,
paragraph, number, date, time and date-and-time controls with `readonly`, which
leaves the value in the tab order and announced as read-only. Not `disabled`:
that would take it out of the tab order and grey out a number somebody is meant
to read.

**Every other control is drawn as the field's answer in words**, in one read-only text box
labelled by the field. That covers a tick box, a choice, a list, a ranking or a matrix, a rating, a
slider, a typeahead or a tag picker, rich text, a file, a signature, and a text box with a
scanner. A computed tick box reads *Yes* or *No*, a choice its option's label, and a list the
labels joined as the language joins them. Nothing in it can be ticked or chosen, so the screen
never shows an answer the form does not hold. A control a host registers for the field's path still
draws it
([0216](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0216-a-computed-answer-is-read-not-operated.md)).
A computed choice whose options come from a source is said by the source's name for what is
stored, asked for once and never searched, and a key the source does not name is said as stored
([0258](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

A rule may compute a whole repeater, its expression returning the rows. Each field in its rows is
then the rule's too: drawn read-only, or as its answer in words, with no button to add, remove or
move a row
([0218](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md)).
A row whose values are of more than one type needs `dyn()`, since a map literal is typed by its
values: `[{'drug': dyn('A'), 'given': dyn(true)}]`.

What this does not do:

- **A list from a source that reads a computed field keeps its choice when the rule's answer
  changes.** A person's change of an answer a list reads clears the choice made from the list, and a
  rule's change does not, since the server's replay works out every computed value again and would
  clear there what the browser sent
  ([0253](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
  The same holds for a suggested field. A list that should follow the rule reads what the rule
  reads instead; [lists from a source](/docs/concepts/options-sources/) has the rest.
- **No shipped theme styles a read-only box differently** from one that takes
  typing. If yours should look like a result rather than a question, style
  `[readonly]`.

## A suggested value is the person's once they answer

A `suggest` rule, new in spec version 7, first released with 0.15.0, fills its field with the expression's
result and keeps it up to date with what it reads — until somebody answers the field. From the
first value written there, typed, chosen or set with `setValue`, the rule leaves it alone, even
when that value is the one it suggested and even when it is empty. Writing a group whole answers
every field in it, and writing the whole form, `setValue([], …)`, every field there is. The field is not read-only: it is a question with an answer already in it.

```jsonc
// A day, not an instant: `today()` is midnight UTC, written whole a date field would not take it.
{ "target": "visited", "kind": "suggest", "cel": "string(today()).substring(0, 10)" }
{ "target": "badgeName", "kind": "suggest", "cel": "fullName" }
```

**Only a new form is filled.** A form opened from a value handed in — a resumed draft, a prefill,
and on the server the request body it replays — keeps what it was handed, with nothing suggested
into it, so the server stores the answer the browser sent and does not suggest one of its own. A
value the person kept therefore reaches the server, and is stored, as an answer they gave. A field
shown again after its hiding cleared it is filled again, as a default would be, but not while a
value handed over first settles
([0249](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).

**Once a hiding has cleared a field, nothing is suggested into it until it is shown.** Until then
the field is empty, and read empty, because the server's replay would compute nothing there and the
two must agree on what a rule reading it decides. The pass in which the hiding happens — the form's
first pass among them — is the exception: the suggestion is written before that pass's `visible`
rules run, as a default is filled, so the rules of the pass read it before the hiding clears it. The
pass then runs again over the cleared field
([0247](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)),
and every rule decides as the replay does: a rule that can be evaluated over the emptied field from
what it reads, and a computed rule that cannot holds nothing
([0251](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)),
so no computed rule keeps a value worked out from a suggestion the browser never sends, or from a
default in the same branch. A suggestion outside the branch that reads into it keeps what it wrote
from the cleared value, as any suggestion that stops being evaluated does, and a computed field
worked out from that suggestion keeps its value too: a group hidden as the form opens with
`'X123'` as its default, a suggestion copying it and a fee of 60 worked out from the copy store
both. The suggestion is sent as an answer and stored as sent, so the server stores the same, though
nobody gave it. A suggestion's own result that errors, or that is not an answer the field holds, is
not written ([0189](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)).

A suggestion is ordered with the computed rules, so a total computed from a suggested value is
computed after it in the same pass, and a loop through a suggestion is refused like any other, but
one: two suggestions that read each other, below.

What this does not do:

- **It is refused on a field in a repeater's rows**, where whether somebody answered is not kept
  row by row; on a group, a repeater or a static field; beside a `default`, which would fill the
  same new form; and beside a `computed` rule on the field or around it, which would write over
  what was answered.
- **A rule never says a value was suggested.** What is stored is an answer, whoever chose it.
- **A suggestion that stops being evaluated keeps the last value it wrote**, where a computed value
  in its place is emptied. Worked out from a quantity that a hiding then clears, an estimate stays at
  what it was, and is submitted as the person's answer, though nothing it was worked out from is
  sent with it. It is sent, so the server stores what the browser showed; emptying it would take
  away a value the person saw and may have meant to keep.

### Two suggestions that read each other are a pair

Two suggestions, each reading the other's field, are the one loop a form may have: one quantity in
two units, where a person types whichever figure they have and expects the other worked out.

```jsonc
{ "target": "cubic", "kind": "suggest", "cel": "litres / 1000.0" }
{ "target": "litres", "kind": "suggest", "cel": "cubic * 1000.0" }
```

Whichever of the two somebody types a figure into, the other is filled from it — every time, even if
it was answered before: litres typed, then cubic metres, and the litres are worked out from the cubic metres,
over what was typed there. That is the point of a pair, since the figure typed last is the one meant,
and the one exception to an answered suggestion staying the person's. Only one of the two is filled
at a time, so they cannot write each other round; in a new form it is the later of the two in the
model, worked out from the earlier. A write that holds both, to a group around them or to the whole
form, answers both. Two fields of a group are a pair as two at the top level are
([0250](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)).

Anything else in the loop makes it a loop again, refused like any other: three suggestions in a ring,
a suggestion and a computed rule that reads it back, a pair with a longer loop through it, and two
pairs sharing a field.

What a pair does not do:

- **A pair handed in with both values keeps both**, agreeing or not. A resumed draft, a prefill and
  the server's replay fill neither, so two figures that disagree are stored as they were sent. That
  they agree is a `validate` rule for you to write, within whatever rounding the units need.
- **Emptying one field leaves the other at its last conversion**, and that is sent as an answer:
  litres emptied, the cubic metres worked out from them stay. A rule over an empty field cannot be
  evaluated, and a suggestion that cannot be evaluated writes nothing. For the other to be emptied too, have
  each rule suggest nothing for nothing; a plain `null` branch is refused by the type check, and
  `dyn(null)` passes it:

  ```jsonc
  { "target": "cubic", "kind": "suggest", "cel": "litres == null ? dyn(null) : litres / 1000.0" }
  { "target": "litres", "kind": "suggest", "cel": "cubic == null ? dyn(null) : cubic * 1000.0" }
  ```

  In a new form that writes `null` into the later field, where the plain rule leaves it absent.
- **Typing a field with the value it already holds fills the other at the next change**, not at
  once: nothing changed, so no pass runs.

## An option a rule withdraws

An `offered` rule, new in spec version 7, first released with 0.15.0, keeps one of its field's own options
on offer while its expression is true:

```json
{ "target": "delivery", "kind": "offered", "option": "express", "cel": "country != \"DE\"" }
```

While the expression is false, *express* is withdrawn: the field's control leaves it out of what
can be newly chosen — a select's list, a radio group, a list of ticks, a typeahead's matches and a
tag picker's. **A value already chosen stays.** The engine never clears or refuses it, and the
control still lists the field's own value, chosen. Changed, or unticked, it goes, like any option
not on offer; a list of ticks hands the focus of a box that goes to the one beside it, or with none
left to the group. A rule that cannot be evaluated withdraws nothing,
as a `visible` rule that cannot shows its field
([0262](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

`option` names one of the options a dropdown, a radio group or a list of ticks lists itself — not a
row a source provides, nor a ranking's or a matrix's option, which use them all. It is required on
an offered rule and refused on any other. The rule cannot be aimed at a field in a repeater's rows,
where an option would be withdrawn row by row. Its expression may read the clock and `hasRole`, as a
`visible` rule's may, and not `random()`. Both builders write it with the condition editor, as
*Offer an option when*, offer it only on a field with an option left to name, list the options to
pick from by their labels, and name the option beside each rule they list.

An option offered to one viewer and not another reads who is viewing:

```json
{ "target": "status", "kind": "offered", "option": "rejected", "cel": "hasRole(\"admin\")" }
```

A record an administrator rejected then opens for a reviewer showing *Rejected*, and is saved with
it when the reviewer adds a note. **It costs what any call to `hasRole` costs**
([below](#who-is-filling-the-form-in)): the document then needs `roles` wherever it is built, the
server's replay and publish included, although the server never uses what an offered rule decides,
so `@formancy/server` publishes it only when it is given its senders' roles.

`FieldSnapshot.withdrawn` lists the values withdrawn now. A control of your own draws a field's
options through `withoutWithdrawn(options, field)` from `@formancy/core`, as every shipped one does:
every option but the withdrawn ones, except those the field holds.

**It is presentation, not access control.** A withdrawn value set with `setValue`, handed in as a
draft or posted to the server is stored and passes validation, on the server too. A host that must
refuse it refuses it in its own authorisation, which can tell a value changed from one kept; a
`validate` rule saying the same as the offered one cannot, and would refuse the reviewer's note on
the administrator's *rejected*. And the document lists every option, so whoever reads it, or the
browser's copy of it, sees the withdrawn ones too.

## Asking somebody else: `check`

Some answers are right or wrong by what only you know: whether a customer number is assigned, whether an address is
taken. No expression can say, since an expression reads the form and nothing else. A `check` names a function of yours:

```json
{ "target": "customer", "kind": "check", "check": "customer-is-known", "code": "unknown" }
```

You hand it over by that name, and it answers with an error code, or with nothing where the answer is fine:

```ts
import type { DeploymentChecks } from '@formancy/server'

const checks: DeploymentChecks = {
  'customer-is-known': async ({ value }) => ((await customers.has(String(value))) ? undefined : 'unknown'),
}
await createApp(database.storage, { authSecret, checks }) // the server
createFormEngine({ schema, checks }) // the browser, where the rule has it ask
```

**The server asks unless the rule says otherwise**: `runsOn` is `server` where a check does not say, `both` asks on both sides,
and `client` in the browser alone, which stops nobody who sends a response by other means. What your function answers is what
the person reads beside the field, as it is written, so answer with a sentence rather than a word for machines. A form with it is
not sent.

Its target is a field, a list, a column of a list, which is asked about for each row, or a group, which is handed over whole:
whether an address exists is a question about all of it. What is wrong with a group is said at each of its fields.

**It fails closed.** A check that fails, that nobody has handed over, or that the server has waited for five seconds, refuses the
answer with `check_unavailable`: a wrong value that is stored cannot be told from a right one afterwards, and a refusal can be
tried again. The server's log names a check that failed or is missing. A publish names the checks the
server does not have. The published image has none, so a form that needs one is served by a server
[composed from the packages](/docs/start/self-hosting/).

**What was refused is asked about again when the form is refused for it.** A question about two answers is asked when its target
changes and not when the other one does, and a function that was away for a moment is back without anything having changed. So
whoever mends the other answer, or waits, presses Submit twice: the first press asks again.

**The server asks about a response the form itself accepts, and about 500 answers of it at the most.** So your function is handed
nothing of another kind than its field, and nobody can have it asked 25,000 times by sending as many rows. A response with more is
refused with 413, and `checksPerResponse` on `createApp` sets another number.

Every answer is asked about when it changes, once the rules have worked out what follows from it, and so are the answers an engine is
handed, as a draft's. `data` is the form's whole value, with what hidden fields and pages walked past have kept. An
empty answer is not asked about, nor a group in which nobody has answered anything: that is `required`'s question. A box that was
ticked and unticked again is an answer. Nor does what is wrong with a hidden field's answer keep a form from
being sent: one that `clearOnHide: false` keeps is stored as it is, as with every other rule. While an answer is out the field says so (`checking`, and `aria-busy` on its
control), and **`submit()` does not wait for it**: `await engine.settle()` before it where the browser's word matters, and give a
function that may hang a bound of its own there, since `settle()` waits as long as it does. The server
waits its five seconds. Nothing is debounced, so a function that costs something keeps its own timer
([0086](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)).

## Why CEL

Expressions are [Common Expression Language](https://cel.dev), not a JavaScript
subset and not JSONLogic. Four reasons, in order of weight:

1. **It cannot loop.** CEL is non-Turing-complete by construction: no loops, no
   recursion, no user-defined functions, guaranteed termination. That is a
   property of the language, not a sandbox somebody has to keep patching.
2. **It is typed, and checked when you save.** `age > "eighteen"` is refused at
   publish time, with a message for the author.
3. **Its syntax tree names exactly what it reads.** That is what lets the engine
   build a dependency graph and detect cycles *before* anything runs.
4. **It is readable.** `total > 50 && country == 'CH'` survives a code review;
   the JSONLogic equivalent is nested arrays.

## What the engine refuses outright

Compilation happens once, when the engine is built — or, for every engine built
from a prepared form, once when `prepareForm` prepares it
([below](#compiled-once-for-many-engines)) — which is also what the server does
at publish time. A form is **refused**, by whichever of the two compiles it, if:

- an expression does not parse, or references a field that does not exist;
- it returns the wrong type for its kind (`visible` must produce a boolean);
- it calls something its kind does not allow — the list is below;
- the computed or suggest rules form a **cycle**.

That last one matters most. Because dependencies are known before evaluation, a
form where `price` computes from `qty` and `qty` computes from `price` is
rejected when it is saved, with the cycle named — rather than hanging in a
browser somewhere.

A dependency is a field, not the group it is in. A computed field reads the
fields its expression names, and so it may read the other fields of its own
group: `addr.label` computed as `"in " + addr.city` is accepted. What it may not
read is something that holds it. `size(addr)` reads the whole group, the field
being computed included, and `item` the whole row, so a computed field reading
either is refused as a cycle, named by its fields: `addr.label -> addr.label`. A
read waits for every rule that writes what it reads: a field computed from a
list's rows runs after the rules that compute them, wherever the list is, and a
rule writing inside a field another rule computes whole runs after that rule.

A row rule reads its own list one way at the top level and another inside a
group. At the top level a row that reads its list whole reads its own row, so
`lines[].count` computed as `double(size(lines))` is refused, while a row
reading another row by position waits for the member it names, so
`lines[].count` computed as `lines[0].qty * 1.0` is accepted. Inside a group a
row rule may read any list inside a group, or any group, whole, and waits for
none of their rows: `order.lines[].count` computed as `double(size(order.lines))`
is accepted, and so are the row before, `order.lines[index - 1].qty`, the last
row, `index == size(order.lines) - 1`, and another list's count,
`size(order.other)` or `size(other.lines)`. Such a rule runs after the rules on
every top-level field, then in the order the document lists the rules, a rule
another of them waits for moved ahead of it, and reads those rows as that order
leaves them: a member another row rule computes is this pass's value if that
rule comes first and the pass before's if it comes after, and the rule's own
member always the pass before's. So a running total down the rows (below), or a
count of rows whose computed member passes a test, can be a change behind, and
can change if the rules are moved. Every release's code reads such a rule that
way, and it is kept so that the versions published with one go on opening.

Any other loop is refused, at the top level and inside groups alike: a field
outside the rows computed from them and read back into them, a count computed as
`double(size(order.lines))` and read in the rows (read the count in the row
itself instead), a row whose member reads the group in its own row whole, or a
row reading another row's member, so `order.lines[].count` computed as
`index == 0 ? 1.0 : order.lines[0].count + 1.0` is refused.

Before 2026-11-22 a dependency was the field's top-level name. That refused a
group's field reading a sibling and a top-level row reading another by position,
ran a field reading the rows of a list inside a group before those rows were
computed, and accepted those loops: they computed nothing, or values the server's
replay did not store, or, for a count read back into its rows, the right one. A
version published with one no longer opens;
[`MIGRATIONS.md`](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md)
says how to find one.

### Compiled once for many engines

Every engine compiles its document's rules when it is built. Building many over one document — a
server validating a batch of submissions, a list of records each calculated, a review screen per
record — compiles the same rules each time, and that is most of what building an engine costs. Compile
them once with `prepareForm` and hand the result to each engine:

```ts
import { createFormEngine, prepareForm } from '@formancy/core'

const prepared = prepareForm(schema) // throws what createFormEngine would throw for the rules
const engines = records.map((record) =>
  createFormEngine({ schema, prepared, initialValue: record, capabilities }),
)
```

Only the document is shared: its fields and its rules compiled and ordered. The answers, the
capabilities, the locale, `mode` and `readOnly` are each engine's, so one prepared form serves the
browser and the server, a form opened read-only and one opened to edit. Measured on Node 24.21 on
2026-12-14 by
[`packages/core/bench/prepared.mjs`](https://github.com/sharkysan/formancy.ai/blob/main/packages/core/bench/prepared.mjs),
building an engine over a template of five rules took about 0.6 ms, and about 0.05 ms from a
prepared form; over the document of 102 rules the script generates, about 14 ms, and under 0.9 ms
([0260](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).

`prepared` must come from the very object you pass as `schema`. Another object is refused, a copy
equal in every property included, and so is an object `prepareForm` did not make, which in
TypeScript does not compile. **Prepare the
document again when it changes**: one edited in place after it was prepared is still the same
object, so it is not noticed, and an engine built from the old prepared form runs the old rules. A
prepared form holds compiled code, so it lives in memory, in one JavaScript realm: it cannot be
stored or sent to a worker. Without `prepared`, an engine prepares its own.

## What an expression may call

Each kind allows a fixed set of functions, and a form calling anything else is refused when the
engine is built, or when the document is prepared, with the set named in the error. Operators are not on it: arithmetic,
comparison, `&&`, `||`, `? :`, `in` and indexing work in every kind.

| For | Functions | Allowed in |
| --- | --- | --- |
| Lists and presence | `size` `has` `all` `exists` `exists_one` `filter` `map` | every kind |
| Text | `startsWith` `endsWith` `contains` `matches` `lowerAscii` `upperAscii` `trim` `indexOf` `lastIndexOf` `substring` `split` `join` | every kind |
| Conversions | `bool` `int` `double` `string` `dyn` `type` `timestamp` `duration` | every kind |
| The parts of a date handed in | `getFullYear` `getMonth` `getDayOfMonth` `getDayOfYear` `getDayOfWeek` `getDate` `getHours` `getMinutes` `getSeconds` `getMilliseconds` | every kind |
| Money | `dec` `round` `roundSignificant` `divide` | every kind |
| The clock, injected ([below](#nothing-ambient)) | `now` `today` | every kind |
| Who is filling the form in, injected ([below](#who-is-filling-the-form-in)) | `hasRole` | every kind |
| Chance | `random` | `computed` `suggest` |

`random` is the one a kind withholds: a `visible` or `required` rule that flipped on a coin toss
would make a form behave differently each time it was opened, and unverifiable on the server.

**A caller that must get the same answer every time can refuse the clock and chance.** The server works out a rule that
reads them again, with its own ([below](#nothing-ambient)). A program that calls `@formancy/expressions` itself and must give the same
answer for the same values every time, such as a report whose preview has to be the PDF, cannot have that. It compiles with `reproducible: true`, which refuses all three, and `hasRole`, in any kind,
at the call, with the reason in the hint
([0228](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0228-an-expression-can-be-asked-to-be-reproducible.md)):

```ts
compile('total * dec("1.077")', { kind: 'computed', variables, reproducible: true }) // compiles
compile('today()', { kind: 'computed', variables, reproducible: true }) // function_not_allowed
```

It is an option of the compiler, not something a document can say: a form's rules are compiled as
their kind allows. `hasRole` is refused with them: the viewer's roles come from outside the values
handed in, as the clock does, and a program with nothing to capture them in has none to answer by.
A form's replay on the server judges with the roles its deployment supplies, never with any a
browser sent.

**A compiled program says what it calls, and where its arithmetic is not exact.** Beside
`references`, the paths it reads, a `Program` carries `calls`, each function it calls with the
span of the call, and `inexact`, each place it computes through a double, named where the double
is outermost, or divides integers, which drops the remainder
([0229](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md)).
`int(double("4.35") * 100.0)` is an `int` that evaluates to 434; its `inexact` names
`double("4.35") * 100.0`. Both are read from the checked expression, so a value the checker types
`dyn` is named in neither: declare the type of a value that must be exact.

**A caller can declare a variable by member, so each member is checked as its own type.** A
`map` makes every member `dyn` to the checker, so `params.copies + "x"` passes and
`row.amount == dec("1")` is refused. Declared by member, `row.amount` is a decimal, a member the
declaration does not name is refused with the ones it does, and `row` read whole, in a list, a
map, a branch or as the result, is refused as `variable_read_whole`, because it would hand its
members on as `dyn` ([0231](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0231-a-variable-may-be-declared-by-member.md)). When the expression runs, each member is converted as a variable of
its type is, so an int member can arrive as a JSON number and a decimal one as a string:

```ts
const variables = { row: { amount: 'decimal', copies: 'int' }, params: { duplex: 'bool' } }
compile('row.amount * dec("2")', { kind: 'computed', variables }) // compiles, a decimal
compile('row.amont > dec("0")', { kind: 'computed', variables }) // No such key: amont, hint "row declares amount, copies."
compile('[row].size()', { kind: 'computed', variables }) // variable_read_whole
```

The engine does not declare a form's groups or rows this way: their members stay `dyn`, because
refusing what that lets through would make documents that publish today invalid.

**`matches` takes its pattern in quotes**, `code.matches("^[A-Z]{2}$")`, and nothing that is worked out: `code.matches(other)` is refused
as `pattern_not_literal`. How long a regular expression runs is decided by what it says, so publishing looks at each of them, as it does at a
field's `pattern`, and refuses one that can be made to backtrack, and one it cannot read, as `(?i:…)` ([0312](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md)). It looks for the pattern anywhere in the
text, where a field's `pattern` has to fit the whole answer. To look for one answer in another there is `contains`.

A map an expression writes cannot hold the keys `constructor`, `prototype` or `__proto__`: the
CEL library leaves them out of a literal, as a defence of its own, so `{"constructor": item.name}`
is `{}`. A map it reads can — a group or a row with a field keyed `constructor` is read like any
other ([0185](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).

## No function adds up a list

There is no `sum`, no `fold` and no `reduce`. `map` and `filter` make a list, and the only
function that turns one into a number is `size()`, which counts it. `sum(fees.map(f, f.amount))`
is refused when the form is built, and so is every other spelling of a total, so a total over a
repeater's rows cannot be written as one expression. What a form can do instead:

- **Ask the question the total was for.** "Is any fee over the limit" is
  `fees.exists(f, has(f.amount) && f.amount != null && f.amount > 500.0)`, which is what the
  Angular starter's expense claim asks for the same reason.
- **Keep the rows, and add them up where they arrive.** The stored submission holds every row, so
  a webhook's receiver or a report can total them. The form shows no total then.
- **Add the rows up one by one, and cap the repeater at the rows the total names:**

```jsonc
{ "key": "fees", "type": "repeater", "maxItems": 3, "fields": [{ "key": "amount", "type": "number" }] }
```

```jsonc
{ "target": "total", "kind": "computed", "cel": "(size(fees) > 0 && 'amount' in fees[0] && fees[0].amount != null ? fees[0].amount : 0.0) + (size(fees) > 1 && 'amount' in fees[1] && fees[1].amount != null ? fees[1].amount : 0.0) + (size(fees) > 2 && 'amount' in fees[2] && fees[2].amount != null ? fees[2].amount : 0.0)" }
```

The last is the one that shows a total, and **it costs a cap on the rows.** Each row is a term
written out, and under the limit on how large one expression may be, this shape stops at 10 rows.
Every term asks for its row, then for the row's `amount`, then whether it is answered, because a
row the add button made has no `amount` at all until somebody types one: read without the middle
guard, one untouched row stops the whole total, which then holds nothing. Outside a
row rule `has()` cannot take an indexed row, so the guard is `in`.

The cap is the repeater's own `maxItems`, set to the number of rows the total names. The add
button is not offered past it, and a submission with more rows — a draft, a script, a client
that never drew the button — is refused with `maxItems` in the browser and on the server, so no
row is ever left out of the total.

Until 2026-10-18 this page put the cap in a `validate` rule on the total, `size(fees) <= 3`,
because `maxItems` capped nothing and a rule aimed at the repeater was never run. Both are
enforced now ([0184](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md)),
and a form that kept the rule keeps working: it refuses the same fourth row, under the total
rather than on the repeater.

A running total down the rows does not get round it: a row rule that reads `fees` reads its own
row, and the form is refused as a cycle. Inside a group it is not refused, because a row rule
there may read its own list whole, and it is wrong: the row before is read as the pass before left
it, so a total is a change behind in the browser, and the server's replay, one pass from the
answers, stores the first row's and none after it. Every release's code reads it so, and it is kept
only so that versions published with one go on opening; do not write one. Counting characters — a
string per row as long as its amount, joined, and `size()` taken — adds up whole numbers no larger
than the longest string literal an expression may hold, and nothing else. It is a trick and not a
total, and nobody reading the rule would see a sum in it.

A function that adds a list up is not in the format, and adding one costs a spec version; the
[roadmap](/docs/project/roadmap/) says what else it takes.

## A rule that reads a field you removed

The builder keeps these in step: renaming a field, moving it into a group or out of one, or
unwrapping a group, rewrites every rule that reads it: by its own path, `address.city`, by `item.qty` in its row, and through its
list, `items.exists(i, i.qty > 0.0)` or `items[0].qty`. What it cannot follow it refuses, and names the rule: a name that is worked out,
`i["q" + "ty"]`, or a question about a group that is to be unwrapped, `has(item.size)`. **Through `0.19.0` a rule that
reads a column through its list was left as it was**, without a word: look through those of a form whose columns were renamed or moved. A document you write by hand, generate, or have an agent compose has no such help — and a rule reading a path no field provides is the
quietest mistake in the format. In a group or a row it compiles and it publishes, and then it
cannot be evaluated: a field it was to show only sometimes is always
shown, one it was to require is never required, one it was to work out is empty, and where a
`validate` rule asks, every response is refused. A condition that only asks whether the
answer is there, `has(address.gone)`, can be evaluated, and is told no.

How far the format catches it:

| What the rule reads | At publish |
| --- | --- |
| an unknown top-level field — `gone == "8000"` | **refused**, `422` |
| an unknown member of a group — `address.nope` | published, with a **warning** |
| an unknown member of a row — `item.nope` | published, with a **warning** |
| the same, of one row — `items[0].nope` | published, with a **warning** |
| the same, looked for in every row — `items.exists(i, i.nope > 0.0)` | published, with a **warning** |

The first is refused because the engine compiles each rule against the fields that
exist. The others type-check, because a member of a map is dynamic — and they
are the cases that bite, since inside a group the data path (`address.city`) and
the field's own key (`city`) are different things.

The warning comes back on the publish's `201`. It is a warning rather than a
refusal because published spec versions are frozen, and a reader that started
rejecting documents it used to accept would break that contract. If you want it to
be a gate, [Self-hosting](/docs/start/self-hosting/) shows the one-line check.

## What it tolerates at runtime

A half-filled form produces evaluation failures constantly; those are normal
control flow, and the direction of failure is chosen per kind:

- **Metadata fails open.** A `visible` rule that cannot evaluate shows the
  field. Hiding on error would silently swallow whatever the person had typed.
- **Validation fails closed.** A `validate` rule that cannot evaluate cannot
  vouch for the value, so the field is marked invalid. The author sees their
  broken rule instead of bad data getting through.

### Which means an unanswered field needs guarding, and `!= null` is not the guard

Fails-open is the right default and it has a consequence worth knowing before
you write your first rule: **a condition that errors on an empty form shows the
field it was meant to hide, from the start, with nothing to say so.**

Several shapes error, and the worst of them look defensive:

| Condition | On an untouched form |
| --- | --- |
| `!needsVisa` | **errors** — CEL has no `!` for null |
| `address.country == "CH"` | **errors** — the *group* is null, so reading a member of it fails |
| `address.country != null && address.country == "CH"` | **errors** — it still has to read the path to compare it |
| `age > 18.0` | **errors** — CEL has no `>` between null and a number |
| `"gift" in item.tags` | **errors** — in a repeater row an untouched list is null, not `[]` |
| `has(item.tags) && "gift" in item.tags` | **errors** — a row has every key, so `has()` is true and the value is still null |
| `needsVisa != true` | `true` |
| `has(address.country) && address.country == "CH"` | `false` |
| `age != null && age > 18.0` | `false` |
| `item.tags != null && "gift" in item.tags` | `false` |

The pattern: comparing against `null` cannot rescue a read that fails, because
the read happens first. For a top-level field, compare against the value you
mean — `needsVisa != true` rather than `!needsVisa`. For a path inside a group,
test presence with **`has(...)`**, which is the only one of these that answers
rather than failing.

A repeater row is the other way round. The engine presents a row with every key
there and null until answered, so `has()` is always true in a row and answers
nothing; there, **`!= null`** is the guard — `item.tags != null` before `in` or
`size()`, `item.qty != null` before `>`. A list is the case to watch: at the top
level an untouched list is `[]`, and so is a repeater handed `null`, and `"gift" in extras` is simply `false`, while the same condition in a row errors. The builder's condition editor writes these guards
itself.

Both of these shipped in this project's own demo and were found by running it
against an engine rather than by reading it. A `visible` rule that is wrong this
way is invisible precisely because it fails open: the field is simply always
there.

**The builder's condition editor wrote two of these shapes itself** — a comparison
on a field inside a group, and a bound on a number — until 2026-10-09. It now asks
first: `has(...)` before reading into a group, `!= null` before ordering or
searching a value, and a length for a list of ticks, which an empty list does not
have. A rule written by an earlier builder keeps the expression it was written with,
because the expression is what is stored; this table is how to recognise one
([0127](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0127-a-condition-nests-one-level.md)).

**It also wrote a date and time as the author's own wall clock**, in every release
through 0.13.0: `departs > "2026-10-08T10:30"`, which is what its local date-and-time
box holds, compared as text with answers stored in UTC with seconds. Such a rule is
off by the author's offset from UTC, and one using *is* never holds. The editor now
writes the instant the author chose, read in their own zone and written as every
answer is: `departs > "2026-10-08T08:30:00Z"`, from Zurich in October. A comparison
with a date and time you write yourself has the same rule to follow: write the instant
in UTC, with seconds and `Z`. An older rule whose literal has neither is one to remove
and add again
([0235](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)).
A publish names each such rule in a warning, and any rule comparing a date or a time
with text in another shape
([0236](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).

### A time or an instant with a precision

A field with a `precision` ([Schema](/docs/concepts/schema/#a-time-or-a-date-and-time-to-the-second-or-finer))
has answers of one width, `"09:30:00.000"` at precision 3, and text of two widths does not order as
time does: `"2026-10-08T10:34:56.000Z" < "2026-10-08T10:34:56Z"` is `true` for the same instant.
So for such a field **a publish refuses** a rule comparing it with a literal not at its width, or
with a temporal field of another shape, and says what to write instead, which depends on what is
compared:

- **A literal:** write it at the field's width, `"09:30:00.000"`. On a date and time whose literal
  is an instant, comparing both sides through `timestamp()` works too.
- **Two fields of one type:** give both one precision. For a date and time, comparing
  `timestamp(startedAt) < timestamp(endedAt)` works too.
- **A date and a date and time:** different kinds of answer, which compare as text only within one
  kind. Which day an instant falls on depends on a time zone, so there is no expression to copy
  that means "the same day" without choosing one, and the sentence offers none. The instant's first
  ten characters are its day in UTC: an instant late at night in New York is the next day there.
- **A time and either:** different kinds too, and there is nothing to write that compares them;
  compare each with a value of its own kind.

`timestamp()` takes a date and time only. On a time or a date it is an error, and a `visible` rule
that errors shows its field, so the sentence offers it nowhere else. It compares to the millisecond
and no finer: it keeps three digits after the seconds and cuts the rest, so two answers a
microsecond apart compare equal. Where the digits matter, give the fields one precision and compare
them as they are. A field without a precision is warned about instead, as above.

`opens != ""` on such a field is refused too, because an unanswered field holds null, never `""`:
ask `opens != null`, or `item.at != null` in a row, or `has(stay.at)` inside a group. `opens == ""`
is told the opposite, `opens == null` or `!has(stay.at)`, since the answered test copied into it
would turn the rule round.

**One comparison is not seen: through a list rule's own variable.** In
`steps.all(s, s.at >= startedAt)`, `s.at` is not a field to the check, so the rule publishes
whatever the precisions of `steps[].at` and `startedAt` are, and if they differ it compares wrongly.
Give the fields a list rule compares one precision, or, for two dates and times, compare them
with `timestamp()`. The condition editor writes no list rule, so only one written by hand meets
this ([0238](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

## Nothing ambient

`now()`, `today()` and `random()` do not read a clock — they read values the
caller injected, frozen for the whole evaluation pass:

```ts
createFormEngine({
  schema,
  capabilities: {
    now: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10),
    random: () => Math.random(),
  },
})
```

So one pass sees one clock and one draw, a test can say which, and a schema with
logic rules refuses to build without capabilities rather than quietly reaching for `Date.now`.

**They are not kept with the response.** The server replays what was sent with its own clock and its own draw, and stores what comes of
that. So a `computed` field that reads `now()` can hold a slightly later time than the screen showed, `today()` is the server's day, and `random()` is
another number. A `suggest` rule fills a field that is sent as an answer, and the server keeps that one. But until
somebody writes in the field it is drawn again with every change of the form, so a number that has to stay as it was first shown is your page's to
draw and to hand in as the answer.

### Who is filling the form in

`hasRole("reviewer")` is true when the person filling the form in holds that role. The engine does
not find out: the host says, as `roles`, a function answering a list of strings beside the clock,
asked once a pass and frozen with it
([0261](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)):

```ts
const roles = signedIn.roles // the list the session started with
createFormEngine({
  schema,
  capabilities: { ...clock, roles: () => roles },
})
```

```json
{ "target": "approvedAt", "kind": "disabled", "cel": "!hasRole(\"reviewer\") && !hasRole(\"admin\")" }
```

A role is compared exactly, case included: `"Reviewer"` is not `"reviewer"`, and the engine
believes whatever list it is handed. A document that calls `hasRole` refuses to build without
`roles`, when the engine is built rather than when a rule runs: a `disabled` rule that errors
leaves its field enabled, so `!hasRole("reviewer")` over a host that never said who is viewing
would unlock the control it was written to lock. A `roles` that is not a function, or one that
answers anything but a list of strings, `undefined` included, is refused with a `RangeError`. A
document that never calls `hasRole` needs no roles.

That refusal is the guard, not the call's own error. Without roles the call errs and never answers
`false`, but a rule around it can still answer, because `&&` and `||` answer when one side decides:
`!hasRole("guest") && status == "x"` is false whenever `status` is not `"x"`. A program evaluating a
rule without an engine and without roles — the builders' rules overview handed capabilities that
name none is one — gets such an answer as though a viewer had been asked.

**Keep `roles()` answering for the engine's life.** It is asked on every pass, and a pass whose
answer is refused is abandoned, as one is for any capability that fails — a clock that throws does
the same. The write that started it is stored, every rule keeps its last decision, not only those
asking for a role, and `validate()` and `submit()` throw until `roles()` answers a list again. A
typed answer and Submit leave the renderer's handler uncaught, and nothing is shown to the person:
in React the host has no call around the engine's write or Submit to catch it from, and only a
listener for the window's `error` event sees it; in Angular it reaches the `ErrorHandler`. A code a
scanner read is the exception: the scanner's own handler catches it, keeps the code, leaves the
field untouched and says scanning did not work, giving the refusal as the reason. Close over the
list the session started with rather than reading a session that may be reloading, and build a new
engine when the viewer changes. The [playground](https://formancy.ai/playground/) does that: its
starter shows an internal note only to a reviewer, and *Viewing as* above the form builds its
engine again for the viewer chosen, with the answers it held.

What checks or shows a document with nobody filling it in says no role: `runScenarios` unless its
caller hands capabilities of its own, and so the builders' example panels, MCP's `check_scenarios`
and the server's kept examples; `engineRefusal`, and so MCP's `validate_form` and the builder's
authoring loop; both builders' translation previews; and the playground until a visitor chooses
somebody else. A rule asking for a role then shows what somebody holding none sees, so an author
previewing `hasRole("admin")` sees the form as it is for somebody who is not an admin, and an
example about a role runs only for a caller that names the viewer.

The server replays a response with the roles its deployment hands it, never with anything a browser
sent. `@formancy/server` takes them from `senderRoles`, a function you pass `createApp` when you
[compose the server yourself](/docs/start/self-hosting/#composing-the-server-yourself)
([0263](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)):

```ts
createApp(storage, {
  authSecret,
  // actor: the user or API key the server verified, or undefined for anybody else.
  senderRoles: async ({ actor }) => (actor === undefined ? [] : await directory.rolesOf(actor.id)),
})
```

It is asked only about a form that asks who is filling it in — one whose rules or skips call
`hasRole` — once a request, sync or async, and its answer copied and frozen. A form that does not
ask is served as if `senderRoles` were not there, so your directory being down or slow touches only
the forms that ask. Reading such a form, `GET /f/:path`, and resuming a draft of one return the list
as `roles` beside the form: build the browser's engine with `roles: () => roles`, so it judges the
person the server will. Sending the response asks again, once the server has let the response
through to its replay, and the replay judges with that answer, never with the list the form went
out with — if somebody signed in or out in between, the server's view when the response arrives
wins, and a field it requires that the page did not comes back as a `422` naming it. An answer that
is not a list of strings, a function that throws, or one that has not answered within five seconds
fails the request with a `500` that says nothing; it is never taken for no role. Keep your call
well under that bound, with a timeout of your own if your directory can be slow. The publish gate
judges a document with nobody viewing.

The whole list goes to the browser with the form, for anybody reading it to see. Answer the roles
your forms ask about, not every group your directory holds for a person.

`request` is there for a deployment that reads its own context, and **nothing in it is checked**: a
header, a cookie, the query and the body are the browser's to write. Read one only if something you
control sets it and nothing else reaches the server — a reverse proxy that strips the header from
every request before setting it — because the server cannot tell the two apart. `request.ip` is no
better than `FORMANCY_TRUST_PROXY`: the proxy's own address until that names it, and then whatever
the proxy forwarded. Without
`senderRoles`, as in the published image, the server hands out no roles and refuses to publish a
document calling `hasRole`, in the words above: it could replay no response to it. The management
roles, `admin`, `editor` and `viewer`, are not form roles; they are what somebody may do to the
server, and only its operators sign in.

A deployment composing `@formancy/server-core` instead hands the three use cases that give out or
replay a form the same question `@formancy/server` does: `formToFill(deps, path, senderRoles)`,
`resumeDraft(deps, { …, senderRoles })` and `createSubmission(deps, { …, senderRoles })` each take
`senderRoles`, a function you build for the request that resolves the list (`ResolveSenderRoles`),
and call it only for a form that asks, before anything is written — `formToFill` and the resume
return the answer as `roles`. Whether a form asks is decided inside server-core and not exported:
the answer is kept by the version's stored hash, which only the use cases pair with its document.
Or it passes `roles` in the `capabilities` of the dependencies it hands each use case, on every
call, composing them for the request. server-core does not decide who a sender is for it: of a
sender it knows only whether they signed in, and a deployment handing one fixed list judges every
response as the same viewer.

A rule asking for a role is not access control, for writing or for reading. A field a `disabled`
rule locks keeps an answer posted for it, on the server too, as any disabled field does; and a
field a `visible` rule hides is hidden from the view only, since the browser was handed its stored
answer with the record — a form opened read-only still holds it in its value. Who may write a record and who may read one stay the server's to decide.

`hasRole` arrived in version 7. A document declaring 6 that calls it is refused at publish as a
version error naming `hasRole(string)`, and the engine, compiling its rules for version 6, refuses
it as packages 0.14.0 do. A program compiling with `reproducible: true` is refused it, as it is
refused the clock ([above](#what-an-expression-may-call)).

## Money is not a double

A `decimal` type backed by scaled integers exists precisely because `0.1 + 0.2`
is the wrong answer to give someone about their invoice. Mixing decimals with
plain numbers is a **check-time error**, with a hint naming the fix:

```cel
price * 0.19          // rejected: Write dec("0.19") instead of 0.19
price * dec("0.19")   // exact
divide(total, dec("3"), 2)   // division needs explicit places — it cannot stay exact
```

### A number field becomes a decimal through `dec`

A number field's answer is a double. In spec 7, `dec` takes one and gives the decimal it prints
as — the shortest text that reads back to the same double, its exponent written out — so a number
somebody typed arrives as the number they typed, `19.90` as 19.9:

```cel
round(dec(qty) * dec(unitPrice), 2)   // 3 × 19.90 is 59.70, where qty * unitPrice is 59.699999999999996
```

A double worked out by arithmetic prints with its noise, and `dec` keeps it: `0.1 + 0.2` prints
as `0.30000000000000004`. `dec(x, n)` keeps the first `n` significant digits instead, 1 to 17,
rounded on the double's exact value, and with 15 — the fifteen significant digits a spreadsheet
keeps, as many as any decimal keeps through a double unchanged — the noise goes:
`1.2449999999999999` rounds to 1.24 through `dec(x)` and to 1.25 through `dec(x, 15)`. Use `dec(x)`
on what a person typed, and `dec(x, 15)` on a double something else computed. Fifteen digits is not
always the answer: `dec(x, 15)` of a typed `1234567.891234567` is `1234567.89123457`. Either way
the decimal has the fewest places that hold its digits: `dec(3.0, 15)` is 3, not 3.00000000000000, and
`dec(59.699999999999996, 15)` is 59.7.

### Rounding takes a mode, or a number of significant digits

`round(d, 2)` rounds half away from zero, as it always has. `round(d, 2, "half-even")` rounds a
half to the even neighbour, so 2.345 is 2.34 and 2.355 is 2.36; `"half-away-from-zero"` writes the
default out. `roundSignificant(d, 3)` keeps three significant digits, with the same optional mode:
1.5 is `1.50`, 123456 to two is `120000`, and 9.99 to two is `10`, a carry taking back the digit it
added. Zero is returned as it is.

### What has no exact decimal is an error

`dec` of `NaN` or an infinity, a double whose shortest text has more than 20 places (`1e-21`,
`0.1 * 0.0003`), `dec(x, n)` whose digits run past 20 places and are not all zeros, a count of
places past 20 or of digits below 1, and a mode other than the two are each an evaluation error
rather than a nearby decimal, `Unknown rounding mode "half-up"; use "half-away-from-zero" or
"half-even"` for the last. The checker cannot see a mode's spelling, so a misspelt one is found
when the rule runs: a `computed` field holds nothing while it errs
([0251](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)),
and any other kind fails as [an error at runtime](#what-it-tolerates-at-runtime) does.

A product is exact, so its places are its factors' added, and one whose exact digits pass the
twentieth place is refused too. Two factors of fifteen significant digits between 1 and 10 have
fourteen places each: `dec(a, 15) * dec(b, 15)` with `a` 4/3 and `b` 10/7, 1.33333333333333 times
1.42857142857143, has 28 and errs with `Decimal scale 28 exceeds the maximum of 20`. Round a factor
first: `round(dec(a, 15), 6) * dec(b, 15)` is 1.90476142857143047619.

A document declaring version 6 or below that calls `roundSignificant`, `round` with a mode, or
`dec` of a number is refused at publish as a version error naming the call: packages 0.14.0 refuse
the first two and fail the third at every evaluation
([0255](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).
A document's rules are compiled for the version it declares, without what a later one added, so a
version 6 rule calling `dec` of a number fails at every evaluation, as on 0.14.0. A `dec` of a
value the checker cannot type — a row's member, `dyn()`, or any field in a rule that compares a
field with null — is not seen by the publish check, and fails that way: a computed field it writes
stays empty.

## Cost is bounded, deterministically

Evaluation is metered by counting steps, never by a wall clock — a submission
that passed in the browser must not fail its replay on a slower server. Values
entering an expression are bounded too (string length, list and map size,
nesting depth), so a large payload is refused at the boundary instead of being
discovered to be expensive halfway through. An expression is handed what it reads, so an answer over
a bound stops the rules that read it and no others. And a list holds 1000 rows at most, with or without a
`maxItems`: a rule for a row is worked out for each, and the server refuses a longer list before it
begins ([0313](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0313-a-list-holds-at-most-a-thousand-rows.md)).

The expressions of one pass over a form share a budget as well, a million steps, because a rule for a row is worked out
for each row ([0314](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md)). It is more than a form filled in by hand comes near. **A
rule that looks through its own list for each row** is the one to know about: `items.filter(x, x.code == item.code).size() <= 1`
costs some ten steps for each row the list has, and that for every row, so one such rule is good for some three hundred rows, three for 175.
After that the rows are refused with the code `too_much`. Set a `maxItems` on such a list.

`too_much` is what the form says of an answer whose `required`, `computed`, `visible` or `validate` rule had more to look at than it is
good for, or a page's `skip`: a budget is spent, or the rule reads a text of more than 16,384 characters. The sentence asks to shorten long answers or to
remove rows. A `maxLength` on a field that a rule reads says so earlier.

The meter charges what CEL's own calls read or produce by its size — `size`, `split`, `join` and
the string calls that walk their receiver — and the digits `dec` reads and `string` writes. Any other of formancy's own
functions is one step, whatever it is handed. So a count handed to one — the places of `round` or `divide`, the digits of
`dec` or `roundSignificant` — is checked by the function before it does any work:
`roundSignificant(d, 1000000000)` is an error at once, where building the number it asks for took
about twenty seconds on Node 24.21. What is not charged is arithmetic on long
decimals: an answer has at most the 16,384 characters a value may hold, and a product adds its factors'
digits. Measured on Node 26.15.1 on 2026-12-25, rounding an answer of 16,000 digits took 0.6 ms with `round` and 3.3 ms with
`roundSignificant`.

A step stands for about a microsecond, and what takes longer is charged for it: a text looked for in another by the length of both, a
pattern by the text it is held against, the calendar in a time zone with 200. `duration` takes a text of 32 characters at most. A
time zone is written in the rule, `at.getHours("Europe/Zurich")`, and one that is worked out is refused as `time_zone_not_literal`.

No expression ever reaches `eval` or `new Function`. formancy runs under a
strict `script-src 'self'` policy with no `unsafe-eval` and no configuration.
