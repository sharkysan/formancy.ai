# 0263 — The server asks the deployment for the sender's roles, and hands the browser the same list

- **Status:** accepted
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md)'s
  *`@formancy/server` refuses to publish a document that calls `hasRole`, and has no option to pass
  roles*; [0262](0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)'s
  *`@formancy/server`, which has no option for roles, refuses to publish such a document*, and its
  *the admin's fill pane builds a client engine with no roles*
- **Verified by:**
  - **`packages/server/src/viewer-roles.test.ts`**, against `@formancy/server` with the memory
    storage. Every case under *a server given senderRoles* failed before the option existed, the
    publish refused and the form handed out with no `roles`. *Hands out a form, and a resumed draft,
    with no roles in them*, under *a server given no senderRoles*, failed with the read made to
    answer `roles: []` without the option, and again with the resume made to; *refuses at publish a
    form that asks who is filling it in* is 0261's case, unchanged but for its name. *Never takes
    roles from what the browser sends* — a body, a query, two headers, a computed answer and a
    session token this server did not sign — failed with the submission route made to read a
    header. *Judges a response by the server's view of its sender when it is sent* and *judges a
    response from a sender holding the role with it* failed with the replay asking the deployment
    without the sender. *Asks the deployment once a request* failed with the submission route asking
    twice. *Awaits a deployment that answers later* failed with the replay handed the function's
    answer unawaited, as did both cases of *fails the request with a 500 saying nothing … and stores
    nothing*, which failed too with a failure read as no role, and again with the resume's alone so
    read. Every case under the option failed with the publish gate handed the deployment's own
    capabilities rather than no role. *Asks nothing, and verifies nothing, about a form that does not
    ask who is filling it in* failed before a form's document decided whether it is asked, and with
    the read made to ask about every form; *asks nothing about a response refused before it is
    judged* answered `500` where `404` and `403` belong before the replay asked for itself.
    *Reports what a change took from a draft on the resume that succeeds, after one that failed*
    failed while the resume asked after writing the rebind: the second resume came back current,
    with no report.
    *Hands out the roles with a draft resumed read-only against its own version* failed with the
    read-only resume not asked. *Asks nothing about a response whose challenge is not solved* failed
    with the route asking before the challenge; *reads a form, and resumes a draft, without
    verifying the credential either carries*, under *a server given no senderRoles*, with the read
    made to verify one always; *hands the deployment an API key the server verified as the actor,
    and nothing for one it did not* with a key that does not verify handed over as one. *Fails the
    request … when the deployment's function does not answer within the bound* failed by waiting,
    before there was one. The resume's `no-store` failed until it was sent.
  - **`packages/server/src/sender-roles.test.ts`**: *are a frozen copy of what the deployment
    answered* failed with the copy taken out; the six *are refused, never read as no role* cases,
    *are refused when the deployment throws* and *when its promise rejects* failed with a failure
    answered as no role, and the gap case with the original list checked rather than the copy.
    *Are refused … when the deployment has not answered within the bound* failed before the bound;
    *leave no timer behind once the deployment has answered* with the bound's timer not cleared.
  - **`packages/server-core/src/who-is-filling.test.ts`**: *is yes for a form whose only call is in*
    a required, a disabled, an offered or a row's rule, a skip or a list's test failed with the answer
    always no, and *is no for a form whose rules never call hasRole* with it always yes, which a form
    the engine builds without roles makes sure is about the rules; *is no for a form the engine
    refuses with roles too* failed with the answer
    taken from the build without roles alone; *is kept by the schema hash* failed with nothing kept.
    Under *a replay given the sender's roles to ask for*, *asks once, and judges the response with
    the answer* failed before the input existed, and the seven *asks nothing* cases — a form that
    does not ask, one not there, no token, a token not this server's, a token already spent, a
    version not current, a sender the access policy refuses — failed with the input asked as the use
    case began. *Hands the roles out with a form that asks* failed before `formToFill` took the
    input. Under *resuming a draft*, *asks before the rebind is written* failed with the rebind
    written first, and *asks nothing about a draft not there* with the resume asking before the
    token.
  - **`apps/admin/src/fill-pane.test.tsx`**, *a form that asks who is filling it in*: drawn for the
    roles the server handed out, for none when it handed `[]`, and resumed for the draft's — each
    failed against the pane building its engine with no roles; *is read and resumed signed in*
    failed with both reads anonymous, and again with the form's read alone made anonymous; *says why
    it cannot be opened when the server handed out no roles* failed with nothing drawn. *A draft the
    server does not reopen … is kept when the server* fails, is unavailable, limits the page or
    cannot be reached failed, all four, before the pane told a failure from a draft gone, and the
    three refusals again with any refusal forgetting the key; *shows the fields the server refused*
    failed while a `422` was shown as its code, and *says what the server refused when no field it
    names is on the page* while one naming `_files` was said to be on the fields.
  - **`apps/admin/src/build-pane.test.tsx`**, *shows a form that asks who is filling it in as
    somebody holding no role sees it*, and **`apps/admin/src/workspace.test.tsx`**, *a form that asks
    who is filling it in previews for somebody holding no role, and can be published*: both failed
    with the previews' engines given no roles, which drew the engine's refusal where the form
    should be.
  - **`packages/server-core/src/use-cases.test.ts`**, *never trusts the client with who it is*, is
    0261's and unchanged: server-core already judged with the dependencies it is handed, which is
    what the composition here hands it.

## Context

A rule can ask who is filling the form in, `hasRole("reviewer")`, and the host answers through
`capabilities.roles` ([0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md)). An engine over a
document calling it is refused without `roles`, so a host that cannot say who is viewing finds out
when it builds the engine rather than from a field a failing rule leaves enabled for everybody. An
`offered` rule asking for a role makes the document one that calls it
([0262](0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

`@formancy/server` composed its capabilities in `app.ts` with a clock and no roles, and had no
option for them. So its publish gate, which builds the engine with the deployment's capabilities,
refused every document calling `hasRole`: a server with no roles to give could replay no response
to one. The admin's fill pane built its engine with none either, and could not have opened one. A
deployment wanting such forms composed `@formancy/server-core` itself, whose use cases take their
dependencies on every call; its test *never trusts the client with who it is* hands one composed for
the request.

What the server knows of a sender is narrow. The submission route resolves an identity through
`actorOf`: a session token this server signed with `FORMANCY_AUTH_SECRET`, fifteen minutes long
and carrying the role it was issued with, or an API key whose secret it verifies with argon2. A
credential that does not verify is treated as none. The use case is told only `'anonymous'` or
`'authenticated'`. The reading of a form, `GET /f/:path`, resolved no identity at all, and the
admin's fill pane read it anonymously while it sent the response signed in. And the identity is the
management plane's: a user or an API key, each with a role of `admin`, `editor` or `viewer`, which
are permissions over this server — publish, export, create users. Nobody registers. Users and keys
are created by an administrator, and the first administrator by the deployment's configuration, so
whoever is signed in on the fill route is one of the deployment's own operators.

## Decision

**The deployment says what a sender holds, with `senderRoles`, a `createApp` option.** It is a
function given the sender — `actor`, the principal this server verified, or `undefined` for anybody
else, and `request`, the request — and answering a list of strings, or a promise of one:

```ts
createApp(storage, {
  authSecret,
  senderRoles: async ({ actor }) => (actor === undefined ? [] : await directory.rolesOf(actor.id)),
})
```

`server/sender-roles.ts` holds it, with `Sender` and `SenderRoles` exported from the package. The
answer is awaited for at most `SENDER_ROLES_BOUND_MS`, five seconds, checked to be a list of
strings, copied and frozen, once a request. What a request is stays in the HTTP composition:
server-core is handed a function that resolves the list, never a request.

**It is asked only about a form that asks who is filling it in**, one whose rules or skips call
`hasRole`. The deployment's directory is then a dependency of those forms and of no other: a form
that does not ask is read, resumed and replayed as without the option, its read authenticates
nothing, and a directory that is down or stalled cannot touch it. Whether a document asks is the
engine's answer, `asksWhoIsFilling` in `server-core/who-is-filling.ts`: built without roles, an
engine refuses exactly such a document (0261), so a document it builds with no role held and not
without asks. Asked of the engine rather than read from the rules a second time, the server cannot
come to hand out without roles a form whose engine needs them. It costs milliseconds on a read that
otherwise costs a lookup — a median of 2.3 ms for the playground's starter, which does not ask and
builds one engine, and 3.7 ms for the starter with one rule asking, which builds two (200 runs
each, measured 2026-12-16 on the machine this was written on; re-measured, not incremented) — so
the answer is kept by the schema hash, which names the content; one entry for each version a
process has handed out, which only a publish adds.

**The use cases ask, and decide when.** `formToFill`, `resumeDraft` and `createSubmission` each take
`senderRoles`, a function resolving the list (`ResolveSenderRoles`), and call it only for a form
that asks, at the point nothing else can refuse the request and before anything is written. Only a
use case knows that point: the resume writes a draft's rebind past a changed form, and the report
of what the change took goes out with the resume that writes it and with no other, so asked after
the write, a directory that was down failed that resume with the draft already moved, and nobody
was told. `asksWhoIsFilling` stays internal to server-core: its answer is kept for the life of the
process by the hash a caller pairs with the schema, a pairing the three use cases make from the
stored version and a caller outside could get wrong, and no caller needs the answer on its own.

**It is asked on the routes that hand out such a form to fill, and on the replay of one.**
`GET /f/:path` and a draft's resume, `GET /f/:path/drafts/:draftId`, return `roles` beside the form,
the list the server would judge this reader by now, so the engine a browser builds judges the same
person. A draft resumed read-only comes back against its own version, and that version's document
is the one asked about; a draft that is not there or a token that does not match is a `404` that
asks nobody. A submission is asked about only once the access policy, the token and the version
have let the response through and the document asks — so a form that is not there answers `404`, a
sender the policy refuses `403`, a spent token `409`, whatever the directory is doing. The route
builds that function after the challenge, so an unsolved one costs the deployment nothing, and it
never reads back the list a form went out with. The other public routes — starting
and saving a draft, offering and receiving a file — build no engine and ask nothing.

**The server's view when the response is sent wins.** If the two lists differ — somebody signed in
between reading the form and sending it, a session that ran out meanwhile, a directory that changed
— the replay judges by the list it resolves for the submission. The person saw one form and is
judged by another: a field the page did not require of them that the replay does comes back as a
`422` naming it, in the same shape the browser's engine gives an error; a computed value is
recomputed and a hidden field stripped, as for any response. Nothing is stored under roles the
server did not resolve for that request.

**An answer that is not a list of strings, a function that throws or rejects, or one that has not
answered within the bound fails the request** with a `500` that says only its status
([0172](0172-a-5xx-says-nothing-of-what-was-thrown.md)), and nothing is written: no response, and no
draft's rebind, which waits for a resume that is answered. It is never read as
no role: no role is a real answer, the narrowest viewer, and a directory that is down or stalled is
not that viewer. The bound is chosen, not measured: well past what a directory on the deployment's
own network takes, and short of the minute a reverse proxy commonly waits for the server, so a
person is told something rather than nothing. It is not a setting. A deployment whose directory may
take longer bounds its own call below it and decides for itself what a slow directory means. The log's line names the fault `SenderRolesError`, and
keeps the code of what the function threw — a directory's `ECONNREFUSED` — never its message
([0168](0168-the-log-is-built-from-a-list-of-fields.md)).

**Without the option, nothing changes.** No reply carries `roles`, the read authenticates nothing,
the replay is handed no roles, and a document calling `hasRole` is refused at publish, as 0261
decided: a server that cannot say who is viewing could replay no response to it. A resume now says
`Cache-Control: no-store`, as the read does, with or without it: it holds a person's answers and
the token their response is sent with, and with the option what the reader holds.

**With it, the publish gate judges a document with nobody viewing**, `roles: () => []`, as 0261's
hosts that only check a document do. The publisher is not a respondent, and asking the deployment's
function for them would call it on a route it was not written for and judge a document by its
author. The gate's question is whether the document compiles and can be replayed, and with roles to
give, it can. The dependencies every other route is handed keep no roles, so a route that forgot to
compose them for the request is refused at the engine rather than judging every sender as somebody
holding none.

**The image names no roles.** Reusing the management role as a form role — anonymous `[]`, a
signed-in user or key `[its role]` — was the obvious setting for the image, and is not sound. The
three roles are permissions over this server: the only way to give somebody the reviewer's form would
be to let them read every response to every form, as a `viewer`, publish forms and export responses
too, as an `editor`, or create users, as an `admin`, and a form author writing `hasRole("viewer")`
would make one lever of the two. The public
cannot sign in, so for any public form it answers `[]` for everybody, and among the deployment's own
operators it offers only the distinctions the management plane draws. A deployment that wants
exactly that writes it in one line, `({ actor }) => (actor === undefined ? [] : [actor.role])`,
knowing what it trades. The image keeps refusing a document calling `hasRole`, as it keeps passing
no `optionsSources`; a deployment wanting either composes `createApp`.

**The admin's fill pane reads the form and resumes a draft signed in, as it sends the response**, so
a server naming its senders' roles names one person for all three, and builds its engine with the
`roles` the server handed out. A reply without them gets an engine without them, as before, and a
document that engine refuses is said in the engine's words rather than drawn as nothing. The
editor's and the builder's previews say no role, as every preview does (0261): built with none, they
refused a sound document, and the editor's Publish waited for its preview. Two things the pane did
already, which a directory makes likelier, it no longer does: a resume refused for any reason forgot
the key to the draft, which only the browser holds, so a `500` lost a draft the server still had —
it is now forgotten on a `404` alone, and anything else offers to try again; and a `422` was shown as
its code, `invalid` — its fields are now shown the replay's verdict, through the engine's
`applyServerErrors`.

### Every place the server builds an engine or runs rules

| Where | Roles |
| --- | --- |
| The publish gate, `publishForm` in `server-core/publishing.ts` | With the option, none held, `[]`; without it, none at all, so a document calling `hasRole` is refused |
| A form's kept examples, run at publish by `examplesThatStopHolding` | `[]`, `runScenarios`'s own fixed capabilities, unchanged (0261) |
| The replay, `createSubmission` in `server-core/submitting.ts` | The sender's, asked for by the use case once the response reaches the replay and only for a document that asks; without the option none, and no such document is published |
| Whether a document asks, `asksWhoIsFilling` in `server-core/who-is-filling.ts`, internal | Engines built and dropped, one with none and, when it is refused, one with `[]`, once a schema hash; nothing is filled in |
| Drafts: start, save, resume | No engine. A resume migrates a draft by its schemas' diff, not by running rules; it hands out the form, with the reader's roles beside it, asked before the rebind is written |
| Files, the access policy, a summary of responses | No engine and no rule: `createSummary` counts answers |
| Migrations | None run rules: a submission never migrates, and a draft's is the diff above |

### Every client that fetches a form from the server

| Client | What it does |
| --- | --- |
| `apps/admin`'s fill pane | Reads the form and resumes a draft signed in, and builds its engine with the `roles` handed out |
| `apps/admin`'s editor and builder previews | Do not fetch a form to fill; preview the document being edited, saying no role |
| `@formancy/mcp`'s `get_form` | Hands the server's reply, `roles` and all, to the model, and builds no engine over it; `validate_form` and `check_scenarios` say no role (0261) |
| A host's own page | Takes `roles` from the reply when it is there, `...(roles === undefined ? {} : { roles: () => roles })`, since a form that does not ask has none and a `roles()` answering nothing is refused; the renderers fetch nothing themselves |
| `apps/angular-starter`, `apps/site`, `apps/playground`, `@formancy/cli` | Fetch nothing from a server: the starter and the playground build engines over documents of their own, the site's `POST /f/visitors/submissions` is a drawn receipt, and the CLI prints types |

## Consequences

**What it buys.** A deployment of `@formancy/server` can publish, serve, fill in and accept
responses to a form whose rules ask who is filling it in, with the browser and the replay judging the
same person by the same list, and the list always the server's.

**What it costs.**

- **A wrong function is believed.** The server checks that the answer is a list of strings, and
  nothing about whether it is right (SAFETY-ANALYSIS A16).
- **A function trusting what the browser sends gives anybody any form.** The request is handed over
  unchecked: a header, a cookie, the query and the body are the browser's to write unless something
  the deployment controls set them and nothing else can reach the server. The server cannot tell a
  header its proxy set from one the browser sent that the proxy passed on, and `request.ip` is the
  proxy's address unless `FORMANCY_TRUST_PROXY` names it, and then whatever the proxy forwarded
  (SAFETY-ANALYSIS A18).
- **The answer goes to the browser whole.** The list is handed out beside the form so the page can
  build its engine, and anybody reading the form sees it. A function answering a directory's every
  group for a person discloses all of them; one answering only the roles the deployment's forms ask
  about discloses those.
- **The read of a form that asks authenticates.** `GET /f/:path` and the resume verify whatever
  credential they carry: a session token by an HMAC, an API key by a lookup and, for a key whose
  twelve-character prefix matches, an argon2 verification, on the one public route no limit counts
  (0169). Every management route but the model's already pays that with no limit, so it is more of
  an exposure the server has rather than a new one. The read of a form that does not ask, and every
  read without the option, authenticates nothing.
- **A form that asks depends on the deployment's directory.** It is asked on every read of such a
  form, every resume of a draft of one, and every response to one that reaches the replay. One that
  is down fails each of them with a `500`; one that stalls holds each for the bound, five seconds,
  and then fails it — a person waits to be told nothing they can act on. A function answering an
  anonymous sender without asking its directory keeps such public forms open meanwhile. The server
  caches no answer; a deployment that must, caches. A form that does not ask is not touched.
- **A failure after the challenge costs an anonymous sender the challenge they solved.** The
  challenge is spent before the response reaches the replay, as for every refusal after it, so a
  `500` or a stall there is answered `400 challenge_spent` if the page retries with the same
  solution; it must ask for a new one. The response's token is not spent, so the retry with a new
  solution is stored once.
- **A resume that fails writes nothing.** The roles are asked before a draft's rebind is written, so
  the report of what a change took goes out with the resume that succeeds. The report is still
  given once: a resume whose reply is lost after the rebind is written — a connection dropped —
  leaves the draft current and the report unsaid, as before this record (SAFETY-ANALYSIS B2).
- **Building the engines to find out whether a document asks** costs a few milliseconds the first
  time a process meets a version, and the answer is kept, never evicted: one small entry for each
  version handed out since the process started.
- **Removing the option strands what it published.** A current version calling `hasRole`, published
  while the option was set, is then handed out without roles, which every browser's engine refuses —
  the admin's pane says so — and every response to it fails building the replay's engine, a `500`.
  Keep the option while such a version is current, or publish one that does not ask.
- **The person may be shown one form and judged by another** when who they are changes between
  reading and sending. They learn of it from a `422` naming a field, or from a computed value stored
  otherwise than drawn. The page does not read the form again.
- **A reply gains a member**, `roles`, on a deployment that sets the option. A client validating
  the read's or the resume's shape strictly fails there and nowhere else.
- **The `409` a stale version gets carries no `roles`.** A page drawing the current version from it
  keeps the list it was handed with the form, which is about the person, not the version; the replay
  asks again either way.
- **The admin's fill pane sends its session on the read and the resume.** A server without the
  option, and the read of a form that does not ask, ignore it.
- **The image cannot publish such a form.** A deployment wanting `hasRole` composes `createApp`.
- **Size.** No core bytes: `@formancy/core` is untouched, at 19.859 kB of its 20 kB budget, and
  `@formancy/server` has no budget.

**What it does not do.** It says nothing about who a person is: the deployment's function decides,
from the principal the server verified or from what it chooses to trust. It adds no identity to
the public plane — nobody registers, and an anonymous visitor is `actor: undefined`. And it makes no
rule asking for a role into access control: a field a `disabled` rule locks keeps an answer posted
for it, and an option an `offered` rule withdraws is accepted when posted (0261, 0262).

## Alternatives considered

**The management role as the form role, switched on for the image by a setting.** Small, and it
would let the image publish such forms. It makes a form's role a management permission, as above,
and for any public form answers `[]` for everybody; a deployment wanting it writes the one line.

**A header the image trusts, named by a setting and set by the reverse proxy.** It would give the
image roles from a deployment's single sign-on. `trustProxy` checks the address of the peer that
connected, not what the proxy forwards: a proxy that passes a client's header of the same name on
hands every visitor any role, and the server cannot tell. A deployment that controls its proxy can
read the header in its own function, and A18 says what that relies on; the product does not make
the choice for it.

**Roles sent by the browser** — in the body, a header or the query. The browser could claim any
viewer, which is what 0261 refused, for the clock's reason ([0019](0019-injected-capabilities.md)).

**Signing the roles into the token the form is handed out with**, so the replay judges with the
roles the person was shown. The page and the server could not disagree. But it freezes the roles at
the read: a role taken away between reading and sending is still honoured, for as long as the token
is good, which is forever. The server asking again is the authority.

**`roles()` reading the request's context**, through one set of dependencies and an ambient store
per request. It needs no composition per request. `roles()` is asked synchronously once a pass
where a directory answers asynchronously, and an ambient context is what 0019 refuses.

**A port in server-core, a directory of senders in `ServerDeps`.** It would put the asking inside the
use case. Who sent a request — a session, a key, the request itself — is the HTTP composition's; a
port would carry the request into server-core or invent a second identity beside `Actor`, with one
implementation. What the replay takes instead is an input of the call, a function the route builds
from the request: the use case decides only *when* to call it, which is what it alone knows.

**The route asking before the use case runs**, as this record first decided. Only the use case knows
when a response reaches the replay. Asked before, the deployment was asked about a form that is not
there, a sender the access policy refuses, a spent token and a version not current, and a directory
that was down turned each of those answers into a `500`. The route resolving the form and the
policy itself first would read the form twice, decide the policy in two places, and race a publish
between the two reads.

**Asking about every form**, as this record also first decided, on the claim that knowing whether a
document asks would cost core's budget. That made the directory a dependency of every public form:
one that threw failed a form with no `hasRole` in it, and one that stalled held its read with nothing
to bound it. The budget measures core's main entry and the chunks it loads; the fact is not
exported from any entry, and is asked of the engine here instead.

**Whether a document asks, read from its rules by the server, or exported from core's authoring
entry.** The first is a second reading of the calls the engine reads, which could miss a spelling
the engine finds, and then hand out without roles a form every browser refuses. The second reads
the engine's own fact, but the fact lives in the chunk core's main entry loads, and an export of it
from another entry adds a name to that chunk — bytes in the budget, for what two engines built once
per version answer without any.

**No bound, or a bound the deployment sets.** Without one a stalled directory holds a request for as
long as it stalls, and a challenge solved for it is spent meanwhile. A setting would let a
deployment raise it past what a person waits for; one that needs less bounds its own call.

**Every route's dependencies holding `roles: () => []` once the option is set**, rather than
composing them for the request. It is simpler. A route that forgot to compose would judge every
sender as somebody holding none, silently, where dependencies without roles refuse.

**The publish gate asking the publisher's roles.** It would judge a document by its author and call
the deployment's function on a route it was not written for.

**A failing function read as no role.** It never stops a request, and it judges everybody as the
narrowest viewer whenever the directory is down — a field `required` of a reviewer accepted empty
from the reviewer.

**Limiting the read when the option is set.** It would bound the argon2 the read can be made to
spend, and refuse the form to people behind one address (0169); the management routes, which pay
the same, are not limited either, the model's apart.
