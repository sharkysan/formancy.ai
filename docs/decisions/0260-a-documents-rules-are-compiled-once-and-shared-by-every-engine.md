# 0260 — A document's rules are compiled once and shared by every engine

- **Status:** accepted
- **Date:** 2026-12-14
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/core/src/prepared-form.test.ts`**, run first against the engine before this change,
    which took the new option and ignored it, with `prepared-form.ts` beside it.
    *A prepared form is compiled once*: fifty engines from one prepared form compile each of the
    document's rules once, its skip among them, counted on the real `compile`; against the old
    engine every rule was compiled fifty-one times. *A prepared form belongs to the schema object
    it was made from*: an edited copy, a copy equal in every property and a `{ schema }` written by
    hand are refused, and all three were accepted by the old engine and failed again with the
    identity check removed (the copies) and the `WeakMap` lookup removed (the lookalike); the
    lookalike is a compile error too, held by a `@ts-expect-error` that `pnpm typecheck` reported
    unused (TS2578) before the type had its brand; the prepared form's `schema` cannot be
    reassigned, which failed with the prepared form left unfrozen; and a document edited in place
    after it was prepared runs the rules it was prepared with, the cost below pinned, which failed
    against the old engine, compiling the edited rule. *`prepareForm` refuses what
    `createFormEngine` refuses, in the same words*: a rule that does not compile, a row rule that
    does not compile, a cycle (as a `GraphCycleError`), a row rule on a field that is not a
    repeater, a top-level field named as a row variable, a skip that does not compile and a call
    the declared version does not have each throw the message the old engine threw, which they did
    against it. In the same block, the order the refusals come in: each of those documents, built
    without a capabilities source and again with a shuffled field added, is refused for what
    preparing it refuses and not for the capabilities, every one of which failed against the old
    engine with the capabilities refusal it gave first; a skip that does not compile beside a
    default its field refuses, and opened read-only on the server, is refused for the skip, which
    failed against the old engine with the default's refusal and the server's; and what did not
    move — a form id refused before the document, a rule that is not a skip refused before a
    default and before the server's refusal of a read-only form — is pinned as well, the form id's
    case failing with the form id checked after the preparation. *What a prepared form shares, and
    what stays with each engine*, whose first three cases passed against the old engine, which
    shared nothing: a client and a server engine from one prepared form keep their own answers and
    their own `runsOn`; a form opened read-only and one opened to edit share one, built in either
    order, the view holding a stored total of 99 and the editor working out 6, which held on this
    change as it arrived, since a read-only engine skips its computed rules at run time (0258); an
    engine from a prepared form still refuses to be built without capabilities; and every list the
    preparation holds, and every entry in each, is frozen, read from the preparation itself so that
    a list added to it later is held too, which failed with the lists left unfrozen and again with
    only their entries left so. *An engine built from a prepared form is the engine that prepares
    its own*: for a computed order, a pair of suggestions and a rule of every kind with a page
    walked past, an engine built from a prepared form another engine has already used shows what an
    engine preparing its own shows, every snapshot, the pages and the value, after each of the same
    writes, and both computed something; the pair's case failed with the preparation's pairs
    dropped and the third case with its skips dropped.
  - **Every engine test in `packages/core`**: an engine handed no prepared form prepares its own,
    so every test that builds an engine runs `prepareForm`. With the preparation's skips dropped,
    most of `skip.test.ts` failed. Its *a form whose only rules are skips* block holds the fix
    beside this: its first case failed with the `TypeError` below before the capabilities check
    counted skips, and the two after it — such a form with a default its field refuses, and opened
    read-only on the server, refused for the capabilities first — failed with that check moved
    after the default's refusal and the server's.
  - **`apps/docs/src/bundles.test.ts`**, *hold every budget they have*: core within the 20 kB §9.3
    gives it.
  - **`apps/docs/src/size.test.ts`**: `engine.ts`'s ceiling lowered with it, and
    `prepared-form.ts` under the 600 lines every file is held to.

## Context

`createFormEngine` compiled its document's rules every time it was called: it walked the model,
declared the top-level fields to the expressions, parsed and type-checked every rule and every
`skip` for the version the document declares (0255), and ordered the computed and suggest rules,
refusing a cycle (0240, 0250). A host builds an engine per record — a server validating a batch of
submissions, a list of records each calculated, a review screen per record — and every one of them
compiled the same document again.

The compiling is most of what building an engine costs. Measured by
`packages/core/bench/prepared.mjs` (`pnpm bench:prepared` in `packages/core`, after a build) on
2026-12-14, on Node 24.21 on a Windows desktop, against the built package, warm, the median of nine
runs of 200 engines over one document, in three runs that agreed within the ranges given: over
`templates/healthcare-administration/patient-registration.form.json`, five rules, an engine took
0.63–0.64 ms to build and about 0.05 ms built from a prepared form, and preparing it took
0.47–0.55 ms; over the document the script generates, of 102 rules — thirty number fields each with
a `visible`, a `required` and a `validate` rule, a chain of ten computed fields, and a list with a
computed and a validate row rule — 13.6–14.3 ms and 0.80–0.86 ms, and 12.3–12.8 ms to prepare. The
figure from a prepared form includes preparing it once for the 200. It measures
building an engine and its first pass over no answers, and nothing after: not a keystroke, which
evaluates compiled programs either way, not a validation, not what a server does around an engine,
not memory, and no other JavaScript runtime, where compiling may take another share.

## Decision

**`prepareForm(schema)` compiles a document once and returns a `PreparedForm`;
`createFormEngine({ schema, prepared, … })` builds from it and compiles nothing.**

- **One path.** An engine handed no prepared form calls `prepareForm` itself. The schema walk, the
  declarations, the row variables they reserve, every expression rule and every skip, compiled for
  the declared version, and the order the writing rules run in with the pairs in it moved out of
  `engine.ts` into `prepared-form.ts`, and `skips.ts` is handed its rules compiled rather than
  compiling them. Nothing was copied, so the two ways of building an engine cannot come to
  compile differently.
- **Only the document is shared**: the fields its walk finds, its rules compiled, their order.
  No answers, no capabilities, no locale, no side and no read-only flag. Each engine keeps asking
  for capabilities, the `runsOn` filter, the option orders, the messages in its locale, the
  suggestions and what read-only does, so one prepared form serves the client and the server, and
  a form opened read-only and one opened to edit.
- **Identity.** `prepared` must come from the very object handed as `schema`, compared with `===`.
  Another object is refused, an equal copy included, and so is a `{ schema }` that `prepareForm`
  did not make: what an engine reads is kept beside the prepared form in a module-private
  `WeakMap`, not on it, so a lookalike has none. One sentence refuses both. The type is branded
  too, with a `unique symbol` no value carries, so a lookalike written in TypeScript does not
  compile, at no cost in bytes; the refusal is for a host in JavaScript, or one that casts.
- **Opaque and frozen.** A host can read `schema` and nothing else, so what is compiled can change
  shape without that being a break. The prepared form is frozen, so its `schema` cannot be
  reassigned past the identity check; what it shares is frozen, each list and each entry in it, so
  an engine writing into it throws instead of changing every other engine built from it.
- **The refusals are the engine's.** A rule that does not compile, a cycle (`GraphCycleError`), a
  row rule on a field that is not a repeater, a top-level field named `item` or `index` beside a
  row rule, a skip that does not compile and a call a later version added than the document
  declares (0255) each throw from `prepareForm` with the message `createFormEngine` throws.
- **Sharing a compiled program is safe because evaluation is synchronous.** A program's runtime
  keeps one mutable slot, the pass it is evaluating (`packages/expressions/src/cel.ts`), set for one
  call and cleared after it in a `finally`; the capabilities a pass reads are values captured
  before it starts, so no host code runs inside an evaluation. Engines in one realm take turns with
  one program.

## Consequences

**What it buys.** A host building many engines over one document pays the compilation once, which
measured as most of what building each one cost (above). The engine is smaller for it: `engine.ts`
shrank by 98 lines, the compiling now a module asked about the document alone.

**What it costs.**

- **The prepared form is the host's to keep, and to drop.** Its lifetime is the host's decision:
  when the document changes, the host prepares the new one, and a prepared form still held keeps
  the old document's rules alive with it.
- **A document edited in place after it was prepared is not noticed.** The identity check compares
  the object, and an object written into is the same object: an engine built from the old prepared
  form runs the rules it was prepared with against whatever the document now says. Pinned by *a
  document edited in place after it was prepared runs the rules it was prepared with*, which shows
  a total worked out by the old rule (SAFETY-ANALYSIS A15, arc42 §11.3). A single engine had the
  same blind spot for its own life; a prepared form lasts as long as the host keeps it.
- **Three refusals come in another order, and nothing else does.** An engine now prepares its
  document before it asks for the capabilities its rules or a shuffled field need, as
  `prepareForm`, handed none, must. So built without a capabilities source, a document with a rule
  that does not compile, a cycle, a row rule on a field that is not a repeater, a top-level field
  named as a row variable or a call its declared version does not have is refused for that, where
  it was refused for the missing capabilities; and so is one with a skip that does not compile,
  where another rule or a shuffled field asked for capabilities, a skip alone having been refused
  for itself already. And skips compile with the other rules, so a skip that does not compile is
  refused before a default its field refuses and before a form opened read-only on the server,
  which were refused first; a rule of any other kind that does not compile already came before
  both. Keeping the old order for an engine handed no prepared form would have given the two ways
  of building one two orders. The third is a fix's that arrived with this one: a document whose
  only rules are skips had never been asked for capabilities, and failed as it opened with a
  `TypeError` reading `now`. The check counts skips now, so built without a capabilities source,
  such a document with a default its field refuses, or opened read-only on the server, is refused
  for the capabilities, as a document with any other rule is, where it was refused for the default
  or for the server; it opened in neither case. A form id the ids refuse is still refused before
  the document is read. Each of these is a test, what did not move included.
- **`prepareForm` refuses only what compiling refuses.** A document whose default its field would
  refuse is still refused by each engine, as before, and so is anything wrong with what an engine
  is handed. A host that prepares a document learns of every rule it cannot compile there, and not
  of every reason an engine may refuse it.
- **Not re-entrant.** Sharing rests on evaluation being synchronous. An evaluation of a program
  starting another evaluation of the same program, from inside it, would take the slot from under
  it; nothing does, and no function an expression can call runs host code. An asynchronous
  function in an expression would end this.
- **Frozen as far as freezing reaches.** The maps a preparation holds are read-only by their type
  alone, since `Object.freeze` does not stop a `Map` being written. What an entry holds below it —
  a rule, which is the document's own object, a node's path, a compiled program, which is
  `@formancy/expressions`' — is not frozen.
- **A prepared form lives in one realm.** It cannot be serialised, sent to a worker or stored: it
  holds compiled programs.
- **What else building an engine costs is still paid per engine**: the first pass, the option
  orders, the messages, the suggestions and the check of the defaults.
- **The refusal can mislead where two copies of `@formancy/core` are installed.** Each copy has
  its own `WeakMap`, so a form one copy prepared and the other copy's engine is handed is refused
  as one "prepareForm did not make", though the schema is the same object: the host has two
  copies to deduplicate, which the sentence does not say. Saying it would cost bytes for a fault
  of the installation, not of the call.
- **Core grows by 0.261 kB, to 19.384 kB brotli, measured 2026-12-14**, leaving 0.616 kB of the
  20 kB budget for the two changes still planned under it, an option a rule withdraws and a rule
  asking the viewer's role. The refusal of a prepared form that is not the schema's own is one
  sentence for both ways it can be wrong, about 0.05 kB of the growth, and the lists are frozen by
  one loop over the preparation rather than a call each, which measured 0.022 kB less. The brand
  is a type and measured nothing; counting skips in the capabilities check measured 0.003 kB. The
  schema walk stayed inside `prepareForm`, a longer function than this repository likes, because a
  function of its own measured 0.032 kB more.

**What it forecloses.** A host reading what is compiled: it is not on the prepared form, and
nothing exposes it.

## Alternatives considered

**A cache inside `createFormEngine`, keyed by the schema.** No host would change anything. But the
cache's lifetime would be nobody's decision: held weakly it lasts as long as anybody holds the
document, which for a server holding every published version is every version, and held strongly
it is every document the process has ever seen. A prepared form makes the lifetime the host's,
which is where the knowledge of when a document changes is.

**Compare the schema by content, or by its hash.** It would accept an equal copy. It walks the
whole document for every engine, which is the cost this removes, and it is no safer: a document
edited in place after it was prepared compares equal to itself either way.

**Freeze the document when it is prepared**, so an edit in place throws. It would freeze the host's
own object, which formancy does not own: a host editing a draft document elsewhere would fail far
from the cause, and every engine built without a prepared form would freeze its document too, since
there is one path.

**Put the compiled rules on the prepared form.** A host could inspect them, and would come to depend
on their shape, which is the engine's to change.

**A prepared form that carries capabilities, a locale or a side.** It would serve one kind of engine
and not the client and the server, or a view and an editor, from one compilation; and capabilities
captured once would be one clock for every record.

**Keep the refusals in the old order**, the capabilities asked for before the rules compile. An
engine handed a prepared form has compiled already, so the old order could only be kept for one
built without one, and the two ways of building an engine would refuse one document differently.
