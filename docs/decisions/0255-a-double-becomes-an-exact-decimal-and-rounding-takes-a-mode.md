# 0255 — A double becomes an exact decimal, and rounding takes a mode

- **Status:** accepted
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/expressions/src/decimal.test.ts`**: `decimalFromDouble` reads nine doubles as the
    text they print as, the exponent written out both ways (`1.5e-7` is `0.00000015`, `1e21` twenty-
    two digits), and refuses `NaN`, both infinities, `1e-21` and the noise of `0.1 * 0.0003`;
    `decimalFromDoubleDigits` reads `1.2449999999999999` to fifteen digits as 1.245, with the fewest
    places that hold its digits — 3 as 3, 59.699999999999996 as 59.7 — refuses a nonzero digit past
    twenty places, and refuses 0, 18 and 1.5 digits; `roundDecimal` in both modes; `roundSignificant` over a table that includes the carry
    taken back (9.99 to two is 10, 0.0999 to two is 0.10) and the one it cannot take back (999 to
    two is 1000); and *a count past the ceiling is refused before any work*, each refusal timed
    under 100 ms. Without the check, `roundSignificant` of a billion digits took 19.9 s and of ten
    million 0.54 s, and six cases failed; each of the two checks alone holds them.
  - **`packages/expressions/src/money.test.ts`**, through CEL: *a double becomes a decimal only
    through dec*, among them `dec(x, 15)` rounding a near-half as a sheet keeping fifteen digits
    does, two answers cut to fifteen digits multiplied and rounded to the cent — 3 × 19.9 is 59.70,
    which failed when `toPrecision`'s padding was kept as places and the product's 27 were past the
    ceiling — a mode other than the two an evaluation error naming both, and *is an evaluation
    error, refused before any work* for nine sources with a count of a billion or minus a billion.
  - **`packages/expressions/src/check.test.ts`**: each new call type-checks in every kind, with
    `reproducible: true`. **`apps/docs/src/list-totals.test.ts`**, *is the allow-list the engine
    enforces, kind by kind*, failed until `logic.md`'s table named `roundSignificant`.
  - **`packages/expressions/src/added-calls.test.ts`**: each signature `ADDED_CALLS` names compiles
    from its version and when no version is given, and not one version below it; `dec` of a value
    typed `dyn` fails when it runs in version 6, naming `dec(double)`, and reads text as before. The
    five absences and that failure failed before the registrations read the table.
  - **`packages/core/src/added-calls.test.ts`**: `dec` of a number in a version 6 document and in a
    version 7 one, a `visible`, `validate`, `required`, `disabled`, `skip` and `computed` rule, in
    the browser and in the replay. All twelve failed with the engine ignoring the version, and the
    two `skip` cases with the skips alone ignoring it.
  - **`packages/core/src/call-versions.test.ts`**: each call version 7 added refused in a version 6
    document, naming the call, with the code, the values and the sentence, three of them handed a
    `dyn`, which failed with the gate naming exact signatures only; every call in every rule; the
    calls a version 6 reader evaluates not refused; a version 7 document refused nothing; and `dec`
    of a value it cannot type published, and failing when it runs in version 6, which failed until
    the engine read the version. Against a gate reading only the engine's declarations `dec(price)` was not
    refused, against one reading only the strict ones a call in a rule the strict check refuses was
    not, against one ignoring the version a version 7 document was refused, and against one without
    `dec(double)` both of its cases failed. *A function the allow-list gains* fails until the gate
    knows the version of any name that is not version 6's.
  - **`packages/server-core/src/use-cases.test.ts`**, *refuses a call its declared version does not
    have*; **`packages/mcp/src/tools.test.ts`**, *a call the declared version does not have is a
    version error*; **`packages/builder-core/src/authoring.test.ts`**, *is sent back as the version
    it needs*. Each failed before its gate called the check.
  - **`apps/playground/src/starter.test.ts`**, *demonstrates money worked exactly*, which failed
    with 59.699999999999996 against the starter's line total in doubles.

## Context

A number field's answer is a double, and money in a rule is a `decimal`. Mixing the two is refused
when the rule is checked, with a hint that told the author to convert the double side with `dec()`.
`dec` took a quoted string or an int, and a number field is `dyn` to the engine, so `dec(price)`
type-checked, published, and failed at every evaluation with *found no matching overload for
'dec(double)'*. Read from the code of packages 0.14.0. The way that worked was `dec(string(price))`,
which reads `String`'s text and fails on an exponent, `1e-7`.

A double worked out by arithmetic is not the decimal its author meant. `0.1 * 0.0003` prints as
`0.000029999999999999997`; a rate computed as `1.245` arrives as `1.2449999999999999` and rounds to
1.24. A spreadsheet keeps fifteen significant digits, as many as any decimal keeps through a double
unchanged, and so rounds it to 1.25, which is the answer the author compares the form against.

`round(d, n)` rounded half away from zero. A rule that must round a half to the even neighbour, or
to a number of significant digits rather than of places, had no way to say so.

## Decision

**A double becomes a decimal through `dec`, two ways.** `dec(x)` is the decimal `x` prints as —
the shortest text that reads back to the same double, its exponent written out — so a number a
person typed arrives as the number they typed, `19.90` as 19.9. `dec(x, n)` is its first `n`
significant digits, 1 to 17, rounded on the double's exact value by `toPrecision`, so `dec(x, 15)`
drops the noise arithmetic leaves. Either has the fewest places that hold its digits: `dec(3, 15)`
is 3, not `toPrecision`'s 3.00000000000000, whose fourteen places every product would add.

**Rounding takes a mode, and significant digits.** `round(d, n, mode)` and
`roundSignificant(d, n[, mode])` take `"half-away-from-zero"`, the default, or `"half-even"`.
`roundSignificant` keeps exactly `n` significant digits: 1.5 to three is `1.50`, 123456 to two
`120000`, and a carry into a new digit is taken back where there is a place to drop, 9.99 to two
being `10`. Zero is returned as it is. All of it is allowed wherever `round` is: every kind.

**What has no exact decimal is an error, not a nearby decimal**: `NaN`, an infinity, a double whose
shortest text has more than 20 places, digits past 20 places that are not zeros, and a mode other
than the two. **Every count is checked before any work**, since the step budget charges each of
formancy's own functions one step whatever it is handed, as it charges `size`, `split`, `join` and
the calls walking their receiver by size: the places, the significant digits and `dec`'s digits.
The digits of a decimal operand are not a count, and are bounded only by the value limits and the
parser's (SAFETY-ANALYSIS D2 has the measured cost).

**A call a later version added is not there below it.** The calls this adds are listed with their
version in one table, `ADDED_CALLS` in `@formancy/expressions`, and registered only for an
expression compiled for that version or later: the engine hands `compile` the version its document
declares, so a version 6 document's rules compile as 0.14.0 compiled them, and its `dec` of a
number fails at every evaluation as it did there. A published version is immutable
([0025](0025-immutability-in-the-database.md)), and its responses are judged by replaying its
rules; read with the new calls, a version stored before would change what it does on upgrade — a
`visible` rule that failed open would hide its field and clear what was typed, a `validate` rule
that refused every response would accept one, a `required` rule would begin to ask.

**And a version 6 document calling one of these is refused at publish**, as a version error
naming the call, `version.call`: `callVersionErrors` in `@formancy/core/authoring`, run by the
publish, MCP's `validate_form` and a model's run. A call is refused where it does not compile
alone for the document's version, handed the type the checker gave each argument,
`FunctionCall.arguments`, read with the fields declared as the model says; it is named from the
same table.

## Consequences

**What it buys.** A rule over a number field can be exact: `round(dec(qty) * dec(unitPrice), 2)`
is 59.70 for 3 × 19.90, where `qty * unitPrice` stores 59.699999999999996. A rule can round as a
sheet does, half to even, or to significant digits, and say which in the rule.

**What it costs.**

- **Two `dec`s, and choosing the wrong one is silent.** `dec(x)` on a double something computed
  keeps its noise, `1.2449999999999999` rounding to 1.24; `dec(x, 15)` on a number somebody typed
  with sixteen digits cuts it, `1234567.891234567` becoming `1234567.89123457`. Nothing tells the
  author which one a value needed.
- **A misspelt mode is found when the rule runs.** The checker types it a string; it is not read
  before evaluation. `round(d, 2, "half-up")` errs with *Unknown rounding mode "half-up"; use
  "half-away-from-zero" or "half-even"* on every evaluation: a `computed` field holds nothing
  ([0251](0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)), and any other kind
  fails as an error does ([0022](0022-fail-open-fail-closed.md)).
- **What still throws**, measured on Node 24.21 on 2026-12-13: `dec(x)` of `1e-21` and of
  `0.1 * 0.0003` (*Decimal scale 21 exceeds the maximum of 20*), of `NaN` and of an infinity;
  `dec(x, 15)` of `1.23456789012345e-7` (scale 21) and of `5e-21` (scale 35), where `1e-20` and the
  noise above at fifteen digits, `0.00003`, are read; a count of places past 20, digits below 1,
  and `dec`'s digits outside 1 to 17. And a product is exact, its places its factors' added, so one
  whose exact digits pass the twentieth place is refused: two factors of fifteen significant digits
  between 1 and 10, `dec(4.0 / 3.0, 15) * dec(10.0 / 7.0, 15)`, have 28 (*Decimal scale 28 exceeds
  the maximum of 20*). Rounding a factor first, `round(dec(a, 15), 6) * dec(b, 15)`, gives
  1.90476142857143047619.
- **`dec(x)` rests on the runtime.** ECMA-262 requires the fewest digits that read back to the
  double, and where more than one last digit would do it recommends the nearest rather than
  requiring it. V8, which Node 24.21 runs, takes the nearest — the smallest double, which every
  text from `3e-324` to `7e-324` reads back to, prints as `5e-324` — and no other engine was measured.
  `toPrecision`, which `dec(x, n)` uses, is fixed by the standard.
- **The version check cannot see every `dec` of a number, and the author learns of those late.**
  It reads each rule with the fields declared as the model says, and where that check refuses a
  rule — any rule comparing a field with null, wherever in it — as the engine declares them. `dec`
  of a value neither types — a row's member, a group's, `dyn()`, any field in such a rule —
  compiles for version 6 and is published; the engine fails it at every evaluation, as 0.14.0
  does, so the two readers of version 6 agree, and its author is told by a rule that does nothing,
  not at publish (arc42 §11.2).
- **A version 6 document 0.14.0 published can be refused.** One with `dec` of a number field is
  refused until it declares version 7 or writes `dec(string(price))`, which 0.14.0 reads. One
  already stored is not checked again, and its rules do what they did on 0.14.0 (MIGRATIONS).
- **A new overload is gated only through the table.** One registered for every version, not
  through `ADDED_CALLS`, is a call no version 6 reader has, and neither the engine nor the publish
  would see it; `call-versions.test.ts` fails on a new name, not on a new overload of an old one.
- **The bundles grew**, measured on Node 24.21 on 2026-12-13 as §9.3 measures them, brotli over
  each barrel's whole import closure: `@formancy/expressions` by 0.83 kB, 11.438 to 12.266 kB;
  the engine's by 0.031 kB, 18.911 to 18.942 of its 19. The publish check lives in the authoring
  entry; handing the version to the compiler cost the engine 0.040 kB, and leaves 0.058.

## Alternatives considered

**Read a number field's answer as the decimal the person typed.** The text is gone: the answer is
stored as a JSON number, so reading it as text would mean storing a number field's answer as a
string, a change to what is stored that every reader of a submission would see. `dec(x)` gives the
same number for anything typed with up to fifteen significant digits.

**One `dec` that always cuts to fifteen digits.** Right for computed values and wrong for a typed
number of sixteen or seventeen digits, which it would change without a word; the author knows
which a value is, and the rule is where they say it.

**A mode as an enum or a boolean.** CEL has no enum a document can name without declaring
identifiers, which would sit in the namespace field keys live in; `round(d, 2, true)` says nothing
to its reader. The string reads as what it does, and the cost is the one above: its spelling is
checked when it runs. Reading a literal mode at publish is possible from the parsed expression,
and is not done.

**Refuse at publish alone, and let the engine read every call.** This decision's first form, and
free in the engine's barrel. But a version stored before is not checked again, and its `dec` of a
number would come to work on upgrade: measured with a price of 50, a `visible` rule `dec(price) >
dec("100")` that 0.14.0 failed open, showing the field and storing its answer, hid it and cleared
the answer, and a `validate` rule `dec(price) < dec("100")` that refused every response accepted
one. And `dec` of a value the check cannot type would be read by this version and failed by
0.14.0, two readers of one version working one document out two ways. The gate cost 0.040 kB.
**New names rather than new overloads of `dec`** would make the
check exact by name, and leave `dec(price)` — which the hint, *convert the double or int side with
dec()*, leads an author to write, and which 0.14.0 published — failing at every evaluation.
