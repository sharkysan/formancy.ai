---
title: "Quickstart: self-hosting"
description: Run the formancy backend locally with Docker and Postgres, and walk its two HTTP planes end to end.
---

:::caution[Beta, and not for a public deployment]
This backend has authentication, role-based authorization, per-IP rate limiting, a
per-form origin allowlist, a request body cap, file uploads, drafts that carry their own
key, audit logging and a proof-of-work challenge
(`FORMANCY_CHALLENGE_SECRET`, below), and it scans every upload before keeping it when you
run ClamAV (`FORMANCY_CLAMD_HOST`, below). Every form is handed out with a token, so that a
response sent twice is stored once ([submit](#submit-public), below) — which stops a
duplicate, not a script: a script reads the form for a token like anybody else, and only
the challenge and the rate limits make it pay.

It writes a [request log](#the-request-log) to standard output — a line per request and
per error, built from a list of fields, so no answer or credential can reach it — and the
[audit log](#the-audit-log) records what was done to whose data.

Treat it as something to evaluate, not something to expose to the public internet.
:::

## Run it

Two ways in, and which one you want depends on whether you have the repository.

### From the published image

:::caution[From 0.2.0 onward]
The release workflow builds, pushes and signs the image. `v0.1.0` predates those steps
and signed only the SBOM, so there is no `v0.1.0` image — if `docker pull` answers
`manifest unknown`, the release has not landed yet and [a checkout](#from-a-checkout) is
the way in. Stated rather than left to be discovered as an error.
:::

No checkout, no build toolchain, no Node on the host — the release publishes the
server image to GitHub Container Registry and signs it by digest:

```bash
curl -O https://raw.githubusercontent.com/sharkysan/formancy.ai/main/compose.published.yaml
curl -O https://raw.githubusercontent.com/sharkysan/formancy.ai/main/.env.example
cp .env.example .env          # then follow what it says

FORMANCY_VERSION=v0.21.0 docker compose -f compose.published.yaml up -d
```

Then open `http://localhost:4380/admin/` and sign in with the address and the password you put in
`.env`: that is [the admin](#the-admin-app), where you build a form and read its answers.
**New form** asks for its language, what it is called and what it starts with, an empty form or a template. (In `v0.17.0`, the first image
with the admin, you type the form's path under **New form path**.)
**Publish** puts the form on the server. The server draws no page of its own: a page of yours
[reads the form](#read-the-form-public) and sends the answers. The server sets no CORS headers, so a page in a browser asks through
your own server, or through a proxy on your page's address that passes on the [public routes](#two-planes) and no other. And a new
form takes responses only from people who are signed in to the server, until [you open it](#open-the-form-to-everybody-management).

:::danger[Do not expose v0.15.0 or v0.16.0]
Their images run Node 26.15.0, which has
[a critical flaw in `JSON.parse`](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability):
a request without a login can crash the server, and may run code in it. `v0.16.1` and later run Node 26.15.1.
Replace a container that runs either of the two. If you built it from a checkout, update the
checkout and run `docker compose up -d --build`. From `v0.15.0`, read
[what `0.16.0` changed](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md) first:
saved drafts expire from then on.
:::

`v0.21.0` is an example: `v0.2.0` is the oldest release with an image, and several sections
below need `v0.5.0` or newer. Pin the one you want. `FORMANCY_VERSION` has no
default and compose stops without it, because there is no `latest` tag to fall
back on. That is deliberate: the
[SOUP declaration](https://github.com/sharkysan/formancy.ai/blob/main/docs/regulatory/SOUP-DECLARATION.md)
tells a manufacturer to pin an exact version and says `latest` is not
characterised software, so a compose file that quietly defaulted to one would be
this project contradicting its own advice in the most convenient place to do it.

**Verify the image before you run it.** A signature nobody checks is decoration,
and the commands are in
[`RELEASING.md`](https://github.com/sharkysan/formancy.ai/blob/main/RELEASING.md).

### From a checkout

```bash
docker compose up -d postgres   # the database alone, on host port 5439

DATABASE_URL=postgres://formancy:formancy@localhost:5439/formancy \
FORMANCY_AUTH_SECRET=$(openssl rand -base64 33) \
FORMANCY_ADMIN_EMAIL=root@example.com \
FORMANCY_ADMIN_PASSWORD=a-long-first-password \
  pnpm --filter @formancy/server dev    # API on :4380
```

The server creates its own tables on first start, so there is no migration step
to run before you can try it. `FORMANCY_CHALLENGE_SECRET` is unset in that command:
the server generates an ephemeral one, warns, and the challenge is on. Set it the
same way as `FORMANCY_AUTH_SECRET` if a restart should keep the puzzles a form
was handed. Both compose files refuse to start without it in `.env`.

:::note[Why port 5439?]
`5432` is taken on a great many developer machines by a locally installed
Postgres, and that collision presents as an authentication failure against the
wrong database — a confusing ten minutes. The compose file maps 5439 instead.
:::

### Environment

| Variable | Required | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. The database's or the role's default isolation level may be any: each of the server's connections asks for `READ COMMITTED` as it starts. The server refuses to start, before it connects, if the query string gives `default_transaction_isolation` or `statement_timeout` a value other than the one its connections ask for — take it out, and set it on the database or the role if you need it. It also asks one connection at start what level it started at, and refuses to start if that is not `read committed`. Behind a connection pooler, which no release was run against: one that drops a startup parameter it does not know leaves the connections at the database's default, which that check catches at start; one that refuses such a parameter refuses the connection, and the error is the pooler's. Keeping the database's or the role's default at `READ COMMITTED` holds whatever the pooler does ([0267](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0267-the-servers-connections-start-at-read-committed.md)). |
| `FORMANCY_AUTH_SECRET` | in production | Signs session tokens, every draft's key and the token every form is handed out with; ≥ 32 characters. If unset, an ephemeral one is generated, and every restart ends every session, loses every draft and refuses once the response of everybody filling in a form — the server warns when it does this. Changing it does the same. A leaked API key is not ended by rotating it: revoke the key. A compromised password is ended by changing it, or by disabling the account. |
| `FORMANCY_ADMIN_EMAIL` / `..._PASSWORD` | first run | Creates an admin with this email at a start, if no user has it. It changes nothing for a user who has, the password neither, and another email makes another admin, so leave both as they are. |
| `FORMANCY_FILES_DIR` | no | Where uploaded bytes go on local disk. Unset — or empty — means this deployment accepts no files, which is a supported state — see [Files](/docs/concepts/files/). One replica only. Both compose files set it to their volume unless `.env` says otherwise. |
| `FORMANCY_S3_ENDPOINT` | no | An S3-compatible object store instead of a directory, which is what more than one replica needs. Setting it makes the four below required and refuses a non-empty `FORMANCY_FILES_DIR` alongside it. Empty is unset. |
| `FORMANCY_S3_BUCKET` / `..._REGION` | with the endpoint | No defaults: a guessed bucket uploads into nothing, and the region is part of the request signature rather than a label — a wrong one is rejected. |
| `FORMANCY_S3_ACCESS_KEY_ID` / `..._SECRET_ACCESS_KEY` | with the endpoint | No defaults. Wrong credentials would otherwise look like a store where every file is missing. |
| `FORMANCY_MAX_FILE_BYTES` | no | The operator's ceiling over every form's own `maxFileSize`, in bytes. Defaults to 10 MB. A whole number from 1 to 2147483647 — the largest size the files table records — or the server does not start. |
| `FORMANCY_DRAFT_LIFETIME_DAYS` | no | How many days a saved draft is kept after its last save, holding the files it names. Defaults to 30. After that it is answered as a draft that is not there, the [draft sweeper](#drafts-public) deletes it within the hour, and its files are collected a day later. A whole number from 1 to 36500, or the server does not start. A draft already saved keeps the expiry its last save gave it: the setting applies from each draft's next save ([0271](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)). |
| `FORMANCY_CLAMD_HOST` | no | A ClamAV daemon asked about every upload before its bytes are kept. Unset means nothing is scanned; set, a file is refused when clamd finds something **or cannot be reached** — see [Files](/docs/concepts/files/#scanning-what-is-uploaded). |
| `FORMANCY_CLAMD_PORT` / `..._MAX_BYTES` | no | clamd's port, 3310 by default, and its `StreamMaxLength`, 100 MiB by default. A larger file is refused before it is sent. |
| `FORMANCY_CHALLENGE_SECRET` | in production | Signs the proof-of-work challenge; ≥ 32 characters. Both compose files refuse to start without it. If unset, an ephemeral one is generated, the challenge is on, and a restart asks everybody filling in a form to solve a new puzzle — the server warns when it does this. An anonymous submission, the start of a draft and a file offer each need a solved one; a later draft write and a file's bytes stay bound to the draft's key and the offer. Separate from `FORMANCY_AUTH_SECRET` so that rotating one does not cost everybody their session. A host that embeds `createApp` and whose forms all require a session may leave `challengeSecret` out. |
| `FORMANCY_TRUST_PROXY` | behind a proxy | The reverse proxies whose `X-Forwarded-For` names the client: an address, or a comma-separated list of addresses and CIDR ranges. Unset trusts none, so behind a proxy every respondent shares one rate-limit budget. Name the proxy's own address, not the compose network's range: the range holds the gateway Docker forwards published ports from — see [behind a reverse proxy](#behind-a-reverse-proxy). |
| `FORMANCY_MODEL_PROVIDER` | no | `anthropic`, `openai` or `xai`: a model for the builders, asked through this server so its key never reaches a browser. With it, the two below are required; without it, neither may be set, and a half configuration stops the server at startup. See [a model for the builders](#a-model-for-the-builders). |
| `FORMANCY_MODEL_API_KEY` / `FORMANCY_MODEL` | with the provider | The provider's key, and the model as the provider's documentation names it. There is no default model. |
| `FORMANCY_ADMIN` | no | `off` serves no [admin](#the-admin-app). Unset, the image serves the one it carries at `/admin/`. Anything else but `on` stops the server at startup, `false` included. A compose file from before the image carried it does not pass this on: take the new one, or add `FORMANCY_ADMIN:` under the server's `environment`. |
| `FORMANCY_LOG_LEVEL` | no | How much the [request log](#the-request-log) writes: `info` by default, which is every request; `warn` or `error` for the requests answered with a 5xx, the errors that answered them and the events at that level; `off` for nothing. `fatal`, `debug` and `trace` are the other names, pino's. Anything else, `INFO` included, stops the server at startup. |
| `FORMANCY_WEBHOOK_ALLOW_HTTP` / `..._ALLOW_PRIVATE` | no | Opt out of the webhook SSRF guard, per deployment and never per form. `ALLOW_PRIVATE` gives it up entirely. |
| `PORT` / `HOST` | no | Defaults `4380` / `0.0.0.0` |

### Composing the server yourself

The image passes `createApp` only what the variables above can say. A deployment that needs more —
`senderRoles` for a form that asks [who is filling it in](/docs/concepts/logic/#who-is-filling-the-form-in),
`optionsSources` for a list the server checks a response against, `checks` for what only you know of an
[answer](/docs/concepts/logic/#asking-somebody-else-check) — composes the server from
`@formancy/server` itself, and starts it the way the image does:

```ts
import { createApp, openDatabase, startBackgroundWork } from '@formancy/server'

const log = { sink: process.stdout, level: 'info' } as const
const database = await openDatabase(databaseUrl, { log })
const app = await createApp(database.storage, {
  authSecret,
  rateLimitStore: database.rateLimits.store,
  log,
  senderRoles, // and whatever else the image cannot say
})
const work = startBackgroundWork(database.storage, { log: app.log })
await app.listen({ port: 4380, host: '0.0.0.0' })

// On shutdown, in this order: the workers, the app, the database.
work.stop()
await app.close()
await database.end()
```

`openDatabase` refuses an address that would change what the server's connections ask for, before
anything connects; confirms on one connection that it started at `READ COMMITTED`; and makes the
schema. `log` is where the database's notices and the rate limits' counter say what happened, by the
same rule as the app's own lines; the same settings go to both.

`createApp` starts nothing beside its routes. `startBackgroundWork` starts what the image runs there:
the outbox worker, without which no webhook is ever delivered; the file collector, given the
`fileStore` you gave `createApp`; the challenge sweeper; and the draft sweeper, which deletes drafts
past the lifetime you gave `createApp` as `draftLifetimeDays`. It takes the webhook settings the image
reads from `FORMANCY_WEBHOOK_ALLOW_HTTP` and `..._ALLOW_PRIVATE` as `allowHttp` and
`allowPrivateAddresses`
([0268](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md)).

A pool of your own, instead of `openDatabase`'s, must ask for the level — merge
`SESSIONS_AT_READ_COMMITTED`, exported beside it, into its connection parameters,
`postgres(url, { connection: { ...yours, ...SESSIONS_AT_READ_COMMITTED } })` — or
`createPostgresStorage` throws as it is made; then run `confirmReadCommitted(pool)` and
`bootstrapSchema(pool)` where you start
([0267](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0267-the-servers-connections-start-at-read-committed.md)).
`bootstrapSchema` reserves one of the pool's connections while it runs and waits there for any other
start making the schema, so two replicas started together take turns rather than one failing
([0272](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).

### Upgrading a database first made by 0.1.0

Its first start of `0.16.0` or later gives it the check on a form's access that a newer
database has: every release from `0.2.0` through `0.15.0` let it keep any value written to
`forms.access_submit` around the server, where a newer database refuses anything but
`authenticated` and `public`. If a row there holds another value, the start is refused — it throws
`UnknownFormAccessError`, exported from `@formancy/server`, whose `paths` holds the forms and whose
message names them and links to
[what to do](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md#form-access-on-start)
— and changes nothing in the database, so the release you came from still runs on it. Correct each
value, through `PUT /f/:path/access` on that release, sending the form's `allowedOrigins` again since
the route clears what it is not sent, or in the database, and start again. With one replica, the
upgrade does not come up until you do.
[`MIGRATIONS.md`](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md) has the query that
finds such a value beforehand
([0274](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).

## Behind a reverse proxy

Put the server behind one for TLS, as the
[deployment view](https://github.com/sharkysan/formancy.ai/blob/main/docs/architecture/07-deployment-view.md)
draws it — and then tell the server it is there. Every limit on the public plane counts
the client's address, and behind a proxy every request arrives from the proxy's. Until the
server believes the `X-Forwarded-For` header the proxy adds, all your respondents share one
budget, and the thirty-first submission in a minute is refused whoever sends it.

```bash
FORMANCY_TRUST_PROXY=172.30.0.10                    # the proxy's address
FORMANCY_TRUST_PROXY=172.30.0.10,198.51.100.0/24    # several proxies, or a range of them
```

The proxy has to add the header — in nginx,
`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` — and every proxy in the
chain is named: a CDN in front of nginx is two.

### Name the proxy, and nothing around it

**Name only proxies you run.** Anything at a trusted address can write whatever client
address it likes into `X-Forwarded-For`, so trusting an address somebody else can send from
lets them choose the address their limit counts — a fresh one per request, which is no
limit. That is why `true` is refused, and a range of every address with it. A client that
reaches the server from an address you have not named is counted by that address, whatever
it writes.

In a Docker deployment the address somebody else can send from is the one you would least
suspect. **The compose network's range holds its gateway, and Docker hands connections over
from the gateway.** Measured on 2026-10-09 with Docker 29.8 on Linux: a connection to the
published port from the machine itself — over loopback or over the machine's network address
— reached the server from the network's gateway, and so did one from a container on any
other Docker network. With the network's range named, 31 submissions from the machine,
each writing a different `X-Forwarded-For`, were all admitted, where the thirty-first should
have been refused. Under Docker Desktop and rootless Docker, connections from other machines
may arrive from the gateway too — not measured here, so assume they do.

So name the proxy's own address, make that address stay put, and stop publishing the
server's port. Which address that is depends on where the proxy runs.

**A proxy in the same compose project.** Give the network a subnet and the proxy an address
in it, and take the server's port away: the proxy reaches the server at `server:4380`, so a
published port is only a way around it. A `compose.override.yaml` beside `compose.yaml` is
read without being asked; with the published file, name both
(`-f compose.published.yaml -f compose.override.yaml`).

```yaml
services:
  server:
    ports: !reset []              # reached through the proxy and nothing else
  proxy:
    image: nginx:1.27-alpine      # its configuration and certificates as usual
    ports: ["443:443"]
    networks:
      default:
        ipv4_address: 172.30.0.10
networks:
  default:
    ipam:
      config:
        - subnet: 172.30.0.0/24   # any range no other network on the machine uses
```

Then `FORMANCY_TRUST_PROXY=172.30.0.10` in `.env`, and `docker compose down` before
`docker compose up -d`, because a network takes a subnet only when it is created. Without
`ipv4_address` the proxy has whichever address is free when it starts, which is why it is
written down. Measured the same day, with Compose 5.5 and nginx 1.27: `127.0.0.1:4380`
refused the connection; a client reaching the server directly
— from the machine at the container's address, or from another container on the network —
was counted by the address it arrived from, whatever it wrote; two clients behind the proxy
were counted apart, and the one that sent 31 was refused at the thirty-first; and the proxy
came back from being recreated at the same address.

**A proxy on the machine itself** — nginx or Caddy installed on the host, forwarding to
`127.0.0.1:4380`. Its connections arrive from the gateway, so the gateway is the address to
name, and naming it trusts everything else that arrives from there. Publish the port on
loopback alone, as the compose files already do for Postgres — `ports: !override
["127.0.0.1:4380:4380"]` in the override — pin the subnet as above, and name the gateway,
which is the subnet's first address: `172.30.0.1` there. Measured: with the port on
loopback, a container on another network could no longer connect to it. What remains is
that **every process on that machine can choose the address it is counted by** — measured
too, 31 from loopback with the gateway named, all admitted. That is the price of this
arrangement, and a proxy inside the compose project does not pay it.

### What the server refuses

Addresses and CIDR ranges are all it reads; anything else stops it at startup with a
sentence saying what to write. Three of the refusals are things Fastify, which the server is
built on, would accept:

- **A hop count.** Fastify takes one and ignores it, because a count cannot tell the proxy
  from a client that connects directly — and a setting that reads as configured and does
  nothing is worse than none.
- **`true`**, which believes anybody.
- **A name for a range** — `loopback`, `linklocal`, `uniquelocal` — **or a netmask** where a
  prefix length goes. A name is a range nobody reading the setting can see, and
  `uniquelocal` is every private address — on Docker's default address pools, every Docker
  network's gateway with it.

[0156](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0156-a-proxy-is-trusted-by-its-address.md)
has the reasoning.

### What this does not change

- People who really do share one address — an office, a school, a phone network behind
  carrier-grade NAT — share one budget, which no setting here can separate.
- **A trusted proxy is believed about more than the client.** Fastify also takes
  `X-Forwarded-Host` and `X-Forwarded-Proto` from a hop it trusts, as `request.host` and
  `request.protocol`, and a proxy that does not set them passes on what the client wrote —
  nginx configured as above does, measured. No route reads either today (checked
  2026-10-09): only the rate limits read the client's address. But the first route that
  builds a link or decides whether a request came over HTTPS from them would take a
  client's word for it, unless the proxy sets both headers itself.

## More than one replica

Every rate limit counts in the database, so it is the limit it says whichever replica answers:
thirty submissions a minute per address is thirty across all of them, and ten requests a minute
to the model per session is ten
([0170](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).
There is nothing to configure and nothing to turn off: the server adds the table,
`rate_limit_counters`, when it starts. Measured on 2026-10-10 with the database on the same
machine, counting costs a limited request about half a millisecond; a database elsewhere adds its
round trip to every one.

**The counter has connections of its own**: four a replica, beside the up to ten the server's
storage opens, so allow fourteen a replica in PostgreSQL's `max_connections`. They are its own so
that a counter which cannot answer — somebody holding a lock on its table — holds up only the
limited requests, each by a second at most, and the rest of the server answers as before.

**When the database does not answer within a second**, a limit decides without a shared count:

- **Submissions, drafts, challenges, file offers and a file's bytes are counted in that process.** Each
  needs the database for its own work, so with the database down they fail anyway; with only the
  counter failing, refusing them would take every form down. The budget is the same one; it is
  kept per process of the image, so several replicas each have their own until the shared counter
  answers. The local window starts empty, so a client that already spent the shared budget may
  spend it again until that local window ends.
- **A sign-in and a request to the model are refused**, with `503` and the code
  `RATE_LIMIT_UNAVAILABLE`, because guessing passwords and spending your key are what those two
  limits are for. Sessions already signed in keep working; the admin says the server did not
  take the sign-in rather than that the password was wrong. A flood of anonymous requests that
  slows the database past the second is enough to bring this about: while it lasts, nobody can
  sign in.

The [request log](#the-request-log) says so once when counting stops, `ratelimit.unanswered`, and
once when it starts again, `ratelimit.answering`, both at `error`. The first names what failed by
its `code` — `RATE_LIMIT_TIMEOUT` when the database did not answer within the second,
`ECONNREFUSED` when nothing was listening, PostgreSQL's SQLSTATE when it refused, `42501` for a
missing grant — and never by its message, which names the database's address. A sign-in or a
request to the model refused for want of a count is written on its route with its `503` and the
code `RATE_LIMIT_UNAVAILABLE`; a public request counted in the fallback is written as it always is, and
nothing on its line says the shared counter was not used. With `FORMANCY_LOG_LEVEL=off`, nothing says any of
it.

**If you grant the application's role privileges table by table**, it needs `SELECT`, `INSERT`,
`UPDATE` and `DELETE` on `rate_limit_counters`. Without them every count fails: nobody can sign
in, and the public plane is counted in that process rather than in the table.

**Replicas started at once take turns making the schema.** Every start makes the schema, or brings
a database from an earlier release to this one, behind one lock every start waits on, so two
replicas started together — a first deployment, an upgrade of all of them — both start, one after
the other; through `0.15.0` one of the two could fail
([0272](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).
A start waits for the whole of another's, which on the first start of a release that reads every
draft is as long as that reading takes. The lock belongs to a database session, so a connection
pooler between the server and PostgreSQL must give the server sessions, not a server connection per
transaction: with one, the lock can outlive the start that took it, and the next start waits for it.

Two things still want one replica: webhooks, because the outbox takes no row lock and every
replica delivers each one, and the local file store, which the
[object store](/docs/concepts/files/) replaces.

## Two planes

The API is split deliberately.

**The public plane** is what a person filling in a form needs: read the form, save a
draft, submit. Reading needs no identity. Beginning a draft and sending need one until you
[open the form](#open-the-form-to-everybody-management), since a new one takes responses only from people who are signed in.

**The management plane** is everything an operator does, and requires either a
session token or an API key. `401` means you have no identity; `403` means you
have one that lacks the permission — the difference tells a client whether to
log in or to give up.

### Roles

| | `viewer` | `editor` | `admin` |
| --- | --- | --- | --- |
| read forms, read submissions | ✅ | ✅ | ✅ |
| publish forms, open and close them to the public, export CSV | | ✅ | ✅ |
| create, list, disable and re-enable users, change a password | | | ✅ |
| create, list and revoke API keys | | | ✅ |

An action nobody has been granted is denied. Permissions are granted by
presence, never by omission.

These are what somebody may do to the server, not who they are when they fill a
form in, and only the deployment's own users and API keys sign in — nobody
registers. A form whose rules ask `hasRole("reviewer")` reads the roles a
deployment [composing `createApp`](#composing-the-server-yourself) names with
`senderRoles`, from its own directory
([Who is filling the form in](/docs/concepts/logic/#who-is-filling-the-form-in),
[0263](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)). The image names none, so it refuses to publish such a
form: it could replay no response to it.

## A walk through both planes

### Log in

```bash
TOKEN=$(curl -s -X POST localhost:4380/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"root@example.com","password":"a-long-first-password"}' \
  | python -c 'import sys,json; print(json.load(sys.stdin)["token"])')
```

A wrong password and an unknown email return the identical `401` body, and both
run a password verification. The difference would otherwise be a way to
enumerate who has an account.

### Publish a form (management)

```bash
curl -X POST localhost:4380/forms \
  -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"path":"contact-us","schema":{
        "specVersion":"1","id":"contact","title":"Contact us",
        "model":{"fields":[{"key":"email","type":"text","label":"Email","required":true}]}}}'
# → 201 {"version":1,"schemaHash":"52b5…"}
```

Publishing is the **save gate**. The document is validated structurally, then
compiled by the engine itself — so a form whose logic could loop, or that reads
a field which does not exist, is refused here (`422`) and never persisted.
Publishing the identical document twice does not manufacture a second version.

Add `-H "x-formancy-schema-hash: <hash>"` to say which version this edit started
from, and the publish is refused with `409 FORM_VERSION_CHANGED` if somebody
else published in the meantime — the builder sends it so two people editing one
form cannot silently overwrite each other. The header is optional: a script
publishing a document it composed has no version to declare, and omitting it is
last-write-wins. That holds for two publishes at once too, and neither is a `500`:
one overtaken while the server works on it starts again, so a declared one is
refused and an undeclared one becomes the next version — unless it is overtaken
every time it tries, when it too is `409 FORM_VERSION_CHANGED`.
[Versioning](/docs/concepts/versioning/) has the rest, including the
`409 already_published` you get for republishing an older version verbatim.

### A 201 may carry warnings

```bash
# → 201 {"version":2,"schemaHash":"7ac1…","warnings":[
#        "Rule on \"note\" (visible) reads \"address.nope\", which no field provides. …"]}
```

The publish **succeeded** — the version is there and the form is live. The
warnings are things worth checking that are not grounds to refuse: a rule whose
condition reads a data path the model does not define, a rule that compares a
date, a time or a date and time with text not written as its answers are, a `check`
that the server is to ask and has nothing to ask with, and an
example the form keeps that held against the version it had and does not hold
against this one ([below](#a-forms-examples)). The one about a `check` is not to be passed over: every response with an answer there
is refused, and the image comes with no checks, so there it is so of every form that has one.

A rule compares a temporal answer as text, which orders as time does only between
strings of the answers' one shape: `"9:30"` sorts after `"10:00"`, and
`departs > "2026-10-08T10:30"` compares a local time with answers stored in UTC
with seconds. The builder's condition editor wrote that last one for every date and
time through 0.13.0, so a form published since then is worth publishing again to
see whether it holds one
([0236](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).

That rule evaluates to nothing, so it never does anything, and nothing else will
ever tell you. An unknown *top-level* field is refused outright (`422`) because
the engine compiles each rule against the fields that exist; what gets through is
a member of a group or of a repeater row — `address.nope`, `item.nope` — which
type-check, because a member of a map is dynamic. Those are also the ones a
rename inside a group leaves behind.

It is a warning rather than a refusal because tightening what a reader accepts
would make documents that are valid today invalid tomorrow, and published spec
versions are frozen ([0097](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0097-a-publish-may-warn.md)).

**If you want a gate, this is the hook.** Fail your deploy when `warnings` is
non-empty:

```bash
curl -sS -X POST localhost:4380/forms -H "authorization: Bearer $TOKEN"   -H 'content-type: application/json' -d @form.json   | jq -e '(.warnings // []) | length == 0'
```

The key is omitted entirely when there is nothing to say, which is why the `//
[]` is there. Nothing in formancy fails anything over a warning.

### A form's examples

A form can keep examples with their answers written down — answers to set, and
what the form should make of them — and the fictional sample they all start
from. They are the one check that can tell a condition written backwards from
the one that was meant, because both spellings are valid
([0110](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0110-a-form-is-checked-against-examples.md)).
The server keeps them beside the form, never inside a version, since a version
is immutable and examples change while the form does not:

```bash
curl -sS -X PUT localhost:4380/f/contact-us/examples \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"scenarios":[{"name":"Switzerland asks for a canton","changes":{"country":"CH"},"valid":true,"visible":{"canton":true}}],"sample":{"email":"jane@example.ch"}}'
# → 200 {"scenarios":[…],"sample":{…}}

curl -sS localhost:4380/f/contact-us/examples -H "authorization: Bearer $TOKEN"
# → 200 {"scenarios":[…],"sample":{…}}   ({"scenarios":[]} for a form with none)
```

A `PUT` replaces the list and the sample whole. Both routes take `form.publish`
— editors and admins, not viewers — and need a form the server has published:
`404 unknown_form` otherwise. A list with anything that is not an example is
refused with `422 invalid_examples` and a sentence per item saying which and
why, and nothing of it is kept; so are two examples with one name and a sample
that is not answers by field. Paths are not checked against the published form,
because an example may be written for a field the next version adds. Every
change is in the audit log as `form.examples.changed`, with how many examples
and whether there is a sample — never what they say.

What is kept is read back the way a `PUT` is read. A row changed in the
database by hand into something that is not an example is left out of
`scenarios`, and the `GET` names it in `unreadable`, one sentence each; the
next `PUT` keeps only what it is sent, so it drops it.

**Publishing runs them.** Each publish runs the form's examples against the
version it has and the one being published, as the server replays a submission
and from the kept sample, and names on the `201` each that stops holding:

```bash
# → 201 {"version":4,"schemaHash":"…","warnings":[
#        "The example \"Switzerland asks for a canton\" held against version 3 and does not hold against version 4: \"canton\": expected to be visible, and it is hidden."]}
```

It never refuses: a rule changed on purpose stops its old example holding, and
the decision is yours. An example that did not hold against the old version
either is not named, and neither is one that holds again. A first publish has
none to run, and republishing the current document says nothing about them.
What is kept and is not an example is not run, and one warning names it
([0166](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
The `jq` gate above fails on these too.

:::caution[Needs v0.5.0 or newer]
`v0.4.0` and every image before it has no `/f/:path/examples` route, and its
publish runs no examples.
:::

### Open the form to everybody (management)

A form that was just published takes responses, drafts and files only from people who are signed in to the server, and answers
anybody else with `403`. Open it once:

```bash
curl -X PUT localhost:4380/f/contact-us/access \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"submit":"public"}'
# → 204
```

It stays so through every later version. `"submit":"authenticated"` closes it again, and `"allowedOrigins":["https://www.example.ch"]`
beside `"public"` takes responses from pages of that address alone; left out, there is no such list. The questions are not covered: whoever reaches the server can
read a form, open or not. The admin has no switch for this yet
([0044](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0044-access-outside-the-document.md)).

### Read the form (public)

```bash
curl -i localhost:4380/f/contact-us
# → cache-control: no-store
#   {"version":1,"schemaHash":"52b5…","schema":{…},"submissionToken":"0193…a1.8f2c…"}
```

`submissionToken` is new on every reading: it names the id this response will be stored
under, signed for this form. Hence `no-store` — a cache in front of the server that kept
this reply anyway would hand one token to everybody behind it, and every response after the
first would be refused as already sent.

A server composed with `senderRoles` adds `"roles":[…]` to a form whose rules ask who is
filling it in, the roles it holds this reader to, which a page builds its engine with; a
resumed draft of one carries them too, and says `no-store` as this reply does. Send the
response as the same person who read the form — the replay asks again, and judges by its own
answer. A form that does not ask, and every form on the image, has no `roles` in either reply.

### The challenge (public)

On the image the proof-of-work challenge is on. An anonymous submission, the start of a
draft and a file offer each need a solved one. Somebody signed in skips it. Ask for one:

```bash
curl localhost:4380/f/contact-us/challenge
# → 200 {"algorithm":"SHA-256","salt":"…","challenge":"…","maxNumber":…,"signature":"…"}
```

Solve it with `@formancy/challenge`'s `solveChallenge`, and send the solution as base64 JSON
in `x-formancy-challenge`. Each solution is good for one anonymous write. A later save of a
draft stays bound to the draft's key; a file's bytes, to the offer.

### Submit (public)

The client must declare the schema hash it actually rendered, and — when nobody is signed
in — send back the token the form came with, and a solved challenge:

```bash
curl -X POST localhost:4380/f/contact-us/submissions \
  -H 'content-type: application/json' \
  -H 'x-formancy-schema-hash: 52b5…' \
  -H 'x-formancy-submission-token: 0193…a1.8f2c…' \
  -H 'x-formancy-challenge: c29sdmVk…' \
  -d '{"email":"someone@example.com"}'
# → 201 {"id":"0193…a1","data":{"email":"someone@example.com"}}
```

The response is stored under the token's id, and the database refuses that id twice. So the
same request again — the retry a dropped connection forces, a double press, a replay — is
answered, and nothing is stored, delivered or audited a second time
([0169](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0169-a-response-is-stored-once.md)):

```bash
# → 409 {"error":"submission_token_spent","id":"0193…a1","message":"This response has already been sent, and is stored. It was not stored again."}
```

Each refusal has its own `error`, and none of them spends the token or touches what the page
holds:

| Status | `error` | Means | What the page does |
| --- | --- | --- | --- |
| `400` | `submission_token_required` | An anonymous submission without the header | Send the token the form came with |
| `400` | `submission_token_invalid` | Forged, another form's, or signed under a key the server no longer has — `FORMANCY_AUTH_SECRET` changed, or was never set and the server restarted | Read the form again for a new token, and send the answers with it |
| `409` | `submission_token_spent` | This response is stored, as `id` | Say so. To send another response, read the form again |

`409` also means `FORM_VERSION_CHANGED`, so tell them apart by `error`. A refusal for
anything else — invalid answers, a stale hash, an unsolved challenge — leaves the token
unspent, so the same response can be sent again once it is fixed. Somebody signed in, or an
API key, may leave the header out and is stored under a fresh id, as before; a token they do
send is checked and spent like anybody else's.

What the token does **not** do: stop a script, which reads the form for one; bind the
version, which the schema hash does; or expire.

Three things happen that are easy to miss:

- The server **replays the engine** over your payload. Whatever you sent for a
  computed field is dropped and the value recomputed, and where it cannot be —
  an input it reads is missing — it is stored empty; fields the server
  evaluates as hidden are stripped. A client cannot smuggle data into a hidden
  branch, or a number into a calculated one.
- What is stored is that canonical result, bound to the exact schema version
  that produced it.
- An invalid submission comes back `422` with the *same* error shape the
  client's engine produces, so server errors render through the same code path
  as local ones.

A stale hash gets `409 FORM_VERSION_CHANGED` with the current schema attached,
so the client can re-render and keep what it can rather than guess why it was
refused.

### Drafts (public)

The server picks a draft's id and signs it; the key comes back once, with the token the
response is later sent with:

```bash
curl -X POST localhost:4380/f/contact-us/drafts \
  -H 'x-formancy-challenge: c29sdmVk…'
# → 201 {"draftId":"0193…d1","token":"5e0a…","submissionToken":"0193…d1.77b1…"}

curl -X PUT localhost:4380/f/contact-us/drafts/0193…d1 \
  -H 'x-formancy-draft-token: 5e0a…' \
  -H 'content-type: application/json' -d '{"email":"half-way@"}'

# → 200 {"version":1}

curl localhost:4380/f/contact-us/drafts/0193…d1 -H 'x-formancy-draft-token: 5e0a…'
# → {"outcome":"resumed",…,"data":{"email":"half-way@"},"submissionToken":"0193…d1.77b1…"}
```

A save holds the files its answers name, so the collector leaves them while the draft is kept, and
its answer adds `unknownFiles` naming any it named and could not hold — collected already, never
received. A draft is kept for `FORMANCY_DRAFT_LIFETIME_DAYS` after its last save, thirty unless set;
after that its resume is a `404` `unknown_draft`, and the draft sweeper, which runs hourly beside the
file collector, deletes it and releases its files
([0271](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).

A draft's `submissionToken` names the draft, and every resume hands back the same one —
**send that one, not the form's, once a draft has started.** Then a response whose answer was
lost and is sent again after a reload, from the resumed draft, is the same response, and is
stored once. See [Drafts](/docs/concepts/drafts/) for the rest.

Resuming a draft after the form was republished migrates it **lazily** — see
[Versioning](/docs/concepts/versioning/) for the severity rules.

### Submissions and export (management)

```bash
curl -H "authorization: Bearer $TOKEN" localhost:4380/f/contact-us/submissions
curl -H "authorization: Bearer $TOKEN" localhost:4380/f/contact-us/submissions/export.csv
```

The CSV unions its columns across every schema version the form has had, so
data outlives the field that collected it. Values that a spreadsheet would
execute as a formula are neutralised on the way out.

It downloads as the form's path and `-submissions.csv`. A path with anything in
it a quoted ASCII name cannot hold — a letter outside English, a line break, a
quote — is written into the header twice, readably with `_` in its place and exactly in `filename*`, as
RFC 6266 has it. `v0.4.0` and every release before it answered the export of a
path outside Latin-1, or with a control character in it, with a `500`
([0175](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0175-a-name-goes-into-a-header-encoded.md)).

### Machine access

```bash
curl -X POST localhost:4380/api-keys \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"name":"ci","role":"editor"}'
# → 201 {"id":"…","secret":"fmc_…"}
```

That response is the only time the secret exists in full: storage keeps a prefix
for lookup and a hash for verification. Present it as `x-formancy-api-key`.

### Users and keys after they exist

```bash
curl -H "authorization: Bearer $TOKEN" localhost:4380/users
curl -H "authorization: Bearer $TOKEN" localhost:4380/api-keys
```

A leaked key is revoked with `DELETE /api-keys/:id`. A compromised account is
disabled with `POST /users/:id/disable`, and enabled again with
`POST /users/:id/enable`. A password is replaced with `PUT /users/:id/password`
and `{ "password": "…" }`. Each of those is audited. The last enabled admin
cannot be disabled.

A revoked key and a disabled account stop working on the next request. So does
a session issued before a disable or a password change: the token is checked
against the user record, not only against its signature, and still lives
fifteen minutes. Rotating `FORMANCY_AUTH_SECRET` is no longer the only way to
end a session, and it still ends every draft and every form's submission token.

## Endpoint summary

| Method | Path | Plane | Permission |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | public | — |
| `POST` | `/users` | management | `user.create` |
| `GET` | `/users` | management | `user.create` |
| `POST` | `/users/:id/disable` | management | `user.create` |
| `POST` | `/users/:id/enable` | management | `user.create` |
| `PUT` | `/users/:id/password` | management | `user.create` |
| `GET` | `/audit` | management | `user.create` (100 entries, or `limit`, at most 500) |
| `POST` | `/api-keys` | management | `apiKey.create` |
| `GET` | `/api-keys` | management | `apiKey.create` |
| `DELETE` | `/api-keys/:id` | management | `apiKey.create` |
| `POST` | `/forms` | management | `form.publish` (optional `x-formancy-schema-hash`) |
| `POST` | `/forms/preview` | management | `form.publish` (as `/forms`, and publishes nothing) |
| `GET` | `/forms` | management | `form.read` |
| `GET` | `/f/:path/versions` | management | `form.read` |
| `GET` | `/f/:path/versions/:version` | management | `form.read` |
| `GET` | `/f/:path/submissions` | management | `submission.read` |
| `GET` | `/f/:path/submissions/export.csv` | management | `submission.export` |
| `GET` | `/f/:path/summary` | management | `submission.read` |
| `GET` | `/f/:path` | public | — (hands out a `submissionToken`) |
| `GET` | `/challenge` | management | `form.read` (`{ enabled }`) |
| `GET` | `/f/:path/challenge` | public | — (404 when `createApp` was given no `challengeSecret`; the image always has one) |
| `POST` | `/f/:path/submissions` | public | — (anonymous: `x-formancy-submission-token`, and a solved challenge when the challenge is on) |
| `POST` | `/f/:path/drafts` | public | — (same gate as submitting, the challenge among it; hands out a draft's key and its `submissionToken`) |
| `PUT` `GET` | `/f/:path/drafts/:draftId` | public | — (`x-formancy-draft-token`) |
| `POST` | `/f/:path/files` | public | — (same gate as submitting, the challenge among it) |
| `PUT` | `/f/:path/files/:fileId` | public | — (the address the offer returned) |
| `GET` | `/f/:path/files/:fileId` | management | `submission.read` |
| `PUT` `GET` | `/f/:path/examples` | management | `form.publish` |
| `PUT` | `/f/:path/access` | management | `form.publish` |
| `GET` | `/webhooks` | management | `form.publish` |
| `GET` | `/deliveries/dead` | management | `form.publish` |
| `POST` | `/deliveries/:id/replay` | management | `form.publish` |
| `GET` | `/model` | management | `form.publish` |
| `POST` | `/model/complete` | management | `form.publish` (ten a minute for each user or API key) |

### Reading submissions a page at a time

`GET /f/:path/submissions` with no parameters answers every submission of the form, newest first.
Ask for a page with `limit`, at most 1000, and follow `next` until it is `null`:

```bash
curl -H "authorization: Bearer $TOKEN" "$SERVER/f/contact-us/submissions?limit=100"
# → {"submissions":[…],"next":"2026-10-30T09:14:02.511Z_5f0c…"}
curl -H "authorization: Bearer $TOKEN" "$SERVER/f/contact-us/submissions?limit=100&after=2026-10-30T09%3A14%3A02.511Z_5f0c…"
```

Pass `next` back as it came. It names where the last page ended, so a response that arrives while
you page is not listed twice and nothing is skipped. A cursor that names no place is refused with
`400 bad_cursor`
([0222](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0222-submissions-are-listed-a-page-at-a-time.md)).

`GET /f/:path/summary` answers what the responses say together, so a client need not fetch every
one to count them. It gives one summary per version with responses, newest first: how many
answered each question, how many chose each option, a number's range and mean — as numbers, and
said, in `said`, as the form says a number: the range with every digit and the mean rounded to the
field's places, or two, in the separators of the document's language. Each version is counted
against its own document, in that document's language
([0223](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0223-responses-are-summarised-on-the-server.md)).

## Files

Uploads are off until `FORMANCY_FILES_DIR` names somewhere to put bytes. A form
with a file field still renders and still submits without it; the field says
plainly that there is nowhere to put one.

In a container that directory has to be a mounted volume, or the files
disappear on the next deploy — `compose.yaml` wires one up. [Files](/docs/concepts/files/)
covers the lifecycle, what is refused and where, and why a file is *claimed*
inside the submission's transaction rather than simply uploaded.

### Switching to an object store through compose

Both compose files pass the five `FORMANCY_S3_*` settings through, and both point
`FORMANCY_FILES_DIR` at their volume. Compose can blank a variable but not remove one, so
switching is the object-store block of `.env.example` uncommented — which blanks the
directory as well as naming the store:

```bash
FORMANCY_FILES_DIR=""
FORMANCY_S3_ENDPOINT=http://garage:3900
FORMANCY_S3_BUCKET=formancy
FORMANCY_S3_REGION=garage
FORMANCY_S3_ACCESS_KEY_ID=GK…
FORMANCY_S3_SECRET_ACCESS_KEY=…
```

The server reads the empty directory as unset and is left one store. Leave the first line
out and it is told about two, refuses to start, and compose restarts it into the same
refusal for as long as you let it.

:::caution[Needs v0.5.0 or newer]
`v0.4.0` and every image before it read `FORMANCY_FILES_DIR=""` as a directory: with the
endpoint set they refuse two stores, and without it they switch uploads on in the
container's working directory, which the image's user cannot write. `v0.5.0` reads the
empty string as unset.
:::

Neither compose file runs the store itself: a fresh Garage node accepts no data until a
layout is assigned, which is a few commands after it starts rather than anything compose
can declare. Moving existing files from the volume to the bucket is also yours to do — the
server looks for every file in the one store it has.

## The request log

The server writes a JSON line to standard output for every request — once it has been
answered, or once its client has gone without waiting for the answer — and one for every
error that answered a request. `docker compose logs server` reads them.

```json
{"time":"2026-10-10T14:48:53.098Z","level":"info","event":"request","reqId":"req-1","method":"POST","route":"/auth/login","status":401,"ms":45}
{"time":"2026-10-10T14:48:53.109Z","level":"info","event":"request","reqId":"req-2","method":"GET","route":"/f/:path","status":404,"ms":4}
{"time":"2026-10-10T14:48:53.119Z","level":"info","event":"request.refused","reqId":"req-3","method":"POST","route":"/auth/login","status":400,"kind":"FastifyError","code":"FST_ERR_CTP_INVALID_JSON_BODY"}
{"time":"2026-10-10T14:48:53.121Z","level":"info","event":"request","reqId":"req-3","method":"POST","route":"/auth/login","status":400,"ms":3}
```

- **`route`** is the route as the server registers it — `/f/:path/drafts/:draftId` — never
  the path that was asked for, so no form's path, draft's id or query string is in it. A path
  no route has gets a line without one.
- **`reqId`** is the id every [audit row](#the-audit-log) the request wrote carries — a
  publish's and a submission's included — so the two can be read together. It is a counter
  that starts again when the process does.
- **`level`** is `error` for a request answered with a 5xx, whether something was thrown or
  the route answered it so — a model's answer cut off, a list that could not vouch for an
  answer, no file store — and `info` otherwise.
- **An error** is `request.refused` at `info` when the client caused it (a 4xx) and
  `request.failed` at `error` when the server did (a 5xx), naming what was thrown by its
  class (`kind`) and its `code` — for a database error, PostgreSQL's SQLSTATE. A URL the
  server cannot decode is `FST_ERR_BAD_URL`, a path parameter too long for it
  `FST_ERR_MAX_PARAM_LENGTH`; both are refused before any route is found, so their lines name
  none.
- **A client that left** before its answer was sent — a browser closed during a model's turn —
  is `request.abandoned`, on its route and with how long it waited, and no status: none
  reached anybody.
- **A request that arrives while the server is shutting down** is refused with a `503` before
  it is routed, and its line has only its `reqId` and its status.
- **Other events** say something went wrong beside an answer: `audit.unwritten` (with the
  audit row's `action`), `upload.refused`, `scanner.unreachable`, `upload.unreleased`,
  `model.unreachable` (with the provider's status as `upstream`), `check.failed` (a [check](/docs/concepts/logic/#asking-somebody-else-check)
  of yours that threw, did not answer in time or is missing, by its name as `check`, or a response that would have asked too often), `outbox.failed`,
  `collector.failed`, `sweeper.failed`, `drafts.sweep.failed` (the [draft sweeper](#drafts-public)),
  `ratelimit.unanswered`, `ratelimit.answering` and
  `ratelimit.sweep.failed` (the [rate limits' counter](#more-than-one-replica)), and
  `database.notice` (by `code`, at `debug`). A warning from Fastify itself is `unlisted`.
  A `collector.failed` at every pass, every fifteen minutes, is most likely a file the store
  refuses to remove. Its `code`, where it has one, says why: `EACCES` is a directory the server
  may not write. `SELECT id, storage_key FROM files WHERE state = 'collecting'` names what a pass
  left: what it was refused, and what it did not reach.

**What is never written:** a request's body, its query string, its headers —
`Authorization`, cookies, `x-formancy-api-key`, the challenge, a draft's key, a response's
`x-formancy-submission-token` — a file's name,
an answer, a password, an email, and the words of any error: its message and its stack. A line
is assembled from the fields above and nothing else, each kept only when its value is the kind
that field holds, so none of those has anywhere to go
([0168](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0168-the-log-is-built-from-a-list-of-fields.md)).

That costs you something when a request fails. A `500` names the class of what was thrown and
the route, not the line of code or the sentence it said; a scanner or a model provider that
could not be reached is said to have failed, not why. And the log cannot say which form a line
was for — the audit log names a subject.

**The client is told less than the log.** A request that fails on the server is answered with its
status and nothing of what was thrown — not a database error's query or its parameters, not the
path a full disk could not write, not the error's code
([0172](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)):

```json
{"statusCode":500,"error":"Internal Server Error","message":"Internal Server Error"}
```

An error the server answers on purpose keeps its code: a sign-in that could not be counted is
`{"statusCode":503,"code":"RATE_LIMIT_UNAVAILABLE","error":"Service Unavailable","message":"Service Unavailable"}`.
A refusal, a 4xx, still says what to fix, and a route that answers a 5xx itself — `501` with
`uploads_unavailable` when there is no file store — keeps its own sentence. The reply carries no
request id, so when somebody reports a `500`, find its `request.failed` line by the route and the
time.

**A NUL character is refused, not failed on.** PostgreSQL holds no U+0000, so a request body with
one in any string or any member's name is answered `400` before any route runs — on a management
route, before a session is asked for, as a body that does not parse is — with the JSON Pointer to
where it sits:

```json
{"error":"nul_character","pointer":"/email","message":"The NUL character (U+0000) is in no string this server accepts, and this request's body has one at /email."}
```

One in an address — `%00` in a form's path — is answered as a name nothing has: `404` with
`unknown_form` for a path. Both are written at `info`, so nobody can fill the `error` lines with
them, and a file's bytes are not looked at
([0173](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)).

`FORMANCY_LOG_LEVEL` sets how much is written; `off` writes none of it. A few plain sentences
at startup — that the server is listening, which model it asks, that it generated an ephemeral
`FORMANCY_AUTH_SECRET` or `FORMANCY_CHALLENGE_SECRET` — are not part of the log and are written
whatever the level, and so is an error that stops the server.

## The audit log

Every publish, permission change, change to a form's examples, login (including
the failures), submission, **submission read and export** is recorded. `GET /audit` reads it back, newest
first, and needs an admin. Three things are not recorded: a user or an API key that is created, and a file that is downloaded.

The reads are the point: a log of mutations tells you who changed the form, not
who downloaded four thousand people's answers. What it never holds is the
answers themselves — identifiers and counts only, because a log read by more
people and kept longer than the data it describes should not be a second copy
of it.

A change of who may submit a form, `PUT /f/:path/access`, is `form.access.changed`, with
the access the change left and the access it found: `submit` and `allowedOrigins`,
beside `submitBefore` and `allowedOriginsBefore`. The route sets the whole of a form's
access, so a body without `allowedOrigins` turns the allowlist off, and the entry says
so. The allowlist is in words, because its two empties mean opposite things:
`no allowlist: any origin, or none sent` — a public form takes an anonymous response
from any site, and from a caller that sends no `Origin` — and
`empty allowlist: every anonymous response refused`; a list is `allowlist: ` and the
list as JSON. It is what an anonymous response to a public form is checked against: a
signed-in user or an API key is not checked against it, and a form whose `submit` is
`authenticated` takes no anonymous response at all. The entry commits with the change,
as a publish's does, so a change of access whose entry cannot be written is not made:
the request answers `500`, and a database role that cannot insert into `audit_log`
cannot change who may submit either. Through `0.15.0` the entry recorded a list left out as
`unchanged`, though the route cleared it, and was written after the change;
[`MIGRATIONS.md`](https://github.com/sharkysan/formancy.ai/blob/main/MIGRATIONS.md) says how to read
those.

The table is append-only, enforced by a trigger. **Give the application's
database role `INSERT` and `SELECT` on `audit_log` and nothing else**: the
trigger is the belt, the grant is the braces, and the grant is the part only
you can do. Each start of the server replaces this trigger, and the one that
keeps a published version from changing, in place, so a replica restarting
while others serve leaves neither missing at any moment. Through `0.15.0` each
start dropped the version's trigger and made it again, and from `0.2.0` this
one too, and a write arriving between the two was not refused. **During a
rolling upgrade, a replica of `0.15.0` or earlier still drops them as it
starts**, so each start of an old replica opens that moment again; upgrading
every replica together starts no old one.

```sql
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM formancy;
```

## A model for the builders

The builders can describe a form in words, ask for a language's missing messages and draft
examples, all through a model. A deployment can have its server hold that model, so the key
stays on the server and never reaches a browser
([0165](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0165-a-deployments-model-is-asked-through-its-server.md)).
It is off until you set all three:

```bash
FORMANCY_MODEL_PROVIDER=anthropic     # or openai, or xai
FORMANCY_MODEL_API_KEY=…              # that provider's key
FORMANCY_MODEL=claude-opus-5          # the model, as the provider names it
```

Claude is Anthropic's, through its own SDK; OpenAI's models and xAI's Grok go through
OpenAI's SDK, at each one's own address — xAI documents its API as compatible with OpenAI's
client. `claude-opus-5` is Anthropic's Opus as its model list named it on 2026-06-24; check
the provider's list before copying an id. With Anthropic the server asks for adaptive
thinking, so the model must have it: Claude Opus 4.6, Sonnet 4.6 or later.

**There is no default model**, on purpose. A default goes stale when the provider retires
it — every request then fails, after an upgrade you did not make — and which model runs is
what you pay for. A wrong or retired id is found at the first request, not at startup.

**What leaves, and where to.** With a model set, the server makes HTTPS requests to that
provider's API — `api.anthropic.com`, `api.openai.com` or `api.x.ai` — and nowhere else for
it. Each request carries the form it is about: the whole document, its rules included, when a
form is written or changed, and part of it and none of its rules when a language is
translated or examples are drafted — the
[agents guide](/docs/start/agents/#through-formancys-server-the-deployment-path) says which
part. Never a submission, unless somebody types one into an instruction. OpenAI and xAI are
asked not to store the request; what any provider keeps under its own terms is the
provider's. The admin says which provider and model a request goes to before anybody asks.

**What it answers.** `POST /model/complete` takes `{ "kind": …, "user": … }`, where `kind` is
`authoring`, `translation` or `scenarios` — the three requests the builders make — and
answers `{ "text": … }`, or `{ "declined": … }` when the provider refused. The server writes
the system part for each kind itself and never reads one from the request, which narrows the
endpoint to formancy's three kinds of request without closing it (below). It takes
`form.publish` — editors and admins, not viewers — ten requests a minute for each user or API key, and a
body cap of its own, which holds what the builders send about the largest form the server
publishes when its questions are about a sentence long; the translation of a form whose
questions are long and have many answers can be larger, and is refused with a `413`. Each
answer may be up to 64,000 tokens. When the browser goes away, even before its session was
checked, the server abandons the call to the provider. A failure is a `502` with a sentence
for the person: the key refused, the server being limited, the model refused, or unreachable.
`GET /model` says which provider and model, as `{ "provider": …, "model": … }`, and with both
`null` when there is none: no model is how a deployment ships, so it is answered with a `200`
rather than as a failure every sign-in would log in the browser's console. `v0.5.0` answered it
with a `404`, which a page of your own should still read as none while it may meet that server
([0183](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0183-no-model-is-an-answer.md)).
Asking `POST /model/complete` of a server with no model is a `404`.

**What it costs, and who can spend it.** Every editor and admin, and every API key with one
of those roles, can spend the key, within the limits above, counted once however many replicas
answer — and refused while the database cannot count them. Under formancy's briefing somebody can still ask the model for something else; the
endpoint is narrowed, not closed. Every request is in the audit log as `model.asked` — who,
which kind, the provider and model, how long the request was, how it ended and the
provider's status when it failed — never the text. There is no spending cap here; set one with
the provider.

**The providers' SDKs read the environment too.** Each adapter names the address, the
credential, the organisation and project, and the log level itself, so `ANTHROPIC_BASE_URL`,
`OPENAI_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, `OPENAI_ORG_ID`, `OPENAI_PROJECT_ID`,
`ANTHROPIC_LOG` and `OPENAI_LOG` change nothing. Nor does `ANTHROPIC_OPEN_TELEMETRY` or a
variable that begins with it: where you load a tracer into the server's process, Anthropic's SDK
records nothing in it, neither the form nor that it was asked. What an instrumentation of your own
records of the server is for you to look at. `ANTHROPIC_CUSTOM_HEADERS` and
`OPENAI_CUSTOM_HEADERS` would add headers to every request, and nothing undoes them, so the
server does not start with the one its provider's SDK reads set; xAI goes through OpenAI's.

Both compose files pass the three variables through when they are set.

:::caution[Needs v0.5.0 or newer]
`v0.4.0` and every image before it has no model and ignores all three variables.
:::

## The admin app

The server serves the admin at `/admin/`: the builder and a schema editor with live preview, publish,
version history, and the submissions with their CSV. `FORMANCY_ADMIN=off` serves none.

What you write in a form is in the page until you publish it. The bar and the list say which forms have changes that are
not published, and you are asked before you sign out or, by the browser, before the page is closed. A phone that puts
the browser away does not ask.

It is on the server's own origin, and keeps its session in that origin's `sessionStorage`. So do not
serve pages of your own from the same address: a script that ran in one could use the session. The
admin's own page runs no inline script, sends what it knows to its own server alone and cannot be
framed; the one thing it asks other hosts for is a picture a form names
([0291](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0291-the-server-serves-the-admin.md)).
Behind a proxy that serves formancy under a path, `/forms-app/` say, it is at `/forms-app/admin/`. To keep
it from the internet, have the proxy answer `/admin/` and the management routes for your own network only.

From a checkout, `pnpm --filter @formancy/admin dev` serves it on `:4382` instead, proxying `/api` to the
server, and draws a change as you save it.

When the server has [a model](#a-model-for-the-builders), the form's Build view draws the
prompt pane and its Languages view can ask for a language's missing messages, both through
the server. Once a form is published, Build lists [its examples](#a-forms-examples),
runs them after every edit as the publish will, saves a removal back to the server — after a
save that fails it says so and shows the server's list again — and —
with a model — drafts more from what you say the form should do; the prompt pane's review
names any example a model's edit would stop. The backend sets no CORS headers on purpose — cross-origin policy is
its own piece of work, and a permissive development default would outlive
development.
