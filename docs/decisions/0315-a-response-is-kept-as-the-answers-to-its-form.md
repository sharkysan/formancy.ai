# 0315 — A response is kept as the answers to its form

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server-core/src/kept-answers.test.ts`, what is stored of a response and of a file, and
  `packages/server/src/draft-access.test.ts`, who may begin a draft and who may save it. Each case failed on the code before but for the two that hold what is
  kept as it was.

## Context

Whoever reads a stored response takes it for what somebody answered to the form: the admin, an export, a webhook's receiver, an agent. The engine
judges each field of the form. It says nothing of what stands beside them, and of a file it judges what the response says, which is a name, a size, a
kind and where the bytes are.

## Decision

- **Only answers to the form's fields are kept**, in the response, in its groups and in its rows. The rest is left out before the response is judged, so
  that the engine, the storage, a webhook and the reply hold the same. **The reply names it**, `leftOut: ["utm", "people[0].note"]`, the first twenty.
  Two names are formancy's own and stay: a row's `_id`, and `__orphaned`, in which a draft keeps an answer whose question is gone
  ([0027](0027-lazy-draft-migration.md)).
- **A file is kept as it was uploaded.** Its name, size, kind and storage key are the server's record of it, put in before the response is judged, so
  that what is judged is what is kept. The field it is named in refuses it by that record, with `accept` or `maxFileSize`. A response names at most 1000
  files, as many as a field can be made to hold, since each is a question to the storage; one with more is refused, with `maxItems` at `_files`. On a page the
  answers walk past, which is not kept and whose answers the rules read, a file nobody uploaded is not there for them.
- **A draft is begun by whoever may send the form**, by the rule a response is held to
  ([0044](0044-access-outside-the-document.md)). Anybody else is answered `403 forbidden`. Saving and resuming one ask for its key, as before: a session
  lasts a quarter of an hour and a form may take longer, and what is written meanwhile is not to be lost for it.

## Consequences

A host that put something of its own into the response, where it came from for one, finds it gone. It wants a field. That can be one the layout does
not show.

A page that sends an answer under a wrong key is told so in the reply, with a `201`, and has to look. Where it does not, the answer is lost, which it
was not when it was stored under the key it came with. A computed field's value that a browser sends is replaced and not named.

A rule that reads something in a group that no field holds, `has(address.utm)`, finds it in a browser whose host put it there, and not on the server.

What a draft saves is not cut down. It may have been begun on an older version of the form, whose questions the server would not know, and no answer of
somebody's is dropped. What stands under `__orphaned` in a response is as it was sent, and nothing looks at it but for how deep it is nested, with or without a draft.

## Alternatives considered

**Refuse a response with a key there is no field for.** Safer for an answer under a wrong key, and it would stand in the way of somebody who has filled
a form in, for a thing no field shows and they can do nothing about: a draft's data may hold such a key from years ago.

**Keep the field with the file's record and compare.** It would refuse a file offered for one field and moved to another that takes it as well. What
matters is that the field takes it.
