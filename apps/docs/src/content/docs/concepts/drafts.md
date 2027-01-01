---
title: Drafts
description: How a part-filled form is saved and resumed, why a draft carries a token rather than an id, how long a draft and its files are kept, and the three things a host has to get right.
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

```json
{ "version": 3 }
```

Whoever may send the form may start a draft of it, and nobody else: where a response would be answered
`403 forbidden`, so is this call. If your form takes responses from people who are signed in, send the session with it. When the
proof-of-work challenge is on, an anonymous start also sends a solved one in `x-formancy-challenge`; somebody signed in skips it.
A later save or read stays bound to the draft's key. Saving
takes the token alone, so that a draft goes on being saved when a session has run out ([0315](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md)).

Each save keeps the draft for its lifetime from now — thirty days unless the deployment says
otherwise ([how long a draft is kept](#how-long-a-draft-is-kept)) — and holds the files its
answers name, so they are not collected while it is kept. A file it names and cannot hold — one
already collected, one whose bytes never arrived, another form's — does not stop the save: the
answers are kept, and the reply names the file, so the page can ask for it again now rather than
when the response is refused:

```json
{ "version": 3, "unknownFiles": ["0193…"] }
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
  "migration": { "severity": "lossy", "changes": [{ "kind": "field.removed", "path": "model.fields.fax" }] },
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
Every resume that can still be sent hands back the same one, so a draft is one response however late and however
often it is resumed — a draft picked up weeks later still submits, once, **with its files**,
as long as it is still kept. A saved draft holds the files it names, and the collector leaves
a held file alone
([0271](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).
A file that was gone before a save could hold it — the save's reply named it in `unknownFiles` —
is refused `422`, `unknown_file`, until it is uploaded again
([files](/docs/concepts/files/#four-states-and-one-rule)). The refusal is under `_files`, which
is no field's path, so the renderers show it beside no field.

Through 0.15.0 a draft held nothing: an uploaded file was collected a day after it was offered,
saved draft or not, and a draft resumed after that showed the file and was refused on sending.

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

The admin's **Try it**, on a form that is published, does all three of the things below, against a real
server. It sends the draft's token once it has one, and forgets the draft once the response
is stored: `apps/admin/src/fill-pane.tsx`. It is the shortest way to see the flow work
rather than read about it, and the tests beside it hold each of the three by name.

One thing it does not demonstrate: the **anonymous** submission path. The admin is
signed in, so its submissions skip the proof-of-work challenge an anonymous one has to
solve. A draft is started by whoever may send the form, and saved and read back with its token alone.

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
some answers no longer fit it. A question may be gone, or an option somebody chose, or one that
was optional must be answered now. An answer whose question is gone, or has a type the answer
does not fit, is kept: it moves to `data.__orphaned`, or to the `__orphaned` of its row in a list,
and is sent with the form. But it is **not on the form any more**.

If you do not show this, somebody resumes, sees fields they know they filled in
now empty, and submits believing everything they typed is included. Every
renderer ships the notice. In React:

```tsx
import { FormancyForm, FormancyProvider, ResumeNotice } from '@formancy/react'

<FormancyProvider engine={engine}>
  <ResumeNotice migration={resumed.migration} />
  <FormancyForm />
</FormancyProvider>
```

In Angular, beside `<formancy-form />`:

```html
<formancy-resume-notice [migration]="resumed.migration" />
```

And in Vue, with `ResumeNotice` from `@formancy/vue`:

```html
<FormancyProvider :engine="engine">
  <ResumeNotice :migration="resumed.migration" />
  <FormancyForm />
</FormancyProvider>
```

It renders nothing when there is nothing to report. It names the questions the person had
answered that the form no longer asks, says the answers are still kept, and takes focus so it
is not missed on a form somebody has scrolled. Where none of those is gone and something else
changed, it says that questions may be different and asks them to look their answers through. A
question that moved, or that says it was renamed from the key its answer is under, is on the form
still and is not named. The renamed one has its answer; one that moved into a group or out of one
comes back empty, its answer kept aside.

The names come from the server, in `migration.setAside`: each question's `path` and its words with
those of the group or list it stood in, "At home › Street", in the default language of the version it
was on, which nobody else has any more. `migration.changes` is everything the two versions differ in, for
whoever runs the form and not for whoever fills it in. Pass `labels`, by that path, to say a question in
words of your own, or in another language.

**Nothing forces you to render it.** Resuming is your call, because you hold the
transport — so this is the one part of the draft story the library cannot
guarantee, and it is recorded that way in the
[safety analysis](https://github.com/sharkysan/formancy.ai/blob/main/docs/regulatory/SAFETY-ANALYSIS.md)
under B2 rather than glossed over.

### Handle the read-only outcome

When the form changed too much to rebind, `outcome` is `readOnly` and the draft
comes back against its **own** version rather than the current one. The honest
thing is to show it as it was and say it cannot be submitted. The answer carries no
`migration` and no `submissionToken`, so give the notice `{ severity: 'breaking', changes: [] }` yourself, and it says so. Offering "start over" is the other half,
and only you know where that should lead.

## What a draft is not

**Not a submission.** Nothing validates a draft on the way in: it is whatever was
typed so far, including values that would be refused on submit. Validation happens
when it is submitted, against the version being submitted to.

**Not private from the deployment.** The token keeps other *visitors* out. A draft
is a row in your database like any other, readable by whoever can read the
database, and it holds personal data that the person has not yet chosen to send
you. That is worth a thought about retention: a draft, its orphaned answers and the
files it names are kept for its lifetime after its last save, and whether that is
the right length is a question the product has to answer rather than the library.

**Not holding its files once it is sent.** A response sent with the draft's token releases the
files the draft held; what it claimed is the response's, and a file it left out is
collected a day after the save that took hold of it. The draft's answers stay until it expires,
so that a reload after a lost answer still finds the draft and is told the response was
stored.

## How long a draft is kept

**Thirty days after its last save**, unless the deployment says otherwise:
`FORMANCY_DRAFT_LIFETIME_DAYS` in the image, `draftLifetimeDays` for a host composing
`createApp` ([self-hosting](/docs/start/self-hosting/#environment)). Every save starts
the count again; a resume does not, since reading a draft is not working on it.

From the moment it expires the draft is answered as one that is not there: the resume is
a **404** `unknown_draft`, exactly what a draft that never existed gets, so the page
forgets the key and starts again. Within the hour the server's sweep deletes it, and the
files it held are collected a day after that. A save sent with the key of an expired
draft is kept as a new draft under the same key, holding what it carries — the answers the
page still has are not lost because the server's copy was.

The token itself has no expiry, and the lifetime bounds only what a leaked one can **read**:
used more than a lifetime after the draft's last save, it finds nothing of the person's
answers — but whoever reads within it and saves keeps the draft for as long as they go on
saving. What it can **write** has no bound. A save is accepted under any key the server
signed, whether or not a draft is kept under it, so a leaked token can overwrite the draft
while it is kept, and after it expires can save a new one under the same key, which the
person's page, still holding the key, resumes as theirs. Stated here rather than left to be
discovered; the safety analysis has it as C5.

A database upgraded from 0.15.0 or earlier counts its drafts' lifetime from the upgrade, not
from their last save: no draft goes at the first sweep after it, and the files they name
are held from the first start
([migrations](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md)).
