# 0264 — MCP's server tools are tested against the real server, and send the key, and the version an edit was based on, where the server reads them

- **Status:** accepted
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/mcp/src/real-server.test.ts`**, which calls `list_forms`, `publish_form`,
    `list_submissions` and `get_form` through the real protocol, with the global `fetch`, against
    `@formancy/server`'s `createApp` listening on loopback, with a key from its `POST /api-keys`. On
    `main` at `1965858e`, before the fix, five of the six cases it had then failed: the three
    management calls with the server's `401`, `get_form` handed `roles: []` for a key the deployment
    names as a reviewer, and an administrator's session token let in where a key belongs. The sixth,
    *a key the server never issued is refused*, is the guard on the others and passes either way.
    After the fix, with the server's `API_KEY_HEADER` renamed and the server rebuilt, the four cases
    that need the key failed again: the three management calls with `401`, and `get_form` with
    `roles: []`.
  - **The same file's *publishing an edit based on a version***, which publishes with `basedOn` over a
    form another author changed. Before MCP sent the hash, the race case — another author's publish
    placed, by the server's `onRequest` hook, after MCP's last request and before the server starts
    on the agent's — published the agent's document over theirs with `ok: true`; *the basedOn is
    simply stale* was refused without the version now current; and *nothing is published at the path*
    was refused as a bare `404`. With the server's `SCHEMA_HASH_HEADER` renamed and the server
    rebuilt, all three failed again. *Is published when nothing moved* is their guard, and passes
    either way. *basedOn is empty* published over the other author's version with `ok: true` until
    `basedOn` was held to a schema hash; `tools.test.ts`'s *refuses a basedOn that is no schema hash*
    holds the exported function to the same.
  - **`apps/docs/src/shipped-imports.test.ts`**, which follows every published package's build entries
    through its relative imports and fails when a file it reaches imports an `@formancy/*` package the
    manifest does not name in `dependencies`, `peerDependencies` or `optionalDependencies`. With
    `import { SCHEMA_HASH_HEADER } from '@formancy/server'` planted in `tools.ts` it failed, naming
    the file and the devDependency, where `published-packages`, `soup` and the SBOM passed; and with
    `export { createMemoryStorage } from '@formancy/server-core'` planted in `index.ts`, the same.
  - **`packages/mcp/tsdown.config.ts`**, MCP's own build, which refuses both routes a package takes
    into its bundle. `onlyBundle: []` refuses a package resolved from `node_modules`, a third party:
    with `publint` exported from `index.ts`, the build failed naming it. It does not see a workspace
    package, which pnpm links to its own directory: with only that option, the server-core plant built
    cleanly, 176.33 kB with server-core's code inside. So `neverBundle` leaves every `@formancy/*`
    outside as an import and `onlyImport` allows an import only of what the manifest depends on at
    runtime: with those, the server-core plant and the server plant each failed the build, naming the
    package. Before either option, the server plant built cleanly into 7.51 MB, an argon2 binary for
    win32-x64 among it.
  - **`apps/docs/src/published-packages.test.ts`**, *every excuse is still true*, failed once the
    suite above imported `@formancy/server` by name while the server was still excused as imported by
    nothing; that is how its entry came off.

## Context

`@formancy/mcp` reaches a server with `FORMANCY_URL` and `FORMANCY_API_KEY`. From its first commit, on
2026-09-25, and so from `0.2.0`, the first release that carried it, it sent the key as
`authorization: Bearer …`. The server's auth plane is five days older and has not changed since: it
reads a bearer as a session token it signed, and an API key only from `x-formancy-api-key`. Read from
`v0.2.0` and `v0.14.0`, both sides say exactly that. So in every release from `0.2.0` through
`0.14.0`, `publish_form`, `list_forms` and `list_submissions` were refused with a `401`, and told the
agent to check a key that was right. `get_form` and `propose_form_edit` read a form by a public route
and got it; since [0263](0263-the-server-asks-the-deployment-for-the-senders-roles.md), a server
naming its senders' roles reads that as nobody's.

Nothing noticed, because MCP's tests stub `fetch`. A stub answers whatever its author believes the
server reads, and two of MCP's asserted `Bearer k_test`: they held the defect in place rather than
finding it. The header's name was a literal on each side and nothing compared the two, which is the
question this repository asks of any two implementations of one decision — if they disagree, would
anybody find out? — with the answer no.

The review of that fix found a second defect behind the first. From `0.4.0`,
[0109](0109-an-ai-edit-is-reviewed-before-it-lands.md) had `publish_form` take a `basedOn` hash and
refuse when the server had moved past it. It did so by reading the form, comparing the hash itself
and then publishing **without** the hash, so another author's publish landing between the read and
the write was replaced with `ok: true` — the lost update of SAFETY-ANALYSIS E4, through the client
E4 named as a defence against it. The server has refused a stale publish since
[0092](0092-publishing-declares-what-it-opened.md), for any client that declares the version it was
based on; MCP never declared one. Through `0.14.0` it was reachable only with a session token in
`FORMANCY_API_KEY`, since a key was refused; fixing the key made it reachable with every key that
may publish.

## Decision

**The key goes in the header the server reads a key from**, `x-formancy-api-key`, and in nothing
else. The server is not changed to take a key as a bearer.

**MCP's suite runs its server tools against the real server.** `@formancy/server` and
`@formancy/server-core` are devDependencies of `@formancy/mcp`. `real-server.test.ts` builds
`createApp` over the memory storage the server's own suites use, mints an editor's key through
`POST /api-keys` — server-core's `createApiKey`, hashed with the server's argon2 — listens on
`127.0.0.1` on a port the system picks, and calls the tools through an MCP client, from an MCP server
configured as `main.ts` configures one, with no `fetch` handed in. The header's name stays a literal
in `tools.ts`; that test, not an import, is what holds it to the server's.

**The version an edit was based on goes with the publish**, as `x-formancy-schema-hash`, the header a
builder declares it with (0092), and the server makes the comparison. MCP no longer reads the form
first or compares anything: its check ran a round trip before the write, and a second implementation
of 0092's comparison is one that can disagree with it. That narrows the window rather than closing
it. The server's own comparison is check-then-write too: it reads the current version, then lists
the form's versions, takes the next number and runs the form's examples, and only then writes, and
the write moves the form's current version whatever happened in between. A publish landing in that
span is not refused, the same for a builder as for MCP. It is the server's defect, older than this
record, and needs a conditional write or a lock in both storages; it is accepted here and recorded in
[§11](../architecture/11-risks-and-debt.md) until its own change.

**A `basedOn` is a schema hash or nothing.** The server reads an empty or blank header as none, and
`fetch` trims a blank one to empty, so `basedOn: ""` sent as it is would publish over whatever is
current. The tool's input schema and the exported `publishForm` both hold it to 64 lowercase
hexadecimal characters, `@formancy/spec`'s `schemaHash`, through one pattern, and refuse anything
else before a request is made.

Every publish MCP's own comparison refused as overtaken, the server refuses, outside its own window.
Two answers change. A stale `basedOn` with a document that is already the current one is the
server's idempotent republish, `201` with the version that holds it and no new one, where MCP refused
it; nothing is lost, since the document is the one there. And a form published in a spec version
newer than this MCP reads was refused before anything was compared, because MCP could not hash a
document it could not read; now that publish is decided on the hash the server stored. That one can
lose something (below). MCP turns the server's `409` `FORM_VERSION_CHANGED` into the *Not published*
answer it gave before, now naming the version that is there and handing back its document to redo
the edit against. Where nothing is published at the path it says so and sends the agent to ask the
person whether the form should be created there, rather than how to publish past the refusal, since
0092 refuses that case as a wrong path, a wrong instance or a form taken away.

**The server stays out of MCP's package, and something fails if it does not.** A devDependency is in
reach of the shipped source: it resolves, it type-checks, and tsdown carries inside the bundle
whatever is not a dependency. So `shipped-imports.test.ts` holds every published package's shipped
source to the formancy packages its manifest depends on at runtime. MCP's build refuses the same,
by two options since one does not see the other's route: `onlyBundle: []` for anything resolved from
`node_modules`, and `neverBundle` of `@formancy/*` with `onlyImport` of the manifest's runtime
dependencies for the workspace's own packages, which pnpm links outside `node_modules`.

## Consequences

**What it buys.** Renaming the header on either side, sending the key as anything else, or dropping
it fails four cases in the suite of the package that sends it: three with the server's own `401`,
and `get_form` read as nobody's. The test sees what crosses the wire, through the HTTP stack MCP runs
on in use. Each of the four requests MCP makes — `POST /forms`, `GET /forms`, `GET /f/:path` and
`GET /f/:path/submissions` — goes through it once. And the server is now imported by name, through
its `exports`, by a workspace consumer, so `published-packages.test.ts` no longer excuses it.

An agent's edit based on a version is refused when another author's publish lands before the server
starts on the agent's, not only before MCP happened to look, and the other author's version stays
current. The race is tested by placing that publish in the server's own `onRequest` hook, after
everything MCP sent before its write: the client's window, which is the one this record closes. The
case that publishes when nothing moved also holds the hash `propose_form_edit` computes to the
server's: if the two hashed a document differently, every edit an agent proposed would be refused.

**What it costs.** A published package names the server among its devDependencies: `pnpm pack` writes
`"@formancy/server": "0.14.0"` into the tarball's manifest. npm installs no devDependency of a
dependency, so no consumer gets it, and neither the SOUP table nor the SBOM reads devDependencies; but
a reader of the manifest sees an edge from a client to the server it talks to. Turbo's `^build` now
builds the server and server-core before MCP's test and typecheck, **and before MCP's build**, which
bundles neither: `turbo run build --filter=@formancy/mcp --dry=json` lists `@formancy/server#build` and
`@formancy/server-core#build` among `@formancy/mcp#build`'s dependencies, so every change to the server
misses MCP's build cache and rebuilds it. Avoiding that means a `turbo.json` in `packages/mcp` naming
the builds MCP's build does need, a second list of its runtime dependencies beside `package.json`'s,
which would go stale without failing wherever the old `dist` was still on disk; rebuilding a package
this small is the cheaper cost. MCP's `tsdown.config.ts` reads its own manifest for `onlyImport`, so
the list it allows is the manifest's, not a second one. MCP's suite loads the server's argon2 native binding and opens a socket on loopback,
closed when the file ends. A session token put in `FORMANCY_API_KEY`, which the bearer header let in
for the fifteen minutes it lives, is refused now: it looked like a key that worked and then stopped,
and the documentation says to mint a key. A `basedOn` costs nothing more: MCP sends one request where
it sent two.

**What it forecloses.** MCP's suite no longer runs without the server built, and a change to the
server's management plane that MCP's tools rely on now fails a suite its author may not have opened.
That second one is the point.

**What it does not do.** It covers the requests MCP makes. Its stubbed suites still say nothing about
the server, and now say so: they assert that a request goes out, to which URL and with which body,
and leave how the key and the hash travel to this file. A publish **without** `basedOn` still replaces
whatever is current, as E4's residual says of any client that declares nothing, and the tool's
description is still the only thing steering an agent to declare.

**It does not close the server's window.** A publish landing between the server's read of the
current version and its write is not refused, for MCP or a builder; MCP's own round trip is gone, and
the tests place nothing inside the server's span. Its own change, with PostgreSQL integration tests,
is what closes it.

> **Amended by [0266](0266-a-publish-moves-a-form-only-from-the-version-it-read.md).** That change
> is made: the server writes only while the form is still the version it compared, so a publish
> landing in its span is refused when the agent's declared its base, for MCP as for a builder. The
> server's own suites place a publish inside the span, at each of its reads, on the memory storage
> and on PostgreSQL; this record's tests still place nothing there.

**It lets an older MCP publish over a newer spec unseen.** Given a `basedOn` from `get_form` for a
form published in a spec version newer than it reads, an MCP publishes a document in its own older
version, and the server, comparing hashes, takes it if nothing moved. `propose_form_edit` still
refuses to compare against a document it cannot read, so the person was never shown a change list,
and whatever the newer version said that the older one cannot is gone from the form's current
version, though not from the stored versions. MCP's own check refused this, for the reason that it
could not hash the document rather than to protect it; nothing refuses it now.

**The import guard reads `@formancy/*` names only, and not because a third party is harmless.** Every
package built by tsdown, MCP aside, bundles a devDependency a shipped file imports, with an
informational line and no failure, as MCP bundled the server. The guard is narrower because widening
it fails today: `@formancy/angular` and `@formancy/builder-angular` import `@angular/common` from
shipped source, and list it only as a devDependency; the manifests their builds write for npm do not
name it at all.
ng-packagr leaves it outside the bundle, so the build is right and the manifest is not, which by how
those linkers resolve leaves the packages unable to find it under pnpm with `hoist=false` or Yarn
Plug'n'Play without its fallback; not tried here. Widening the guard and declaring the peer are one
change, recorded in [§11](../architecture/11-risks-and-debt.md) until it is made.

> **Closed on 2026-12-20**, after `0.15.0`. The guard reads every package a shipped file imports, an
> import of a `node:` built-in aside, and both Angular packages take `@angular/common` as a peer at `^22.0.0`,
> the range of their `@angular/core`. Widened on the manifests as they were, the guard failed naming
> `@angular/common` in every shipped file of either package that imports it, and nothing in any
> other published package. What the paragraph above reads from how pnpm resolves is wrong: measured
> with pnpm 12.4.2, Node 24.21.0 and Node's own resolver, from a probe package declaring what these
> two did, the import resolves with `hoist: false`, through the project's own `node_modules`, which
> holds pnpm's virtual store, and fails under pnpm's global virtual store, which keeps the package
> outside the project. An Angular application's build was not tried, nor was Yarn.

## Alternatives considered

**The server takes a key as a bearer too.** Rejected. A bearer is a token the server signed, read
first and alone: `packages/server/src/actor.test.ts` holds that a request presents one credential and
that a bearer that fails is not rescued by a key beside it, which is how CodeQL's
`js/user-controlled-bypass` on `actorOf` is answered there. Trying a key after a bearer fails would
make every bad session token a lookup by prefix, and an argon2 verification whenever the prefix
matched, to accommodate one client that was wrong while the self-hosting guide tells everybody else
to send a key where the server reads it.

**Import the header's name from a package both read.** `@formancy/server` is no runtime dependency a
stdio tool should carry — Fastify, a PostgreSQL driver and argon2 — and does not export the name from
its entry. `@formancy/spec`, which both depend on, is the document format and not the HTTP protocol,
and `@formancy/server-core` takes no HTTP types. A shared constant would also prove less: that two
strings agree, not that the server reads a key from that header, accepts this key, or serves the route
MCP calls.

**`app.inject` behind a `fetch`-shaped adapter.** No socket, but the adapter turns a `RequestInit`
into an inject call, and the defect lived in exactly that territory: which headers reach the server.
An adapter written for the test is a third party to it, which could drop or rename a header and pass
or fail for its own reasons. Loopback costs one port the system picks, for the length of one file.

**Keep MCP's comparison as well as sending the hash.** It refused nothing the server does not, and it
cost a request and a window: it was the second implementation of 0092's decision, and the defect.

**The import guard as a regular expression, or a lint rule.** A pattern knows the spellings its author
thought of, and `import '@formancy/themes/blueprint.css'` has already escaped one here;
`ts.preProcessFile` is the compiler's own reading of every form, dynamic `import()` included. A lint
rule would need a list of each package's allowed imports, which is the manifest already.

**The test in `packages/server`, with MCP as its devDependency.** The code under test is MCP's client.
A server depending, even for its tests, on one of its clients points the edge the wrong way, and the
person changing MCP's requests runs MCP's suite.

**A private package of cross-package tests.** A package holding one file, a layer that only forwards,
and its failures would be reported against neither package whose change caused them.

**The stubs assert the new header.** That asserts MCP's belief again, which is what they did with the
bearer. They assert what a stub can see, and the server says the rest.
