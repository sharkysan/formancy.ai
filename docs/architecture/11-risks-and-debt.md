# 11. Risks and technical debt

Written so that a reader can tell what is known-and-accepted from what is
merely not done yet.

## 11.1 The three riskiest pieces

### The builder

Larger than the spec, engine, React renderer and server thin slice combined. It
is imagined as "drag fields onto a canvas" and is actually: a nested-container
drop model, undo/redo over a document model, a property editor that **must be
generated from the spec's JSON Schema** because twenty-five hand-written panels
rot within two releases, a round-trippable logic authoring interface, live
preview, CSS isolation inside arbitrary host applications, and WCAG 2.2
SC 2.5.7, which legally requires a complete keyboard path for every drag
operation.

*Mitigation, already applied:* `@formancy/builder-core` exists and its commands
are keyboard-shaped — insert, move, remove, rename — because building the drag
affordance first is how the keyboard alternative ends up unfinished. The
document engine is done and tested before any canvas exists.

### Angular renderer parity

The reactivity impedance mismatch. Bind an external non-signal store naively
into zoneless `OnPush` Angular and you get either missed updates or a whole-form
re-render per keystroke, which destroys the performance claim outright.

*Mitigation, already applied:* Angular was built **second**, not last, which
forced the engine's subscription API to be framework-neutral rather than
React-shaped while there was still time to change it. Both renderers now pass
the same fixtures with no skips.

*Residual, and larger than the paragraph above suggests:* **parity is verified by markup
and never by rendering.** A two-column table layout produced one column in Angular from
the day it shipped — the recursing component's host element was the grid's only item —
and every gate this project runs was blind to it: jsdom has no layout, conformance queries
by role and accessible name, and axe had nothing to report. Fixed in
[0073](../decisions/0073-a-host-element-is-not-a-layout.md), found by a person looking at
a running page.

**This section once said no application in the repository rendered the Angular bindings,
and named an Angular app, rendered and measured, as the remedy.** Both exist now. The
playground mounts the Angular renderer and the Angular builder in the place of the React ones over the
same document ([0095](../decisions/0095-one-schema-two-renderers.md),
[0096](../decisions/0096-two-builders-one-session.md)); `apps/angular-starter` is an Angular
application, which `test:browser` loads where the site embeds it and measures in Chromium
([0133](../decisions/0133-the-angular-starter-is-the-builder-and-the-form.md),
[0136](../decisions/0136-the-angular-page-runs-the-starter.md),
[0142](../decisions/0142-the-angular-starter-is-dressed-in-materials-tokens.md)), and
`test:e2e:angular` installs the packed packages into a project of its own and runs a Material
form there — the renderer, not the builder. What is still React-only is
the admin, so the Angular builder's appearance is measured in the playground and the starter
and nowhere a deployment ships it.

*Residual:* Angular users will demand a position on Signal Forms. The position
is interop, not inheritance — Signal Forms' schema is authored statically in
TypeScript and formancy's is dynamic runtime JSON — via a Standard Schema v1
adapter, plus `ControlValueAccessor` support for existing `ReactiveFormsModule`
code. Neither is built.

### Versioning and draft migration

Looks like a `version` column; is actually a distributed-systems problem; is
the one class of mistake that cannot be refactored once users have production
data.

*Mitigation, already applied:* immutability enforced by a database trigger
([0025](../decisions/0025-immutability-in-the-database.md)), binding by both
foreign key and hash ([0026](../decisions/0026-bind-by-fk-and-hash.md)),
declared renames ([0011](../decisions/0011-declared-renames.md)), lazy
migration with an `__orphaned` bucket that never deletes
([0027](../decisions/0027-lazy-draft-migration.md)), and `diffSchemas` built
before there was any data to corrupt
([0015](../decisions/0015-diff-before-server.md)).

*Residual:* `diffSchemas` is load-bearing for data integrity and an adversarial
review already found one critical defect in it. It is the place where a future
defect would be most costly.

## 11.2 Known technical debt

| Debt | Why it exists | What it costs |
|---|---|---|
| **Uploaded files are scanned only where a deployment runs ClamAV** | Scanning is a port with one adapter, off unless `FORMANCY_CLAMD_HOST` is set ([0131](../decisions/0131-an-upload-is-scanned-before-it-is-kept.md)) | Without it a file is trusted the moment its bytes land, served only as an authenticated attachment. With it, detection is the signatures', and clamd answers clean for content past its limits unless `AlertExceedsMax` is set — documented, not enforced, since `clamd.conf` is not this product's. The adapter is tested against a protocol stand-in; a real clamd was run once, by hand, and is in no gate |
| **No code decoder ships with `widget: "scanner"`** | A locator pass, a perspective transform and Reed–Solomon decoding is a dependency in a 4 kB-brotli budget and a SOUP row for every consumer, including the Node engine ([0071](../decisions/0071-a-scanner-is-supplied-not-built.md)) | A deployment that wants a camera route supplies the scanner itself. Without one the renderers show **no** scan button, so the field is the ordinary text input rather than a broken promise — the answer is still collectable by typing, which is what keeps this debt rather than a defect |
| **Nothing enumerates which CSS properties are operability rather than appearance** | The line was drawn once a control had crossed it, not before ([0101](../decisions/0101-a-control-is-operable-without-a-theme.md)). `touch-action` on the signature surface lived only in the four shipped themes, so a touch drag scrolled the page for anybody bringing their own stylesheet | Each control is judged one at a time, so the next one to need such a property can repeat the mistake — a slider and an image cropper both would. Guarded per control and per theme, and not as a class |
| **Under forced colours invalid is said in words, and in Blueprint by the field's edge as well, and disabled by a GrayText the emulated palette sets near the text, and a rating step shows neither there; a switch both disabled and invalid shows invalid alone in Blueprint, and in Pop when off; Paper's disabled is faint by design, and disabled on a rating step not chosen in Blueprint and Dusk; Pop's option box at rest is not the one its chip asks for** | No system colour says invalid, so under forced colours every theme says it in the field's message, in words; Blueprint's field draws a bar on its leading edge as well, which forced colours keep, outside the control. Disabled is the system's GrayText on a checkbox, radio or switch in every theme (D7d), which the palette Chromium emulates sets a dark red about 1.5:1 from its black text, so in Pop, Blueprint and Dusk it is told from enabled there by hue; Paper's whole edge is dotted as well, a box's or a circle's. A rating step draws disabled and invalid in a theme's own colours (D7c), by rules written for those colours only, since in Pop, Blueprint and Dusk a fill there would outweigh the Highlight that says chosen under forced colours, and Paper's colours would be replaced there, the chosen number's ink in place of the HighlightText; Paper's rules ungated said invalid not at all under forced colours and disabled, by the dotted foot a style keeps, on no chosen step, its gaps showing the Highlight, and on the others by 28 pixels where a line along a side is 32, measured on 2026-12-21. So under forced colours a disabled or invalid step is drawn as an enabled, valid one, chosen or not, which `scripts/forced-chosen-browser-test.mjs` names. Blueprint's invalid was its red, on the edge of a box not chosen, 1.95:1 from the edge at rest, and in place of the signal on a chosen one, 1.24:1, a change of hue the check named as drawn fainter than it asks; it now rings a box or circle in the red a pixel outside its edge as well, 7.35:1 from the white around it, chosen or not, computed from the colours Chromium computes on 2026-12-21, and neither is named. A checkbox or radio both disabled and invalid now shows both, which `scripts/checked-browser-test.mjs` holds (D7c); a switch both was drawn pixel for pixel as one only invalid in Pop and Blueprint, on or off, and in Dusk when on, in every release from `0.2.0` through `0.15.0`, and after it still is in Blueprint, on or off, and in Pop when off, measured in Chromium on the playground's switch against each release's stylesheets and against that change's, on 2026-12-21, since the rules for the two weigh the same there and invalid's comes later, as they did on a box. `scripts/toggle-browser-test.mjs` holds a switch both to every part invalid paints on it, in computed values; nothing asks whether it shows disabled, and `scripts/toggle-seen-browser-test.mjs` reads each state against at rest alone (D7b). Paper draws disabled on the lower edge of its hairline, dotted, which changes a few pixels of a box or circle by 2:1, chosen or not, and dots a rating step's foot, a hair 1.37:1 from the paper, and fades its number, 2.81:1, which changes a step not chosen by fewer pixels than a line along a side; that is Paper's look, and the checks name those cells too. A rating step not chosen says disabled by its fill alone in Blueprint, 1.12:1, and Dusk, 1.14:1, as their boxes not chosen say disabled alone, invalid as well or not; the chosen step says it plainly in every theme. In Pop the rule that draws an option's box inside its chip, 20px across and without a shadow, names the option and an input, (0,2,1), and loses to the field's rule for every checkbox and radio, (0,3,1), for every option, chosen or not: each option's box is drawn 24px across with a shadow of its own inside a chip that carries one. Weighed to win, it takes away the shadow that is all that says a box in a chip is disabled, so that a disabled one changes its fill alone, 1.17:1, which `scripts/checked-browser-test.mjs` failed as not seen in both renderers, measured on 2026-12-21; it is left losing until a chip says disabled itself. The rule that fills a chosen box with paper lost the same way, and from `0.2.0` a chosen option's box was filled in its chip's own yellow, outlined by its ink edge alone; it now names the field and wins (D7, D7c). Separately, and by design rather than by D7's mechanism, Blueprint's and Dusk's focus on a text control is an edge in the signal and a faint ring, which changed a checkbox or radio by less than 3:1; the switch, the checkboxes and the radios now draw an outline instead, and the text controls keep the ring | A person who reads the screen in forced colours finds an invalid field by its message, and in Blueprint by its edge, and, in three themes, a disabled checkbox, radio or switch by a hue the light palette sets close to the text. Under forced colours a disabled rating step still cannot be changed and an invalid one says so in words, but neither shows it on the step. A person who meets a disabled switch that is invalid as well, in Blueprint, or in Pop when it is off, sees it as one that can still be changed, and finds out by trying. `scripts/forced-chosen-browser-test.mjs` names those forced-colours cells and fails once one is drawn plainly; nothing measures the text controls' focus or the size of Pop's box in a chip, and nothing asks whether a switch both disabled and invalid shows disabled, so those fail no gate until somebody writes the check |
| **Every rule still reads what a skipped page holds** | Leaving a skipped page's answers out of what a response stores is the fix; leaving them out of what the rules read was tried twice — pruned from the store, a skip that reads its own page undid itself; left out of `value()`, the replay judged without answers the browser judged with — and withdrawing them for good needs a publish-time refusal of skips that read their own page, which would break published forms ([0246](../decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)) | A field shown because of an answer on a page later walked past is asked and stored, and a value computed from one is stored, while the answer is not, so a stored response can disagree with its own inputs (A3); walking back into the page finds what was typed there, which a field a rule hid does not. Pinned by *reads it as it did before* in `packages/core/src/skip.test.ts`, so that changing it is a decision |
| **A form whose rules reach what they change themselves stops at a bound** | A pass that clears an answer, fills a default or tops a list up runs again, at most once more for each place a rule runs — in the browser a row rule once for each row, on the server each rule once ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)); a chain settles within it, a loop does not. Nothing refuses such a form at publish, since the refusal would also refuse forms that settle, and every published version like them | Such a form stops in whichever state its last pass left, which its rules do not agree with, and the server's replay can stop in another: measured, the browser accepted two fields each shown only while the other is empty, both hidden, and the replay refused the required one, which it showed, an error on a field the browser does not show (SAFETY-ANALYSIS A2, pinned as it is). A computed value that hides what it is worked out from does not stop still at all since a computed rule that cannot be worked out holds nothing ([0251](../decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)): measured, the fee and the group it hides turn over with every answer given anywhere in the form, where they stopped, wrong, before (pinned as it is). A warning at publish would name the loop to its author; none is built |
| **A rule computing a whole group or list is held to its shape, not its members'** | A computed result is checked against the field the rule names ([0189](../decisions/0189-every-answer-has-the-shape-its-type-says.md)), and a group's shape is any record and a list's any list of them, so its members are not checked before it is written. Found by review on 2026-12-12 | A member of another type is written — a number in a text field, measured 2026-12-12, as on `main` — and the browser and the replay alike refuse the response with a `type` error on a field nobody can type into. Pinned as it is by *debt: a rule computing a whole group or list is held to its shape* in `packages/core/src/answer-shapes.test.ts`, so a fix fails it |
| **A value no browser sent is judged after a pass for each rule, not settled** | Counting the rows on the server would let a client buy passes with rows: a chain down 400 rows took 20.5 s to settle, measured 2026-12-11 ([0247](../decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)) | Where its form has a chain down the rows, a row a full settling would hide can keep the answer the client put there, as when the replay ran one pass (SAFETY-ANALYSIS A2, pinned as it is) |
| **A body no browser sent, with a list shown and short of its `minItems`, is topped up with its fields' defaults** | A short submission is topped up rather than refused, as the browser opens the form ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)); refusing it would refuse an integrator that posts without a list it does not use. A list a rule hides as the form opens no longer keeps the rows it was topped up with ([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)) | The server's replay stores rows holding defaults the response never sent, answers nobody gave (SAFETY-ANALYSIS A10) |
| **A pair of suggestions handed in with both values keeps both, agreeing or not** | A value handed over owns no suggested field, so a draft, a prefill or the replay writes neither of a pair; owning one would write over an answer somebody gave ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)) | Litres and cubic metres that disagree are stored as sent. That they agree is a `validate` rule the author writes; nothing writes it, and nothing warns an author whose pair has none (SAFETY-ANALYSIS B13) |
| **A suggestion cannot be aimed at a field in a repeater's rows** | Whether somebody has answered a suggested field is kept once per field, not row by row, so the validator refuses one in the rows rather than have one person's answer in a row release every row, or none ([0249](../decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)) | A line's suggested quantity, or a date suggested from the row before, cannot be written; a `computed` rule there makes the field read-only, and a `default` fills every new row with one literal. Ownership kept per row id would lift it, with the replay still owning none |
| **No resumable or multipart upload** | Deferred | The deployment's byte ceiling is also the largest single file, and a dropped connection restarts the whole thing |
| **Bytes pass through the server on their way to the object store** | A presigned upload changes the flow end to end, both renderers included | The request body cap is also the largest single file, and the server is in the data path for every upload and download. The S3 store removed the one-replica ceiling; it did not remove this one |
| **A draft expires, and nothing warns the respondent before it does** | A draft that holds its files would hold them for ever, and what its key reads with them; a lifetime bounds both — the key's reading, not its writing ([0271](../decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)) | A draft not saved for thirty days, or the deployment's lifetime, is a `404` and is deleted within the hour with its answers, its orphaned answers and the holds on its files. The resume does not say when the draft expires, so a page cannot warn that it will. A database upgraded from `0.15.0` gives every draft thirty days from the upgrade whatever the setting. A deployment that wants drafts kept longer sets the lifetime; nothing keeps a copy of one deleted (SAFETY-ANALYSIS B16). A leaked key writes whenever it is used: a save is accepted under it whether or not a draft is kept, so after the expiry it makes a new draft the person's page resumes as theirs (C5) |
| **An abandoned draft keeps its files for its lifetime** | A saved draft holds the files it names, so the collector leaves them while it is kept (0271) | The files of a draft nobody finishes stay for thirty days and a day where they stayed a day. During a rolling upgrade from `0.15.0`, its replicas' collector reads no hold and takes a held file a day after its offer, until the last of them stops. A save and a claim of the same two files lock them each in its own order, as two claims do (0270), and can deadlock, one answered `500` — files a save only keeps included, locked `FOR KEY SHARE`, which a claim's write of `submission_id`, read by a unique index, waits for — not raced. The stamp on a file a save takes hold of decides a take that began before the save committed — a window a take over enough old files holds open long enough for a save to commit inside it, observed once by hand in review — and what decides it is PostgreSQL's re-test of the file's own row, which no case here runs. The sweep waits, briefly, for a response sent from the expiring draft to commit its release of the same holds (SAFETY-ANALYSIS B10) |
| **A file the store always refuses to remove stays, and only the log says so** | A pass goes past it and collects the others, and asks again at every pass; it gives up on none ([0287](../decisions/0287-a-pass-of-the-collector-goes-past-a-file-the-store-refuses-and-stops-once-refusals-have-taken-a-minute.md)) | Its bytes, its row and the name in it stay until somebody lets the store remove it, with one `collector.failed` a pass that names no file. No response can claim it. Refusals that have taken a minute end a pass, so two files refused only after the object store's timeout, handed over before the rest, can hold it back at every pass (SAFETY-ANALYSIS B10) |
| **An advisory that only a project's own repository publishes is seen by no check here** | Dependabot, `pnpm audit` and the dependency review read the advisories GitHub's database has reviewed and npm's; three of the packages in the server's image had one in neither, found on 2026-12-23 by the review of a release | An image can carry a published flaw with every check green, as those through `0.16.1` did. The packages the server installs were asked for in their own repositories by hand that day, and nothing repeats it. A script that asks each of them, run before a release or once a week, would lift it (SOUP-DECLARATION, *Known anomalies*) |
| **A start waits for another's, and behind a pooler its lock can outlive it** | Every start makes the schema behind one advisory lock of its session, so two at once both start rather than one failing ([0272](../decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)) | A replica started while another makes the schema serves nobody until it is done — on the first start of 0271, for as long as reading every draft takes — and a `statement_timeout` on the server's role ends the wait. Behind a pooler handing out a server connection per transaction, the lock and its release can land on different server connections, and every later start waits until the pooler closes the first — not run. A replica of `0.15.0` or earlier takes no lock, so one started beside a new one during a rolling upgrade can still fail; started again, it starts. A start cut off from the database — its host gone, the network split — leaves the lock on the server until TCP keepalive finds it gone, about two hours by the operating system's default, every start waiting meanwhile — read from PostgreSQL's documentation, not run (SAFETY-ANALYSIS D22) |
| **A replica of `0.15.0` or earlier still drops the two triggers as it starts** | Every start replaces the trigger that keeps a published version from changing ([0025](../decisions/0025-immutability-in-the-database.md)), and the one that keeps the audit log append-only, in place with `CREATE OR REPLACE TRIGGER`; through `0.15.0` each start dropped them and made them again, in two statements that each committed alone, and an older replica's start is its own code | During a rolling upgrade, each start of an old replica leaves a published version, and the audit log, without its trigger for the moment between two statements: a write then — from somebody else's connection, since the server's own routes make neither — is not refused. How long the moment lasts was not measured. It ends with the last start of an old replica; upgrading every replica together, as 0270 and 0271's notes advise, starts no old replica (SAFETY-ANALYSIS B3) |
| **A start refuses a database holding a form's access it does not know, and nothing compares the rest of an upgraded database with a new one** | Every start gives a database first made by `0.1.0` the check on `forms.access_submit` a new one has, in one statement that validates it, rather than leave it unvalidated, leave it half-made for a refused start to leave behind, or correct a stray value itself ([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)) | A deployment whose `forms` holds a value other than `authenticated` or `public`, written around the server, does not start on this release until somebody corrects the value: with one replica, the upgrade does not come up; replicas of the release before go on serving, and going back to it is unaffected, since the refused start changes nothing. `MIGRATIONS.md` has the query that finds such a value beforehand and two ways to correct one. The first start on such a database holds back every read and every write of `forms` — every request that opens, submits to or publishes a form — while the check reads the table, measured at 14–24 ms for 100,000 forms. The refusal's message gives the address of the section in `MIGRATIONS.md` on `main`, by an anchor the file sets; a test holds the anchor to the section, and nothing to the page GitHub serves. The defect this fixes was a `CREATE` whose check never reached a database that had the table already; no test compares the whole catalogue of a database upgraded from each release with a new one's, so another such difference would be found only by reading (SAFETY-ANALYSIS C2, D23) |
| **The audit log keeps the entries that recorded a cleared origin allowlist as `unchanged`, and a change of access audited outside formancy is as complete as its storage** | The log is append-only ([0025](../decisions/0025-immutability-in-the-database.md)), so no entry is rewritten: every release from `0.2.0` through `0.15.0` recorded a body without `allowedOrigins`, which `PUT /f/:path/access` takes as no allowlist and clears the form's, as a list left alone, appended the entry after the change, and an older replica writes its own release's entry. The entry is now built by `setFormAccess` and written by the storage in the change's commit ([0279](../decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)), so that it can name the access the write replaced; a function handed to the storage is called because the storage calls it, which no type can require | A form opened to every site by one of those releases is recorded as a change whose allowlist is `unchanged`, an empty list as `''`, and no entry says what the access was before; `MIGRATIONS.md` says how to read them, by the entries before each, a chain broken wherever a write went around the server or, on those releases, an entry could not be written once the change had been made. During a rolling upgrade a replica of `0.15.0` or earlier still writes them, after its change, and the upgrade of a database first made by `0.1.0` holding a stray access sends an operator down that release's route ([0274](../decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)). From this release the entry names the access the change left and the access it found, the allowlist in words, and commits with the change, so a change whose entry cannot be written is not made: held by `access-route.test.ts` through `GET /audit` and, on PostgreSQL, by `server.integration.test.ts` and `racing-writes.integration.test.ts`. What remains is a `Storage` implemented outside formancy that never calls the builder: it keeps no entry for any change of access, and nothing in the server notices (SOUP-DECLARATION, *Known anomalies*) |
| **A write that outlasts its lease can replace a claimed file's bytes** | One request receives a file's bytes at a time, for two minutes ([0153](../decisions/0153-a-file-is-received-by-one-request-at-a-time.md)). Closing it needs a key per attempt, and the key is already in every stored submission | A request whose scan and write together run past the lease writes after the request that took over, under the same key. Its settle is refused, so the row stays claimed by the right submission, but the store can hold the late request's bytes — scanned, and the size offered. The supplied adapters do not rule it out: the object store abandons a `PUT` after 30 seconds, but the clamd adapter's 30 seconds are of silence, not of the whole scan, so a scan ending just inside the lease followed by a write crossing it is enough — as are a deployment's own adapters, or a stalled disk under the directory store. Nothing tells it apart from any other `409` on that route — the request log ([C3](../regulatory/SAFETY-ANALYSIS.md)) records the status, not which refusal it was — and `server.integration.test.ts` asserts it so that closing it is deliberate |
| **An upload to the object store is bounded as a whole** | The store answers a PUT once it has every byte, so sending the body falls inside the wait for the headers. When a download's bound moved to the store's silence, this one did not: the body goes as one buffer in one request, with no chunks to restart a clock on | A PUT that takes longer than the store's timeout — thirty seconds — is abandoned however steadily it is going, and the upload fails. How large a file that is depends on the link between the server and the store, and has not been measured. `s3-file-store.test.ts` asserts the gap is still there, so closing it is deliberate |
| **Nothing bounds a download whose reader has stopped reading** | The S3 store's clock stops while a chunk is with the downloader, because a bound that ran while the downloader read was what cut off every download slower than thirty seconds ([0155](../decisions/0155-the-object-store-is-timed-on-its-silence.md)) | A downloader that stops reading holds its connection, and with the S3 store a connection to the store, and nothing in the server ends it: `app.ts` sets no `connectionTimeout`, and Fastify's default is none. The local store was already like this, holding an open file. A bound would belong on the server's socket, where it covers both stores |
| **An error in the log names what was thrown, not where** | A message or a stack can carry what the request carried, so the log writes an error's class and its code and never its words ([0168](../decisions/0168-the-log-is-built-from-a-list-of-fields.md)) | A fault in a route is a line naming its class on its route with a `500`; finding the line of code means reproducing it. A provider's and a scanner's own words go nowhere, so the log says that clamd could not be asked, not why. The route is written as a pattern, so the log cannot say which form either; the audit log, which records a subject, is where one is named. A request refused while the server closes is refused before routing, so its line has no route or method; one whose client left has no status. The client is told less again: a `5xx` answers its status and nothing of what was thrown, and carries no request id, so a person's report of one meets its line by route and time ([0172](../decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)) |
| **A NUL character is kept out by the HTTP edge, not by the storage** | PostgreSQL holds no NUL in `text`, `22021`, nor in `jsonb`, `22P05`. A lookup by a value with one finds nothing, and a body with one is refused before any route runs ([0173](../decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)); a NUL in the address or the body is no `500` on any route in the route table, which `nul-character.integration.test.ts` holds | A host that calls `server-core`'s use-cases with the PostgreSQL storage, past `createApp`, still meets `22021` or `22P05` as a thrown error on a write, where the in-memory storage keeps the value. And the refusal is of the whole body: a user created through `POST /users` with a NUL in their password, which that route accepted, cannot sign in now, and nothing says which users those are |
| **A name is served at the length it was given** | Nothing shortens a file's name or a form's path in `content-disposition`, and a name outside ASCII is percent-encoded there as well as written readably ([0175](../decisions/0175-a-name-goes-into-a-header-encoded.md)) | A respondent chooses a file's name up to the request body's limit, 256 kB by default, and the download's header is as long, each character outside ASCII six to twelve characters of it. It was as long before, in fewer characters. How a proxy in front of the server answers a header that long was not tried |
| **A condition on a date and time written by an earlier builder is named only when its form is published again** | Every release through `0.13.0` wrote the condition editor's local date and time as typed, and nothing recorded the author's zone, so no instant can be recovered from one ([0235](../decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)). A publish names such a rule in a warning rather than refusing it, for 0097's reason ([0236](../decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)) | Such a rule holds at the wrong moment for the life of every version published with it, and *is* never holds. Nothing revisits a version already published, so a form nobody publishes again keeps its rule unnamed. `MIGRATIONS.md` asks a deployment to republish each form. A deployment that does not gate on `warnings` publishes it again all the same |
| **A rule comparing two widths through `timestamp()` is exact only to the millisecond** | The publish refusal offers it for two dates and times of different precisions, and nowhere else, since on a time or a date it is an error; `@marcbachmann/cel-js` 8.0.0 keeps three digits of a timestamp's fraction and cuts the rest, measured on 2026-11-16 (`SOUP-DECLARATION.md`) ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | Two answers closer than a millisecond compare equal, and one a microsecond earlier is not before the other. Writing both fields at one precision, which text compares exactly, is the remedy that loses nothing |
| **A comparison through a list rule's own variable is not checked for width** | `@formancy/expressions` takes a comprehension's variable for no field, as 0236 chose, and teaching it what `s` stands for in `steps.all(s, s.at >= startedAt)` would be a second answer to which names are fields ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | Such a rule publishes whatever the two precisions are, and compares as text: wrongly when they differ. The condition editors write no list rule, so only a hand-written one reaches it; the documentation advises one precision, or, for two dates and times, `timestamp()` |
| **A computed date and time above precision 3 is padded, not measured** | A rule computes through `Date`, which keeps milliseconds, and a result is padded to its field's width rather than refused, since padding changes no instant ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | One second after `…:56.789012Z` is stored, on a field of precision 6, as `…:57.789000Z`: the `012` gone, and zeros in its place that read like digits a device gave. Measured on 2026-11-16 by a probe against the built `@formancy/core`, and pinned in `temporal-precision.test.ts` |
| **A date and time without a precision still loses supplied seconds when edited** | Its control is the browser's, to the minute, as in 0.13.0, because a field without a precision is version 5's in every respect ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | A value supplied with seconds is written back with `00` seconds on any edit. Declaring a precision is the remedy; read from the control's code, and pinned by no test |
| **Two temporal fields compared with each other cannot change precision while the rule stands** | A rule such as `opens < closes` is right only while both fields have one shape, and the builder's precision command changes one field, so a change that would give an alike pair two shapes is refused, naming the other field, rather than rewriting the other field too or leaving the rule for publish to refuse ([0238](../decisions/0238-a-time-or-an-instant-declares-its-precision.md)) | The author removes the rule, changes both fields and writes the rule again. A pair already of two shapes, or one that stays alike, is not refused |
| **A check re-runs only when its own target changes** | Dependencies are derived from a CEL AST and a `check` has no expression — it names a validator the deployment answers ([0086](../decisions/0086-a-check-is-named-and-answered-elsewhere.md)) | A check that reads a second field is stale until its own is edited. Nothing debounces one either: it runs on every committed value, and the timer belongs to whoever pays for the call |
| **A publish warns about a rule reading a path no field provides; it does not refuse** | Refusing would make documents valid today invalid tomorrow, and what a reader accepts is the frozen version contract ([0097](../decisions/0097-a-publish-may-warn.md)) | Such a document is published, and the rule evaluates to nothing for the life of that immutable version. An unknown **root** is refused — the engine compiles rules against the fields that exist — so what gets through is a member of a group or of a row, which is exactly what a rename inside a group leaves behind. A deployment needing a gate must treat the `201`'s warnings as one; nothing here does. And no pass revisits documents already published |
| **A form's examples are saved whole, and the last save wins** | The scenario panes hand back the whole list, so the server keeps one record per form and a save replaces it ([0166](../decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)). Publishing has a version check for two editors ([0092](../decisions/0092-publishing-declares-what-it-opened.md)); the examples have none | Two people changing one form's examples at once replace each other's list: a removal can come back, or a kept example go, and nothing says so — and the publish runs whichever list was saved last. One person's saves reach the server in the order they were made; two people's do not wait for each other |
| **The level rests on a startup parameter, and the server checks it once** | Every connection the server writes on asks for `READ COMMITTED` as it starts; a connection pooler between it and the database may drop a startup parameter it does not know, or refuse one, and a login trigger can set the level after it. The server asks one of the storage's connections at start what it started at, before it makes the schema ([0267](../decisions/0267-the-servers-connections-start-at-read-committed.md)) | A pooler that drops the parameter in front of a stricter default, or a login trigger already there, stops the server at start. One that drops it in front of a database at `READ COMMITTED` passes, rightly, and the server's writes are then refused `40001` — a `500` where two requests meet on a row — once somebody makes that default stricter, with nothing said; so are they on a server connection another of the pooler's clients set to another level, or after a login trigger made once the server has started. A pooler that refuses the parameter refuses the connection. No pooler was run. The counter's connections are not asked, and their `statement_timeout` is checked nowhere. Naming the level on every write instead closed the level's part, at three round trips a write, measured in 0267 |
| **Two methods on the storage port still move a form without the condition** | A publish moves a form only from the version it read, through `publishVersion`'s conditional write ([0266](../decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)); `setCurrentVersion` and `insertVersion` predate it and write unconditionally. Nothing in the server calls them, tests stage a version with them, and removing them would fail every deployment's storage that returns its methods as a literal | A revert, an import or an unpublish written over them would reopen the window 0266 closed, for itself: a publish landing while it worked would be replaced, or meet its number on the unique index as a `500`. Nothing fails if one is written that way; the port's comments on them and 0266 say to go through `publishVersion` |
| **The examples run at publish compare with the published version, and block the request** | A warning names what this publish changes, not what was already true (0166) | An example failing against both versions is not named at publish, though the admin's panel lists it failing; a form published before it had examples is published with nothing said about them. Both runs happen on the thread answering the publish: about 10 ms for the largest starter template's examples and about 300 ms for four hundred examples, measured on 2026-10-10 in this repository's sandbox and not re-measured since |
| **The playground and the landing page are still dark** | The admin's palette is published and the admin imports it ([0178](../decisions/0178-the-rooms-palette-is-published.md)), and since `0.17.0` it is light ([0292](../decisions/0292-the-room-is-light-and-has-one-accent.md)). The other two pages each declare a dark room of their own under some of the same names | formancy.ai and the admin it leads to do not look alike until they follow, and nothing holds the two dark rooms to each other |
| **The playground is the only consumer of the Angular packages** | It is the demonstration; the admin is a product and does not need two builders | Angular parity rests on the playground plus each package's own suites. Nothing a *deployment* ships exercises them, so an integration problem of the kind that only appears in a real application would show up for a consumer first ([0096](../decisions/0096-two-builders-one-session.md) is where one already did: the package carried no `exports` and could not be imported at all) |
| **Nothing here is an application in Vue** | The playground draws a form with `@formancy/vue` inside a React page, and `test:e2e:vue` builds a page of one form in a Vue project | A form in a large Vue application, under a router or in Nuxt, would show a consumer a problem first |
| **`OptionsSource`, `OptionsSources`, `Scanner`, `Uploader`, `UploadOptions` and `StoredFile` are declared three times, and a host's editor with them** | Independently and identically in `@formancy/react`, `@formancy/angular` and `@formancy/vue`; moving a published type changes three packages' public surfaces. The upload types were left off this row until `UploadOptions` joined them ([0130](../decisions/0130-each-file-is-its-own-upload.md)) | Nothing makes them stay in step. The playground's shared capabilities are passed to each and typecheck structurally, and the shared cases pass theirs to each, which is the only reason one deployment can serve three renderers today |
| **A control believes its source about what a list leaves out** | A source backed by a database pages and does not count, so it says `more` and counts what it withholds, and the control says that ([0177](../decisions/0177-a-source-may-say-its-list-goes-on.md)). Nothing the browser holds could check it | A page that says `more: false` when more rows match, or a source that drops a row without counting it, shows a cut list as the whole one, and the person may choose the nearest row believing theirs is not offered (SAFETY-ANALYSIS A7a). A typeahead also still reads one page when it is drawn, before anybody opens its list |
| **A computed number is shown rounded where it is shown** | A computed value is rounded to its field's places in its box, the review and a submission read back, and kept, sent and computed with whole ([0254](../decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)) | A reader sees 333.33 where the form sends 333.3333333333333; a value nearer zero than half the last place shown is shown as zero, with no minus. A field whose reader must see every digit declares no `decimals` |
| **A number field without a rating or a slider is a text box, not the browser's number input** | The browser's leaves out a key it does not take without saying so, and cannot show `1'234.50` (0254, [0325](../decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)) | It has the role textbox rather than spinbutton, no arrows and no counting by the arrow keys; it asks for the decimal keypad only where its `min` rules a negative out, since MDN describes that keypad on iOS as having no minus key — no device was checked — so elsewhere a phone offers its full keyboard |
| **Enter from a code scanner sends a form that stands in a `<form>`** | It is what Enter does there, and the browser cannot tell a scanner from a person (0325) | A form can be sent, or taken to its next page, after the first code. What has to be answered is asked for first. A host leaves out the `<form>` (SAFETY-ANALYSIS B18) |
| **A number typed that can never be a number is stored as text until it is corrected** | The box stores no guess: text it cannot read goes to the engine as typed, which refuses it as `type` (0254) | The sentence says how to write a number, and not what was wrong with this one. Meanwhile a rule reading the field errors on the string and fails open ([0022](../decisions/0022-fail-open-fail-closed.md)), so a field it hides is shown, and a source reading it through `optionsReads` is handed the string. A sign or a decimal separator alone, the first key of a number, is no answer instead |
| **The read-back's test of a path against a computed rule's target is written twice** | The engine's `withinTarget` is in its bundle; sharing it with the words measured 0.027 kB more on a barrel with 0.089 kB left, so `computedIn` in `answers-in-words.ts` writes it again over the shared `templateWire` (0254) | The two are held together by the review's cases, which compare the engine's `computed` with the read-back for a field, a row's field, a whole list and a whole group; a target shape no case has could diverge unseen |
| **A number in a sentence is written in Latin digits, in groups of three, with an ASCII minus, in every language** | The words say a number through the one function every box shows one by, with the form's separators, so that a box and its line in the review cannot differ (0254) | A language a host adds loses its own digits, its own grouping — Spanish and Polish leave four digits ungrouped, Indian English groups in lakhs — and U+2212 as its minus, which `Intl` gave the words before; English, German and French read as they did |
| **A submission read back outside a form uses the document's default language's separators** | The admin's read-back and its summary of responses — a number question's range and mean, said by the one function too — build the words with no host, so no host's separators reach them (0254) | A host whose printed records group with `'` sees `,` there for an English form. A summary's mean is rounded to the field's places, or two, and padded: a mean of 3 reads `3.00` |
| **A change to `grouping` or `decimals` is reported as lossy by the diff** | `diffSchemas` has no rule for a display property, so it reports one as a field changed, as it reports a widget | A publish that only changes how a number is shown reads as one that may cost stored answers |
| **A choice is not cleared when a rule changes an answer its list reads** | Only a person's write clears a choice ([0253](../decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)): a rule's change that cleared would clear on the server too, whose replay computes every computed field from nothing as it opens, and the two would judge different answers | A list reading a computed or suggested answer, or one a hiding clears, keeps a canton chosen under the old answer, and offers the new answer's cantons around it. The person finds out at submission, where an adapter reading the answers refuses it with `option`, and not at all where the adapter ignores them (SAFETY-ANALYSIS A7) |
| **A choice the new list still offers is cleared too** | The engine knows that what a list reads changed, not what the source answers for it, and asking would make the clearing asynchronous and the renderers' (0253) | A person who changes the country chooses the canton again even where the new country's list offers the one they had (SAFETY-ANALYSIS B14) |
| **A host prefilling by `setValue` in the wrong order loses a choice, and so does an example** | A host's write through `setValue` is a person's to the engine, which cannot tell the two apart; and `runScenarios` writes an example's changes through `setValue` in the order written, its contract before this (0253) | A choice written before the answer its list reads is cleared by the second write, without an error, and an example written that way fails on the choice it expected. `setValue`'s description and the page on lists from a source say to pass `initialValue`, write the answer read first, or write both in one write; `Scenario.changes`, the briefing a model drafting examples reads and the page for agents say to write the answer read first. Nothing enforces it (SAFETY-ANALYSIS B14) |
| **A choice cleared off the screen is not seen as it happens** | A stale choice is cleared wherever it sits, since one kept out of sight would be submitted, or shown again, under an answer it was not chosen for (0253) | A list on another page, hidden by a rule that keeps what it hides, or disabled by a rule empties where the person cannot see it; they meet it empty when they reach it or it is shown again, or hear of it from `required` (SAFETY-ANALYSIS B14) |
| **A required list a rule disables is left empty by a clearing, and nobody can answer it** | The clearing does not ask whether a rule lets the person choose again (0253) | Until the rule enables the field, the form fails `required` and cannot be sent. Whether a required field should be disabled while the answers its list reads can change is the author's to decide, and nothing warns them (SAFETY-ANALYSIS B14) |
| **A rounding mode's spelling is checked when the rule runs** | The checker types a mode a string, and nothing reads the literal from the program before evaluation ([0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)) | `round(d, 2, "half-up")` publishes and errs on every evaluation, naming both modes: a computed field holds nothing (0251), and any other kind fails as an error does (0022). A literal mode could be refused at publish; it is not |
| **A version 6 document's `dec` of a value the checker cannot type is published, and fails when it runs** | The publish check reads a call's argument types from the rule checked with the fields as the model declares them, and `dec` of a value typed `dyn` compiles for version 6: the engine, compiling a version 6 rule without what version 7 added, decides it when it runs (0255) | `dec` of a row's member, a group's, `dyn()`, or of any field in a rule that compares a field with null, holding a number, fails at every evaluation, as on 0.14.0, so both readers of version 6 work the document out alike; the author learns of it from a rule that does nothing — a computed field empty, a `validate` rule refusing every response — and not at publish. Pinned by *what this cannot see* in `packages/core/src/call-versions.test.ts` |
| **An adapter that ignores `answers` checks against its whole list** | `members` takes the answers as a second argument nothing makes an adapter read, so an adapter written before them keeps compiling and keeps working (0252) | A value from the list for other answers — a room of another building — is stored as a member, as before the answers existed. Nothing tells a deployment its adapter ignores them (SAFETY-ANALYSIS A7) |
| **A stored value's name is not asked again when the answers change** | A `labels` request carries the answers as they are when it is asked and follows nothing, since a value's name should not depend on what the list is narrowed by (0252) | A source whose one code means another thing under another country shows the name it gave when the value was first named, until the control is drawn again |
| **server-core does not supply the sender's roles** | The use cases take their dependencies on every call and ask `roles()` once a pass, so the deployment that composes them decides what each response is judged as; server-core knows of a submission's sender only whether they signed in, its `actor` ([0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)) | A deployment gives each response its sender's roles by composing the dependencies for the request, or by reading the request's context in `roles()`, as *never trusts the client with who it is* in `use-cases.test.ts` does; one handing a single fixed list judges every response as the same viewer, whoever sent it. `@formancy/server` asks the deployment's `senderRoles` for them once a request about a form that asks, and publishes no such form without it |
| **Reading a form that asks authenticates, once a deployment names its senders' roles** | `GET /f/:path` must say whose roles it hands out, so with `senderRoles` set it verifies whatever credential the read of a form that asks carries ([0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)) | An API key whose twelve-character prefix matches costs an argon2 verification on the one public route no limit counts (0169), as it costs on every management route but the model's. The read of a form that does not ask, and every read without the option, authenticates nothing |
| **A form that asks depends on the deployment's directory** | The roles are the server's word on who sent the request, so they are asked for it and not cached (0263) | Every read of such a form, resume of a draft of one and response to one that reaches the replay asks. A directory that is down fails each with a `500`; one that stalls holds each for the bound, five seconds — chosen, not measured, and not a setting — and then fails it, so a person waits to be told nothing they can act on. A function answering an anonymous sender without asking its directory keeps such public forms open meanwhile. A form that does not ask is not touched: whether one asks is the engine's answer, built once a version |
| **Whether a form asks is kept for the life of the process** | Building the engines that answer it costs milliseconds a read — a median of 2.3 ms for the playground's starter as it was before it asked, which builds one, and 3.7 ms for that starter with one rule asking, which builds two (200 runs each, measured 2026-12-16, re-measured rather than incremented) — and a version's hash names its content (0263) | One small entry for each version handed out or replayed since the process started, never evicted; only a publish adds a version. Kept internal to server-core, since an answer kept by a hash a caller paired with the wrong document would stand for the process's life |
| **A failure at the replay costs an anonymous sender their solved challenge** | The challenge is spent before the response reaches the replay, as for every refusal after it (0263) | A `500` or a stall from the deployment's directory there leaves a retry with the same solution refused `challenge_spent`; the page asks for a new one. The response's token is not spent |
| **The deployment's answer reaches the browser whole** | The page builds its engine with the list, so it goes out beside the form (0263) | A function answering every group a directory holds for a person discloses them to whoever reads the form as that person. Nothing filters it; the documentation says to answer the roles forms ask about |
| **Removing `senderRoles` strands a current version that asks** | A version is immutable ([0025](../decisions/0025-immutability-in-the-database.md)), and without roles the engine refuses it (0261) | It is handed out without roles, every browser's engine refuses it — the admin's pane says so in the engine's words — and every response fails its replay with a `500` until a version that does not ask is published or the option restored (SAFETY-ANALYSIS A18) |
| **The image names no roles** | Its settings are environment variables, and the only roles it knows are the management plane's permissions, which are not who somebody is when filling a form in (0263) | A deployment on the image cannot publish a form calling `hasRole`; one wanting it composes `createApp` with `senderRoles`, as one wanting a list checked composes it with `optionsSources` |
| **A form opened read-only keeps a hidden answer, and the rules deciding what is drawn read it** | Viewing writes nothing, and a hiding's clearing is a write ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)) | A record a formancy engine wrote holds no answer a hiding cleared, so it shows as it was sent. One imported, or written under another version of the document, can hold one, and the view then shows or hides a field by an answer the editable form would have cleared. It computes nothing from it: no computed rule runs in the view. SAFETY-ANALYSIS B15 |
| **A form opened read-only decides what is drawn with the viewer's clock** | The rules that decide what is drawn run in the view, over the stored answers, with the capabilities the engine is given (0258) | A `visible`, `disabled` or `required` rule, or a page's `skip`, that asks `now()` or `today()` shows or hides a field by the day the record is viewed, not the day it was stored. It writes nothing by it: the record is held either way. Pinned by *decides what is drawn by the viewer's clock* in `packages/core/src/read-only-form.test.ts`. A record stored without its computed values shows them empty, since none is worked out; a host wanting what the current rules make of the answers opens the form to edit or replays them on the server. SAFETY-ANALYSIS B15 |
| **A repeater's `minItems` is met, not refused** | A repeater is validated as a field is ([0184](../decisions/0184-a-repeater-is-validated-as-a-field-is.md)), but a short submission is topped up as the browser opens the form, so the server and the browser agree on what an empty form is ([0023](../decisions/0023-model-properties-in-engine.md)) | A script posting fewer rows than the minimum is stored with empty rows, refused only where a field in the row is required. And a group an arrangement draws whole keeps its heading while a rule hides its fields, because a group has no snapshot to ask |
| **A repeater's own button words are one language, and a region reads the document's default** | The renderers' words follow the form's language ([0171](../decisions/0171-the-renderers-words-are-the-forms-language.md)), and so do a field's errors, said rather than shown as codes ([0191](../decisions/0191-an-error-is-said-not-coded.md)); `addLabel` and `removeLabel` are plain strings in every spec version, not `Text` | A form that sets `addLabel` says it in the author's one language whatever the reader chose; leaving it out gets the renderer's word in the reader's. A translatable `addLabel` is a spec change. And a reader of a region the document lacks — `de-CH` against a `de` catalogue — reads the default language, questions and words alike, because a document's text does not fall back from a region to its language. A `validate` rule's own code, or the message its expression returns, is said as the author wrote it, in one language |
| **A submission does not say which answers were left at their default** | A default is an answer, submitted unless somebody changes it ([0197](../decisions/0197-a-default-is-where-something-fresh-starts.md)); recording that it was left alone is a change to what a submission is, for every consumer of one | A default left alone and the same answer chosen are stored identically, so nothing downstream — an export, a webhook, an auditor — can tell an answer somebody considered from one nobody read (SAFETY-ANALYSIS A10). The only remedy here is the author's: no default where the difference matters. A required field with one is answered before anybody reads it |
| **A block is a copy, and nothing stores one** | A reference would make a form depend on something that can change after its version is published; storage, sharing and permissions are the deployment's ([0135](../decisions/0135-a-block-is-a-field-with-its-rules.md)) | Changing a block changes no form that used it. The playground holds blocks in memory for the visit; neither the admin nor the server has anywhere to keep one, so a deployment wanting a shared library builds it. Where a block may go is validated twice per container, and has not been measured on a large form |
| **A pattern `recheck` runs out of time over is accepted** | Refusing it would reject patterns that are fine, and depend on the moment; one it cannot read is refused | Every `pattern`, and every pattern a rule matches with, is analysed at publish time and a vulnerable one refused — the check found a polynomial case in formancy's own email format the first time it ran — but an analysis that times out lets the pattern through ([0045](../decisions/0045-reject-backtracking-patterns.md)) |
| **A listing asked for no page is every submission** | `GET /f/:path/submissions` answered every submission before it could page, and a client that ignores `next` would read a first page as all there is ([0222](../decisions/0222-submissions-are-listed-a-page-at-a-time.md)) | A caller who asks for no `limit` and no `after` gets every submission of the form in one reply, read into the server's memory to send it. Only a signed-in caller with `submission.read` can ask. The admin reads pages and the server's summary ([0223](../decisions/0223-responses-are-summarised-on-the-server.md)), which counts a page of a thousand at a time ([0224](../decisions/0224-a-summary-is-counted-a-response-at-a-time.md)) |
| **While the counter cannot answer, the public plane is counted in that app** | Every limit counts in PostgreSQL, so every replica spends one budget ([0170](../decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)); a count that does not come back within a second is counted in this process instead ([0330](../decisions/0330-a-public-limit-falls-back-to-the-process-when-the-shared-counter-cannot-answer.md)), because refusing every respondent then would make a fault in the defence an outage of every form, and admitting uncounted dropped the limit | For as long as the counter fails, submissions, drafts, challenges, file offers and a file's bytes are limited in each app separately — N replicas allow N times the budget, and a client that spent the shared budget just before the counter failed can spend it again in the fresh local window — and a flood that slows the database past the bound is exactly what makes that happen. The image runs one app in a process. Login and the model refuse with `503` instead, so nobody can log in (hazard D19). When the shared counter answers again, the fallback is not consulted and counts taken in the process were not written to the table. Only the limited requests wait, each a second at most: the counter counts on four connections of its own, because on storage's a dozen limited requests under a lock on its table stopped every route. The request log says so once, `ratelimit.unanswered`, by the error's code and never its words, which nothing reads unless the deployment does; a request counted in the fallback has an ordinary line. Each limited request costs a write, about half a millisecond on one machine (measured 2026-10-10), and each replica four connections more; an embedding that calls `createApp` without the store still counts per process. `rate-limit-store.test.ts` holds every registered limit to what it declares, and that a public write over its budget is `429` while the counter cannot answer; `shared-rate-limits.integration.test.ts` the rest on real PostgreSQL |
| **Behind a proxy nobody named, every respondent shares one budget** | Trusting no proxy is the only safe default: the server cannot tell a proxy's `X-Forwarded-For` from one a client wrote itself. Until 2026-10-09 there was no setting at all | Unset, the limits count the proxy, and the thirty-first submission in a minute is refused for everybody behind it, with a `429` line per refusal in the request log that names the route and not the address counted (hazard D14). Set too wide, anything at a trusted address chooses the address it is counted by — and the compose network's range, the obvious value, holds the gateway Docker hands published-port connections over from, so the guide names the proxy's pinned address instead ([0156](../decisions/0156-a-proxy-is-trusted-by-its-address.md)). Both are the operator's to get right: the server refuses only what is not addresses and ranges — a hop count, `true` and a name for a range among them |
| **Neither compose file runs an object store** | A fresh Garage node accepts no data until a layout is assigned, which is four commands after start rather than anything compose can declare | Both pass the settings through and point at nothing, so the default is still a local volume and a self-hoster wanting more than one replica runs the store themselves ([0064](../decisions/0064-an-object-store-behind-the-same-interface.md)). Switching also takes `FORMANCY_FILES_DIR=""` in `.env`, because compose can blank the volume's path but not drop it; through `0.4.0` both files hard-coded that path, and every deployment that followed the object-store block restart-looped. `compose.test.ts` now follows the block through both files and asks the server's own settings which store results |
| **Nothing re-checks a version once it is on the registry** | `test:e2e:install` packs the tarballs and installs them into a project outside the workspace, which is the part that can be done before release; talking to npm afterwards is a different job with different failure modes | A release that packed differently from `pnpm pack` would slip through, and a version already published is never revisited. The two Angular packages are outside that gate, because consuming one needs the Angular build toolchain rather than an import. `@formancy/angular` has a gate of its own, `test:e2e:angular`, which installs its packed tarballs into an Angular project at each version the matrix names, builds it with that Angular and renders it in Chromium. `@formancy/builder-angular` is in neither, so the playground and the Angular starter building it from the workspace are what cover it, and they read the source manifest rather than a tarball |
| **The SBOM names no peer, one a consumer installs among them** | It is made from the published tarballs, installed by npm with `--legacy-peer-deps`, so that React and Angular, which the host brings at versions of its own, are not named as though formancy shipped them ([0187](../decisions/0187-the-sbom-describes-what-a-consumer-installs.md)) | `@tiptap/extension-list`, which three of `@formancy/tiptap`'s list extensions ask for as a peer, is installed by a consumer's npm and is not in the SBOM, measured on 2026-10-21; installed with peers, the SBOM named it beside React 19.3.1 and Angular 22.2.3. Nothing tells a peer the host brings from a peer of a dependency, so a dependency that starts asking for another is left out the same way, silently |
| **Every published library has a workspace consumer, and is checked as a package to one standard** | `apps/docs/src/published-packages.test.ts`, after `@formancy/builder-angular` was unimportable for four releases with nothing noticing ([0096](../decisions/0096-two-builders-one-session.md)) — and after counting showed three published artefacts on a weaker package check than their twelve siblings | It proves somebody imports the package *by name* and that `publint` and `attw` run wherever they apply; it does not prove the published tarball resolves, since a workspace sibling reads the source manifest. `@formancy/mcp` and `@formancy/cli` are excused from the consumer half — each is run, not imported; `@formancy/server` was too, until `@formancy/mcp`'s suite imported it by name to run its tools against it ([0264](../decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)) — and `@formancy/code-style` from it in another way, `CONSUMED_OUTSIDE_THE_WORKSPACE`: its one importer is the install gate's `scripts/install-fixture/lint.mjs`, since a repository imports it from an `eslint.config.mjs` that is no package or app. `@formancy/themes` and `@formancy/code-style` are excused from `attw`, having no types. Each excuse carries its reason and is asserted still true |
| **The shared lint rules reach Formancy Health and Formancy Data only by a release and a bump of each pin** | Both pin `@formancy/code-style` exactly from 0.12.0, in place of the copies they carried, and every package here is released at one version ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md), [0009](../decisions/0009-independent-spec-version.md)) | A rule changed here waits for the next release, and a pin bump may bring findings or a reformat with it. Every release publishes a new version of the package whether its rules changed or not, so a repository bumps for nothing or falls behind on a number that says nothing about the rules. Formancy Report lints with nothing yet |
| **A pull request that formats merges with a merge commit, and nothing holds that** | `.git-blame-ignore-revs` names the format commit by its SHA, which a squash or a rebase would change; the repository allows all three methods, read from GitHub's API on 2026-10-30 ([0225](../decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)) | A squash or a rebase leaves the file naming nothing on `main`, and blame shows the format as the last change to every line it rewrote |
| **Only core's bundle is gated** | A threshold chosen today would be chosen to pass, which is a guard written green; core's 18 kB predated the gate that holds it ([0208](../decisions/0208-the-published-javascript-carries-no-jsdoc.md)); its 18.5 kB on 2026-12-12 was chosen, to let a fix in ([0248](../decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md)), its 19 kB the same day, to let a pair of suggestions in ([0250](../decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)), and its 20 kB on 2026-12-13, by the owner's decision, to let a form opened read-only and the three changes planned after it in ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)) | The figures in [§9.3](09-quality-requirements.md) are written by hand and dated, and `apps/docs/src/bundles.test.ts` fails when one no longer matches a fresh measurement of the built output, and when core measures more than its budget. Nothing fails when another bundle grows. `@formancy/react`'s figure is the whole barrel against a budget written for a tree-shaken entry, and which number the budget meant cannot be settled without running a bundler over a realistic import |
| **No manual accessibility audit, no VPAT** | Requires assistive-technology testing that has not been done | The accessibility claim rests on automated checking, which covers roughly 57% |
| **`@marcbachmann/cel-js`: 118 known corpus failures** | The library implements most, not all, of CEL | Enumerated in `CEL-CONFORMANCE.md`; a form using an affected construct behaves incorrectly |
| **No requirements traceability matrix** | Requirements live as fixtures and budgets, not as a numbered list | A regulated consumer must construct traceability themselves |
| **A saved draft does not say which version its page had open** | The save is bound to the current version, and a resume finds what an open page saved after a publish only under the key a field says it was renamed from, the first it had ([0294](../decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)) | Somebody who opened the form after one rename and saves after a second, or while a key is given to another question, can come back to an empty box or to an answer under another question (hazards B1, B2). A save that names its version would end it |
| **A stolen session still works until the account is disabled, the password is changed, or fifteen minutes pass** | A session is judged against the user record on every request, and a disable or a password change bumps `credentialsVersion` so the old token fails ([0328](../decisions/0328-an-admin-can-end-a-key-or-an-account-without-sql.md)) | There is no list of issued sessions to revoke one token. An operator who does not yet know which account leaked still rotates `FORMANCY_AUTH_SECRET`, which also ends every draft and submission token. Two admins disabling each other at once can race the last-admin check. A replica of the release before this one, during a rolling upgrade, still trusts the JWT alone. The admin UI has no screen for these routes |
| **The admin's session is in reach of any script on the server's origin** | It is kept in `sessionStorage`, and the server serves the admin on its own origin ([0291](../decisions/0291-the-server-serves-the-admin.md)) | The admin's page runs no inline script and nothing else the server answers is a page. A host that serves pages of its own there puts them beside the session; an `httpOnly` cookie would end that, and is not built |
| **What is written in the admin and not published lives in the page** | Kept in the browser it would stay on a shared computer ([0297](../decisions/0297-what-was-begun-in-the-admin-outlives-the-session.md)), and the server keeps no form that is not published | The browser asks before the page is closed ([0301](../decisions/0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md)). One that crashes, or a phone that puts it away, does not, and the work is gone. Drafts of a form on the server would end it |
| **The playground copies Monaco's build whole** | The loader asks for modules by name as the editor needs them, and a list of the ones it needs would be a copy of Monaco's module graph nothing checks ([0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)) | The deployment, and the server's image with the admin in it, carry the language workers for TypeScript, CSS and HTML for an editor that edits JSON — most of the copy's bytes, measured in the record, and never fetched |
| **Three of the site's sections admit an inline style** | Monaco writes styles into the playground as it draws, Angular Material into the starter, and Starlight's code blocks carry style attributes, more distinct ones than a header line holds as hashes ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)) | A style an injection wrote there would not be refused. The renderers, builders and editor write none, which a report-only policy on the playground holds; the site's own pages admit none but the legal notices', by hash |
| **The playground and the documentation do not require Trusted Types** | Monaco's loader and `@monaco-editor/loader` hand script addresses to their sinks as strings, and Pagefind its worker's address and its results' markup ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)) | A string handed to `innerHTML` or a script's address there is not refused by the browser; their policies still refuse a script from anywhere but the section's own directory |
| **Until its script has run, a page of the site answers nothing, and an attribute its markup and the browser disagree on is kept** | Every page of the site's own build is sent as static HTML and taken over by its script, which [0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md) did for the product pages and named the landing page, the templates gallery and the Angular page as debt for, and [0243](../decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md) paid. The forms, tabs and switches on them are React's, and React's production build neither corrects nor reports an attribute its first render in the browser would write otherwise | A reader without script, or before it has run, reads every word and meets controls that do nothing a native control would not, and the landing page's finale tells them they have been filling in a form; its `<noscript>` line and the templates gallery's say what needs the script, under the page. What React does with a value typed into a form before it has taken the form over is not tested. An attribute that differs because of a browser global, the clock or the time zone is found by `apps/site/src/render.test.tsx`; one that differs for another reason, a number formatted by another version of ICU or in the visitor's language, is sent and kept, and nothing says so. A style a page needs in its first state has to be a class: the site's policy refuses a style attribute, React does not write it again over the markup, and `scripts/build-web.mjs` refuses a page whose markup carries one |
| **Nothing reads the headers formancy.ai serves** | It needs the network, which CI's gates do not have; the gate serves the same rules itself ([0234](../decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)) | A Cloudflare setting that drops, rewrites or adds to a header goes unnoticed until somebody reads a response, which `CONTRIBUTING.md`'s *Build formancy.ai* says to do after a deploy |
| **A pasted answer is not bound to the request it answers** | Through the relay a person carries each turn, and nothing in a chat's answer says which request it answers ([0160](../decisions/0160-a-person-carries-the-models-turn.md)) | An answer from another chat, an earlier turn or another form is checked and proposed like the right one. The review's diff against the form the run was asked about is the only defence (SAFETY-ANALYSIS D10) |
| **An answer that works leaves the focus on the page's body** | The relay pane exists only while a turn waits, and an answer that is accepted ends the turn; the prompt pane announces the review in its live region and moves no focus ([0160](../decisions/0160-a-person-carries-the-models-turn.md)) | A keyboard user who pasted an answer that worked hears the review announced and starts again from the top of the page to reach it. A turn that follows — a retry — takes the focus back to its Copy |
| **A run the host holds is the host's to end** | A pane drawing a run the host holds leaves it running when it goes, so the turn outlives the pane — the prompt pane's ([0163](../decisions/0163-a-models-run-belongs-to-the-host.md)), and the translations pane's and the drafting part's ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)) | A host that holds a run and stops drawing every pane over it, for good, has its model's request running for an answer nothing will show — what a pane going away used to stop (0157) — unless it calls `stop()` or `discard()`, and a host that opens another form must discard each run it holds, or their turns wait above it. Through a relay that costs nothing. A host that wants 0157's rule gives the pane no run |
| **Held drafts take the form's id for the form** | A drafting run outlives the session it was asked in, and the playground opens a new session over the same text every time *Build* is shown; the id is the form's stable identifier, and what stays ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)) | Two documents with one id are one form to the drafts: a form replaced wholesale under *Schema* with its id kept shows the last one's drafts, judged against the new one, and one that names fields both have can be kept into a form it was not drafted for. Only reading the draft shows that |
| **A model's translation is reviewed only as well as its reader reads the language** | A mistranslation that reads fluently passes every check; the review shows each message beside its source and the form as it would read, and nothing in software can judge the meaning ([0161](../decisions/0161-a-model-translates-only-what-is-missing.md)) | A question that asks something else in the reader's language is answered as read and stored as the source meant (SAFETY-ANALYSIS D15). The marks — *the same as the source*, and *translated from wording that has since changed* — are hints, and nothing checks that a target is written in the language its file names |
| **Where a message came from is not recorded** | A catalogue holds words, not who wrote them, and adding authorship would change the format every reader reads ([0161](../decisions/0161-a-model-translates-only-what-is-missing.md)) | Once applied, a model's translation is indistinguishable from a person's in the catalogue, the exported file, the diff and the next review. A per-message sign-off has to be kept outside formancy |
| **One relay, one turn, across every pane that asks it** | The playground asks one relay from its prompt pane, its scenario pane and its translations pane: the visitor has one chat to carry turns to, and a relay carries one turn at a time, refusing a second rather than queuing it ([0160](../decisions/0160-a-person-carries-the-models-turn.md), [0161](../decisions/0161-a-model-translates-only-what-is-missing.md), [0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)) | While one pane's turn waits, another's run is refused at once and says another request is waiting. In the playground every run is held by the page, so any of the three can wait while the visitor is anywhere and meet another's ([0163](../decisions/0163-a-models-run-belongs-to-the-host.md), [0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)). The refused button stays enabled while that refusal is certain: no pane knows its `ask` is a relay, and teaching it would make the relay a case in the run. A host wiring several panes to a model of its own that takes one request at a time gets the same sentence only if that model rejects with `ModelBusyError`; anything else it rejects with reads as a model that could not be reached |
| **Every waiting draft is run again on every edit, and that is not measured** | A draft's verdict is computed whenever it is drawn and never stored, so it cannot go on saying "holds" about a rule since turned round ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)) | Beside the list the scenario pane already runs, each waiting draft gets an engine of its own per edit. How long that takes for many drafts on a large form has not been measured, and §9.3 has no budget for it |
| **A draft not kept is lost with its form** | Drafts are about the form they were drafted for, and its list is the only place Keep adds them ([0162](../decisions/0162-an-example-is-drafted-from-what-the-author-said.md)); a host that holds the drafting keeps them across tabs, builders and sessions of the form, and the playground discards them when another demo is chosen ([0164](../decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md)). A host that gives the part no run keeps 0162's rule: another session is another form | In the playground, a visitor who chooses another demo loses every draft not yet kept, with no warning; a host that holds nothing loses them with the part or the session. Keep is how a draft outlives either |
| **Neither builder marks the language of what it draws** | The builder's own words follow the author's language ([0114](../decisions/0114-the-builder-speaks-the-authors-language.md)) and the document's words — a field's name, a choice's label — are in the document's default, side by side in one part, and only the builder knows which is which. The playground found it when it marked its builder pane with the author's language and so had an English form's field names read as German; it took the mark off again | In either builder in German or French, its own words are read in the host page's language, English on the playground, by a screen reader (WCAG 3.1.2). The repair is in `builder-react` and `builder-angular`: their own words marked with the session's locale and the document's with its `defaultLocale`. The playground's language cases (`apps/playground/src/language.test.tsx`) hold that the pane is not marked over the document's names, and would have to change with it |

### There is no gate for what it looks like

Two CSS bugs shipped in one week and both were found by a person opening a page: the
typeahead popup opened over its own label because `top: auto` means something different
inside a grid ([0072](../decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)),
and Angular's table layout never had more than one column
([0073](../decisions/0073-a-host-element-is-not-a-layout.md)).

Neither was a careless mistake and neither was catchable here. **jsdom implements no
layout**, so no unit test in this repository can ask where a box is. What replaced each
assumption is a structural contract a test *can* hold — the popup is positioned against an
anchor that wraps the control; every element between a grid and its cells is
`display: contents` — and those are proxies, honestly labelled as proxies.

**This section said a browser gate was not configured, and one is.** `pnpm test:browser` loads
the composed site in Chromium and asks for computed values and geometry, and where it must, for
pixels read against a number or a picture of the same run
([0102](../decisions/0102-what-jsdom-cannot-see-is-checked-in-a-browser.md),
[0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md)). It measures
horizontal overflow, the pane row's columns, `touch-action`, the starter embedded and on its
own, and, since [0174](../decisions/0174-the-builders-hosts-take-no-part-in-layout.md), every
part of the Angular builder against the React builder in five views of the starter. That last
check was added after a visitor, not a gate, found the Angular builder's translation table in
the narrow column of two: 0073's bug again, in the builder, where no host element had been
taken out of layout.

What it does not do is say what anything looks like. It asks the questions it was written to
ask, at the viewports it opens, against one theme and one form, and keeps no picture to compare
against, on purpose: where it reads pixels, it compares them with a number or with a picture of
the same run
([0277](../decisions/0277-pixels-are-compared-with-a-number-or-a-picture-of-the-same-run-never-a-kept-baseline.md)).
So the accurate statement is narrower than before and still the same in kind: what is measured
is verified, and appearance beyond it is reviewed.

**The site's layout is held where it can be read and measured where it cannot.** Since
[0281](../decisions/0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md)
and [0316](../decisions/0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md)
the gate reads that the landing page holds still while its plan changes, that no focused control is drawn under the sticky bar and that nothing moves under
reduced motion. One thing it does not hold, accepted rather than fixed. **Layout shift** was
measured on 2026-12-26 over a line of four megabits, on the six kinds of page at 1280 and at 390 pixels: 0.002 or less but for the landing page on a phone,
0.015, and the Angular page there, 0.043, with the two faces of each first screen preloaded and Arial drawn to their width and height until they are there.
Without those measures it was 0.17 on Formancy Health's page and 0.11 on Formancy Report's, on a phone. It is not gated: it depends on how
fast the faces arrive, and a gate on it would fail a slow runner for nothing the change did.

**The documentation leans on Starlight's class names, and shifts where a font is missing.** Its
stylesheet names Starlight's header, search button, content and sidebar, which are not an interface
Starlight promises, so an update can leave a rule matching nothing; `scripts/docs-browser-test.mjs`
reads what each rule is for, at the widths and on the pages it opens and no others. Its faces are
measured like the site's and not gated: 0.04 of layout shift at most in seven runs of eight on
2026-12-22 and 0.11 in the eighth, on a machine with Arial and Consolas to stand in for them; one
with neither, as an Android phone, shifts by more, which nobody has measured there. And "On this
page" comes before the article in the tab order on a wide screen, as Starlight has it, since the same
component is the bar at the top of a phone. And in Firefox and WebKit a link inside the documentation
that the pointer rests on still logs an error and fetches nothing: Astro prefetches there by a way
the documentation's policy refuses, by `default-src` in the one and `connect-src` in the other, tried
by hand on 2026-12-22, before this change and after it. The gate has Chromium alone, where it works.
The page opens as it would without
([0283](../decisions/0283-the-documentation-takes-the-sites-accent-and-faces-and-a-wide-table-scrolls-in-a-named-box.md)).

## 11.3 Accepted architectural risks

These are not debt. They are consequences of decisions that were made with the
downside understood.

**A form opened read-only is a view, not access control.** `readOnly` stops the writes an
ordinary form makes as it opens, its computed values worked out again among them, and anything
typed, so that a host saving what it showed saves the record it opened ([0258](../decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
It is the browser's, and anybody can open the same form without it or post to the server directly:
who may read a record and who may write one stay the server's to decide (SAFETY-ANALYSIS B15 and
C2). The same option has no room for a view that also suggests, which a host builds as an ordinary
form.

**A rule about who is filling the form in believes the roles it is handed.** The cost of
[0261](../decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md). `hasRole` compares the
strings the host's `roles()` answers, exactly and case included, and cannot tell a wrong list from a
right one: a host that hands every visitor `"admin"` gives every visitor the admin's form. Nor is a
rule asking for a role access control, for writing or for reading. A `disabled` rule greys a field
out and the engine keeps an answer set on it, so an answer posted for a field locked to that viewer
is kept, as for any disabled field; a `visible` rule hides a field from the view only, since the
browser was handed its stored answer with the record and a form opened read-only still holds it. *Is not access control* and *is not
access control on reading* in `packages/core/src/viewer-roles.test.ts` pin both (SAFETY-ANALYSIS
B6a and A16). A `visible` rule's hidden answer is stripped from what the replay stores, but only by
the roles the server is handed. Who may write a record and who may read one stay the server's
authorisation to decide (C2).

**A `roles()` that stops answering leaves the form stale.** A later pass whose capture is refused is
abandoned, as for any capability that fails, a clock that throws included: every rule keeps its last
decision and `submit()` throws until a capture succeeds. A typed answer and Submit leave the
renderer's handler uncaught — in React only a listener for the window's `error` event sees it, in
Angular the `ErrorHandler` — and a scanned code is said as a scanner that did not work. Recovering
on its own would be a change for every capability, which the core's budget does not hold beside the
change still planned; a host keeps `roles()` answering for the engine's life instead (0261, pinned
in `viewer-roles.test.ts`).

**An option a rule withdraws is withdrawn from the controls, not from what is accepted.** The cost
of [0262](../decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md). A withdrawn value set with `setValue`, handed in as a draft or posted is stored, passes
validation and is accepted by the replay; the engine refusing it would refuse a record holding a
value somebody allowed to set it set, whenever anybody else saved it. A host that must refuse it
does so in its own authorisation. The document lists every option, so a withdrawn one is no secret
either. Pinned by *neither refuses nor clears a withdrawn value set directly* in
`packages/core/src/offered.test.ts` (SAFETY-ANALYSIS A17). And only a field's own options can be
withdrawn, outside a repeater's rows, one rule per option. One calling `hasRole` needs `roles`
wherever the document is built, the server included, which never uses what it decides, so
`@formancy/server` given no `senderRoles` refuses to publish such a document (0263). Exempting
offered rules in server mode was measured at +0.038 kB on 2026-12-14 and is not done: server-core's
publish gate builds a client engine, which would still refuse the document, and a gate moved to
server mode would publish one that a client engine given no roles then cannot open. The rule stays
one rule, refused before anything is published.

**A server that cannot say who is viewing refuses a form that asks.** The publish gate builds its
engine with the deployment's own capabilities, so a deployment passing no `roles` refuses to
publish a document calling `hasRole`, which it could replay no response to. `@formancy/server`
composes its capabilities with none unless `createApp` is given `senderRoles`, so without it — and
the image has no setting for it — it refuses every such document, held by
`packages/server/src/viewer-roles.test.ts`; a deployment composing `@formancy/server-core` passes
`roles` in the dependencies it hands each use case (0261, and §11.2 for what server-core leaves to
it).

**A sender's roles are what the deployment's function says.** The cost of
[0263](../decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md). `@formancy/server` hands `senderRoles` the principal it verified and
the request, and checks only that the answer is a list of strings, and that it comes within five
seconds. A function reading a header, a
cookie or a field the browser can write gives anybody any form, and the server cannot tell a header
a proxy set from one it passed on (SAFETY-ANALYSIS A18). And somebody whose identity changes between
reading a form and sending it — signed in, a session run out — is drawn one form and judged by
another: the server's view when the response arrives is the one stored, held by *judges a response
by the server's view of its sender when it is sent* in `viewer-roles.test.ts`.

**A prepared form does not notice its document edited in place.** The cost of
[0260](../decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md).
`createFormEngine` takes a prepared form only from the very object it was prepared from, compared
by identity, and an object written into after it was prepared is still that object: an engine built
from the old prepared form runs the rules it was prepared with, whatever the document now says.
Comparing by content would cost the walk a prepared form exists to save and catch nothing more, and
freezing the document would freeze an object the host owns. A host that edits a document prepares
it again; one that keeps the old prepared form computes, and on the server judges, by the old
rules (SAFETY-ANALYSIS A15). Pinned by *a document edited in place after it was prepared runs the
rules it was prepared with* in `packages/core/src/prepared-form.test.ts`.

**Three renderers to maintain, forever.** The cost of
[0004](../decisions/0004-headless-core.md) and of
[0305](../decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md): every new
widget is drawn by hand three times. Paid down by the conformance suite and the cases beside it, which make drift a test
failure rather than a discovery, and for Vue by a check in Chromium that each part of a form stands where React's does.

**The server is locked to Node.** The cost of
[0006](../decisions/0006-one-engine-build.md). A future Go or Java
implementation must reimplement the engine against the spec — which is part of
why a portable expression language was chosen.

**A path computed at run time is read whole.** The cost of
[0018](../decisions/0018-static-dependencies.md), in the form
[0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md) gives it.
`lines[int(n)].qty` and `addr[k]` can be written, and are read as the whole
collection and the variable, so a computed field reading one runs after every
computed field inside it, and at the top level a row rule reading its own list
that way is refused as a cycle whichever row it means. Over-reporting is the
direction that cannot leave a value stale; this record said until 2026-11-22 that
such a path could not be expressed at all.

**Inside a group, a row's whole read of what row rules compute depends on the order they run in.**
Accepted debt, from
[0240](../decisions/0240-a-computed-rule-depends-on-the-fields-it-reads.md). Inside a
group, a row rule reading a list inside a group, or a group, whole waits for no row rule
of a list inside a group, and is placed where every release's code ran it, after the
rules on every top-level field and then in the document's order, because a row count,
the row before, the last row and another list's count computed right that way and
versions published with one must go on opening. The order keeps main's place for these
rules where it can, and gives main's values on every case the tests measure but one,
which it computes this pass where main was a pass behind (A5 names them); it is not
shown to equal main's order in general. It reads those rows as the order leaves them: a
member another row rule computes is this pass's value if that rule runs first and the
pass before's otherwise, and its own member always the pass before's, so it can read a
computed member a pass behind where main read it fresh, or fresh where main read it a
pass behind. Measured on
2026-11-22, at `main`'s figures: a running total, `order.lines[index - 1].x + item.qty`,
showed 7 where 8 was due, and the replay stored the first row's total and no other; a
count of what another list inside a group computes, `order.other.filter(o, o.y > 2.0)`
or the same over `other.lines`, and a count over the row's own list of a member another
row rule computes, each stayed 0 where 1 was due with the writing rule listed after
them, and the replay stored none, and were right with it listed before (A5). At the top
level the running total and the own list's count are refused. Paying it off means
telling these from a row count, which the reads alone cannot, or retiring the versions
that hold one; the engine tests *debt: a running total down the rows of a repeater
inside a group is a pass behind, as on main* and *debt: a whole read of a member another
row rule computes is this pass's when that rule runs first, the pass before's after, as
on main* fail the day either is done.

**Visibility rules fail open.** The cost of
[0022](../decisions/0022-fail-open-fail-closed.md). A form whose visibility
rules are quietly failing looks as though it works and shows more than it
should. This is the residual risk most worth a consumer's attention — and the
condition most likely to be failing is one somebody wrote defensively, because
`address.country != null && address.country == "CH"` errors on an empty form for
the same reason the unguarded version does: it has to read the path to compare
it. `has(...)` is the only guard that answers, which `concepts/logic.md` now
states as a table and a test evaluates row by row.

**A rule may name a data path no field provides, in a document the builder did
not write.** The cost of the `dyn` typing that makes an unfinished form editable
([0054](../decisions/0054-expressions-that-never-work.md) is the related
decision): a condition reading a field somebody is *about* to add is
indistinguishable from one reading a field somebody has just removed, so
`validateSchema` refuses neither. Inside the builder, rules follow a path when it
moves ([0093](../decisions/0093-a-rule-follows-the-path-it-reads.md)); outside
it, a generated or hand-edited document can be published with a condition that
evaluates to null forever. Held as a roadmap item and as a test asserting the gap
is still there, so closing it has to be deliberate.

**A host's bundler can turn the themes' reading order into a question about language.**
The cost of writing what CSS has no logical form for with `:dir(rtl)`
([0123](../decisions/0123-the-builder-reads-right-to-left.md)). A build targeting
browsers older than `:dir()` rewrites it as `:lang(ar), :lang(he), …`, and Vite's
default target did. This repository's own builds are pinned and checked; a host's are
not reachable from here, and the themes README naming the target is the mitigation.

**A deployment's model is narrowed to formancy's requests, not closed to everything
else.** The cost of pinning the briefing rather than the whole request
([0165](../decisions/0165-a-deployments-model-is-asked-through-its-server.md)). The user
part is the person's instruction, so somebody with an editor's session can still ask the
operator's model for something other than a form under formancy's briefing. The permission,
a limit per session, a body cap, an output limit and an audit row bound and record it; no
spending cap prevents it. And no test reaches a provider: the adapters are held against fake
transports in the shapes their SDKs parse, and xAI's compatibility with OpenAI's client is
xAI's claim. Two more are accepted rather than fixed. The body cap holds the requests about
the largest form the server publishes when its questions are about a sentence long; a
translation of one whose questions are long and have many answers is past it, and refused.
And a browser and a server of different versions disagree without saying so: the model is
briefed by the server's version and its answer checked by the browser's, and no digest of the
briefings is exchanged to notice.

**A form's reply is per reading, and a response's token depends on the signing key.** The
cost of storing a response once under an id its form was handed out with
([0169](../decisions/0169-a-response-is-stored-once.md)). The reply says `no-store`; a cache in
front of the server that keeps it anyway hands one token to everybody behind it, and every
response after the first is refused as already sent, with no way round it from the page.
Changing `FORMANCY_AUTH_SECRET` — or leaving it unset, so that every start makes a new one —
refuses once the response of everybody filling in a form, and recovering is the host's: read the
form again and send the answers with the new token. Hazard D18 has both.

**TypeScript is pinned below `latest`.** The cost of supporting Angular as a
co-first target ([0039](../decisions/0039-pin-typescript.md)). It will look
arbitrary in six months, which is why it is written down.

**Apache-2.0 permits a competitor to operate formancy as a service.** The cost
of [0002](../decisions/0002-apache-2-0.md), accepted on purpose; the answer is
the open-core line, not a licence restriction.

**The landing page states the paid modules' terms and nothing checks them.** Formancy Data,
Formancy Report and Formancy Health are named under the licence claim as not free, paid in
production ([0179](../decisions/0179-the-paid-modules-are-named-as-not-free.md),
[0180](../decisions/0180-formancy-health-is-named-before-its-first-release.md)). Those terms
were read from each repository's `LICENSE.md`, Data's and Report's on 2026-10-16 and Health's
on 2026-10-18. A test here can hold that every link to a module sits beside them, but not that
they are still what the licences say, because that would need the network in CI. The same is
true of HL7's trademark sentence in Formancy Health's item, copied from that repository's
`NOTICE`, and of Formancy Health being unreleased on 2026-10-18, which its item deliberately
does not say. The pages the links lead to are deployed by those repositories. On 2026-10-16
Data's and Report's loaded fonts from Google; on 2026-10-17 both served their own faces, by
formancy.ai-data 0072 and formancy.ai-report 0023. Health's demo, read on 2026-10-18, sent a
content security policy that allows nothing from another site. Those repositories' gates hold
all three, and [0154](../decisions/0154-the-website-makes-no-request-to-any-other-site.md)'s
gate does not open them.

The sitemaps list those repositories' pages too, and every page's footer links each module's
product page, which links them
([0241](../decisions/0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md),
[0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).
The build holds the sitemaps to `apps/site/src/paid-modules.json` and cannot read the pages
that list names, so nothing here fails when one moves, stops being served or asks not to be
indexed, and the index names Formancy Report's sitemap whether or not it is there. A search
engine reports such an address; no gate here does. The privacy notice says what
`/data/demo/` and Report's product pages keep and send as read on 2026-11-22, and nothing here
checks it again when they change.

**The modules' product pages describe three other repositories in detail, and nothing here
reads them** ([0242](../decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).
What `/products/data/`, `/products/report/` and `/products/health/`, and the landing page's
cards, say each module does, its release and its licence, were read from each repository by
hand, and each page and the cards say on what day. A module's release can make some of it
wrong, and no gate fails. Since 2026-12-20 a scheduled run fails the morning after a page's
release falls behind its module's; what the module does, and the release's date, are still
read again by hand, and a page can name the latest release and miss what it brought
([0273](../decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)). Formancy Data's page said 0.5.0 from 12 to 20 December 2026, when
0.6.0 had been released, which is what that run is for. The run reads each page's file, and the
page formancy.ai serves only where the site lets GitHub's runners read it, which it did not on
2026-12-21; on a morning it does not, a deploy that never reached the site is seen in Workers
Builds and not in that run, which warns
([0278](../decisions/0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md)). The examples' values are the modules' own fixtures, copied, and go
stale the same way. Report's draws its sample's Swiss QR Code from a payload read from Report on
2026-11-26 and encoded with uqr pinned at Report's version: the tests hold the code and the slip's
words to that payload, and the modules to a fingerprint of Report's published picture taken that
day, and nothing holds the payload to Report, so a change to the sample or to how Report writes
its code leaves the site showing a code Report's sample no longer carries
([0244](../decisions/0244-reports-example-draws-its-samples-own-swiss-qr-code-encoded-as-report-encodes-it.md)). Each module's own pages describe the same things, so a module is
described in more than one place that can disagree. The pages name no module's packages by
their npm names, since `apps/docs/src/package-references.test.ts` holds every `@formancy/` name
on the site to this workspace; they send the reader to each module's getting-started guide.
Each page's share card is a picture of its promise and its example, taken by hand from the
built site as the site's own card is: its source is held to the page and the file to its
address and size, and nothing compares the two, so a card shows the old promise until it is
taken again.

**A product page does not say what its module does not do yet**, by the owner's call
([0245](../decisions/0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md)).
A buyer who reads only the page learns that Report and Health are developer previews, that no
lawyer has reviewed a licence and that Health is not intended as a medical device, and not that
Data works with PostgreSQL and SQL Server alone, that Report writes PDF and Word and sends
nothing, or that Health writes Switzerland's profiles alone: each module's own pages say so, and
the page links them, but a reader who does not follow a link can take the page's silence for "it
does". That those pages still say it is not checked here, since nothing here reads them, and an
absence written into the words a page does say is held by review alone.

**A double becomes a decimal two ways, and the author chooses.** The cost of
[0255](../decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md).
`dec(x)` keeps a computed double's noise, so `1.2449999999999999` rounds to 1.24; `dec(x, 15)` cuts
a typed number of sixteen digits, `1234567.891234567` becoming `1234567.89123457`. Neither is
wrong for every value, so the rule is where the author says which a value is, and nothing tells
them they chose the other. `dec(x)` also rests on the runtime: ECMA-262 recommends, and does not
require, the nearest of several shortest texts for a double, and only V8 was measured.

## 11.4 The spec freeze, and what it locked in

The spec froze to `"1"` on 2026-09-20 ([0042](../decisions/0042-freeze-the-spec.md)).
All three of the semantics it was waiting on were settled first: hidden-field
answers ([0013](../decisions/0013-hidden-field-semantics.md)), repeater row
identity ([0041](../decisions/0041-repeater-row-identity.md)) and where a
validation check runs ([0043](../decisions/0043-runs-on.md)).

That converts several open questions into locked-in bets. The ones worth
knowing about, because they are now expensive to revisit:

- **A page contributes nothing to a data path**
  ([0012](../decisions/0012-pages-scope-nothing.md)). Moving a field between
  pages never moves data, and that is now permanent.
- **`_id` is reserved** and no field may use it
  ([0041](../decisions/0041-repeater-row-identity.md)).
- **`__proto__` is refused** as a key and as a matrix row's value — the one
  thing a frozen version stopped accepting after it froze, because no document
  holding it ever stored an answer ([0185](../decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). A stored version with a field
  so keyed is refused by the engine when it is opened, until it is republished; one with a
  matrix row so valued opens, and no body Fastify parses can answer that row.
- **CEL is the expression language** ([0016](../decisions/0016-cel.md)), with
  its 118 known corpus gaps.

The packages are **not** frozen and are nowhere near 1.0. Conflating the two is
the likeliest misreading of the freeze.

## 11.5 Open decisions

Genuinely undecided, and recorded as such rather than quietly defaulted:

- **The mark in the European Union.** Applied for as 019437298 and published on 2026-11-30, so others may oppose it until about
  2027-03-01. Until the register says it is registered, no page here may. It is what keeps the commercial hosted
  option open without relicensing, since Apache-2.0 grants no trademark rights
  ([0002](../decisions/0002-apache-2-0.md),
  [0295](../decisions/0295-the-name-is-a-trademark-and-one-page-says-what-may-be-done-with-it.md)).
- **The container image's SBOM covers npm only, at a consumer's versions.** `cosign
  attest` attaches the CycloneDX document the release page carries, made from the
  published tarballs as a consumer installs them
  ([0187](../decisions/0187-the-sbom-describes-what-a-consumer-installs.md)), so it
  says nothing about the base image, its system packages or what the admin in it is built of
  ([0291](../decisions/0291-the-server-serves-the-admin.md)), Monaco among them, and names the npm versions
  resolved on the release day rather than the lockfile's the image is built from: on
  2026-10-21, fastify 5.12.7 and `@node-rs/argon2` 2.2.2 where the image would hold
  5.12.5 and 2.2.1. A manufacturer characterising the container needs both layers, at
  the image's versions.

**The contributor agreement left this list, and the way it left is the lesson.**
It sat here as "**CLA or DCO**, genuinely undecided" for a week after
[0069](../decisions/0069-contributions-under-a-cla.md) decided it, and was found
by somebody asking what was still open and reading this section instead of the
decision records. A section called *Open decisions* is read as an answer, so a
settled question listed in it answers incorrectly — which this repository holds
to be worse than not answering at all. `apps/docs/src/claims.test.ts` now fails
if a document still calls that question open, derived from 0069's status rather
than from how any sentence is worded.

## 11.6 No check on this repository is mechanically required

A ruleset protects `main` against deletion and force-pushes, read from GitHub's API on
2026-10-18 and again on 2026-12-21, and requires no check to pass. Every gate in
[§10.2](10-verification.md) runs on every pull request and reports, and what
stops a red one from being merged is a maintainer reading it — including the
contributor-agreement check that [0098](../decisions/0098-the-cla-is-checked-in-the-repository.md)
added, whose whole purpose is to stop something.

CodeRabbit's check is not required either, and is meant not to be. It is a review,
and its result is not a gate
([0276](../decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)).
Requiring it would stop no merge for anything it found. GitHub accepts a neutral
result, which is how CodeRabbit ends a review at its rate limit, and its check passes
with findings open. It would only make every merge wait for a third party's service.

This is honest rather than fine. It is also debt that no file in this tree can
discharge, because branch protection is repository configuration and lives in
GitHub's settings; a test here cannot assert it and should not pretend to. It is
recorded so that a reader does not infer enforcement from the existence of the
gates, and so that the one remaining step is written down somewhere rather than
remembered.

Whether Dependabot opens a pull request for an advisory is a setting too, "Dependabot
security updates", and `.github/dependabot.yml` says nothing of it
([0284](../decisions/0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)).
Nothing here reads that it is on. Nor is everything it is told of something it can fix:
under pnpm it opened no pull request for the first packages only the lockfile names,
`hono`, `domutils` and `dompurify` on 2026-12-22, so such an alert is found by opening the page.

Two are open on 2026-12-22, one of them high: GHSA-hrxw-jjj6-2g2j and GHSA-qm7q-q8h9-jg8q, on
the DOMPurify 3.4.17 inside monaco-editor 0.58.0, the newest, which the admin and the playground
serve, the admin from the server's image too since `0.17.0`. Both are ways round an option the editor's own code nowhere sets. `security.yml` admits the
first by its number, so the dependency review would not stop another package that brings it; both
go with the first monaco-editor that carries DOMPurify 3.5.0.

The `npm` environment's deployment policy
([0176](../decisions/0176-the-npm-token-is-a-secret-of-the-npm-environment.md)) is a
setting of the same kind: `apps/docs/src/npm-token-environment.test.ts` holds that only
jobs naming the environment read the token, and nothing here reads which refs the policy
admits. Read from GitHub's API on 2026-10-18, it admits `v*` tags only.

So is what npm trusts to publish each package
([0230](../decisions/0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)): a run of
`release.yml` in the `npm` environment. npm drops a trust no release has used within two days,
so it is set on the day of a tag, by hand and for each package. The same test holds that the job
which publishes keeps the file name and the environment npm is told. A release asks npm before it
signs anything and says for which packages npm refuses
([0318](../decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)); before a tag, nothing here reads it.

Every release up to `0.21.0` was published with the token instead, a kind npm targets 2027-02-28 to
stop taking for direct publishing. A release after that, with no trust set, publishes nothing.
