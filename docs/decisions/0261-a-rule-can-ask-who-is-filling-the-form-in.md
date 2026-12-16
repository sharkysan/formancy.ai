# 0261 — A rule can ask who is filling the form in, and a host that cannot say is refused

- **Status:** accepted; `@formancy/server` composing no roles and so refusing every document that
  calls `hasRole`, superseded in part by [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md), which gives it `senderRoles`;
  the playground's starter not demonstrating it, superseded in part by
  [0265](0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)
- **Date:** 2026-12-14
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/expressions/src/has-role.test.ts`**, every case of which failed before the call
    existed. *Is true for a viewer holding the role and false for one holding another*; *compares
    a role exactly, case included*; *is an error, not false, when the pass carries no roles*, which
    failed again with the call answering `false` for a pass without roles; *errs without roles, but
    a rule around it answers where the other side decides*, which pins CEL's `&&` and `||`
    answering past an error and failed with the library's absorption of an error on their left
    taken out; *which expressions may call it*, every kind, and *not a reproducible* expression of
    any kind, which failed while `hasRole` was outside `UNREPRODUCIBLE`; and *from version 7, and
    not in a version 6 document*, which failed with `hasRole(string)` taken out of `ADDED_CALLS`.
  - **`packages/expressions/src/check.test.ts`**, *a reproducible expression reads neither the
    clock nor a random source*: its `hasRole("reviewer")` row, refused at the call
    with the reason in the hint, failed before `hasRole` joined `UNREPRODUCIBLE`.
  - **`packages/expressions/src/capabilities.test.ts`**, *the viewer's roles*: *are drawn once,
    and the pass keeps a frozen copy*, which failed with the copy removed; *are left out for a
    source that has none, which is not an empty list*, key and all, which failed while a capture
    carried `roles: undefined`; *are refused when roles() answers* `undefined`, `null` or a string,
    the first of which failed with its refusal removed; *are refused when roles is not a function*,
    which failed with a `TypeError` naming nothing before it was refused; and *are refused by
    fixedCapabilities when one is not a string*.
  - **`packages/core/src/viewer-roles.test.ts`**, run first against the engine before this change.
    *A host that cannot say who is viewing* is refused when the engine is built, in words naming
    `capabilities.roles`; for an engine built from a prepared form, which serves one that can say;
    when the only call is in a page's skip, in a list's test in a computed rule, in a branch of a
    validate rule or in a row's rule — the skip's case failed with skips left out of the reading,
    and the row rule's with row rules left out; and when its `roles()` answers nothing. Each
    refusal failed again with the check in `capability-check.ts` disabled. *A document that never
    calls hasRole* builds without roles, and without a source at all is refused for its rules first,
    in the words it was before. *Is not access control: the replay keeps an answer posted for the
    field it locks* failed with the engine's submission made to drop a disabled field's answer, and
    *is not access control on reading* with the engine's value made to leave out what is hidden.
    *A host whose roles() stops answering after the engine is built*, for the roles and for a clock
    that throws, failed with a failing capture made to skip its pass quietly.
  - **`packages/core/src/call-versions.test.ts`**: *a function the allow-list gains* failed when
    `hasRole` joined the allow-list, until the check knew its version, and a name gained with no
    example call in `GAINED` fails by name; *the viewer's roles, in a document declaring 6*:
    `hasRole("reviewer")`, `!hasRole(code)` and `hasRole(dyn(price))` are refused naming
    `hasRole(string)`, and the engine refuses the rule for version 6 and opens it for version 7.
    Five cases failed with `hasRole(string)` taken out of `ADDED_CALLS`.
  - **`packages/builder-core/src/rules-overview.test.ts`**: a version 4 document's
    `hasRole("reviewer")`, its `roundSignificant` and its `dec` of a number cannot be decided, and
    the same rule in a version 7 document holds. Each failed while the overview compiled without the
    document's version.
  - **Each place that builds an engine only to check or show a document**, each case failing before
    it said no role: *a document that asks who is viewing* in
    `packages/core/src/engine-refusal.test.ts` and `packages/core/src/scenarios.test.ts`, whose
    *runs as the viewer a caller names* holds that a caller's own capabilities still win;
    `packages/builder-core/src/authoring.test.ts`; `validate_form` and `check_scenarios` in
    `packages/mcp/src/tools.test.ts`; *a form that asks who is viewing is previewed too* in both
    builders' `translations-pane` tests; and *opens for a visitor holding no role* in
    `apps/playground/src/editor-pane.test.tsx`, which failed again with the builder pane's
    preview capturing a source without roles.
  - **`packages/server-core/src/use-cases.test.ts`**: *a document that asks who is viewing is
    refused by a deployment that cannot say, and published by one that can*, which failed with the
    engine's check disabled; and *never trusts the client with who it is*, which hands the use case
    dependencies composed for the request, and failed with the replay's roles forced to a
    reviewer's.
  - **`packages/server/src/viewer-roles.test.ts`**: such a document published to `@formancy/server`,
    with the memory storage, is refused with a `422` naming `capabilities.roles` and is not
    published. It failed with roles added to the capabilities the server composes.
  - **`apps/docs/src/list-totals.test.ts`**, which failed until the table of what an expression may
    call named `hasRole`; **`apps/docs/src/bundles.test.ts`**, which holds core to its budget and
    §9.3 to the figure it measures; and **`apps/docs/src/size.test.ts`**, whose ceiling for
    `engine.ts` came down with the check moved out of it.

## Context

A form often differs by who fills it in: a field a reviewer sets and an author may not, a note only
an administrator is meant to see. A document had no way to say so. A host wanting it kept two
documents, or hid the field in its own markup, where the server's replay could not see the rule and
accepted whatever was posted for it.

Who is filling the form in is the same kind of fact as the time: the host knows it, the document
does not, and the server must judge a submission by the same answer the browser was given. The
clock arrives as a capability, injected and frozen once a pass, so the server replays with the
value it decides and never the one a browser claims ([0019](0019-injected-capabilities.md)).

Four earlier decisions shape the rest. A `disabled` rule that errors leaves the field enabled, and a
`visible` one shows it ([0022](0022-fail-open-fail-closed.md)) — the right default for a rule that
fails, and the wrong one for a rule written to keep a field from somebody. A caller with nothing to
capture the clock in compiles reproducibly, and a function reading outside the values handed in
must join what that refuses
([0228](0228-an-expression-can-be-asked-to-be-reproducible.md)). A call a version added is
registered only from that version, and named at publish when a document declaring an older one
makes it ([0255](0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)). And a
document's rules are compiled once into a prepared form that many engines share, while the
capabilities stay each engine's
([0260](0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).

## Decision

**A rule asks with `hasRole("reviewer")`, a call answering a bool, from spec version 7.** It is in
`ADDED_CALLS` at version 7 and registered through the same `since` as the decimal calls, so a version
6 document calling it does not compile and is named at publish as `version.call` for
`hasRole(string)`, and 0.14.0, which has no such call, refuses that document when the engine is
built. A version 7 document is refused by a version 6 reader's validation, as every one is
([0051](0051-spec-2-adds-types.md)). Every rule kind may call it, `suggest` included, through a
`VIEWER` group in `kinds.ts`.

**It is in `UNREPRODUCIBLE`**, as 0228 asks of a function that reads outside the values handed in:
the roles arrive as a capability, beside the clock, not as data, so a reproducible caller has
nothing to capture them in. A reproducible compile refuses `hasRole` at the call as it refuses
`today()`, with a hint saying it reads who is viewing. A form's replay is another matter: the
server judges it with the roles its deployment supplies, `ServerDeps.capabilities`, never with any
a browser sent — a stored submission holds no capabilities. Allowed there, `hasRole("reviewer") ? total : 0` would print 42 for one
reader and 0 for another over the same data, and err for a caller with no roles to give.

**The host answers through `capabilities.roles`, a function returning a list of strings**, asked
once a pass beside the clock and frozen as a copy, so one pass judges one viewer whatever the
host's array does meanwhile. A source without `roles` captures none, and a capture without them has
no `roles` key at all, which is not the same as an empty list: absent is "nobody said", `[]` is
"somebody holding no role". Roles are compared exactly, case included, as the host's strings.

**A document that calls `hasRole` refuses to build an engine whose capabilities have no `roles`**:

> Schema "review" calls hasRole(), so createFormEngine needs capabilities.roles: a host that cannot
> say who is filling the form in must not guess.

At construction, not when a rule runs, because a rule that errors fails open: `!hasRole("reviewer")`
over a viewer nobody named would enable the field it was written to lock, on every pass, and say so
only in the rules overview. Whether a document calls it is read once, when it is prepared, from
every compiled rule's, row rule's and skip's own calls
([0229](0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md)), so it is found inside a
list's test or a branch and in a page's skip; it is a property of the document and lives in the
preparation. Whether the host can answer is asked of each engine, so one prepared form cannot carry
one host's roles to another. The check, with the existing one for a capabilities source, is
`capability-check.ts`: the meeting of what the document asks, which is the preparation's, and what
this host can answer, which is the engine's options — a concern of neither the engine's passes nor
the preparation.

**That refusal is the guard; the floors under it are not.** The call evaluated without roles errs
and never answers `false`, but a rule around it can still answer: CEL's `&&` and `||` answer when
one side decides, so `!hasRole("guest") && status == "x"` is false, without roles, whenever
`status` is not `"x"`. A caller evaluating rules without an engine and without roles gets such an
answer. And a `roles` that is not a function, or that answers anything but a list of strings,
`undefined` included, is refused with a `RangeError` on the pass that asked — at construction for
the first pass, and on a later one as below.

**What builds an engine only to check or show a document says no role**, with `roles: () => []`:
`engineRefusal`, and so MCP's `validate_form` and the builders' authoring loop; `runScenarios`
unless its caller hands capabilities of its own, and so the builders' example panels, MCP's
`check_scenarios` and the server's kept examples; both builders' translation previews; and the
playground's form and its builder's rules overview. Nobody is viewing there, and leaving roles out
would refuse a sound document for the sake of a host that is not present. No role is the narrowest
viewer, so what an author previews is what somebody holding none sees. The builders' rules overview
now compiles a rule for the version its document declares, as the engine does, so a call that
version does not have, this one or one 0255 added, cannot be decided there rather than being
explained as though it ran.

**What has a person behind it is given no default.** The publish gate builds its engine with the
deployment's own capabilities, so a server passing no `roles` refuses to publish a document calling
`hasRole`, which it could replay no response to. `@formancy/server` composes its capabilities itself
with no roles and has no option for them, so it refuses every such document at publish. A deployment
composing `@formancy/server-core` passes `roles` in the dependencies it hands each use case.

> **Superseded in part by [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md):** `@formancy/server` takes `senderRoles`, a function
> the deployment supplies, asks it once a request for whoever reads a form that asks, resumes a
> draft of one or sends a response to one, hands the browser that list with the form and the replay
> the list it resolves for the submission. With it, the publish gate judges with no role held, as a check does; without it,
> nothing changes, and such a document is refused at publish as decided here.

## Consequences

**What it buys.** A rule can differ by who fills the form in, in the document, where the server's
replay judges it with the roles the server is handed rather than anything a browser sent; a
`visible` rule's hidden answer is stripped from what the replay stores, as any other's. A host that
cannot say who is viewing finds out when it builds the engine, in a sentence naming what to pass,
not from a field quietly enabled for everybody.

**What it costs.**

- **Every host rendering such a form must say who is viewing**, including one with nothing to say:
  it passes `roles: () => []` and gets the narrowest form, deliberately rather than by default.
- **A wrong list is believed.** The engine compares the strings it is handed and cannot tell a
  wrong role from a right one; a host handing every visitor `"admin"` gives every visitor the
  admin's form (SAFETY-ANALYSIS A16, arc42 §11.3).
- **It is not access control, for writing or for reading.** A `disabled` rule greys a field out
  and the engine keeps a value set on it, so an answer posted for a field locked to that viewer is
  kept, on the server too (SAFETY-ANALYSIS B6a). A `visible` rule hides a field from the view
  only: the browser was handed its stored answer with the record, and a form opened read-only still
  holds it in its value, as C2 says of such a form ([0258](0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
  *Is not access control* and *is not access control on reading* in `viewer-roles.test.ts` pin
  both. Who may write a record and who may read one stay the server's authorisation.
- **A `roles()` that stops answering leaves the form stale and its Submit throwing.** A later pass
  whose `roles()` is refused is abandoned, as one is for any capability that fails, a clock that
  throws included — the pass code is the engine's and this decision did not change it. The write
  that started it is stored, every rule keeps its last decision, not only those asking for a role,
  and `validate()` and `submit()` throw until `roles()` answers a list again. A typed answer and
  Submit leave the renderer's handler uncaught and show the person nothing: in React the host has
  no call around them to catch from, only a listener for the window's `error` event, and in Angular
  it reaches the `ErrorHandler`. A scanned code is the exception, caught by the scanner's handler
  and said as a scanner that did not work, its code kept and the field not touched. A
  host keeps `roles()` answering for the engine's life, closing over the list the session started
  with, and builds a new engine when the viewer changes. Making the engine recover from a failing
  capability on its own is a change to every capability, not to this one, and the core's budget has
  no room for it beside the change still planned.
- **Roles are compared exactly.** `"Reviewer"` is not `"reviewer"`, nor is `"reviewer-trainee"`;
  a host whose identity provider spells roles otherwise maps them in `roles()`.
- **`@formancy/server` refuses to publish a document that calls `hasRole`**, and has no option to
  pass roles. A deployment wanting such forms composes `@formancy/server-core`.

  > **Superseded in part by [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md):** it refuses one only when it is given no
  > `senderRoles`. The image is given none, so it still refuses; a deployment composing `createApp`
  > names its senders' roles there rather than composing `@formancy/server-core`.
- **server-core does not supply the sender's roles.** Its use cases take their dependencies on
  every call and ask `roles()` once a pass, so a deployment gives each response its sender's roles
  by composing the dependencies for the request, or by reading the request's context in `roles()`.
  *Never trusts the client with who it is* shows what that relies on: the replay judges with the
  roles in the dependencies it is handed, whatever the client sent. server-core does not do it for it — what a
  submission knows of its sender is only whether they signed in — and a deployment handing one fixed
  list judges every response as the same viewer (arc42 §11.2).
- **A check passes what a publish then refuses.** `validate_form` and the authoring loop say no
  role, so they accept a document that a server passing no roles refuses at publish, naming
  `capabilities.roles`.
- **A preview or an example is the narrowest viewer's.** An author previewing
  `hasRole("admin")` sees the form somebody holding no role sees, and an example about a role
  passes only for a caller of `runScenarios` that hands capabilities naming one; the builders'
  example panels and `check_scenarios` hand none.
- **The rules overview needs the same roles.** It explains with the capabilities its host hands
  it, so a host passing other roles to it than to the engine explains another viewer's form, and
  one passing none gets the answers `&&` and `||` give past the call's error.
- **A `roles()` answering `undefined` is refused even for a document whose rules never call
  `hasRole`**, since the pass captures before it knows what the rules will ask. A host offering
  `roles` answers a list on every pass.
- **Size.** `@formancy/core` measures 19.535 kB brotli, 0.151 kB more, leaving 0.465 kB of its
  20 kB budget, of which the check's move out of `engine.ts` is 0.058 kB; §9.3 has the parts.
  `@formancy/expressions` measures 12.545 kB, 0.241 kB more; it has no budget.

**What it does not do.**

- **The playground's starter form does not demonstrate it.** `apps/playground/src/starter.ts` is
  at its 600-line budget, and a role rule on one of its fields would leave that field disabled or
  hidden for every visitor, taking away the demonstration it already gives. A "viewing as" switch
  beside the form pane's Read-only one would add a second dimension to its reopening, thread the
  viewer into the builder pane's preview, and add a control the browser gate measures at four
  viewports. The playground does run a document calling `hasRole` pasted into it, for a viewer
  holding no role, and its rules tab says so (`editor-pane.test.tsx`).

  > **Superseded in part by [0265](0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md):**
  > the starter shows an internal note, required, only to a reviewer, on a field of its own, and a
  > *Viewing as* switch beside Read-only builds both previews' engines again for the viewer chosen,
  > with the answers each held, and hands the rules tab the capabilities they were built with. It
  > opens as nobody, as decided here.
- **It says nothing about who a person is.** Which roles somebody holds is the host's to establish
  and to hand over; nothing here reads a session, a token or an identity provider.

## Alternatives considered

**A variable in the bag, `roles` or `viewer.roles`.** It reads naturally, and `"reviewer" in roles`
is plain CEL. But a name in the bag is a field's id, and only `_id` is reserved: a document may
already have a field called `roles` or `viewer`, which the variable would shadow or reserving it
would break. A call is also what `ADDED_CALLS` versions, what `UNREPRODUCIBLE` refuses and what a
program's calls already list, so the gate at publish, the version 6 refusal, the reproducible
refusal and the reading of "does this document ask" come for free; a variable needs a mechanism of
its own for each.

**Reading the roles from browser storage**, or anything else the browser holds. It is ambient,
which 0019 refuses for the clock for the same reasons: the server has no browser to read and could
not replay the submission, and any visitor can write their own storage.

**Answering `false` when no roles are given.** It would never throw, and it is a guess that nobody
holds a role. A rule written to keep a field from a role fails open under it: `visible` when
`!hasRole("guest")` shows the field to everybody. Refusing the engine makes the host say so.

**Checking per rule, when it runs.** The engine would build over any host, and every rule calling
`hasRole` would error on every pass and fail open as 0022 says, or be answered past by `&&` and
`||`, visible only in the rules overview. A refusal at construction costs a host one sentence and is
the only point where the whole document and the whole host are both known.

**Leaving it out of `UNREPRODUCIBLE`**, since the same roles give the same answer. That makes the
roles an input, and they are not one a reproducible caller is handed: they arrive beside the clock,
and such a caller has nothing to capture them in. 0228's rule for a function added later settles it.
