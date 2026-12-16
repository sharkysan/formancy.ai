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
    nothing*, which failed too with a failure read as no role. Every case under the option failed
    with the publish gate handed the deployment's own capabilities rather than no role.
  - **`packages/server/src/sender-roles.test.ts`**: *are a frozen copy of what the deployment
    answered* failed with the copy taken out; the six *are refused, never read as no role* cases,
    *are refused when the deployment throws* and *when its promise rejects* failed with a failure
    answered as no role.
  - **`apps/admin/src/fill-pane.test.tsx`**, *a form that asks who is filling it in*: drawn for the
    roles the server handed out, for none when it handed `[]`, and resumed for the draft's — each
    failed against the pane building its engine with no roles; *is read and resumed signed in*
    failed with both reads anonymous, and again with the form's read alone made anonymous; *says why
    it cannot be opened when the server handed out no roles* failed with nothing drawn.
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
answer is awaited, checked to be a list of strings, copied and frozen, once a request, before any
use case runs. The use case is handed the deployment's dependencies with `capabilities.roles`
answering that list, `judgedAs(deps, roles)` — the shape 0261's server-core test hands, so
server-core changes not at all, and what a request is stays in the HTTP composition.

**It is asked on the routes that hand out a form to fill, and on the one that replays one.**
`GET /f/:path` and a draft's resume, `GET /f/:path/drafts/:draftId`, return `roles` beside the form,
the list the server would judge this reader by now, so the engine a browser builds judges the same
person. `POST /f/:path/submissions` asks again, after the challenge and before the use case, and
never reads back the list a form went out with. The other public routes — starting and saving a
draft, offering and receiving a file — build no engine and ask nothing.

**The server's view when the response is sent wins.** If the two lists differ — somebody signed in
between reading the form and sending it, a session that ran out meanwhile, a directory that changed
— the replay judges by the list it resolves for the submission. The person saw one form and is
judged by another: a field the page did not require of them that the replay does comes back as a
`422` naming it, in the same shape the browser's engine gives an error; a computed value is
recomputed and a hidden field stripped, as for any response. Nothing is stored under roles the
server did not resolve for that request.

**An answer that is not a list of strings, or a function that throws or rejects, fails the request**
with a `500` that says only its status ([0172](0172-a-5xx-says-nothing-of-what-was-thrown.md)), and
nothing is stored. It is never read as no role: no role is a real answer, the narrowest viewer, and
a directory that is down is not that viewer. The log's line names the fault `SenderRolesError`, and
keeps the code of what the function threw — a directory's `ECONNREFUSED` — never its message
([0168](0168-the-log-is-built-from-a-list-of-fields.md)).

**Without the option, nothing changes.** No reply carries `roles`, the read authenticates nothing,
the replay is handed no roles, and a document calling `hasRole` is refused at publish, as 0261
decided: a server that cannot say who is viewing could replay no response to it.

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
be to let them publish forms and export every response, as an `editor`, or create users, as an
`admin`, and a form author writing `hasRole("editor")` would make one lever of the two. The public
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
refused a sound document, and the editor's Publish waited for its preview.

### Every place the server builds an engine or runs rules

| Where | Roles |
| --- | --- |
| The publish gate, `publishForm` in `server-core/publishing.ts` | With the option, none held, `[]`; without it, none at all, so a document calling `hasRole` is refused |
| A form's kept examples, run at publish by `examplesThatStopHolding` | `[]`, `runScenarios`'s own fixed capabilities, unchanged (0261) |
| The replay, `createSubmission` in `server-core/submitting.ts` | The sender's, resolved for that submission; without the option none, and no such document is published |
| Drafts: start, save, resume | No engine. A resume migrates a draft by its schemas' diff, not by running rules; it hands out the form, with the reader's roles beside it |
| Files, the access policy, a summary of responses | No engine and no rule: `createSummary` counts answers |
| Migrations | None run rules: a submission never migrates, and a draft's is the diff above |

### Every client that fetches a form from the server

| Client | What it does |
| --- | --- |
| `apps/admin`'s fill pane | Reads the form and resumes a draft signed in, and builds its engine with the `roles` handed out |
| `apps/admin`'s editor and builder previews | Do not fetch a form to fill; preview the document being edited, saying no role |
| `@formancy/mcp`'s `get_form` | Hands the server's reply, `roles` and all, to the model, and builds no engine over it; `validate_form` and `check_scenarios` say no role (0261) |
| A host's own page | Takes `roles` from the reply and passes `roles: () => roles`; the renderers fetch nothing themselves |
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
  header its proxy set from one the browser sent that the proxy passed on (SAFETY-ANALYSIS A18).
- **The read authenticates, with the option set.** `GET /f/:path` verifies whatever credential it
  carries: a session token by an HMAC, an API key by a lookup and, for a key whose twelve-character
  prefix matches, an argon2 verification, on the one public route no limit counts (0169). Every
  management route but the model's already pays that with no limit, so it is more of an exposure the
  server has rather than a new one. Without the option the read authenticates nothing.
- **The deployment is asked on every read of a form and every response**, for every form, not
  only one whose rules ask: whether a document calls `hasRole` is read when the engine prepares it
  and kept there, and exposing it would cost the core's budget. A slow directory slows every read
  it is asked about, and one that is down fails them, so a function answering an anonymous sender
  without asking its directory keeps the public's forms open meanwhile. The server caches nothing;
  a deployment that must, caches.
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
  option ignores it.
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
use case. Who sent a request — a session, a key, the request itself — is the HTTP composition's, and
server-core already judges with the dependencies it is handed on every call; a port would carry the
request into server-core or invent a second identity beside `Actor`, with one implementation.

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
