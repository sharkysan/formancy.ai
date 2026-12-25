# 0265 — The playground is viewed as somebody, and another viewer is another pair of engines

- **Status:** accepted; the pair of engines superseded in part by
  [0308](0308-the-playground-draws-one-form-and-a-switch-says-with-what.md), since there is one form and one engine
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Supersedes in part:** [0261](0261-a-rule-can-ask-who-is-filling-the-form-in.md)'s *the
  playground's starter form does not demonstrate it*
- **Verified by:**
  - **`apps/playground/src/starter.test.ts`**, *demonstrates a rule asking who is filling it in,
    which every viewer the playground offers sees differently*: it opens the starter once for each
    viewer `VIEWERS` offers, with that viewer's own capabilities, and compares every top-level
    field's `visible`, `required`, `disabled` and `withdrawn`, and requires the first viewer to hold
    no role. It failed before the starter had
    the internal note and its rules, both viewers shown the same form, so a rule asking for a role
    the switch does not offer fails it as well.
  - **`apps/playground/src/viewer-switch.test.tsx`**, in both previews by role and accessible name:
    *opens as nobody, and shows a reviewer the internal note, required, in both renderers* failed
    with the Angular engine built for nobody whatever the switch said; *and switched back, hides it
    again, keeping what was typed elsewhere both ways and not the note* failed with the switch
    setting the viewer without carrying the answers, and its last step, the note empty after a
    round trip, with `clearOnHide: false` on the note; *is the viewer the rules tab explains with*,
    in the React and the Angular builder, failed in both with the switch reaching the engines and
    the rules tab still capturing a source of its own, *Hidden now.* beside a form showing the note;
    *is named, and next in the keyboard order after Read-only* failed before the switch existed,
    and only then; *carries nothing it opened with into a form the Language switch opens later*
    failed with what a switch carried kept by the document's text, First name back as *Ada* where
    *Grace* had been typed and Last name empty; and *says beside it which panes follow it, in the
    form's language* failed before the hint existed.
  - **`apps/playground/src/form-previews.test.ts`**, the hook without the page: *carries nothing a
    viewer switch opened with* into a form the Language switch opens later, and into the same
    document opened again, and *carries nothing a read-only round trip opened with* into a later
    language, each failed on the hook as it came out of `app.tsx`, the answers kept by the document;
    *keeps a record opened read-only, read-only, when the Language switch opens it again* failed with
    what is carried dropped on every change of language; and *keeps a reviewer's note through nobody
    in a record opened read-only, hidden but held* failed with the switch opening editable engines.
  - **`scripts/viewer-browser-test.mjs`**, in `pnpm test:browser`, at 320×720: the switch and its
    label lie inside the form pane, its select shows all of the viewer it names, ArrowDown chooses
    the reviewer, both previews draw the note with `aria-required`, and ArrowUp takes it away. The
    width check failed with the select under the header's `switcher` class, which drew "Nobody, with
    no role" in 40 of the 120 pixels it needs; the keyboard checks failed with the select's change
    handler emptied. The hint describing the select is held inside the pane too, which failed with
    the select described by nothing, and the keyboard is held to stay in the select while both
    previews are built again, unhelped, which failed with the switches keyed on the viewer, the focus
    then on the page's body.
  - **`apps/playground/src/editor-pane.test.tsx`**, *opens for a visitor holding no role*, unchanged:
    a document pasted into the playground calling `hasRole` still opens for nobody.
  - **`apps/docs/src/size.test.ts`**, which holds every file here under its 600 lines.

## Context

`hasRole("reviewer")` arrived in 0261 with the playground saying no role, and nothing more: a
document pasted into it opened for a visitor holding none, and the starter called it nowhere. 0261
gave three reasons. The starter was at its line budget; a role rule on one of its fields would hide
or disable that field for every visitor and take away what it already showed; and a switch beside
Read-only would add a dimension to the form pane's reopening, need the viewer threaded to the rules
tab, and add a control the browser gate measures at four widths. Meanwhile a feature is demonstrated,
not only documented, and a rule asking who is filling the form in was the one kind of rule in the
format a visitor could not see react to anything.

The engine draws the roles once a pass, frozen, and has no call to be told they changed. 0261 asks
a host to keep `roles()` answering for the engine's life, closing over the list the session started
with, and to build a new engine when the viewer changes. `@formancy/core` measured 19.859 of its
20 kB brotli, with a change still planned inside the budget. And the rules tab explains with the
capabilities its host hands it, so a host handing it a source other than the engine's explains
another viewer's form beside the one on screen (0261's costs).

## Decision

**The starter asks who is filling it in.** `internalNote`, a text area under the intro, is visible
and required while `hasRole("reviewer")`, so a visitor opening the playground sees the form it always
showed, and nothing they see is taken away for anybody.

**The form pane is viewed as somebody.** *Viewing as*, a select beside Read-only, offers *Nobody,
with no role*, which the page opens as, and *A reviewer*. Each viewer is one capabilities source,
made once in `demo-capabilities.ts` as `VIEWERS`, its `roles()` closing over a list that never
changes.

**Another viewer is another pair of engines, with the answers each held.** Choosing one builds the
React and the Angular engine again through the same reopening Read-only uses (0258), for the new
viewer and read-only or not as it was. The Angular pane is handed its new engine as it is handed
every new one, as a new application, since its engine arrives through the injector. No engine is
told anything, and no `roles()` reads the page's state.

**What a switch carries is for the engines it opens.** The answers a reopening carries, for
Read-only or another viewer, seed the pair it builds and no later one: another document, even the
same text opened again, is a new form to edit (0258), and another language empties a form being
filled in, as the Language switch always has. A record opened read-only keeps its answers in another
language, since nothing can have been typed into it.

**The rules tab explains with the capabilities the form was built with.** The builder pane is handed
the React engine and its capabilities as one value, `FormPreview`, rather than reading a source of
its own, so both builders' overviews explain the viewer the form beside them shows.

**How the previews are opened is a hook of its own**, `useFormPreviews` in `form-previews.ts`: the
document, the language, the viewer, Read-only and the answers carried change together and for one
reason, and what a reopening carries is tested there without the page. The two switches are
`FormSwitches`, in `form-switches.tsx`, with a line under them saying which panes follow the viewer,
as the select's description, in the form's language.

## Consequences

**What it buys.** A visitor sees a rule answer for somebody else, in both renderers at once, and the
rules tab says why for the same viewer. And the page's code is the pattern 0261 tells a host to
follow, in a place a host reads for it: a list a source closes over, and a new engine when the
viewer changes.

**What it costs.**

- **A switch is a rebuild.** Everything the engines held beyond the answers goes: which fields were
  touched and the errors shown on them, an open check-answers step and the Angular application with
  its focus. A suggestion already written is carried as an answer, as a form handed a record keeps
  one, so a day suggested for *Wanted by* stays that day.
- **In a form being filled in, what a reviewer typed in the note goes on the way back**, as any
  answer a hiding clears does ([0013](0013-hidden-field-semantics.md), SAFETY-ANALYSIS A4), and a
  visitor switching back to a reviewer finds the note empty. The starter's comment says so, rather
  than the page keeping the note somewhere the engine does not. A record opened read-only clears
  nothing (0258): there the note survives a round trip through nobody, hidden, and the engine still
  holds it, so the Engine pane shows it among the answers while the form is viewed as nobody.
- **Only the form pane, the Engine pane and the rules tab follow it**, and the line under the switch
  says so. The builders' translation previews, the scenarios panel, the prompt pane's checks and the
  authoring loop say no role, as 0261 decided for what checks or shows a document with nobody behind
  it. An example about the reviewer's note cannot pass in the playground's scenarios panel while the
  rules tab, viewed as a reviewer, says the note is required.
- **The viewer is the page's, not the document's.** It stays when another demo is opened, the JSON
  is edited or the language changes, each of which opens new engines for the same viewer, and with
  nothing a switch carried. As this was first written, a switch's answers were kept by the
  document's text and came back on every later rebuild over that text — the Language switch, a demo
  opened and the starter again, an undo to the same text — over whatever had been typed since. The
  fault was 0258's Read-only round trip's, which kept them the same way; the switch put it on the path
  every visitor takes, and review found it.
- **`starter.ts` is within ten lines of the 600 `size.test.ts` allows**, measured 2026-12-16. The
  next addition splits it, its layout or its rules. `app.tsx`, which was as near, gave how the
  previews are opened to `form-previews.ts` and the switches to `form-switches.tsx`.
- **The browser gate opens the playground once more**, at 320 pixels, and presses keys in it. And
  one of its checks read the starter's layout by position: the drop between two stacked fields
  expected their section at layout path `'1'`, and the note placed above the section moved it to
  `'2'` with the gap still the section's. `arrange-browser-test.mjs` now reads the section's path
  from the page.

**What it does not do.**

- **It is not access control, and says so.** The note is hidden from a visitor viewing as nobody,
  and a stored note still reaches whoever's browser opens the record (0261).
- **It changes no engine.** `@formancy/core` is as it was; an engine whose viewer can change while
  it lives would be a decision about every capability, not this page's.
- **It announces nothing.** No live region says the note appeared: it follows a choice the visitor
  made in the select, the keyboard stays there, and the note is drawn below it, under the form's
  intro.

## Alternatives considered

**An engine call to change the roles**, `setCapabilities` or a refresh. Core has no such call, and
its budget had 0.141 kB left. It would also make *one pass judges one viewer* a question of which
pass, for every capability, where 0261 chose a new engine and a host closing over its list.

**A `roles()` reading the switch's state.** The engine draws the roles at the start of a pass, so a
change would show at the next keystroke, and each engine and the rules tab would show whichever
viewer its last pass drew: the form for one viewer, the explanation for another.

**A new engine with nothing in it.** Simpler, and a switch that wiped what the visitor had typed to
show them one field would look like a reset rather than another person.

**A role rule on a field the starter already has**, 0261's worry. It would hide or disable that
field for nobody, the viewer every visitor starts as, and take away what it shows; a field of its
own takes nothing away.

**The switch in the header, beside Demo, Language and Theme.** Those change which document is open
and how the page reads. The viewer is how the previews are opened, as Read-only is, and belongs
over the form it changes; on a phone a fourth header control is one more line before the form, and
the header's narrow-screen rules squeeze a select to share a line, which is what drew "Nobod" here.

**Keying the React form on the viewer**, as it is keyed on Read-only, to mount it afresh. The
provider takes a swapped engine, as it does when the language changes, and the React pane draws the
reviewer's form without it.
