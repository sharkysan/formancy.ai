<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/renderer-suite

Not published. What formancy's own renderers are tested with, beside the suite of `@formancy/conformance` that anybody can
run.

`createPageDriver` drives a form drawn in a page: it finds a control by its accessible name and role, fills it, presses
the form's buttons by the words they are drawn with, and reads back what a person would see. A renderer gives it two
things, how it draws a form and how to wait until something done to the page is drawn
([0300](../../docs/decisions/0300-the-renderers-are-driven-by-one-driver.md)).

`describeBehaviours` is what a form does with somebody at it that a fixture has no words for: files on their way, a signature
drawn, a caret in formatted text, a key at a time in a number, a list from a source, where the focus goes. The same cases for each
renderer
([0303](../../docs/decisions/0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md)).

A new behaviour of a form gets its case here, in the file of its subject under `src/behaviours`, or in a new one that `index.ts`
runs. A case goes into a renderer only where it is about that renderer. The renderers read this package as it was built, so run
`pnpm --filter @formancy/renderer-suite build` after a change, then the renderer's `behaviours.test.ts`.
