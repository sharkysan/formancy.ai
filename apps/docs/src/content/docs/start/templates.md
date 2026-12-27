---
title: Starter templates
description: Import reusable HR, sales, service, event, operations and healthcare administration forms, with translated text and executable examples.
---

Start with a working form, then adapt its questions and rules to your process.
The [template collection](https://github.com/sharkysan/formancy.ai/tree/main/templates)
contains plain formancy JSON documents, fictional sample answers and executable
behaviour cases. The repository's Apache-2.0 licence applies.

| Area | Templates |
| --- | --- |
| HR | Job application (a wizard, one page per step), employee onboarding, leave request |
| Sales | Sales enquiry, quotation request, customer onboarding |
| Customer service | Support request, complaint, satisfaction survey |
| Events | Registration, speaker submission, feedback |
| Operations | Expense claim, purchase request, equipment inspection |
| Healthcare administration | Appointment request, patient registration, referral intake |

## Open and adapt a template

Open [Templates](https://formancy.ai/templates/) to search, filter by area and
preview a form in English, Swiss High German or French. **Download JSON** gives
you the importable document directly. **Use template** opens the selected form
and language in the playground, where **Build** edits it and **Schema** exposes
the JSON. The form starts blank. The playground also lists the collection
in its **Demo** selector.

The job application is the collection's wizard: its questions are on pages, so a person
answers it a step at a time and Next checks only the step they are on, while its layout
still arranges each step's questions into sections. Pages hold no data, so its sample
answers and behaviour cases are the same as a one-page form's would be.

For a direct import, use the complete `*.form.json` document as the engine's
`schema` or the builder session's starting document. The
[React](/docs/start/react/), [Angular](/docs/start/angular/) and [Vue](/docs/start/vue/) quickstarts show
the integration. Validate the JSON before constructing an engine, and choose a
new form `id` for each independent form you create.

These documents use spec version 2, and the leave request and the patient registration version 5, which needs `0.8.0`. No required external uploader,
options source, named API check or AI provider is involved. The expense claim
and purchase request cover one item per submission; document fields accept
references rather than uploads. The purchase total is an estimate excluding
tax, currency conversion and invoice rounding.

## What is translated

Every authored field label, option, instruction and section heading has an
English (`en`), German (`de`) and French (`fr`) message. Choose the engine locale
to resolve them. The catalogue also supplies each template's title, its summary, what is to do
before it is used and what is good to know, in the same three languages. The schema's plain `title`, the builder interface and the renderers'
error-code display are separate from these message catalogues.

## Examples that can be run

Each form has a `*.sample.json` containing fictional answers and a
`*.scenarios.json` describing changes to those answers and expected results.
Samples are for local evaluation, not production defaults or submission API
envelopes. The playground never loads them as answers. Its builders run each
template's scenarios from its sample in the **Scenarios** panel, so a rule edited
in the builder that breaks one is named there.

The tests run each sample and scenario through the engine in client and server
modes. They verify conditional required fields, answers cleared when a branch
is hidden, invalid inputs, date ordering and calculated values where applicable.
Patient registration uses `today()` for birth-date validation; the host must
supply the chosen local date and replay the same capabilities on the server.

```bash
pnpm --filter @formancy/docs exec vitest run src/templates.test.ts
pnpm --filter @formancy/playground exec vitest run src/templates.test.tsx src/demos.test.ts
```

## Use AI to customise the starting point

Give a [coding agent](/docs/start/agents/) the template, its sample and the
`toDo` and `goodToKnow` notes in the catalogue, what is still to do in it and what it
does and does not do, each in English, German and French. Ask it to preserve existing field keys,
update every language and add scenarios for its new rules. Run `validate_form`
and `diff_forms`, then review the proposed change before publishing.

These are general-purpose starting points. What is to do in one names
the choices that are yours, such as leave categories, event formats and
approval processes. Healthcare entries cover administration only; their
executable examples do not establish clinical or legal suitability.
