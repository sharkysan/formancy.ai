# 0264 — MCP's server tools are tested against the real server, and send the key where the server reads one

- **Status:** accepted
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`packages/mcp/src/real-server.test.ts`**, which calls `list_forms`, `publish_form`,
    `list_submissions` and `get_form` through the real protocol, with the global `fetch`, against
    `@formancy/server`'s `createApp` listening on loopback, with a key from its `POST /api-keys`. On
    `main` at `1965858e`, before the fix, five of its six cases failed: the three management calls with
    the server's `401`, `get_form` handed `roles: []` for a key the deployment names as a reviewer,
    and an administrator's session token let in where a key belongs. The sixth, *a key the server
    never issued is refused*, is the guard on the others and passes either way. After the fix, with
    the server's `API_KEY_HEADER` renamed and the server rebuilt, the four cases that need the key
    failed again: the three management calls with `401`, and `get_form` with `roles: []`.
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

## Consequences

**What it buys.** Renaming the header on either side, sending the key as anything else, or dropping
it fails four cases in the suite of the package that sends it: three with the server's own `401`,
and `get_form` read as nobody's. The test sees what crosses the wire, through the HTTP stack MCP runs
on in use. Each of the four requests MCP makes — `POST /forms`, `GET /forms`, `GET /f/:path` and
`GET /f/:path/submissions` — goes through it once. And the server is now imported by name, through
its `exports`, by a workspace consumer, so `published-packages.test.ts` no longer excuses it.

**What it costs.** A published package names the server among its devDependencies: `pnpm pack` writes
`"@formancy/server": "0.14.0"` into the tarball's manifest. npm installs no devDependency of a
dependency, so no consumer gets it, and neither the SOUP table nor the SBOM reads devDependencies; but
a reader of the manifest sees an edge from a client to the server it talks to. Turbo's `^build` now
builds the server and server-core before MCP's test and typecheck, and MCP's suite loads the server's
argon2 native binding and opens a socket on loopback, closed when the file ends. A session token put
in `FORMANCY_API_KEY`, which the bearer header let in for the fifteen minutes it lives, is refused now:
it looked like a key that worked and then stopped, and the documentation says to mint a key.

**What it forecloses.** MCP's suite no longer runs without the server built, and a change to the
server's management plane that MCP's tools rely on now fails a suite its author may not have opened.
That second one is the point.

**What it does not do.** It covers the requests MCP makes. Its stubbed suites still say nothing about
the server, and now say so: they assert that a request goes out, to which URL and with which body,
and leave how the key travels to this file.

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

**The test in `packages/server`, with MCP as its devDependency.** The code under test is MCP's client.
A server depending, even for its tests, on one of its clients points the edge the wrong way, and the
person changing MCP's requests runs MCP's suite.

**A private package of cross-package tests.** A package holding one file, a layer that only forwards,
and its failures would be reported against neither package whose change caused them.

**The stubs assert the new header.** That asserts MCP's belief again, which is what they did with the
bearer. They assert what a stub can see, and the server says the rest.
