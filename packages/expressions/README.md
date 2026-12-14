<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/expressions

CEL for formancy forms: parse, type-check, compile and evaluate, with the safety
policy that makes it safe to run author-written expressions on a server.

## Why CEL, and why wrapped

Conditional logic and computed values are written in the
[Common Expression Language](https://cel.dev) rather than a JavaScript subset.
CEL cannot loop, cannot recurse and has no user-defined functions — termination
is a property of the language, not of a sandbox somebody maintains. It is typed,
so errors surface when an author saves. And its syntax tree names exactly which
variables an expression reads, which is what lets the engine build a dependency
graph and reject a cyclic form before it ever runs.

The CEL implementation is wrapped, never re-exported: exactly one file imports
it. Swapping implementations is a one-file change rather than an ecosystem
migration.

## Two load-bearing decisions

**`referencedPaths` must never miss a dependency.** It is what the engine's
dependency graph is built from, so a missed read means a field that silently
stops recomputing. Comprehension iteration variables are scoped correctly,
dynamic indices are coarsened to the whole collection, and over-reporting is
preferred to under-reporting in every ambiguous case.

**Cost is metered deterministically, never by a clock.** Steps are charged for
data reads, comprehension iterations and the size of collections an expression
*produces*; values entering evaluation are bounded at the boundary. A wall-clock
budget would let a submission pass in a browser and fail its replay on a busy
server, which would break the one-engine guarantee.

**A map is handed over as one the library can read.** The library tells a map
by `value.constructor`, so an object holding a member of its own by that name —
a group or a row with a field keyed `constructor` — is handed to it as a `Map`,
every member read out of it charged as any read is
([0185](../../docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)).
A map an expression writes still holds no `constructor`, `prototype` or
`__proto__`: the library leaves them out of a literal.

Capabilities (`now`, `today`, `random`, and `roles` for who is filling the form in)
arrive as frozen values. This package structurally cannot read a clock.

## Use

```ts
import { compile, evaluate, captureCapabilities } from '@formancy/expressions'

const program = compile('country == "CH"', {
  kind: 'visible',
  variables: { country: 'dyn' },
})
if (!program.ok) throw new Error(program.error.message)

const outcome = evaluate(program.program, { country: 'CH' }, {
  capabilities: captureCapabilities({ now: Date.now, today: () => '2026-09-20', random: Math.random }),
})
```

Money is a `decimal` backed by scaled integers, and mixing it with plain numbers
is a check-time error with a hint naming the fix — `price * 0.19` is refused,
`price * dec("0.19")` is exact. A double becomes one through `dec`: `dec(x)` is
the decimal it prints as, and `dec(x, 15)` its first fifteen significant digits,
as many as any decimal keeps through a double unchanged. `round(d, 2, "half-even")` takes a
rounding mode, and `roundSignificant(d, 3)` keeps three significant digits. A call a later version
of the format added, listed in `ADDED_CALLS`, is not there for an expression compiled with an
earlier `specVersion`, so a published document's rules work as its version's readers worked them
([0255](../../docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).

`hasRole("reviewer")`, from version 7, asks whether whoever is filling the form in holds a role,
compared exactly, case included, against the list the capabilities carry: a host passes
`roles: () => ['reviewer']` to `captureCapabilities`, and one that cannot say passes no `roles`.
Evaluated without them the call is an error, never `false` — though `&&` and `||` answer past it
when the other side decides, so the guard is the engine's refusal to be built without `roles`. A
`roles` that is not a function, or that answers anything but a list of strings, is refused when it
is captured, and a reproducible compile refuses `hasRole` as it refuses the clock
([0261](../../docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).

A variable may be declared by member, `{ row: { amount: 'decimal', copies: 'int' } }`,
so that `row.amount` is checked as a decimal and a member nobody declared is
refused. Such a variable is read one member at a time: `row` in a list, a map,
a branch or as the result is refused as `variable_read_whole`
([0231](../../docs/decisions/0231-a-variable-may-be-declared-by-member.md)).

Docs: `apps/docs` (Concepts → Logic and expressions).
