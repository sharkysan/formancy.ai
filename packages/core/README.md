<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/core

The headless form engine: one build that runs unchanged in a browser and on a
server, so client and server can never disagree about what a form means.

No framework imports, no DOM, no Node globals. The absence of `@types/node` is
deliberate — it makes the typecheck enforce the constraint instead of a reviewer
having to.

## Two load-bearing decisions

**Snapshots are identity-stable.** `getFieldSnapshot(path)` returns the same
frozen object until that field's value, visibility, requiredness, touched state
or errors actually change. That is what lets React's `useSyncExternalStore` and
Angular's zoneless change detection work with no memoisation on the consumer's
side: a keystroke on a five-thousand-field form re-renders exactly the fields it
touched. (Measured: ~0.4 ms of engine work per keystroke at that size.)

**Failure direction is chosen per concern.** Compilation failures — an
unparseable expression, a ghost field reference, a dependency cycle — are
refused when the engine is built, or when `prepareForm` compiles the document
for many engines, so a broken form never reaches a person.
Evaluation failures during typing are normal, and there metadata fails **open**
(a broken visibility rule shows the field, rather than silently swallowing what
someone typed) while validation fails **closed** (a rule that cannot evaluate
cannot vouch for the value).

## Use

```ts
import { createFormEngine } from '@formancy/core'

const engine = createFormEngine({
  schema,
  capabilities: { now: Date.now, today: () => '2026-09-20', random: Math.random },
})

engine.subscribeField(['email'], () => render())
engine.setValue(['email'], 'someone@example.com')
const { value, errors, props, ids } = engine.getFieldSnapshot(['email'])
const outcome = engine.submit()
```

A rule may ask who is filling the form in, `hasRole("reviewer")`, from spec version 7. The host
says, as it says the time: `capabilities: { now: Date.now, …, roles: () => roles }`, closing over
the list the session started with. An
engine over a document calling `hasRole` is refused when it is built without `roles`, since a
`disabled` rule that errors leaves its field enabled; a host with nobody to name passes
`roles: () => []`. Keep `roles()` answering for the engine's life — a pass whose answer is refused
is abandoned, as for any capability that fails, and `submit()` throws until it answers — and build a
new engine when the viewer changes. The engine believes the list it is handed, and a rule asking for
a role is not access control, for writing or for reading
([0261](../../docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).

Building many engines over one document — a batch of submissions, a list of records — compile
its rules once and share them: `const prepared = prepareForm(schema)`, then
`createFormEngine({ schema, prepared, … })` for each. Only the document is shared; the answers,
capabilities, locale and side stay each engine's. Prepare it again when the document changes: one
edited in place after it was prepared is not noticed.

The engine also mints accessibility ids and composes `aria-describedby`
centrally, so every renderer emits identical wiring rather than three teams
each getting it nearly right.

Docs: `apps/docs`.
