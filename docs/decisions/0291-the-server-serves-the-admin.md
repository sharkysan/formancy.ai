# 0291 — The server serves the admin, at `/admin/`, unless it is told not to

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server/src/admin-files.test.ts` — the page and each kind of file by its
  type, `/admin` sent on to `/admin/`, nothing outside the admin's own files whatever an address
  spells, the policy, what is asked for again after an update, and `FORMANCY_ADMIN`.
  `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, opens it in Chromium from the server's own
  app: signs in, publishes, edits the JSON, takes a response, saves the CSV, and fails if the policy
  refuses anything or another host is asked. `dockerfile.test.ts` holds that the image is built with
  every package the admin needs, and CI's `container` job asks the image for it.

## Context

The image was an API. The admin, where a form is built and its answers are read, existed as a
development server in a checkout: `pnpm --filter @formancy/admin dev`, with a proxy to the API. So
somebody who ran the published image, which needs no checkout by design
([0063](0063-a-compose-file-for-the-published-image.md)), had a form platform and no way to open it.
They could sign in with `curl`.

## Decision

**The image carries the admin's build beside the server, and the server serves it at `/admin/`.** One
container, one port, one origin. `createApp` takes the directory as `adminDirectory`, and `main.ts`
passes the one beside `dist` where there is one. The npm package carries none.

**It is on unless `FORMANCY_ADMIN` is `off`.** Any other value but `on` stops the server, `false`
included, which would otherwise have left on what whoever wrote it believed was off.

**The files are listed once, at the start, and a request is looked up in that list.** No address is
made into a path, so there is none to climb out of. A file of a kind the server has no content type
for stops it.

**The page has a policy of its own.** Its own scripts and no inline one, no `eval`, its own server and
no other, no frame. The server's answers say `nosniff`, but for what Fastify refuses before it, so that a script of its own is what the
server calls one. It admits what Monaco was measured to need on the website
([0234](0234-the-website-is-served-under-a-policy-for-each-section.md)): styles it writes as it
draws, its icon face as a `data:` address, workers from `blob:` ones. Pictures are admitted from any
`https:` address, since a form's choices may carry them and the preview shows the form as it will be.

**Every address the build holds is relative**, to its own files and to the API one step up. A proxy
that serves formancy under a path of its own serves the admin there too, with nothing to configure.

## Consequences

**The admin and the public plane are one origin.** The admin keeps its session in that origin's
`sessionStorage`, so a script that ran on it could take the session. Nothing else the server answers is
a page: it answers JSON and CSV, and an uploaded file as an attachment under a policy that runs nothing
([0055](0055-files-are-claimed.md)). A host that serves pages of its own from the same origin puts
them beside the session, and is better given another name.

**A login page is on the internet wherever the server is.** The login itself was there already, with
its limit of attempts, and its address was in the guide. A deployment that wants neither puts `/admin/`
and the management routes behind its proxy, or sets `FORMANCY_ADMIN=off` for the page.

**The image is 344 MB where it was 324**, measured on this change against `v0.16.2`. Nearly all of
it is Monaco, copied whole ([0154](0154-the-website-makes-no-request-to-any-other-site.md)) for an
editor that edits JSON. And Monaco brings DOMPurify 3.4.17, which has two open advisories: ways round an
option Monaco nowhere sets. They were in the repository and are now in what is shipped, which
[`SOUP-DECLARATION.md`](../regulatory/SOUP-DECLARATION.md) says.

**The image hands out what others wrote, so it carries their licences**: `licences.txt` for the scripts,
`licences-of-the-faces.txt` for the fonts, and Monaco's beside Monaco. The browser check looks for each thing the
admin's manifest names.

**The admin is served uncompressed.** Its script is about a megabyte. A proxy in front compresses it,
as it does the API's answers.

**An update shows at the next load.** The page is asked for again each time and answered `304` while
it is the same, a proxy's compressed copy included; the scripts it names are kept for a year, because their
names change with their content. A file that cannot be read is an error without either header, so that nobody
keeps it.

## Alternatives considered

**An image of its own for the admin.** The API would stay as small as it was, and everybody who wants
to use the product runs two containers and a proxy that joins them, or a CORS policy the server has on
purpose never had.

**`@fastify/static`.** Good, and a dependency with several of its own in a server a manufacturer assesses
part by part, for looking up a name in a list.

**Off unless asked for.** Safer by habit. The first thing anybody does with the image would be to find
out why there is nothing to open. What the page can do could be done before by whoever knew the routes: it
adds its own files, which anybody may fetch, without a login and outside the limits on attempts.
