# 0317 — A new form asks for its language first, and what is to do in it stands apart from what is good to know

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Changes:** [0298](0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md): the language was asked for once a template was chosen, and
  the templates to choose from stood there in English.
- **Verified by:** `apps/admin/src/new-form.test.tsx`: the language is the first thing asked, an empty form has it too, the templates are listed in it, what
  is to do and what is good to know are two lists in it, and every template says both in each language it has. `translations-pane.test` in
  `@formancy/builder-react` and `@formancy/builder-angular`: the preview takes the theme a host names and the author's arrangement, and the form's own
  language stands in the table once. `scripts/translated-preview-browser-test.mjs`: the preview can be read on the ground it stands on, in every theme the
  playground offers.

## Context

Whoever makes a German form looked for theirs among eighteen English names, chose one, and was asked then in which language they want it. Whoever began
with an empty form was not asked, and had an English question over an English button.

Over the form stood "Before you publish" and one list: what has to be done, what the template does not do, and sentences for a developer, in English. Of
an empty form it stood there with nothing under it.

And a form was dressed in every view of the admin but one: where it is translated it had no theme, no sections, and its labels stood against their boxes.
Beside it the form's own language stood in a table next to itself, each sentence twice.

## Decision

- **A new form asks for its language first**, and begins with the browser's where the templates have it. What follows is in it: the templates' names and what
  each is for, the name a form gets, its own language, and the one question of an empty form.
- **A template says what is to do and what is good to know apart**, `toDo` and `goodToKnow` in `templates/catalog.json`, each in English, German and French.
  What is to do stands over the form until it is published. What is good to know is folded away under it. Where nothing is to do, nothing is said to be.
- **A translation is previewed in the theme the host names**, `previewTheme` on the translations pane of both builders, and in its author's arrangement. The
  form's own language has one column.

## Consequences

The admin's own words stay English, so that a German form is begun on a page of two languages. Each part says which it is in, for a screen reader.

A template that is added needs its notes in three languages. A test fails for one that has them in fewer.

Whoever reads `adaptBeforeUse` from the catalogue finds it no more. It is a file of the repository and no part of a package.

What is to do can not be ticked off. It is one or two things, and the list goes when the form is published.

A host that names no theme for the preview has it undressed, as before.

## Alternatives considered

**The language of the admin for the templates' names.** It would be one language on the page. The admin has only English, and the templates are looked
for by whoever knows what such a form is called where they work.

**The notes in English only.** What has to be done about data protection is read by whoever writes the form, in the language they write it in.
