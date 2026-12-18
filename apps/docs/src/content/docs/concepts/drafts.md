---
title: Drafts
description: How a part-filled form is saved and resumed, why a draft carries a token rather than an id, and the three things a host has to get right.
---

A draft is a part-filled form kept so that closing the tab does not lose half an
hour of typing. The public plane is anonymous, so a draft has no account behind
it — which is exactly why it has a key of its own.

## Three calls

**Start one.** The server picks the id and signs it:

```http
POST /f/contact-us/drafts
```

```json
{ "draftId": "0193…", "token": "8f2c…", "submissionToken": "0193….77b1…" }
```

**Save.** Send the token:

```http
PUT /f/contact-us/drafts/0193…
X-Formancy-Draft-Token: 8f2c…

{ "email": "wip@example.ch" }
```

**Resume.** Same token:

```http
GET /f/contact-us/drafts/0193…
X-Formancy-Draft-Token: 8f2c…
```

```json
{
  "outcome": "resumed",
  "version": 3,
  "schema": { "…": "…" },
  "schemaHash": "…",
  "data": { "email": "wip@example.ch" },
  "migration": { "severity": "lossy", "changes": [{ "kind": "field.removed", "path": "fax" }] },
  "submissionToken": "0193….77b1…"
}
```

Without the header both answer **401**. With a token that does not match, the
`GET` answers **404** and the `PUT` answers **403**.

A server that names its senders' roles adds `roles` to the resume of a form that asks who
is filling it in, as it does to the form's read: the roles it holds whoever resumes the
draft to, which the page builds its engine with
([Who is filling the form in](/docs/concepts/logic/#who-is-filling-the-form-in)). They are
the reader's, not the draft's starter's — resume as the person who will send it. The reply is
sent `no-store`: it holds the answers and the token they are sent with.

Forget the key only when the resume answers **404**. Anything else — a `500` because the
deployment's directory is down, a `429`, a server not reached — leaves the draft where it was,
and the key is the only way back to it. A resume that fails also writes nothing: the server asks
for the reader's roles before it moves a draft past a changed form, so the resume that
succeeds is the one that carries `migration`, and the notice below still has something to say.

## Why the token, and why you cannot choose the id

The id used to come from the caller, and neither route checked anything. Knowing
or guessing an id was enough to read a stranger's part-filled form — and to
**overwrite** it, after which that person resumes what they believe is their own
form, does not re-read the fields they already filled in, and submits the
substituted content under their own name.

So the server mints the id and signs it, and the signature is the key
([0062](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0062-a-draft-carries-its-own-key.md)).
A `GET` with a wrong token answers exactly like a draft that does not exist, so
the reply cannot be used to find out which ids are real.

**Keep the token, not the id.** The id is no longer a secret and the token is the
only way back in. Losing it loses the draft, and there is no recovery path —
because a recovery path that works for whoever asks is the hole again.

`localStorage` is the usual place. A link somebody can keep also works, and is
what to use when a draft has to survive a different device:

```
https://example.ch/apply?draft=0193…&token=8f2c…
```

That puts the key in a URL, which means in history, in a shared screenshot and in
any analytics that logs query strings. Decide that deliberately.

## Sending it: the draft's token, not the form's

A response is sent with a token naming the id it will be stored under, and stored once
under it ([0169](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0169-a-response-is-stored-once.md)).
Reading the form hands out one; so does starting a draft, and that one names the **draft**.
Every resume hands back the same one, so a draft is one response however late and however
often it is resumed — a draft picked up a month later still submits, once, **unless it
names a file**. An uploaded file is collected a day after it was offered, saved draft or
not, and a draft naming one that is gone is refused `422`, `unknown_file`, until the file
is uploaded again ([files](/docs/concepts/files/#four-states-and-one-rule)). The refusal is
under `_files`, which is no field's path, so the renderers show it beside no field.

So a page holds two tokens once a draft starts, and **sends the draft's**:

```ts
let sendWith = form.submissionToken          // from GET /f/:path
// …a draft is started, or resumed:
sendWith = draft.submissionToken

const response = await fetch(`/f/contact-us/submissions`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-formancy-schema-hash': schemaHash,
    'x-formancy-submission-token': sendWith,
  },
  body: JSON.stringify(engine.value()),
})
```

The reason is the one path a reload takes. Somebody presses *Send*, the answer never
arrives, they reload: the page resumes the draft and they press *Send* again. With the
draft's token that is the same response, answered `409 submission_token_spent` and stored
once. With the form's, the reload sends a different token, and the response is stored twice.

Keep the token in a header, as the draft's key: a URL lands in logs.

**Once the response is stored, the draft is finished, so forget it.** That is a `201`, and it
is also a `409 submission_token_spent`, which says the first send of this response was
stored. Do the same for both: drop the draft's key, and drop the save still waiting out the
quiet.

```ts
const refusal = response.ok ? undefined : await response.json()
if (response.ok || refusal?.error === 'submission_token_spent') {
  clearTimeout(pending)                       // the debounced save, below
  localStorage.removeItem('draft.contact-us') // wherever the draft's key is kept
}
```

Keep the key after a `409 submission_token_spent`, and every later visit resumes a draft
whose every send is refused as already sent. Leave the save to fire, and it finds no draft,
starts a new one holding the answers that were just stored, and remembers it. The next visit
then resumes that draft and sends its token, which nothing has spent, and the same response is
stored twice. Sending inside the quiet is the ordinary case: somebody types the last answer
and presses *Send* at once. The same holds for a save already waiting on the server to start
its draft when the response is stored: let that draft go rather than keep its key.

## Where this is demonstrated

The admin's **fill in** tab does all three of the things below, against a real
server. It sends the draft's token once it has one, and forgets the draft once the response
is stored: `apps/admin/src/fill-pane.tsx`. It is the shortest way to see the flow work
rather than read about it, and the tests beside it hold each of the three by name.

One thing it does not demonstrate: the **anonymous** submission path. The admin is
signed in, so its submissions skip the proof-of-work challenge an anonymous one has to
solve. The draft routes themselves take no identity at all, so those are exactly the
public ones.

## The three things to get right

### Debounce the save

The obvious implementation saves on every change, and every save is a database
write. A form somebody is typing into produces one per keystroke.

```ts
let pending: ReturnType<typeof setTimeout> | undefined

engine.subscribe(() => {
  clearTimeout(pending)
  pending = setTimeout(() => void save(engine.value()), 2_000)
})
```

Two seconds of quiet is a reasonable floor. The draft routes are rate-limited on
the same terms as submissions, so an undebounced save will start returning
**429** rather than quietly costing you — but a form that hits its own rate limit
while somebody types is a form that stops saving exactly when they are working
hardest.

**Subscribe before the form can be changed.** A change made before the subscription schedules
no save, and whatever fills a field the moment it appears can get there first: React may run a
`useEffect` a task after the commit that draws the form. In React, subscribe in a layout effect,
or read the answers with `useSyncExternalStore`, which reads them again once it has subscribed,
so a change made before that is not lost.

**Start the draft once, even while the first start is under way.** The quiet runs out again if
the server is slow to answer the start and somebody types on, and that save finds no draft
yet either. Started a second time, the second draft replaces the first in what the page keeps,
and the first stays on the server with nothing to finish it. Keep the start that is under way,
and have a save made meanwhile wait for it:

```ts
let starting: Promise<Draft> | undefined

const start = (starting ??= startDraft())
const draft = await start
if (starting === start) starting = undefined
```

### Show the migration report

A resume can come back with `migration`, which means the form was republished and
some answers no longer have a field to sit in. They are kept — moved to
`data.__orphaned` and never deleted — but they are **not on the form any more**.

If you do not show this, somebody resumes, sees fields they know they filled in
now empty, and submits believing everything they typed is included. Both
renderers ship the notice:

```tsx
import { FormancyForm, FormancyProvider, ResumeNotice } from '@formancy/react'

<FormancyProvider engine={engine}>
  <ResumeNotice migration={resumed.migration} labels={{ fax: 'Fax number' }} />
  <FormancyForm />
</FormancyProvider>
```

```html
<formancy-resume-notice [migration]="resumed.migration" [labels]="labels" />
```

It renders nothing when there is nothing to report, names what was set aside,
says the answers are still kept, and takes focus so it is not missed on a form
somebody has scrolled. Pass `labels` where you can: a field key is what the
schema calls it, not what the question asked.

**Nothing forces you to render it.** Resuming is your call, because you hold the
transport — so this is the one part of the draft story the library cannot
guarantee, and it is recorded that way in the
[safety analysis](https://github.com/sharkysan/formancy.ai/blob/main/docs/regulatory/SAFETY-ANALYSIS.md)
under B2 rather than glossed over.

### Handle the read-only outcome

When the form changed too much to rebind, `outcome` is `readOnly` and the draft
comes back against its **own** version rather than the current one. The honest
thing is to show it as it was and say it cannot be submitted, which is what the
notice does for `severity: 'breaking'`. Offering "start over" is the other half,
and only you know where that should lead.

## What a draft is not

**Not a submission.** Nothing validates a draft on the way in: it is whatever was
typed so far, including values that would be refused on submit. Validation happens
when it is submitted, against the version being submitted to.

**Not private from the deployment.** The token keeps other *visitors* out. A draft
is a row in your database like any other, readable by whoever can read the
database, and it holds personal data that the person has not yet chosen to send
you. That is worth a thought about retention: orphaned answers in particular
persist indefinitely, and deciding how long is a question the product has to
answer rather than the library.

**Not expiring.** The token has no expiry, so a leaked one stays good until the
draft is swept. That is a weaker bound than an expiry would be, and it is stated
here rather than left to be discovered.
