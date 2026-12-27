---
title: Versioning
description: How published form versions stay immutable, how a submission stays bound to the schema that produced it, and how in-flight drafts migrate.
---

Forms change; submissions already collected must not. Five rules make that work,
and they are the rules that cannot be refactored later — once real data exists,
a mistake here is permanent.

## 1. A published version is immutable

Publishing inserts a new row and moves a pointer. It never rewrites an existing
one. This is enforced by a **database trigger**, not by application discipline:

```sql
UPDATE form_versions SET schema_hash = 'tampered' WHERE version = 1;
-- ERROR: form_versions rows are immutable; publish a new version instead
```

Application code can be bypassed. Every submission's audit story depends on its
schema staying exactly what the person saw, so the guarantee lives where it
cannot be.

## 2. A submission binds by key, and is accepted by hash

Each submission stores a real foreign key to its version row, and is accepted
only when the hash it declared is that row's `schemaHash` (rule 4). The key gives
joins and referential integrity — with `ON DELETE RESTRICT`, so orphaning a
submission from its schema is structurally impossible. The hash, kept on the
version row rather than copied onto every submission, gives tamper evidence: a
hand-edited schema stops matching it.

The hash is a SHA-256 over a **canonical** serialisation, so two documents that
differ only in key order are the same version. That canonicaliser refuses
`undefined`, `NaN` and `Infinity` rather than letting JSON silently drop them —
a dropped field would make two different schemas share one hash.

## 3. Field keys are identity; renames are declared

Covered in [The schema](/docs/concepts/schema/): `renamedFrom` is how an answer
follows a field to a new key. Without it, a key change reads as a delete plus an
add, because that is what it is.

## 4. The client declares what it rendered

Submitting carries the schema hash the client actually rendered:

```
x-formancy-schema-hash: 52b543ef…
```

If the form has been republished since, the server answers
`409 FORM_VERSION_CHANGED` **with the current schema attached**, so the client
can re-render and preserve what it can instead of guessing why it was refused.

The hash is the only thing that says which version. The token a response is sent
with says which *response* it is, so that it is stored once, and binds no version:
the same token, sent again after the re-render with the current hash, is accepted
([0169](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0169-a-response-is-stored-once.md)).
A refused attempt never spends it.

### Publishing declares it too — and may decline to

The same header on `POST /forms` says which version this edit *started from*:

```
x-formancy-schema-hash: 52b543ef…
```

If somebody else published in the meantime, the answer is the same
`409 FORM_VERSION_CHANGED` with the current schema attached. That is what stops
two people editing one form in the builder from silently overwriting each other
— the loser is told what won, and shown the difference, rather than finding out
on their next page load.

**Sending it is optional**, and that is the design. A script or an agent
publishes a document it *composed* rather than one it *opened*; it has no
version to declare, and requiring the header would make every one of them fetch
the current version first to satisfy a rule about editors. Send it when you
opened a version and want to be told you have been overtaken; omit it and the
publish is last-write-wins, as a deploy should be.

A form you are **beginning** has no version to name. Say `x-formancy-schema-hash: none`, and
the publish is refused in the same way if somebody has published another form at that path
meanwhile, where it would have become the next version of theirs. The admin says one or the
other at every publish.

Two answers it will not give. Republishing a document **identical** to what is
current is a no-op and returns that version, declared or not — there is nothing
to merge with somebody who wrote exactly what you were going to write, and a
repeated deploy must not manufacture versions. Republishing a document
identical to an **older** version is `409 already_published` naming that
version, because a published version is immutable and cannot be published
twice.

**Two publishes at once are answered as though one came first.** The server reads
the current version, compares, and works on — it lists the versions, takes the
next number and runs the form's examples — and then writes only while the form is
still the version it read. A publish that somebody else's overtakes in between
starts again from a fresh read: declared, it gets the `409` above, naming their
version; undeclared, it becomes the next version; and the same document published
twice is one version. Neither is a `500`. A publish overtaken every time it tries
— somebody else publishing the form again on each of the server's attempts — is
answered `409 FORM_VERSION_CHANGED` with what is current, declared or not
([0266](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).

No merge is attempted. The refusal carries the other schema so you can see what
changed; which parts to keep is a person's decision. The admin shows both, what they changed and
what yours would change against theirs, and you publish yours over it or go on with theirs.

### Asking first what a publish would come to

`POST /forms/preview` takes what `POST /forms` takes, header and all, and publishes nothing. A document
the publish would refuse is refused with the same status and body. Otherwise it answers:

```json
{
  "version": 4,
  "schemaHash": "9c1e…",
  "warnings": [],
  "changes": [{ "severity": "lossy", "kind": "field.requiredTightened", "path": "model.fields.phone", "detail": "Now required. …" }],
  "answers": { "tried": 200, "more": true, "refused": 3, "refusedEitherWay": 0, "because": [{ "path": "phone", "code": "required", "responses": 3 }] }
}
```

`answers` is how the newest 200 responses would fare if they were sent to this document today. `refused` counts those it would
no longer accept for something the version they were sent to takes, and `because` says what for. They stay as they are; it says who would be
stopped from now on. `refusedEitherWay` counts those that both versions refuse today, for a day that has gone by, say: the change
makes no difference to them. Every [`check`](/docs/concepts/logic/#asking-somebody-else-check) is taken as passed and no list from a
source is asked, so it is an estimate and no promise. It stops trying after a second, once the response it is at is done, so there are fewer than 200 where each takes long;
`more` says that there are others it did not try. For a form's first version, and for the document that is out already, `answers` is
absent, and `"alreadyOut": true` says the second.

The admin asks it before it publishes changes to a form that is out, and says it in sentences. That the responses were
read for it is in the audit log, as `submission.read` with their number
([0306](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0306-publishing-says-first-what-it-comes-to.md)).

## 5. Drafts migrate lazily, never eagerly

An autosaved draft is bound to the version it was written under. When it is
resumed after a republish, `diffSchemas` classifies what changed and the
outcome follows:

| Severity | Examples | What happens |
| --- | --- | --- |
| `compatible` | optional field added, label changed, validation relaxed | rebinds silently |
| `lossy` | field removed, type changed, validation tightened | rebinds **with a report**; removed values move to `data.__orphaned` rather than being deleted; declared renames carry their value across |
| `breaking` | going back to an older spec version | does not rebind; the draft comes back read-only against its own version, with "start over" as the honest option |

Migration is lazy because most drafts are abandoned — migrating eagerly on every
publish multiplies every publish by every draft. A successful rebind is
persisted, so the work happens once rather than on every resume.

**The report is only useful if somebody sees it.** A `lossy` rebind keeps the
answers and takes them off the form, so a host that ignores `migration` leaves
people submitting in the belief that everything they typed is included. See
[Drafts](/docs/concepts/drafts/) for the three calls, why a draft carries a token
rather than an id, and the notice every renderer ships for this.

## Two version lines

**Package versions** move together as one number. Before 1.0, breaking changes
may land in minors and are documented in `MIGRATIONS.md`.

**The spec version** inside each document is independent, because it is the
artifact with real switching costs — your forms and submissions are written
against it. Packages 0.9 and 1.4 can both speak spec `"1"`.

Spec **`"1"` is frozen.** A document that validates today will validate against
every future release that speaks spec 1, save for a few a release had to refuse: one that keys a field `__proto__`, which none
could store an answer under
([0185](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)), and since `0.18.0` those
that [`MIGRATIONS.md`](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md) lists, such as one nested more than 100 levels deep.
It was deliberately shipped as `"0"`
and unstable first, because three things about the model turned out to be
undiscoverable without a renderer and a server in the loop: what happens to a
hidden field's answer, how a repeating-group row keeps an identity that is not
its position, and where a validation check runs. All three are settled, so the
version froze. From here a spec bump is a major event, a document moves forward
with `upgradeSpecVersion` from `@formancy/spec` — one line so far, because each
version has been a superset of the one before — and **submissions never
migrate**. They stay bound to the exact version that produced them, which is
what makes an old one auditable at all.

## Seeing the diff yourself

The same function the server uses is exported:

```ts
import { diffSchemas } from '@formancy/spec'

for (const change of diffSchemas(before, after)) {
  console.log(change.severity, change.kind, change.path, change.detail)
  // lossy  field.removed  model.fields.g.child  Removed. Existing values move to …
}
```

It walks **data paths**, not the field list — so a change buried inside a group
or a repeater template is seen, moving a field between pages is no change at
all, and moving one into a group is a removal plus an addition, because the
submission shape really did change.
