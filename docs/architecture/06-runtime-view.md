# 6. Runtime view

The flows worth drawing. The first two are the ones the whole design is arranged around.

## 6.1 A keystroke

```
person types
   │
   ▼
renderer  ──▶ engine.setValue(path, value)
                  │
                  ├─ store writes the value, and in the same write clears a choice
                  │  from a list that reads what it changed (6.16, 0253)
                  ├─ dependents marked dirty on a bitset over node indices
                  └─ mutation joins the current microtask transaction
                              │
                        microtask boundary
                              │
                  ┌───────────┴────────────┐
                  │ evaluate dirty nodes    │  push-dirty / pull-compute:
                  │ in topological order    │  nothing recomputes until read
                  └───────────┬────────────┘
                              │
                  invalidate the snapshot of every field
                  whose observable state actually changed
                              │
                  one notification, carrying that set
                              │
                  ┌───────────┴────────────┐
                  ▼                         ▼
        React: useSyncExternalStore   Angular: signals, OnPush
        re-renders only fields whose  marks only those components
        snapshot identity changed     dirty
```

Two properties do the work. Mutations within a microtask are **coalesced**, so
a transaction touching twenty fields notifies once. And a snapshot's identity
changes only when that field's state changes
([0020](../decisions/0020-identity-stable-snapshots.md)), which is what lets
both frameworks avoid re-rendering the rest of the form — and lets React work
with no memoisation on the consumer's side.

Measured at ≈0.54 ms against a 1 ms budget on a large form, re-measured 2026-10-19
([§9.3](09-quality-requirements.md)).

## 6.2 A submission, and the server's replay

```
browser                              server
───────                              ──────
GET /f/contact-us             ───▶  the current version, and a token naming the id
                              ◀───   this response will be stored under (no-store)
  (a draft started or resumed hands out one naming the draft — send that one instead)
        │
engine validates (UX only)
        │
        ▼
POST /f/contact-us/submissions
  X-Formancy-Schema-Hash: abc…  ───▶  anonymous and the challenge on? solved and unspent?
  X-Formancy-Submission-Token          │      otherwise 400 challenge_*  (spends the challenge)
  X-Formancy-Challenge                 │      (the same check on POST …/drafts and POST …/files)
  { answers }                          ▼
                                  may this caller submit? (private until opened, origins)
                                       │      otherwise 403
                                       ▼
                                  the token: present (anonymous), signed for this form,
                                  its id not stored yet?
                                       ├─ missing      → 400 submission_token_required
                                       ├─ not ours     → 400 submission_token_invalid
                                       └─ stored       → 409 submission_token_spent, with the id
                                       │
                                  the declared hash the current version's?
                                       └─ otherwise → 409 FORM_VERSION_CHANGED
                                                       with the current schema
                                       │
                                       ▼
                                  rebuild the engine from THAT version
                                       │
                                  pin the clock for this submission
                                       │
                                       ▼
                                  replay in server mode:
                                   · drop what arrived for every
                                     computed field, then recompute it
                                     (nothing where it cannot, 0181 — as
                                     the browser holds nothing there, 0251)
                                   · recompute visibility and requiredness
                                   · strip values under server-hidden subtrees
                                   · run every validator (see note below)
                                       │
                                  ┌────┴────┐
                                  ▼         ▼
                              invalid     valid
                                  │         │
                          errors in the     ├─ insert under the token's id — taken already?
                          identical shape   │  then nothing below, and 409 (two sends at once)
                          the client uses   ├─ store canonicalData, not the body: submission(),
                                            │  without what a skipped page holds (0246),
                                            │  bound to form_version_id
                                            ├─ claim the files it names
                                            ├─ write the audit row
                                            └─ enqueue the webhook job
                                                 …all in ONE transaction, at READ COMMITTED (§8.14)
```

**A response is stored once** ([0169](../decisions/0169-a-response-is-stored-once.md)). The
token names the id, and that id is the submission's primary key, so a response sent again —
the retry a lost answer forces, a replay — is refused rather than stored, delivered and audited
a second time. Nothing refused on the way spends it: not the challenge, not the version, not
invalid answers. The lookup before the replay is what answers a second send *sent*; the insert
is what decides between two that arrive together, since both find nothing when they look. A
signed-in submitter may leave the token out and is stored under a fresh id.

Redrawn with the token, this diagram also lost three things it used to claim and the code
does not do: proceeding on an older version whose diff is compatible (a stale hash is
refused, always), storing the schema hash on the submission (the version row has it, joined
by the foreign key), and caching the compiled program by hash (the engine is built for each
replay).

The replay is a **check** rather than a second opinion only because the engine
is the same build ([0006](../decisions/0006-one-engine-build.md)) and the clock
is injected ([0019](../decisions/0019-injected-capabilities.md)). Without
either, the two evaluations could legitimately differ and the comparison would
mean nothing.

> **`runsOn` decides which validators run here.** `runsOn: 'both' | 'client' |
> 'server'`, defaulting to `both`, is what lets a uniqueness check be
> server-only and a debounced hint client-only. The replay filters out anything
> marked `client`, and the browser filters out anything marked `server` — the
> same rule, read from the same document, applied from the two ends
> ([0043](../decisions/0043-runs-on.md)).

The single transaction is the reason for choosing PostgreSQL
([0024](../decisions/0024-postgres-over-mongodb.md)): "the webhook fired but the
submission rolled back" is the worst support burden a self-hosted product can
have.

## 6.3 Delivering a webhook

```
every 5s, one pass at a time, in the server process
   │
   ▼
claimDueDeliveries(now, 20)      state = 'pending' AND next_attempt_at <= now
   │                             NO row lock — see the replica note below
   ▼
for each: the webhook still exists?
   ├─ no ──▶ state = 'dead'      nothing left to deliver to; retrying forever
   │                             against a deleted destination helps nobody
   ▼ yes
resolve the hostname OURSELVES
   │
   ├─ any address private? ──▶ refuse, without opening a socket
   │                           (unless FORMANCY_WEBHOOK_ALLOW_PRIVATE)
   ▼
POST through an undici agent whose lookup returns ONLY the checked address
   │     · Host header and SNI keep the original name, so TLS still validates
   │     · redirect: 'manual' — a redirect is a destination nothing checked
   │     · Stripe-scheme signature over `timestamp.body`
   │     · X-Formancy-Event-Id stable across attempts; attempt number sent,
   │       deliberately NOT signed, so a retry reuses the signature
   │     · response read to 64 kB and never interpreted
   ▼
afterAttempt(delivery, outcome, now, random)      pure; the only decision-maker
   │
   ├─ ok ──────────────▶ state = 'delivered'
   ├─ attempt < 8 ─────▶ state = 'pending', next_attempt_at = now + backoff
   │                     exponential with FULL jitter, so an outage's backlog
   │                     does not retry in one thundering instant
   └─ attempt == 8 ────▶ state = 'dead', lastError kept
```

A thrown send is caught and turned into a failed outcome rather than allowed to
escape, because escaping abandons every remaining delivery in the batch.

The pass is deliberately one batch that returns, not a loop that never does:
what to do is `@formancy/server-core` and testable without a clock or a
network, and when to do it is the host's
([0049](../decisions/0049-one-polling-worker.md)). The same decision records why
this is **not** a distributed queue — `claimDueDeliveries` takes no lock, so a
second replica delivers everything a second time.

## 6.4 Publishing a form

```
author saves
   │
   ▼
validateSchema           structural (ajv) then semantic:
   │                     duplicate keys · rename legality · nested repeaters
   │                     pages below top level · uncompilable patterns
   │                     logic targets · unresolvable message references
   ├─ invalid ──▶ errors written for a form author, not a compiler
   ▼
compile every expression, build the dependency graph
   ├─ cycle ──▶ refused, with the trace   ([0018](../decisions/0018-static-dependencies.md))
   │                     a node per field, so the trace names fields
   │                     ([0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md))
   │                     but two suggestions reading each other, alone
   │                     in their loop, are a pair and pass
   │                     ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md))
   ▼
re-check every expression with leaves typed as the MODEL says
   │                     the engine types them `dyn`, so an unfinished answer
   │                     is not an error — which also lets `seats * 4` compile
   │                     and then fail for every value, silently, forever
   ├─ no overload ──▶ refused, naming the fix
   │                     ([0054](../decisions/0054-expressions-that-never-work.md))
   ▼
canonicalise and hash                      ([0010](../decisions/0010-canonical-hash.md))
   │
   ▼
read the form and its current version   ← an attempt starts here, and again here
   │                     when the write below finds the form moved
   │                     ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md))
   ├─ hash == the current version's ──▶ that version, unchanged. Not a new row:
   │                     republishing what is already published is a no-op, and
   │                     `UNIQUE (form_id, schema_hash)` is what makes it one
   ▼
the request declared the version it opened?  ← optional: a script composes a
   │                     document rather than opening one, and declares nothing
   ├─ declared, and something else is current ──▶ version_changed, carrying that
   │                     schema, so the editor shows the difference
   │                     ([0092](../decisions/0092-publishing-declares-what-it-opened.md))
   ▼
list the form's versions
   ├─ hash == an OLDER version's ──▶ already_published, with that version's number,
   │                     once the form is read again and has not moved; a
   │                     published version is immutable and cannot be published
   │                     twice, and without this the insert raised 500
   ▼
take the next version number
   │
   ▼
the form's kept examples, run against the current version and the new one,
   │                     in server mode, from the kept sample, compared by the
   │                     scenario panel's comparedToLastRun
   ├─ held, and no longer ──▶ a sentence in the 201's warnings, naming it,
   │                     both versions and what happened — never a refusal
   │                     ([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md))
   ▼
ONE transaction, at READ COMMITTED, which its connection asked for, written
   │                     only while the form is still as read
UPDATE forms SET current_version_id = new
   │     WHERE current_version_id = the one read   ← the row's lock: a second
   │     (a new form: INSERT … ON CONFLICT (path)       publish of the form waits,
   │      DO NOTHING, pointing at the new version)     then no longer matches
   ├─ no row ──▶ nothing written: another publish moved the form. The attempt
   │                     starts again from the read; overtaken on every attempt,
   │                     version_changed, naming what is current
   ▼
INSERT a new form_versions row          ← never an UPDATE; a trigger enforces it
   │                     ([0025](../decisions/0025-immutability-in-the-database.md))
INSERT the audit row
```

A form that could loop is never persisted, but for a pair of suggestions, which writes
one of its two fields at most and each once. A published version is never
modified. The same reads and decisions, up to the version number and the examples, are the preview's
(`server-core/previewing.ts`, `POST /forms/preview`): `judgeDocument` and `standingOf` are asked by both, and only the publish goes
on to write. The preview goes on to send the form's newest responses to the document in thought
(`server-core/responses-sent-to.ts`), against the version each was sent to, until a second is over, asked after each, and other requests have their turn then too (`othersFirst`)
([0306](../decisions/0306-publishing-says-first-what-it-comes-to.md)).
**The republish of the current version comes before the declaration
check**, and that order is the point: an editor whose document already matches
what is published has nothing to merge — somebody else wrote exactly what they
were going to write — and a repeated deploy of an unchanged schema must not
manufacture a version.

**Everything from the read of the current version to the write is one
attempt**, and the write is its condition: the storage moves the form only from
the version the attempt read, and says whether it did. Another publish landing
anywhere in between — while the versions are listed, the number taken, the
examples run — leaves the attempt unwritten, and the publish starts again from a
fresh read, answered as though the two had come one after the other: refused if
it declared a base, the republish if the other published the same document, the
next version if it declared nothing. The examples run outside any lock, so a
slow form holds nobody else's publish
([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)). And the second expression check runs *here* rather than in the
engine: a form already published with that mistake keeps opening for whoever is
halfway through filling it in, with the one field that never fills in that it
has always had.

## 6.5 Resuming a draft after the form changed

```
resume(draftId)
   │
   ▼
diffSchemas(draftVersion, currentVersion)
   │
   ├─ compatible ──▶ rebind silently to the current version
   │
   ├─ lossy      ──▶ rebind, produce a migrationReport, and move an answer whose
   │                 field went, or no longer fits it, to __orphaned — NEVER deleted
   │
   └─ breaking   ──▶ leave the draft read-only against its original version,
                     and offer an explicit "start over"
```

Migration is lazy, one draft at a time, on resume
([0027](../decisions/0027-lazy-draft-migration.md)). Never deleted *by the migration*: the
draft itself, its orphaned answers with it, goes when it expires (6.22). A rebind keeps the
draft's expiry, and holds the files the migrated answers name — not one moved to
`__orphaned`, which no file field reads. A batch migration over
everyone's saved answers at publish time would be the same operation performed
at the worst possible moment and without the option to decline.

A resume also hands back the token the draft's response is sent with — the same one every
time, naming the draft — so a draft is one response however late it is resumed and however
often, and is stored once (6.2).

**Submissions never migrate.** Only drafts do. That distinction is what makes a
two-year-old submission readable against the schema that produced it.

## 6.6 Uploading a file

```
browser                              server
───────                              ──────
POST /f/claim/files
  { field, name, size,       ───▶  maySubmit — the submission's gate, the same function
    contentType }                   the field's accept and maxFileSize, the operator's ceiling
                                       ├─ refused ──▶ 403 · 413 · 400, before a byte is sent
                                       ▼
                                  INSERT the row: offered, key minted from form and id
                      ◀───  201 { id, storageKey, uploadUrl }

PUT uploadUrl  (bytes)       ───▶  this form's file, and still offered?   404 · 409 already_uploaded
                                  the size the offer named?               400 size_mismatch
                                       │
                                  leaseFile   UPDATE SET receiving_until = now + 2 min
                                              WHERE offered AND (no lease OR it has run out)
                                       ├─ no row ──▶ 409 busy, before the bytes are scanned
                                       ▼
                                  the deployment's scanner, if it has one
                                       ├─ finding ─────────▶ release · 422 refused_by_scanner
                                       ├─ cannot be asked ─▶ release · 503 scanner_unavailable
                                       ▼
                                  the row still names this lease, and it has not run out?
                                       ├─ no ──▶ release · 409 busy
                                       ▼
                                  put the bytes under the minted key
                                       │
                                  settleFile  UPDATE SET stored, receiving_until = NULL
                                              WHERE offered AND receiving_until = this lease
                                       ├─ no row ──▶ 409 busy: the write outlasted it
                                       ▼
                      ◀───  204

POST /f/claim/submissions    ───▶  the replay in 6.2, then in its ONE transaction:
  { evidence: [{ id, … }] }         UPDATE SET claimed, submission_id
                                    WHERE id IN (…) AND stored
                                       └─ fewer rows than named ──▶ the whole submission rolls back:
                                                                    422 unknown_file, naming them

every 15 minutes, in the server process:
  UPDATE SET collecting
  WHERE (offered or stored, created more than a day ago,
         no saved draft holding it, none holding or letting go of it within the day)
        OR collecting
        and no other transaction is writing it  (SKIP LOCKED: never waits)
                                       │  each one returned:
                                       ▼
                                  the bytes removed, then the row, WHERE collecting;
                                  one the store refuses passed over, for the next pass
```

The order is the design, in five places. **The row before the bytes**, so an upload that dies
halfway leaves something the collector knows to look for; **the claim inside the submission's
transaction**, so a submission exists if and only if its files belong to it
([0055](../decisions/0055-files-are-claimed.md)). **The collector's take before its removal**, so
that a file is either a submission's, with its bytes, or the collector's, whose claim is refused:
a pass that read the files and deleted them by id later, removing their bytes in between, let a
submission that committed meanwhile be answered `201` and lose its file. The take yields to a
respondent: a file a claim is writing is left for the next pass, never waited for, since a take
that waited could deadlock with a claim of two files and have PostgreSQL end the claim. A pass that
dies after the take leaves files no claim can take, which the next pass takes again whatever their
age, and finishes ([0270](../decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)). A file a saved draft
holds is not rubbish while the draft is kept, and one a draft lets go of has its day from then (6.22). **The scan before the bytes are kept**, so a
file the scanner refuses is never in the store
([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)). And **one request between
the lease and the settle**, because the scan is where the time goes: a request that wrote back
the row it read before scanning could, after a faster one's file had been claimed, put the row
back to `stored` with no submission — for the collector, a day later
([0153](../decisions/0153-a-file-is-received-by-one-request-at-a-time.md)).

Every guarded write is one conditional `UPDATE` whose row count is the answer, so two requests
racing each other are decided by the database rather than by whichever check ran first — at
`READ COMMITTED`, which every connection the server writes on asks for as it starts, and which tests
the second again once the first commits (§8.14). Every
way out of the `PUT` that keeps nothing releases the lease before it replies, so a `PUT` of the
same file sent again, as the reply invites, is not refused as busy; a release that fails leaves
the reply as it was, and the lease runs out on its own. A write that outlasts its lease is the
one thing the lease does not stop: its settle is refused, but its bytes land under the same key
([§11.2](11-risks-and-debt.md)).

## 6.7 Writing a form from a sentence

```
pane ─ PromptRun (6.11)      authorForm, in builder-core                      host's AskModel
───────────────────────      ───────────────────────────                      ───────────────
Write it
  run.write: stop = createStop()
  busy, Stop shown    ───▶   for attempt 1 … limit
                               stopped already? ──▶ ended: stopped
                               ask({ kind, system, user, attempt, limit,
                                     followUp from attempt 2 }, turn)  ───▶  its request
                                 ├─ Stop pressed, or the pane goes with a run of its own
                                 │     ──▶ turn.onCancel ──────────────────▶  abort, if it listens
                                 │     ──▶ ended: stopped; a later answer settles nothing
                                 ├─ rejected with ModelBusyError ──▶ ended: busy, no reason
                                 ├─ rejected or threw ──▶ ended: unreachable, with its reason if any
                                 ▼
                               readAnswer
                                 ├─ {"declined": why} ──▶ ended: declined, with the reason
                                 ├─ {"declined": ""}  ──▶ the next turn asks for the reason
                                 ▼
                               validateSchema → the engine's compile → expressionProblems
                                 ├─ refused ──▶ the complaint goes into the next turn
                                 ▼
                               ok: the document
                             every attempt refused ──▶ ended: gave-up
                      ◀───   resolves, however it ended

  proposalStatus(result)           ──▶ the live region: one sentence for each ending
  proposeEdit(current, document, examples)
    one or more examples ──▶ runScenarios on current and on document
                         ──▶ comparedToLastRun ──▶ what would stop holding, and hold again
                         ──▶ proposalHeading names the first; the status names both (0159)
    none, or an empty list ──▶ examples is undefined: no verdict, rather than an empty one
  ──▶ the review ──▶ applyProposal (0109)
```

**The stop is the person's, and it does not wait for the host.** Each turn is raced against
it, so the run ends the moment Stop is pressed, or a pane holding its own run is unmounted
or destroyed — a run the host holds goes on without its pane (6.11). The host is told through `turn.onCancel` and may abort its request. A host that ignores it is
stopped all the same, and its answer, when it comes, resolves a promise nothing is waiting
on. **A host's error is an ending, not an exception.** `authorForm` resolves with
`ended: 'unreachable'` and the error's message, so the sentence the pane says is decided once,
in `proposalStatus`, and not by two panes each catching the rejection
([0157](../decisions/0157-a-models-turn-can-be-stopped.md)). A model that rejects with
`ModelBusyError` was not asked, and nothing is wrong with it: the run ends `busy`, with no
reason, and the pane says from its catalogue that another request is waiting
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)). Only the latest complaint goes
back to the model, in `user` for a host that keeps no conversation and alone as `followUp`
for one that does ([0056](../decisions/0056-agents-get-the-checks.md)).

**A decline is an ending too.** The briefing offers the model `{"declined": "<why>"}` for a
request the format cannot express, and an answer of exactly that shape ends the run on the
turn it came, before any check. Another turn would be paid for to hear the same answer, or
to talk the model out of it. The pane says the model declined and shows its reason, as text, in place of
the problem list ([0158](../decisions/0158-a-model-may-decline.md)). The same shape with no
reason in it is neither an ending nor a document. It is not checked as a form, whose schema
would call the key a misspelling and tell the model to write a document after all. The
next turn's complaint asks for the reason, and shows the decline as the briefing does.

## 6.8 Carrying a turn by hand

```
prompt pane              authorForm (6.7)          relay, in builder-core          relay pane            person
───────────              ────────────────          ──────────────────────          ──────────            ──────
Write it        ───▶     ask(prompt, turn)  ───▶   one waiting already?
                                                     └─ yes ──▶ rejects with ModelBusyError:
                                                                the run ends busy (0162)
                                                   waiting = { prompt, message, followUp }
                                                   onCancel ──▶ clears it
                                                   tells subscribers   ───▶   draws the turn, and
                                                                              relayLeaves(kind):
                                                                              what it carries;
                                                                              focus to Copy
                                                                              Copy ──▶ clipboard ──▶  a chat of
                                                                              (follow-up on a retry)   their own
                                                                                                         │
                                                   answer(text)        ◀───   Check this answer  ◀───  pastes back
                                                     ├─ no object, not anyway ──▶ 'no-object': the turn waits,
                                                     │                             "Use it anyway" offered
                                                     ├─ nothing waiting (stopped) ──▶ 'nothing-waiting'
                                                     ▼
                                                   clears the turn, resolves ask(text)
                         readAnswer → checks  ◀────┘
                         next turn, or the result ──▶ the review (0109)
Stop, or a pane goes  ─▶ turn.onCancel ──────────▶ the turn is cleared, and the pane draws nothing
  with its own run
```

**The relay is a host's model, and only that.** `authorForm` asks it as it asks any
`AskModel`, races it against the stop, and checks what comes back; the relay decides only
what a pane cannot be trusted to decide twice — one turn at a time, a paste with no object
in it held back, and a stop clearing the turn
([0160](../decisions/0160-a-person-carries-the-models-turn.md)). The playground asks it from
the prompt pane and the scenario pane's drafting part, and from the translations pane under
its own tab (6.9), so the turn one of them holds refuses another's: that run ends `busy`, and
its pane says another request is waiting
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)). The request leaves the page
on the clipboard, by the person's press, and the answer comes back the same way. The relay
and its pane call nothing. Each turn that arrives while the pane is drawn takes the focus to
Copy, described by the turn and what to do with it: from then on the run waits on the person,
and a failed answer took the pane, and the focus in it, away before the retry drew it again.
A turn found waiting when the pane is drawn again (6.11) takes none: the person was using
another control. What was pasted is bound to nothing but the run that is waiting: the review's
diff against the document the run was asked against is what shows a paste that answered
something else (SAFETY-ANALYSIS D10). What the pane says leaves is said for the turn's kind,
which the run set on its prompt: the whole form for an edit, and part of it without the rules
for a translation or examples
([0167](../decisions/0167-the-relay-says-what-each-request-carries.md)).

## 6.9 Asking a model for what a language is missing

```
review part (in the translations pane)   builder-core                                     model (6.7, or 6.8's relay)
──────────────────────────────────────   ────────────                                     ───────────────────────────
"Ask a model for the N missing messages"
  stop = createStop()             ───▶   translateCatalogue(ask, form, locale)
                                           translationPrompt(form, locale)
                                             rows = catalogueFile(form, locale), target ""
                                             + where each is used (the live-id walk)
                                             + the language's own translations, for register
                                             nothing missing ──▶ ok, no model asked
                                           askChecked                          ───────▶   { system, user }
                                             not JSON, not a catalogue file,
                                             another locale, a decline with
                                             no reason ──▶ asked again, that problem alone
                                             a decline ──▶ ended after its turn
                                             another pane's turn waiting ──▶ ended busy,
                                               in the prompt pane's sentence (0162)
                                             ok ──▶ ids not asked: dropped
                                                    ids asked, empty or blank: still missing
                                                    asked: each id with the source sent
  proposeTranslation(session, answer[, earlier])
                                           keep what is still missing in the form now,
                                             each with the source sent, not the model's echo
                                           scratch session ← importCatalogue(kept)
                                             the import's rules: stale named, empty erases nothing
                                           rows { id, source, was, now, flags: stale | unchanged }
                                           proposeEdit(form now, scratch document)
                                           basedOn: the earlier proposal's, for the rest
                                         translationToReview: no rows ──▶ none held
  no rows: the status says why, the ids dropped, Ask again
  rows: the review: source · before · proposed · to look at,
  the form as proposed at that locale, Apply · Discard · Translate the rest
  Apply ──▶ applyProposal (0109): refused if the form moved, else one undo step
```

**Only what is missing, and only through the import.** The request holds the messages nobody
has written in that language, each with where the form uses it. The form's rules are not
sent, and neither is the document. An answer lands only where a message is still missing
when it arrives, so a translation a person typed while the model was answering is dropped
rather than overwritten. It lands by `importCatalogue`, in a scratch session, so the
proposal is what the import would have written from the same file uploaded by hand, with
two differences the request knows better than the answer: each source is the one the model
was sent, so *stale* means the English moved after it was asked, and a target of nothing but
spaces is one left empty
([0161](../decisions/0161-a-model-translates-only-what-is-missing.md)).

**An answer that writes nothing is not held.** Every message left empty, or every
translation dropped because a person wrote it first: there is nothing to apply or discard,
so the part offers Ask again, and the status and the list of what was dropped say which.

**The review belongs to its language.** The part is keyed by the locale in both builders, so
choosing another language, like leaving the tab, ends a run the part holds itself (0157).
A run the host holds goes on, and is drawn only under its own language (6.12). Through the
relay, the turn is drawn where the prompt pane's is (6.8), at the top of either builder.
*Translate the rest* asks over the proposal under review, and the answer is written over it
and held against its basis, so the two land together, or neither does if the form moved in
between.

## 6.10 Drafting examples from what the author said

```
drafting part                  draftScenarios, in builder-core                 host's AskModel (or a relay, 6.8)
─────────────                  ───────────────────────────────                 ─────────────────────────────────
Draft examples
  stop = createStop()  ───▶    scenarioPrompt(document, intent,
                                 { initialValue, existing })
                                 fields by data path, types, labels, options,
                                 the engine's codes, the form's own codes by name,
                                 where examples start, names taken, the words —
                                 no rule, no pattern, no bound, not required
                               askChecked (6.7's loop)                  ───▶   its request
                                 ├─ stopped / unreachable / busy / declined ──▶ ended, as 6.7
                                 ▼
                               each item read on its own
                                 ├─ none is an example ──▶ the reasons go into the next turn
                                 ▼
                               ok: drafts, and the items that were not, with why
                       ◀───    resolves, however it ended
  draftStatus, draftProblems ──▶ the live region, and the list beneath it
  draftQuotes                ──▶ the model's words, quoted: why it declined, or its last answer

  on every render, for each draft waiting:
    draftVerdict(document now, draft, { initialValue, mode })  ──▶ runScenarios: holds, or why not
  Keep    ──▶ keepDraft(document, scenarios, draft, options)
                ├─ a name already in the list    ──▶ refused, and said
                ├─ a path this form does not have ──▶ refused, and said
                ▼
              onChange / scenariosChange([...scenarios, draft]) ──▶ the host's list ──▶ the panel (0111)
  Discard ──▶ the draft leaves; nothing reaches the host
```

**What the model is never shown is the point.** A drafted example is worth having only if it
can disagree with the form, so the request carries what an example has to name and what the
author said, and none of what the rules do. **The engine, not the model, says whether a
draft holds**, with the panel's own options, every time the part is drawn, so an edit made
while a draft waits changes its verdict. **A person keeps each one**, and a draft that fails
can be kept: the failure is the question the person answers
([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).

## 6.11 A turn that outlives the pane that asked

```
page (host)                       PromptRun, in builder-core            prompt pane, in either builder
───────────                       ──────────────────────────            ──────────────────────────────
run = createPromptRun()           { instruction, asked, busy, result,   subscribe ──▶ draws the snapshot
  beside the relay                  proposal, refusal } — one object      Write ──▶ run.write(ask, session,
                                    until something in it changes                   { examples, attempts })
                                  write: one at a time; the box
                                    cannot change while it waits;
                                    asked: the words, kept with
                                    what the run comes to
                                  authorForm (6.7), its own stop ───▶  (6.8: the relay's turn waits)
  the visitor looks elsewhere:                                          unsubscribes — nothing is stopped
  Schema, another tab, the
  other builder
  back: the relay pane drawn again over the turn still waiting — no focus moved (0163)
                                  the answer pasted, checked ──▶
                                  proposeEdit(document when asked) ──▶  held
  the pane drawn again                                                  subscribes ──▶ the box, the review
                                                                        naming `asked`; Stop while it waits
                                  apply(session) ◀──────────────────── Apply: refused if the form moved (0109)
  another demo ──▶ run.discard(): stops a run in flight, forgets it and what it came to
pane given no run ──▶ makes its own, and stops it when it goes (0157)
```

**The run is the host's when the host holds it.** A run lived in the prompt pane, and a
pane taken off the screen stopped it, so a turn carried by hand ended whenever the visitor
looked at anything else. `createPromptRun` holds the run, its stop and what it came to
outside any pane; a pane given one only subscribes, and its going ends nothing. Stop ends
it from whichever pane shows it. The proposal is held against the document the run was
asked over, so Apply refuses it if the form moved while it waited, wherever that happened.
Once the run has answered, the box is the person's again, so the words it was asked with are
kept beside what it came to and drawn in the review: a review read beside a box that says
something else by then still says what it answers. A relay pane drawn again over the turn
still waiting moves no focus; only a turn that arrives while it is drawn does.
Each pane reads whether Stop had the focus as the run reports its end, before drawing it,
because the run ends in a promise no pane may still be awaiting
([0163](../decisions/0163-a-models-run-belongs-to-the-host.md)). The playground holds one at
the page, beside the relay, and discards it when another demo is chosen. The translations
pane's run (6.9) and the drafting part's (6.10) are held the same way since 0164 (6.12).

## 6.12 A translation held for its language, and drafts for their form

```
page (host)                    builder-core                                  parts, in either builder
───────────                    ────────────                                  ────────────────────────
translation = createTranslationRun()
                               { locale, busy, result, proposal, refusal }   pane opens on the run's locale
                               translate(ask, session, locale): forgets      Ask ──▶ translate
                                 the last, asks for locale's missing ones    Translate the rest ──▶ rest
                               rest: over the held proposal, its basis kept
                               apply: nothing while a run waits
                               translationOn(state, drawn, document)
                                 drawn == locale ──▶ the run                  the review, Stop, Apply
                                 another, waiting or held ──▶ elsewhere       one sentence, nothing else
                                 locale left the form ──▶ elsewhere, gone     the sentence, Stop or Discard
                                 another, came to nothing ──▶ idle            Ask for the language drawn
drafting = createDraftRun()
                               { intent, form: the id asked over, busy,      the box ──▶ describe
                                 result, drafts, note }                      Draft ──▶ draft(ask, session)
                               draft over another form: forgets its run
                               draftsOn(state, session)
                                 session's form id == form ──▶ the run        drafts, judged against this
                                                                               session's document as it is
                                 another id ──▶ the words only                no drafts, Draft idle
                               keep(draft, session, list): refused for
                                 another form; else keepDraft (0162)         Keep ──▶ the host's list
  the visitor looks elsewhere: Schema, another tab, the other builder        unsubscribe — nothing ends
  back: a new session over the same text ──▶ the same form id ──▶ drawn again, waiting or with drafts
  another demo ──▶ discard() on each: a run in flight stopped, forgotten, its turn cleared
part given no run ──▶ holds its own: stopped when it goes; the drafting's also on another session
```

**Each run is held for what it is about.** A translation is about a language and drafts are
about a form, so each holder keeps that, and one decision in `builder-core` says what a part
drawn somewhere else shows of it. A translation under another language is named and not drawn,
because its review and its Apply would read as that language's. Once its own language has left
the form no part is drawn under it, so every language names it as gone and offers its Stop or
its Discard, still drawing none of it; drafts over another form are
not drawn at all, because Keep would add them to the wrong list. The form is its id, which is
what survives the playground opening a new session over the same text every time *Build* is
shown, and what changes when it opens another form. The stops, and the rule that an ending
lands only on the run still in flight, are the three holders' one shared part
([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)).

## 6.13 Asking the deployment's model through its server

```
admin, in the browser                      server                                  provider
─────────────────────                      ──────                                  ────────
signed in ──▶ GET /model ───────────────▶  requires form.publish
              { provider: null,            none configured, an answer and not a 404
                model: null } ◀──────────  (0183): no prompt pane drawn
              { provider, model } ◀──────  one is: prompt pane, Translations ask,
                                           and a line saying where a request goes
a run asks askServerModel(prompt, turn)
  kind = modelRequestKind(prompt.system)
    none ──▶ rejects: not one formancy makes; nothing leaves
  POST /model/complete { kind, user } ──▶  401 / 403 before anything else
  turn.onCancel ──▶ AbortController        body over the cap ──▶ 413
                                           ten a minute per session ──▶ 429
                                           completeBuilderRequest
                                             unknown kind ──▶ 400, nothing asked
                                             system = modelBriefing(kind)
                                             Completer.complete ─────────────────▶ stream
                                               response closed unwritten
                                                 ──▶ cancellation ──▶ abort ─────▶ stops
                                               stop reason / status read first
                                           audit model.asked: kind, size, outcome
  { text } ◀───────────────────────────── answered
  declinedAnswer(reason) ◀─────────────── { declined }: the provider refused
  rejects with the sentence ◀──────────── 502: truncated, key refused, limited,
                                           model refused, unreachable
the run checks the text, as any model's (6.7, 6.9)
```

**The browser names the request and the server briefs it.** The kind is read from the
briefing the run handed the ask, so one `AskModel` serves the prompt pane and the
Translations tab, and a system part formancy did not write is refused before it leaves. The
server never reads a system part: it asks under the briefing `builder-core` writes for that
kind. That narrows the endpoint to formancy's three kinds of request without closing it — the
user part is free text, so a session can still ask for something else under formancy's
briefing, bounded by the permission, the limit, the cap and the audit row
([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)). The versions
are not compared: the browser names the kind from its own briefing and checks the answer as
its own version expects, while the model is briefed by the server's.

**Everything after the answer is the browser's, as before.** The loop, the checks, the
complaint in the next turn, the decline, the stop and the review are those of 6.7 and 6.9;
the server is one more `AskModel` behind them. A stop reaches the provider: the run's
`turn.onCancel` aborts the browser's request, the response closes before it was written, and
the route tells the adapter, which aborts its call. A browser that left while its session or
key was still being checked has closed the response before the handler ran; the route reads
that as gone from the start, and the adapter sends nothing. A response that closes after it
was written is how every request ends, and cancels nothing.

## 6.14 Keeping a form's examples, and publishing against them

```
admin opens a published form ──▶ GET /f/:path/examples ──▶ 401 without a session
                                   readExamples(actor)       403 for a viewer: no pane
                                     each kept row through   { scenarios, sample?, unreadable? }
                                     readScenario, as a PUT's
ScenarioPane over them, server mode, from the sample
  Remove, or Keep on a draft ──▶ drawn at once
                             ──▶ PUT /f/:path/examples, after the save before it
                                   keepExamples(actor)
                                     each item through readScenario ── any not an example
                                     names unique, sample a map        ──▶ 422, nothing kept
                                     one commit: form_examples row + form.examples.changed
                             ◀── failed: said; GET again in the same chain, its list drawn,
                                 changes made on the list it replaces never sent;
                                 GET unreachable too: the list the server last kept
  drafting (server has a model) ──▶ POST /model/complete { kind: "scenarios" } (6.13)
PromptPane's review runs the same examples, server mode (0159)

Publish ──▶ POST /forms ──▶ publishForm (6.4): examplesThatStopHolding
         ◀── 201 { version, schemaHash, warnings: [ "The example \"…\" held against
             version n and does not hold against version n+1: …" ] }
PublishNote draws the warnings under the version it published
```

**The server is the host the scenarios belong to.** The panes still decide nothing about where
they are kept ([0111](../decisions/0111-a-scenario-panel-names-what-stopped-holding.md)); the
admin holds the list for the form's workspace, so it survives Build coming and going,
and saves each change whole, one save after another, so two cannot reach the server in the
wrong order. A save that fails puts the server's list back: it is read again inside the same
chain, and a change made on the list it replaces — queued behind the failure, or made while the
read was out — is dropped rather than sent, since the server never took the list it was made on.
What is kept is read back as a `PUT` is read, so a row edited around the server reaches the
admin as a sentence in `unreadable`, never as an example for the pane to run. The publish reads them through the storage port and decides what to say; the
route carries the sentence on the `201`
([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
A form never published has no row to keep them beside, so the admin offers no list until it
has one.


## 6.15 A limited request, on whichever replica answers it

```
request ──▶ replica A or replica B, the same either way
              │
   the route's limit — at onRequest; the model's at preHandler, once the session is known
              │
              ▼  on the counter's own four connections, at most 32 sent at once; past that
              │  a count waits in the process, and is dropped unsent at the bound
   INSERT INTO rate_limit_counters … ON CONFLICT (key) DO UPDATE      one statement,
     key    'POST /f/:path/submissions 203.0.113.1'                    the row's lock
     window starts at the key's first request, ends now() + timeWindow on the database's clock
              │
     ┌────────┴──────────┬──────────────────────────────────────────────┐
     ▼                   ▼                                              ▼
   within max          over max                     no answer within a second, or an error
   ──▶ the route       ──▶ 429, Retry-After         ├─ declared fallback: the public plane ──▶ counted in this process
                                                     └─ declared refuse: login, model ──▶ 503 RATE_LIMIT_UNAVAILABLE
                                                     the log says so once, ratelimit.unanswered, and
                                                     ratelimit.answering when it answers again

   at most once in ten minutes, one at a time, on the back of a count and not waited for:
   DELETE FROM rate_limit_counters WHERE resets_at <= now()        with no statement_timeout
```

**The count is the database's, so the replica does not matter.** Every limit counts in one
table, one row per route and client, and the upsert serialises two replicas counting the same
client on that row's lock, so the third request a minute is the third whichever process answered
the first two. The window is the plugin's — fixed, from a key's first request — kept on the
database's clock rather than on each process's
([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).

**A count that does not come back is decided without the shared store.** Each route's limit says, through
`limited`, whether it falls back to a count in this process or refuses then
([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md));
the error a refusing route sends says nothing about
the database. A count abandoned at the bound is not cancelled. One already sent is ended by the
database once it runs, by the `statement_timeout` of the counter's connections, unless it finishes
first — and then it lands late, which no more than the thirty-two sent at once can do.

**Only the limited requests wait.** The counter counts on connections of its own, not on the
pool storage queries on: a count waiting for a lock holds its connection, and a query sent after
it on that connection waits for the lock too, so on storage's pool a lock on the counter's table
stopped every route. `shared-rate-limits.integration.test.ts` locks the table, sends more
submissions than storage has connections, and asserts each is admitted within the bound and a
form's read answers; with a budget of one, the second submission on one replica is `429`.

## 6.16 A field's answers from a source

```
browser: use-sourced-options.ts, sourced-options.ts        host's OptionsSources       server
───────────────────────────────────────────────────        ─────────────────────       ──────
a select, or a list of ticks, names optionsSource "pickup-points"
  sources[name]?  none ──▶ options.unavailable where the chooser would be, nothing asked
  optionsReads ──▶ optionsAnswers (spec): what each read field holds, in this field's row,
                   keyed as written, the unanswered left out; {} for none; each a frozen
                   copy. Held while every answer holds the same, so a touch or a write of
                   what it held asks nothing; a change puts away the rows it was asked for
  values stored ──▶ resolve({ kind: 'labels', values: [the unnamed],
                              answers: as they are now }) ─────────────▶  their names
                     once per value, in one request, disabled or not,
                     and not again when an answer changes
                     refused or failed ──▶ the value itself is shown
  the search, when drawn and whenever what it asks changes, an answer read among it:
    the generation moves, the search before it is aborted  ───▶  signal.aborted
    disabled by a rule ──▶ nothing asked: not busy, no failure, nothing said
    query under minQueryLength ──▶ nothing asked, rows emptied
    the source's debounce, then busy
    resolve({ kind: 'search', source, path, query, answers,
              locale, limit: maxRows, signal })            ───▶  every row, or a page:
                                                            ◀───  { options, more, withheld? }
    an older generation's answer ──▶ dropped; busy stays the newer search's
    rejected, or refused by acceptRemoteAnswer ──▶ failed, rows emptied
    capRemoteAnswer ──▶ the rows shown, and complete | more | capped | withheld
  offered: those rows, the stored answer first when they lack it
  optionsStatus ──▶ one sentence in the field's status region, never its error region
  failed: a typeahead or tag picker asks again on the next keystroke, a select when it is
          focused, tick boxes from their Try again button
  chosen ──▶ engine.setValue: a string, or a list in the order ticked, and no list to hold it to
  a read field changed by engine.setValue ──▶ persons-write.ts, in the same write:
    what this field's source is told, before and after, by sameOptionsAnswers
    changed, this field holding a choice the write does not hold ──▶ removed, shown or not,
      then each list reading this field in turn, until a round removes nothing
    the same, the write holding it, nothing chosen, or a rule's write ──▶ kept
  lists that read one another ──▶ refused at publish, optionsReads.cycle

POST /f/:path/submissions ───────────────────────────────────────────▶  the replay in 6.2, valid
                                                                       checkMembership
                                                                         no sources configured ──▶ none asked
                                                                         sourcedAnswers, from the schema:
                                                                           each value of a list answer;
                                                                           a hidden field's cleared already;
                                                                           its answers, by optionsAnswers
                                                                         a name not configured ──▶ 503
                                                                         members absent ──▶ that source unchecked
                                                members(values, answers) ◀── once per source and answers
                                                         throws ────────▶ 503 source_unavailable
                                                         names some ────▶ 422 { path: ["option"] }
                                                                         ▼ nothing written before here
                                                                       stored, as 6.2
```

**The document names a list, and the host answers for it.** A select carrying
`optionsSource` has no options of its own; the renderer looks the name up in the map the host
handed `OptionsSourcesProvider` or `provideFormancyOptionsSources`, synchronously, so a name the
host lacks is a sentence where the chooser would be rather than an empty chooser, and nothing is
asked. Nothing in formancy makes a request: `resolve` is a call into whatever already holds the
list ([0077](../decisions/0077-options-may-come-from-a-named-source.md)). The renderers write
this lifecycle out each in its own primitives — an effect for each kind of request in
`packages/react/src/use-sourced-options.ts`, an `effect` over signals for each in
`packages/angular/src/sourced-options.ts` — and read one decision for everything a source's answer
means and everything the control says.

**One search at a time, and the newest wins.** A plain select asks with the empty query when it is
drawn; a typeahead asks the same, then again after each keystroke, once the source's debounce has
passed. A request is superseded by aborting it, so a host that honours `signal` stops work nobody
is waiting for. The generation that marks the current request moves before any early return, so
the abort sent by a newer keystroke, a query backspaced under the minimum or a rule disabling the
field lands in a handler that knows it is stale: it reports no failure, and leaves `busy` to the
search that replaced it. A disabled field asks for no page at all, and says nothing. The name of
what a field holds comes from a `labels` request, asked once per value — again only when its
request is taken back before it answers, whose answer is then not read — and whether the field is
disabled or not, because a resumed draft or a read-only record holds a value no row on
the screen names
([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)).

**An answer is believed, or refused whole.** `acceptRemoteAnswer` in `@formancy/spec` reads every
row or a page, and refuses the whole answer for one bad row or anything ambiguous in a page; a
refused answer is a source that failed, which the field says in its status region and never in its
error region, since a source being down is not a wrong answer. `capRemoteAnswer` decides what the
control can truthfully say about the rows it does not show, and `optionsStatus` in
`@formancy/core/words` which one sentence the control says, from what only the control knows:
whether a typeahead's list is open, whether anybody can type into it, whether the field is
disabled. The control does not narrow a source's rows again — the source was handed the query —
and it always offers the stored answer, so an answer outside the current rows is not an empty box.
What the last answer left out is held while the next search is in flight, because the rows on the
screen are still that answer's.

**The browser's list is a convenience; what may be stored is the server's question.** The engine
cannot ask it: a sourced field has no options to compare a value with, so the engine refuses only a
value that is not a string, on both sides. `createSubmission` in
`packages/server-core/src/submitting.ts` asks after the replay has passed and before anything is
written, through `checkMembership` in `options-membership.ts`: every sourced answer, walked from the
schema rather than from what arrived, and a list answer as one value each. A field hidden with its
answer cleared has nothing left to ask about; a field a rule disabled is asked about like any
other. One `members` call per source names the values it does not offer, and each comes back as `option` under the field's path, in the shape the engine's own
errors take, so a host can hand the `422` to `applyServerErrors` and it clears when the value
changes. A source that throws, or a name the deployment does not configure, fails the submission
closed with `503`: nothing is wrong with the answers, and the person can send them again.
Membership is asked **now**, so a value withdrawn from the list since it was chosen is refused,
with nothing to offer instead.

**Where the deployment configures no sources, nothing is asked.** `checkMembership` answers
`ok` without asking, and `publishForm` takes a document naming any list; only a deployment that
configures some has a document naming another refused at publish, `422 unknown_options_source`.
The server's own `main.ts` passes `createApp` no `optionsSources` — read on 2026-10-18, since no
test imports a composition root — so the image as shipped is that deployment: a sourced answer it
receives is stored with no source asked about it. A deployment wanting the check composes
`createApp` itself, with `optionsSources` beside its storage.

**A list may be narrowed by other answers, and both sides are told the same ones.** A field's
`optionsReads` names the answers its source is told; `optionsAnswers` in `@formancy/spec` works them
out, in the field's own row, and the renderers and `sourcedAnswers` on the server call it, so the
search the person saw and the check the server makes ask the source one question
([0252](../decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). Each
renderer subscribes to exactly the fields read — `useSyncExternalStore` over `engine.subscribeField`
in React, a signal set from the same subscriptions in Angular — and keeps the object it last handed
out while every answer in it holds the same — compared by content, since each value is a frozen
copy of the answer — so the search's dependency changes only when what the source is told does. A
change puts away the rows asked for with the old answers at once, asks again after the debounce,
and aborts the search before it; a `labels` request reads the answers once and does not follow
them. The server groups the sourced
answers by source and by the answers' canonical form, and asks `members(values, answers)` once for
each group; an adapter that ignores the answers checks its whole list. A person's change of an
answer a list reads clears the value chosen from it in the same write, and what was chosen from that
in turn, in the engine for the renderers, whether or not the list is on screen; a change a rule
makes, a value handed over and the server's replay clear nothing, so the server checks what the
browser sent against the list for the answers submitted. Lists that read one another would clear
one another, and the validator refuses the loop
([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).

**A list of ticks asks as the select and the typeahead do.** A `selectboxes` may name a source since
spec 3, and the server checks every value in its answer
([0085](../decisions/0085-a-tag-picker-is-a-widget-and-a-widget-has-a-version.md)).

- **Tick boxes ask with the empty query, as a plain select does.** They say what a select says,
  but for a failure: they draw a **Try again** button, which keeps the focus while it asks and
  hands it to the first box when the rows arrive.
- **A tag picker asks with what is typed, as a typeahead does.** In both, the rows stay until the source has
  answered for what was typed since, and with a text typed Enter takes none of them until then
  ([0327](../decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)).
- **What is stored is a list.** The names of every value not yet named are asked for in one
  `labels` request, and every value the rows lack is offered first. A tick is stored in the order
  ticked, since a sourced field writes no order down.

Held by `packages/renderer-suite/src/behaviours/sourced-ticks.ts`, run against each renderer
([0215](../decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)).

The browser half is held by `options-source.ts`, `options-status.ts` and `options-disabled.ts`
beside it, since the conformance driver cannot supply a source, and the answers by
`options-reads.ts`; the server half by `packages/server-core/src/options-membership.test.ts`, and
the publish refusal by its cases in `use-cases.test.ts`.

## 6.17 Checking the answers before they are sent

```
browser: form.tsx / form.ts, review.tsx / review.ts         core/words: answersToReview
──────────────────────────────────────────────────          ───────────────────────────
the last step, with review on: "Check your answers" where Submit would be
  pressed ──▶ submit(): every field touched and validated, nothing sent
    a problem ──▶ wizard.goTo(page of engine.firstInvalid()), the errors shown
    none ──▶ the review, focus on its heading
      answersToReview(engine, text) ───────────────────▶  readAnswers(schema, value, text, locale,
                                                                       asked = shown, enabled, not computed)
                                    ◀───────────────────  per question: label, said, answered, field,
                                                           page = pageOf(field), controlId
      each line: <dt> the question, <dd> the answer in words or Not answered, <dd> Change <question>
      Change ──▶ leave the review, wizard.goTo(page), focus controlId once it is drawn
      Submit ──▶ the ordinary send, as without a review
```

The review reads the form as it stands, so a Change and a return show the answer as changed. A
question the form asks and nobody answered is said *Not answered*, drawn as `review-unanswered`;
one it does not ask has no line. `answersInWords` takes the same walk with nothing asked, so a
submission read back has no line for it ([0204](../decisions/0204-answers-can-be-checked-before-they-are-sent.md),
[0214](../decisions/0214-the-review-names-a-question-left-unanswered.md)).


## 6.18 A record opened read-only

```
host                         core: engine.ts, rows.ts                 browser: form.tsx / form.ts
────                         ────────────────────────                 ───────────────────────────
createFormEngine({ schema, initialValue: record, readOnly: true })
  ──▶ the record, as handed; nothing handed is an empty record, not a new form
      a computed value kept as stored: no computed rule runs
      visible, disabled, required and skip rules run over the stored answers
      no default, no suggestion, no first or minimum rows, no hiding's clearing
      a row handed without an id given one past those its list holds
      every snapshot readOnly; canAddRow, canRemoveRow false
                                                      ──▶  engine.readOnly: no submit, no check-answers
                                                           every box read-only; a field with no read-only
                                                           control said in words, a sourced choice by
                                                           its source's name, asked once, never searched
                                                           (again after StrictMode's rehearsal)
                                                           a list with no add, remove or move
  a person types, presses Next, tries a row  ◀────────────  setValue, touch, add, remove, move: nothing
                                                           Next leaves the page unjudged; no error drawn
  engine.validate()  ──▶ the report, for a host that asks; drawn nowhere, since nothing is touched
  engine.submit()    ──▶ throws: a read-only form offers no submit
```

Opening writes nothing — no computed value worked out again, with the viewer's clock or a rule
changed since — but an id for a row stored without one, and a row that is not an object, or whose
`_id` is not a string, replaced as the editable form replaces it, so a host that saves what the form holds
after showing a record saves the record it opened
([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md),
SAFETY-ANALYSIS B15). The flag is fixed for the engine's life: the playground's Read-only switch
builds the engine again, with the answers it held, to open the form read-only or to edit. Its
*Viewing as* switch takes the same road for who is filling the form in, whose roles an engine draws
once a pass and is never told have changed. What either carries seeds the engine it opens and no
later one: another document, or another language for a form being filled in, opens with nothing
carried ([0265](../decisions/0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)).

## 6.19 Many engines over one document

```
host                              core: prepared-form.ts                   core: engine.ts
────                              ──────────────────────                   ───────────────
prepareForm(schema)
  ──▶ the walk: fields, lists, pages, groups
      the top-level fields declared; a field named item or index refused beside a row rule
      every expression rule and skip compiled for the version the document declares
      the computed and suggest rules ordered, a cycle refused, the pairs found
      every list and entry frozen, kept beside the prepared form
  ◀── PreparedForm: frozen, its schema the only thing readable

for each record
createFormEngine({ schema, prepared, initialValue, capabilities, mode, readOnly, locale })
                                  from this very schema object, made by
                                  prepareForm?  otherwise throws  ──▶
                                  the preparation, shared  ──────────────▶ capabilities asked for
                                                                           runsOn, option orders,
                                                                           messages, suggestions,
                                                                           read-only: this engine's
                                                                           the first pass over the record
```

An engine handed no `prepared` calls `prepareForm` itself, so every engine is built this way
([0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)),
and refuses in one order either way: a form id the ids refuse, then what preparing the document
refuses, then the rest as the engine is built — a shuffled field, and then rules or skips, with no
capabilities source, a document the preparation found calling `hasRole` with no `roles`
([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)), a default its field
refuses, a form opened read-only on the server.
The prepared form is the host's to keep and to drop: when the document changes the host prepares
it again, since one edited in place after it was prepared is the same object and runs the rules it
was prepared with (SAFETY-ANALYSIS A15). Engines take turns with one compiled program, which is
safe because evaluation is synchronous.

## 6.20 An option a rule withdraws

```
person or host                core: engine.ts, offered-options.ts           renderer: a choice control
──────────────                ───────────────────────────────────           ──────────────────────────
engine.setValue(['note'], 'checked')
  ──▶ the pass: computed and suggest rules write; visible, required, disabled decide
      then every offered rule, against the same values
        true: its option on offer   false: withdrawn   an error: withdraws nothing
      a field's withdrawn list replaced only when it says something else
        ──▶ that field's snapshot invalidated with the pass's others
                                                            ──▶ withoutWithdrawn(options, snapshot):
                                                                every option but those withdrawn,
                                                                the field's own value kept, chosen
engine.setValue(['status'], 'rejected') while it is withdrawn
  ──▶ stored, valid, submitted, and accepted by the replay: nothing refuses it
```

The rules write nothing, so nothing in the pass waits on them, and a form opened read-only works
them out too, showing its stored value whether it is withdrawn or not. The withdrawal is the
controls': the engine keeps a withdrawn value from whatever wrote it, a person who chose it while
it was on offer, a draft or a post, which is the cost the record names ([0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

## 6.21 A form for a sender the deployment names

```
browser                                server: routes, sender-roles.ts                 deployment
───────                                ───────────────────────────────                 ──────────
GET /f/review                   ───▶  formToFill(deps, path, ask): the form, its token
  (a session, a key, or none)            asksWhoIsFilling(form)? the engine's answer,
                                           kept by schema hash; no: reply without roles
                                         ask(): actorOf, the principal it verified, or none
                                       senderRoles({ actor, request })  ──────────────▶ its directory
                                       ◀──────────────────────────────── ['reviewer']
                                       awaited for 5 s at most; a list of strings?
                                         otherwise 500, nothing said
                                       copied and frozen
                                ◀───  { version, schemaHash, schema, submissionToken,
                                        roles: ['reviewer'] }
createFormEngine({ schema,
  capabilities: { …clock, roles: () => roles } })
  the form as hasRole decides it for that list
        │
POST /f/review/submissions      ───▶  the challenge, when nobody is signed in
  (the same credential)                actorOf again
                                       createSubmission(deps, { …, senderRoles: ask })
                                         the form, the access policy, the token,
                                         the version: a refusal asks nobody
                                         asksWhoIsFilling(current)? then ask()  ──────▶
                                         ◀────────────────────────────── the list for the sender now
                                         the replay: hasRole reads this list,
                                         never the one the form went out with
                                ◀───  201, or 422 naming what the server's view requires
```

The deployment is asked once a request, only about a form whose rules ask who is filling it in, and
only where such a form is handed out to fill — the read and a draft's resume — or replayed. A form
that does not ask is read, resumed and replayed as if the option were not set, so the directory is a
dependency of the forms that ask and of no other. A resume asks as the read does, through
`resumeDraft`, and before it writes a draft's rebind past a changed form: the report of what the
change took goes out with the resume that writes it, so one that fails writes nothing. Whether a
form asks is the engine's answer: built without roles it refuses exactly such a document. The deployment's answer is the server's word on
who sent the request, so the replay asks for its own rather than reading back what the browser was
handed, and a sender who signed in or out in between is judged as the server sees them when the
response arrives ([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).
The use cases ask, through the function the route hands them, because only they know when a request
has got past everything that could refuse it and nothing has yet been written. The publish gate asks nobody: with
the option set it judges a document with no role held, as a check of one does. Without the option
nothing is asked, no reply carries `roles`, and a document calling `hasRole` is refused at publish.
What the function reads from the request is the deployment's to vouch for (SAFETY-ANALYSIS A18).

## 6.22 A draft holding its files, and its expiry

```
browser                              server
───────                              ──────
PUT /f/claim/drafts/:id      ───▶  the draft's key, checked before anything is written
  { evidence: [{ id, … }] }         namedFileIds(schema, answers) — the walk a claim reads by
                                    in ONE transaction:
                                      upsert the draft, expires_at = now + lifetime
                                      SELECT the files held already and still named
                                        FOR KEY SHARE — a take skips them; no write
                                      UPDATE files SET last_held_at = now
                                        WHERE stored, this form's, and named and not held
                                              — or held and no longer named
                                      draft_files: exactly the files named and held or stamped
                      ◀───  200 { version }  ·  { version, unknownFiles: [named, not held] }

GET /f/claim/drafts/:id      ───▶  expires_at passed?  ──▶ 404 unknown_draft, as for none
                      ◀───  the draft, as 6.5

POST /f/claim/submissions    ───▶  the claim of 6.6, then in the same transaction:
  (the draft's token)               DELETE draft_files of the draft whose id is the submission's

every hour, in the server process — the draft sweeper:
  WITH expired  (expires_at <= now, SKIP LOCKED, 500 at a time)
       deleted  (the drafts)
       released (their draft_files)
       stamped  (UPDATE files SET last_held_at = now WHERE released and stored, SKIP LOCKED)
```

A save is a lease on the draft and on the files it names
([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)). The holds are a
table because what a draft holds is decided once, by the save, under the lock that decides it
against the collector; the stamp is on the file's own row because that is what PostgreSQL tests
again when a save commits while a take waits to lock the file — a row in `draft_files` it reads
only as the take began. The file a take already holds is waited for, and the save then finds it
`collecting` and does not hold it; the draft is saved all the same, and its answer names the file.
A pass never waits for a save. Two saves of one draft meet on the draft's row, and the later's holds
stand.

A file's day counts from the later of its offer and its last stamp. A save stamps a file as it takes
hold of it and as it lets go of it. One it held already it locks, `FOR KEY SHARE`, and does not
write, so an autosave makes no new version of a file's row: the lock keeps the file from a take
until the save commits — the draft's response can delete the hold meanwhile, without waiting for the
save — and the hold keeps it after. A re-save without a file stamps it as it lets go, so it goes a
day after that; the sweep stamps the files of the drafts it deletes; a response sent with the
draft's token releases what it did not claim without a stamp, so a file it left out is rubbish from
the save that took hold of it. The sweep, like the collector, never waits: a draft a save is writing
is left to the next sweep, and a file a claim is writing is released unstamped. An expired draft is
answered as missing from the moment it expires, whether or not the sweep has reached it, and a save
sent with its key makes it anew.

The first start of 0271 on a database from before reads every draft's answers, by the same walk,
into `draft_files` — in one transaction, its foreign keys added `NOT VALID` after the reading so
that no write waits on it — and gives every draft there a lifetime from the upgrade, by the
column's default. Two first starts at once make it once, because every start takes turns (6.23).

## 6.23 Two replicas starting at once

```
replica A                         PostgreSQL                        replica B
─────────                         ──────────                        ─────────
bootstrapSchema(pool)                                               bootstrapSchema(pool)
  reserve one connection                                              reserve one connection
  pg_advisory_lock(schema)  ───▶  granted                             pg_advisory_lock(schema) ───▶ waits
  CREATE TABLE IF NOT EXISTS …    each statement commits alone
  ALTER … ADD COLUMN IF NOT EXISTS
  the first start of a release:
    BEGIN · its upgrade · COMMIT  on the same connection
  pg_advisory_unlock(schema) ───▶ released                    ───▶  granted
  release the connection                                              the same statements, each
                                                                      finding its work done
                                                                    pg_advisory_unlock · release
```

Every start makes the schema by statements written to be run again on a database that has what they
make, and never safe beside themselves: two at once both made a missing table, or both dropped and
made the version trigger again, and one start was refused
([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)). So a start takes a
lock of its session, on a connection it reserves from the pool it was given, and runs every
statement there; the second start waits, then finds each statement's work done. A lock of the
session rather than one transaction, so that each statement still commits alone and no start holds
a table's lock past its statement, or meets a live replica's request half-way through a deadlock.
The upgrade a release makes once, 0271's, is a `BEGIN` on that same connection — never `sql.begin`,
which would take another of the pool's, outside the lock.

## 6.24 Ending a session, a key, or an account

```
admin                  server                         users / api_keys
─────                  ──────                         ────────────────
DELETE /api-keys/:id   revokeApiKey  ───────────────▶  revoked_at set
                       audit apiKey.revoked
next request with key  authenticateApiKey skips revokedAt  → 401

POST /users/:id/disable
                       disableUser  ────────────────▶  disabled_at set,
                                                       credentials_version + 1
                       audit user.disabled
next login             authenticateLocal refuses
next request with JWT  verify signature, load user  → 401

PUT /users/:id/password
                       changeUserPassword ──────────▶  hash replaced,
                                                       credentials_version + 1
                       audit user.password.changed
next request with JWT  version no longer matches     → 401

any management request with a session
                       jwtVerify, then actorFromSession
                       role, disabled, version from the row
```

The token still lives fifteen minutes. What changed is that those minutes are
not trusted past the record
([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)).
Rotating `FORMANCY_AUTH_SECRET` still ends every session, and still ends every
draft and submission token; it never ended an API key.

