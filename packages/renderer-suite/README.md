<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/renderer-suite

Not published. What formancy's own renderers are tested with, beside the suite of `@formancy/conformance` that anybody can
run.

`createPageDriver` drives a form drawn in a page: it finds a control by its accessible name and role, fills it, presses
the form's buttons by the words they are drawn with, and reads back what a person would see. A renderer gives it two
things, how it draws a form and how to wait until something done to the page is drawn
([0300](../../docs/decisions/0300-the-renderers-are-driven-by-one-driver.md)).
