# 0298 — A new form in the admin is named, starts from a template, and replaces no other

- **Status:** accepted; changed by [0317](0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md): the language is asked for first, and the templates are listed in it
- **Date:** 2026-12-25
- **Extends:** [0105](0105-templates-are-documents-with-examples.md), whose templates the admin did not know of, and
  [0092](0092-publishing-declares-what-it-opened.md), by what a publish declares that opened nothing
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/admin/src/new-form.test.tsx`, which begins a form in each way there is and holds that every
  template makes a valid document in every language it has. `packages/server-core/src/use-cases.test.ts`, *a form that is
  begun says that there is none, and is refused once there is*, and the same over HTTP in
  `packages/server/src/version-route.test.ts`. `scripts/admin-browser-test.mjs`, in `pnpm test:browser`, begins one from a
  template in Chromium. `packages/server/src/dockerfile.test.ts` holds that the image is built with what the admin needs.

## Context

A form began with a path typed into a box on the left. A path is the server's word for a form, and what came of it was
one question called Email. Eighteen forms that people use were in `templates/`, in English, German and French, on
the website and in the playground, and not in the one place where a form is made. And a form begun this way stood in no
list until it was published, so somebody who looked at another one had lost sight of it.

Whoever publishes a form for the first time has opened no version, and so declared none. Where somebody else had
published at that path meanwhile, theirs was replaced and neither was told. With a path everybody thought of alone it was
rare. With templates, whoever starts from the leave request gets the same address as whoever did so before.

## Decision

**"New form" is a page that asks what the form is called.** Its address follows the name, in small letters, digits and
hyphens, until somebody writes one. The server is asked whether it has a form there before one is begun, and one that
another form has is refused, with a button that opens that form.

**It starts from a template or from an empty form.** The template's words are in the language that is chosen, which
becomes the form's own, and the other languages stay in it.

**The document is written at the version this release speaks**, whatever version the template is written in. Each version
only adds, so it is valid there, and at an older one the builder would refuse what came since.

**A publish can say that there is no form yet**: `x-formancy-schema-hash: none`. It is refused with
`FORM_VERSION_CHANGED` once there is another, as a version that has been replaced is; the very document that is there is
answered with its version, as it is to any publish. The admin says one or the other at every
publish. A script that says nothing publishes over what is there, as before.

**A form that is begun is in the list**, marked as new, and over it stands what its template says to adapt. Until it is
published it can be given another address or thrown away.

## Consequences

**The templates are in the image**, their catalogue in the page, and each document in a file of its own that is fetched
when a form is begun from it.

**The titles of the templates are English in the admin**, as the admin is. Only the form is in the language chosen.

**An address is narrower here than in the API**, which takes any string. A form made there with another keeps it, and is
in the list as any other.

**The list has the name a form was begun with** until it is published, whatever its title has become since.

**A form that is begun is in the page alone.** Loading the page again loses it, as it does everything unpublished.

**What a template's examples check is not taken along.** Examples are kept beside a form the server has
([0166](0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)), and this one it has not.

**An older server refuses `none` for a form it does not have**, since to it that is a version it never published. The
admin comes with its server, so the two are of one release.

## Alternatives considered

**A gallery with pictures.** Prettier, and a picture of a form says less of it than its name.

**The address from a random word.** Nobody would have to think of one, and nobody could read it.

**Asking the server for the form just before the publish.** It leaves the moment between the two, in which the other
one comes.
