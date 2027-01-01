# Changelog

All notable changes to formancy. Every package moves on one version number; the
spec version inside a form document is a separate line, and a change to it is
called out explicitly. See [`MIGRATIONS.md`](./MIGRATIONS.md).

Loosely [Keep a Changelog](https://keepachangelog.com), with reasons attached —
a line that says only *what* changed is rarely the line you need six months
later.

## Unreleased

- **Fixed: while the shared rate-limit counter cannot answer, a public limit is counted in this process instead of being dropped.** Through 0.21.0 every public-plane limit skipped the count on a store error, so a flood that slowed the database past the one-second bound switched the limit off — the load the limit exists for. Forms stay reachable; the budget stays. The fallback is per app instance — one process of the image — so several replicas each have their own. The local window starts empty, so a client that already spent the shared budget may spend it again until that window ends. `ratelimit.unanswered` still says once that the shared count is gone. Login and the model route still refuse with `503`. `GET /f/:path` is still unlimited.
- **Breaking, if you run the server with Compose or serve public forms: the proof-of-work challenge is on for a start of the image.** Through 0.21.0 it was off unless `FORMANCY_CHALLENGE_SECRET` was set, and anonymous submissions, drafts, challenges and file offers were defended by the rate limits, an optional origin allowlist and a body cap. Both compose files now refuse to start without the secret, as they refuse without the signing key. A start of the image without it — `pnpm --filter @formancy/server dev` — generates an ephemeral one, warns, and the challenge is on; a restart asks everybody filling in a form to solve a new puzzle. Set the secret in `.env` as you set `FORMANCY_AUTH_SECRET`. A host that embeds `createApp` and whose forms all require a session may still leave `challengeSecret` out. The admin says whether the challenge is on.
- **Breaking, if you call the public plane anonymously while the challenge is on: the start of a draft and a file offer each need a solved challenge, as a submission does.** Through 0.21.0 the challenge was asked only of `POST /f/:path/submissions`, so a script could fill the drafts table and the file store without solving one. Each solution is good for one anonymous write. A later save or read of a draft stays bound to the draft's key; a file's bytes, to the offer. Somebody signed in still skips the challenge.
- **Added: an admin can list and revoke API keys, list and disable user accounts, re-enable them, and change a password.** Until now those were SQL, and a leaked key stayed valid until somebody wrote the table. Each mutation is audited. A revoked key and a disabled account stop working on the next request. A session is checked against the user record after its signature: the role is the one the account has now, a disabled or missing account is nobody, and a password change or a disable ends the sessions issued before it. A login puts the credentials version of the snapshot whose password it verified into the token, so a password change while that login is in flight cannot mint a session that survives the change. The token still lives fifteen minutes. Rotating `FORMANCY_AUTH_SECRET` still ends every session, and every draft and submission token with them; it is no longer the only way to end a compromised session, and it never ended an API key.
- **Fixed, on formancy.ai: an address of a paid module without its slash, with something after a `?`, leads to the page.** `/data/demo?lang=en` was a 404, and so was a link a newsletter hangs a parameter on; so were `/data/examples?…`, `/report?…` and `/health?…`. What follows the `?` is kept.
- **Fixed, on formancy.ai: the demonstrations of the paid modules open in English from its pages**, which are in English alone. With a German browser the live demo of Formancy Data, the Studio of Formancy Report and the demo of Formancy Health opened in German. The links say `?lang=en`, which the three take before the browser's language.
- **Added, on formancy.ai: links to the demo "From order to invoice"**, from the landing page's opening and from the product pages of Formancy Data and Formancy Report. It does with a real database what the opening shows with two mock-ups: an order that is changed becomes a printed invoice.
- **Changed, on formancy.ai: Formancy Report's product page names 0.7.0**, released on 2026-12-30, which reads from a Formancy Data 0.10.0 server where 0.6.0 asked for 0.8.0.
- **Changed, on formancy.ai: the privacy notice names Formancy Report's demo "From order to invoice"**, which the notice left out while it said that Report's demonstration sends and keeps nothing. That is so of the Studio. The demo signs in to the live demo of Formancy Data, sends what is typed there, and keeps in the
  browser's session storage, until the tab is closed, that a copy was opened, the invoices made and the year's figures before them. Read in its code at 0.6.0 and tried on the live site on 2026-12-30.
- **Changed, on formancy.ai: the product pages of Formancy Report and Formancy Data name 0.6.0 and 0.10.0**, released on 2026-12-29 and 2026-12-30, and every sentence of the two was read against a release's tag, Data's at 0.9.1 and what 0.10.0 changed after it. New on them: an address that stands in an envelope's window and an account changed
  once, for Report; forms in a Vue application, a list that is counted and one form in several languages, for Data. The landing page and the README name Vue for Data too. Some sentences said more than the module does and are put right: a form over a database changes a record only where the row has a version, lists and tabs are drawn by the application and not by a package,
  and the server refuses what a change breaks in the form's own table. *What teams use it for* is *What it is for* on all three pages, since no team is known here to use one yet.

## 0.21.0 — 2026-12-29

**A minor release; the spec version stays 7.** It is about what somebody types: a number with a decimal comma, Enter, and a name in a list that is searched for. In each, the form could hold something else than what was typed, and say nothing. No package, route or table is new,
nothing stored converts, no form `0.20.0` took is refused, and the server does what it did. It is a minor release because a number field is another box than it was, and because Enter sends a form it did not send, each marked **Breaking** below. A host on
`^0.20.0` keeps `0.20.0` until it moves to `^0.21.0`.

- **Whoever has collected numbers from people who write a decimal comma: look at them.** `500,50` was stored as 50050 in a Chrome set to English, **and in a German one on a Windows set to Switzerland**, whose region writes a point. Nothing in the response says so, and no upgrade mends it. The same goes for the numbers of a form that was built so, where `0,5` is a 5.
- **Whoever has put our form in a `<form>`: Enter sends it now**, or goes to its next page. Take the `<form>` away where codes are read in with a scanner that ends each with Enter.
- **Whoever runs the server**: set `FORMANCY_VERSION=v0.21.0` and replace the container. Nothing in the server's own code changed; its admin has the builder with these fixes. What was wrong is mended in the apps that draw the forms, so it is those that have to move. From an earlier
  release, read `MIGRATIONS.md` and the entries below from yours on first.
- **Read [`MIGRATIONS.md`](MIGRATIONS.md) if your tests or stylesheets** look for a number field, **if you have words of your own** for `error.type`, or **if you draw a builder's panels yourself**.

### Known, and not mended by this release

- `1,234` in a form whose decimal separator is the comma is 1.234, as Firefox and a Chrome that takes a comma read it before, and not 1234, as one that drops it did. And `25.000` in an English one is 25, as in every release. The box shows what was read once it is left, `1,234` and `25`.
- A form without a button of ours in a `<form>`, read-only or with `hideSubmit`, is still sent by the browser where it has a single box. The guides show the line that stops it.
- What `0.20.0` lists as known still stands.

### What changed, and what a host may have to do

- **Fixed: a number with a decimal comma is the number that was typed**, in React, Angular, Material and Vue. `500,50` was stored as 50050 with nothing said, in a Chrome set to English, and on Windows in one whose language is that of the region set there, where that region writes a point, German in Switzerland for one; and in Firefox as no answer, with the sentence that the question needs one. In every release
  through `0.20.0`, in a number field without `grouping` or `decimals`, a rating or a slider that lacks a bound among them. A number field is a text box now, which keeps what is typed. It takes a point or a comma in every form where only one number can be meant, and the digits of a Japanese, an Arabic or a Persian keyboard, shows what it read once it is left, and refuses the
  rest, `1,234` in an English form or `12abc`. **Look at what was collected** where people write a comma and an amount may be a hundred times too high ([0325](docs/decisions/0325-a-number-is-typed-in-a-box-of-text-and-enter-sends-a-form.md)).
- **Breaking, if your tests or styles look for it: that box has no arrows, does not count by the arrow keys or the mouse wheel, and is a `textbox` to a test**, where it was a `spinbutton`. [`MIGRATIONS.md`](MIGRATIONS.md) says what a host may have to change.
- **Breaking, if you have put our form in a `<form>`: Enter in a box does what the button does, where the form stands in a `<form>` and no submit button of the host's comes before ours**: it goes on, opens the check, or sends. It pressed a submit button of the host's, where there was one, and otherwise did nothing; and in a form with a single box and no such button the browser sent it itself: the page was left, and the answer stood in the new page's address. The renderers' own buttons are submit buttons now, and the
  page stays. A key held down counts once, and whoever turns a page with Enter goes on in its first question. Enter over text in a typeahead or a tag picker that is no answer yet shows its list and sends nothing,
  and in a typeahead takes the option whose name was typed in full. A form with no button of ours, read-only or with `hideSubmit`, is not mended by that: the guides show the line that stops the browser there.
- **Fixed: Enter in a typeahead or a tag picker over a source takes only what was found for the text typed**, in React, Angular and Vue. The rows of the search before stay on the screen until the source has answered, and Enter took one of them: Aarau, found
  for `a`, for somebody who had typed `land` by then. In a tag picker from `0.10.0`; in a typeahead from `0.2.0`, with Down and Enter right after the typing. Until the rows are there it does nothing, so a test that types and chooses with the keys at once has
  to wait for them ([0327](docs/decisions/0327-enter-takes-only-a-row-that-was-found-for-the-text-in-the-box.md)).
- **Changed: in a tag picker, Enter takes the option whose name was typed in full before the first row**, over the document's own options too: `Bern`, and not the `Near Bern` above it. Where that one is chosen already, it adds nothing, and no longer the next in the list.
- **Breaking, if you have words of your own: a text that is no number is refused with how to write one**, "Enter a number, such as 1234.5.", in English, German and French, where it said that this is not the kind of answer the question takes. It has an id of its own, `error.type.number`: until your words have it, a number field says it in English, and yours for `error.type` no longer.
- **Changed: Angular Material draws a grouped number in its own form field.** The default control drew it. `FormancyNumberEntry` is the box's behaviour for a host's own control.
- **Breaking, if yours are such: separators with a Latin letter are refused** where a host gives its own for numbers, as a digit and a sign are: with `e` as the decimal one, 1.5 was shown as `1e5`.
- **Fixed: a number with a decimal comma is the number that was typed in the builder too**, for React and for Angular: a bound or another number of a question, the width of a column, and the value a condition compares with. `0,5` was written as 5, through `0.20.0`,
  in the browsers that drop the comma in a form. **Look at the numbers of a form that was built so, the whole ones too**: a 5 may have been meant as a half. What was read stands in the box with a point once it is left, as the document and its rules write it
  ([0326](docs/decisions/0326-a-number-in-the-builder-is-written-with-a-point-and-what-is-none-changes-nothing.md)).
- **Fixed: text that is no number leaves the form with the number it had**, and a sentence under the box says so. It took away the bound the form had. So does a number the form refuses, 21 places or a width of nought, which was dropped without a word. And a rule that compares with a number cannot be added without one: it could, was a comparison with a
  text, and was refused only at the publish.

### On formancy.ai

- **The start page opens on what formancy is for**, one order in a table, in a form and on an invoice. The form is a real one, and what it saves is in the row and on the invoice, its payment code with it. The
  table is what Formancy Data is for and the invoice what Formancy Report is for, and both say there that they are not free. "Same rules, both ends." is the second section
  ([0324](docs/decisions/0324-the-landing-page-opens-on-one-order-in-a-table-a-form-and-an-invoice.md)).
- **The privacy notice names two more settings that the live demo of Formancy Data keeps in the browser**, the list opened last and the language, and says that the language goes to the visitor's server.
- **The pages of Formancy Report and Formancy Health are read again, at `0.5.0` and `0.3.0`**, every sentence against the release. Health's says that measurements come out of the answers as Observations, and no
  longer that a number somebody types keeps its last nought. Report's says that it reads a Formancy Data server at exactly `0.8.0`, and that an e-invoice may correct an earlier one.

## 0.20.0 — 2026-12-29

**A minor release; the spec version stays 7.** It is about the rules of a form: a `validate` rule about a whole group is asked, for the first time in any release, and a rule that reads a list's column through the list
goes along when the column is renamed or moved. No package, route or table is new, nothing stored converts, and no form `0.19.0` took is refused. It is a minor release because a form that is published already can refuse
a response it took, and because a builder's session can refuse what it did, each marked **Breaking** below. A host on `^0.19.0` keeps `0.19.0` until it moves to `^0.20.0`.

- **Whoever has published forms: look for a `validate` rule whose target is a group, before you upgrade.** It has never run, so nothing has shown it to be right, and one written wrong refuses every response.
  [`MIGRATIONS.md`](MIGRATIONS.md) says how to try it.
- **Whoever moved a list's column in a builder or unwrapped a group there, or whose code renamed a column, a list or a question with `session.renameField`: look through the rules that name the list, the group or the question.** What an
  earlier release left behind, or made read something else, is not mended by this one.
- **Whoever runs the server**: set `FORMANCY_VERSION=v0.20.0` and replace the container. Nothing else is to be done from `0.19.0` but the first point. Move the apps that draw the forms along with it: one on `0.19.0` does not ask such a
  rule, and the server refuses what it sends. From an earlier release, read `MIGRATIONS.md` and the entries below from yours on first.
- **Read [`MIGRATIONS.md`](MIGRATIONS.md) if your code** renames, moves or unwraps in a builder's session, **or draws the property panel itself**.

### Known, and not mended by this release

- **`required` on a group or a page asks for nothing**, and neither does a `required` rule about a group, as in every release. A publish names each and goes on.
- An arrangement that places nothing draws nothing, though its pane says that the form follows the order of the model then. And a row whose last question is dragged out stays as an empty one.

### What changed, and what a host may have to do

- **Breaking, if a published form has one: a `validate` rule about a whole group is asked**, in the browser and on the server, and what it finds is said at each question of the group that is shown. It was accepted, offered by both builders and asked by nothing, in every
  release, so "a phone number or an email address" on the group they are in stopped nobody. It is not asked where the group, or each thing in it, is hidden. **A form that is published already is held to such a rule from the upgrade on**, and refuses what it took; what is stored
  stays as it is ([0323](docs/decisions/0323-a-validate-rule-about-a-group-is-asked-and-required-on-one-is-not-offered.md)).
- **Changed: the builders do not offer `required` on a group or a page, and a publish warns of it.** It asked for nothing and still does, since it could mean one of the questions or each of them. Where it is ticked already the box
  is shown, so that it can be taken away. For one of them, write a `validate` rule on the group. A rule the condition editor writes for a group has a code of its own beside those of its questions. New for a panel of your
  own: `propertiesOffered(def, text)` and `kindBeingWritten(offered, picked)` from `@formancy/builder-core`, and `requiredContainers(schema)` from `@formancy/core/authoring` (0323).
- **Fixed: what a `check` finds wrong with a group is not said at a text or a hidden answer in it**, while a question of it is shown. The list of errors named an introduction, with a link to nothing, and the first problem was
  where nobody can type (0323).
- **Fixed: a rule that is being written when another field is chosen is of the kind the box shows.** Where that field is not offered the kind that was picked, the box showed the first there is and the rule was of the other (0323).
- **Fixed: a rule that reads a list's column through the list follows a rename of the column and a move of it.** `items.exists(i, i.qty > 0.0)` and `items[0].qty` stayed as they were, in every release, and read what was no
  longer there: as soon as the list had a row, a question that was to be shown only sometimes was always shown, and where such a rule checks an answer every response was refused. The builder said nothing. What it cannot follow it refuses now and names the rule: a row that may be of
  one list or of another, or a name that is worked out. **Look through the rules of a form whose columns you renamed or moved.** The next publish warns of one that was left behind
  ([0322](docs/decisions/0322-a-rule-follows-a-column-it-reads-through-its-list.md)).
- **Fixed: a group that a rule asks about itself is not unwrapped**, `has(i.dims)` or `address == null`, and the refusal names the rule. The answers in it were followed and the question about it was not. One that goes
  through a list had the same answer for every row from then on: a rule that checks an answer took each, `!has(i.dims) || …`, or refused each. One about a group at the top of the form kept the form from being published (0322).
- **Fixed: a rename is refused where the new name is taken in one place of a rule that reads the old one in several.** `items.exists(goods, … size(items) …)` with `items` renamed to `goods` read the row where it had read the list, from `0.3.0`
  on, and a rule that checks an answer could take what it had refused. **No publish warns of a rule that was changed so**: look for one that gives a row the name of a list or a question (0322).
- **Changed: a publish warns of a rule that looks through a list for what its rows do not have**, `items.exists(i, i.nope > 0.0)`. It warned of a row by its number and of no other. And it no longer says of the id of
  a row, of a whole row or of a part of an answer, `files[0].size`, that no field provides it, and so not of a part that is misspelt or of a row a matrix does not have either. New in `@formancy/expressions`: `rewriteReadsThrough` and `pathsReadThrough` (0322).
- **Breaking, if your code moves questions in a builder's session: a move of a column out of its list is refused where a rule reads it through the list**, as it is where one reads it by its path (0322). A rename and an
  unwrapping can be refused too, above ([`MIGRATIONS.md`](MIGRATIONS.md)).
- **Fixed: a rule may go through a list that is written empty and compare what is in it.** `[].exists(e, e == 2)` is false in CEL, and formancy refused to compile it, with a message about
  overloads that overlap: what an empty list holds has no type, the library lets it be every type at once, and that fitted our own guard on a decimal beside a number. The same went for
  `all`, `exists_one`, `filter` and `map`, for `{}`, and for each comparison but the ones only one type has. A list that a form fills was never concerned, empty or not. Three more cases of the
  official CEL corpus pass, 589 of the 704 that are run. Beside a decimal it is refused
  still, `e == dec("1")`, as for a list that is filled. An app on `0.19.0` does not open a form with such a rule. Reported by DicksonWu654 ([#353](https://github.com/sharkysan/formancy.ai/issues/353)).
- **Changed: the server asks Anthropic through version 1 of its SDK**, where a model is configured. The key goes out as `Authorization: Bearer` and no longer as `X-Api-Key`, which matters only to a
  proxy on the way out that looks for the old header. The SDK can record each call with a tracer that is loaded into the process, the form with it, and is told not to
  ([0165](docs/decisions/0165-a-deployments-model-is-asked-through-its-server.md)).
- **Changed, on formancy.ai: "Frameworks" in the menu and the footer has a quickstart for each of React, Angular and Vue.** Angular's place was taken by the page that shows the builder,
  as though there were no guide for it. That page is linked beside the playground and the templates now. The footer no longer says whose the name is; the README and
  [`TRADEMARK.md`](TRADEMARK.md) do ([0321](docs/decisions/0321-the-footer-has-a-quickstart-for-each-framework-and-leaves-the-name-to-one-page.md)).

## 0.19.0 — 2026-12-27

**A minor release; the spec version stays 7.** It is about building a form: a question that is added is on the form, questions are dragged on the form itself and land where the mark is, and a
move takes the rules along that read it by its path. A host may leave our submit button out and send the form with its own. A new form in the admin says which language it is in.
No package, route or table is new, nothing stored converts, and no form `0.18.0` took is refused. It is a minor release because two things a host's code may rely on have changed, each marked **Breaking** below. A host on
`^0.18.0` keeps `0.18.0` until it moves to `^0.19.0`.

- **Whoever builds forms with an arrangement: open those you have in the builder once.** From `0.2.0` through `0.18.0` a question that was added was not on
  the form until somebody placed it. The arrangement names what it leaves out.
- **Whoever runs the server**: set `FORMANCY_VERSION=v0.19.0` and replace the container. Nothing else is to be done from `0.18.0`. From an earlier release, read `MIGRATIONS.md` and the entries below from yours on first.
- **Read [`MIGRATIONS.md`](MIGRATIONS.md) if your code** adds or moves questions in a builder's session, **or if you dress the builder yourself**.

### Known, and not mended by this release

- **A `validate` or a `required` rule about a whole group decides nothing**, and neither does `required` on the group itself, in the browser and on the server, in every release. The builder offers them all the same. Put the rule on
  a question in the group that is always shown, or on a list, where it is heeded, and look for the forms that have one: `docs/regulatory/SOUP-DECLARATION.md` says how.
- **A rule that reads a list's column through the list is left behind when the column is renamed or moved**, `items.exists(i, i.qty > 0.0)` or `items[0].qty`, in every release. The builder says nothing. Look
  through the rules that name the list after such a change.
- An arrangement that places nothing draws nothing, though its pane says that the form follows the order of the model then. And a row whose last question is dragged out stays as an empty one.

### What changed, and what a host may have to do

- **Breaking, if your code adds a question to a builder's session and places it as well: it is placed already**, and the second is refused. Move it with `moveLayoutNode` where it is to stand elsewhere
  ([0319](docs/decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md), [`MIGRATIONS.md`](MIGRATIONS.md)).
- **Breaking, if your code moves questions in a builder's session: a move into a list or out of one is refused where a rule reads the question by its path**, and names the rule. It was made, and the rule was left behind.
- **Changed: a question that is added in the builder is on the form as well**, in every arrangement the form has, beside its neighbour in the list. It was collected and never
  asked, until somebody placed it. A copy and a block too
  ([0319](docs/decisions/0319-a-question-that-is-added-is-on-the-form-and-dragging-says-that-it-can-be-done.md)).
- **Added: the builder says that questions can be dragged**, over the list, over the arrangement and over the form that is arranged, and the workbench draws a grip on each row. The word was
  nowhere. After a move in the list it says that the arrangement of the form stays as it was, and `onArrange` gives a host's visitors the way to where that is set.
- **Fixed: where a dragged question will land can be seen on the form.** The mark lay under the question's own box. The whole of a question can be taken hold of, and not its edge alone: while
  a form is arranged its boxes do not answer a mouse. Both are `workbench.css`'s.
- **Fixed: after a move, what was moved is what the next key is about.** In the arrangement, and for a question moved into another group or page, the row that took its place was marked,
  and Delete took that one out.
- **Fixed: a question that is moved into a group, or out of one, takes along the rules that read it by its path.** They went on reading where it had been: one that reads a question that left its group
  could not be evaluated from then on, one that reads a question from the top of the form kept it from being published, and the builder said neither. Into a list or out of one no rule can follow, and the move is refused with the rule's name.
- **Fixed: a question moved out of a group, and those of a group that is taken apart, stay on the form.** The group drew them, and nothing else did.
- **Added: a question can be dropped above or below a whole row**, at the row's upper or lower edge.
- **Fixed: a question dragged down to the side of another stands beside it where that one is.** The row the two make was put in one place too low, under the question after it. From below, and
  by the keyboard, it was right.
- **Fixed: a question let go of just past the side of another stands beside it.** Only on the question itself did it, so a hand that went over the edge it aimed at did nothing and was told
  nothing. Past the side of a row it joins the row, and in the white under the last question it goes to the end.
- **Fixed: a dialog of the builder shows what it asks**, over the choices. Its name was for a screen reader alone. It is `workbench.css`'s, and a host that dresses the builder itself has
  to say it.
- **Fixed: Ctrl+Z takes back a question that was dragged on the form**, without a click first, and Ctrl+Y does it again.
- **Fixed: on a form that Angular draws, a question dropped beside one in a row lands beside it.** No question there was known to be in a row, so a new row was built inside its half.
- **Changed: the translations pane opens on a language with something to translate**, and on the form's own only where it is the only one.
- **Fixed: a section of a translated form is called by its heading in the arrangement**, in the form's own language, and not by what is in it.
- **Fixed: beside a translation, the form no longer runs past the edge of its frame** in a narrow pane. It stands under the table there.
- **Changed: a question that was just added is the one that is selected.** The builder stayed on the one before, and its properties were what a host showed.
- **Changed: on formancy.ai a form is built by dragging, in the page itself.** Two parts of the builder are at work on the page's own form, where a window is wide enough and has a
  pointer. Elsewhere two pictures show the drag. The demonstration opens on the
  total that somebody changed and says what was answered. The menu has what everybody looks for, and the Angular page is in the footer beside a way in for React and Vue
  ([0320](docs/decisions/0320-the-bar-has-what-everybody-looks-for-and-the-builder-is-shown-by-a-drag.md)).
- **Fixed: the last link of formancy.ai led to a page that was never there.** The build follows every link of the site now and fails for one that leads to nothing.
- **Added: a link to the playground that names a tab, `?tab=arrangement`, opens on the editor** in a window with room for one pane.
- **Fixed: formancy.ai's scripts and styles are compressed on their way.** What kept Cloudflare from injecting anything kept it from compressing as well.
- **Changed: a new form in the admin asks for its language first**, and begins with the browser's. The templates are listed in it, and an empty form has it as well, where it was
  English whoever it was for ([0317](docs/decisions/0317-a-new-form-asks-for-its-language-first-and-what-is-to-do-stands-apart-from-what-is-good-to-know.md)).
- **Changed: what a template leaves to do stands apart from what is good to know of it**, in the form's language. It was one list, in English.
- **Added: `previewTheme` on the translations pane** of both builders, the theme a translation is previewed in, by its name. The preview has the form's sections as well,
  and the form's own language stands in the table once. It stood beside itself.
- **Fixed: a message of several lines keeps its lines when it is translated.** The box it was written in had one, so the first letter somebody wrote in it took the breaks out of the
  form. It is as tall as what is in it now.
- **Fixed: in Angular an empty question for formatted text has no empty box under it** in a theme. The preview of what is written held an element round nothing.
- **Changed: a release asks npm to take its own identity in the token's place**, and says for which packages npm does not. The token stays until one release has gone out
  without it. Signing, the image, npm and the GitHub release are a job each. What is published is as before; where npm takes it, npm names `GitHub Actions` as the publisher
  ([0318](docs/decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
- **Changed: formancy.ai opens on what formancy does**: a form as a line with a stop for each question, once for the browser and once for the server, and you send
  somebody through it. The page, the ones beside it and the playground stand in the light room of the admin. The code it shows is whole, for React, Angular and Vue
  ([0316](docs/decisions/0316-the-landing-page-has-the-engine-make-its-argument-and-the-site-stands-in-the-light-room.md)).

- **Added: `hideSubmit` on the form** in React, Angular and Vue, for a host that sends it with a button of its own.
- **Changed: `useSubmit` and `injectSubmit` go to the page of the first problem** in a form with several pages. Only the button we draw did, so one of a host's own, pressed on a page
  that was right, did nothing anybody could see.
- **Fixed: in React and Angular the focus follows a refused form to another page**, into the first problem, where the form has no error summary. It stayed behind on a button that was
  gone with its page.

- **Fixed, in the documentation: the walk through a server of your own can be followed.** Its first form was refused, for a spec version there no longer is, and its first response as
  well, since a new form takes responses only from people who are signed in and no step opened it. The guides, the README and the roadmap were read against the code, and what was not so
  is put right: among it that the server keeps the clock and the draw of a response, which it does not, and which runs the shared fixtures have.

## 0.18.0 — 2026-12-26

**A minor release; the spec version stays 7.** There is a renderer for Vue. The admin has three places instead of seven tabs, starts a form from a
template, keeps what is not published, and says what a publish would change before it does. What a `check` finds wrong keeps a form from being sent.
And the server is harder to keep busy, stores nothing beside the answers, and its packages are published by a job that neither installs nor runs a dependency.
`0.18.0` reads and writes spec version 7 as `0.17.0` does, and refuses some documents `0.17.0` took: one with a rule that works out the pattern of a
`matches()` or a time zone, a pattern the analysis cannot read, more than 100 levels of nesting, or a picture whose address begins with `/\`.
Nothing stored converts, no table changes, and a `Storage` of your own needs nothing. It is a minor release because some things a host or a form may rely on have changed, each marked **Breaking**
below. A host on `^0.17.0` keeps `0.17.0` until it moves to `^0.18.0`.

- **Whoever runs the server for a public form: take this release.** Through `0.17.0` one response could keep it busy for minutes, and more was
  stored than the form asks for; `docs/regulatory/SOUP-DECLARATION.md` has each defect, and since when it is there. Set `FORMANCY_VERSION=v0.18.0`
  and replace the container. From `0.16.2` or earlier, read `MIGRATIONS.md` and the entries below from your release on first, and take this release's compose
  file along.
- **Read [`MIGRATIONS.md`](MIGRATIONS.md) if a form of yours** has a list of more than 1000 rows, a rule that calls `matches()`, `duration()` or a time
  zone with an answer, or a rule that looks through a list for each of its rows; **if a page of yours** adds something of its own to a response,
  begins drafts of a form that takes responses from people who are signed in, or calls `@formancy/challenge`; **or if you use a `check`**.
- **Before the upgrade, look for a rule that hands `matches()` or a time zone anything but a text in quotes**, write it out and publish the form.
  Once upgraded, every response to such a form is answered `500` until it is published without it; `MIGRATIONS.md` has a query that finds the forms.
- **Publish your other forms again after the upgrade.** The patterns in their rules are looked at then.
- **A catalogue of words of your own** gains `error.too_much` for the form and `document.tooDeep` for the builder, and the description of *Maximum rows* has one more
  sentence, so its key is another. Until you translate them they read English; a catalogue typed as `SchemaErrorSentences` does not compile without the second.

### What changed, and what a host may have to do

- **Breaking, if you use a `check`: what it finds wrong keeps a form from being sent, and the server asks it.** A rule of the kind `check` names a
  validator of yours, "is this customer known". What it answered was shown beside the field and decided nothing: the form was
  sent all the same, `submit()` said `ok`, and **the server took no notice of it**, so it stored what your check refuses, or what
  nobody could check. A check of a list, of a list's column or of a group was not asked at all. In every release since `0.3.0`. **Look at what you have stored
  for a field with a `check`: nothing vouched for it on the server.** Now the answer counts, on each side the rule names, for
  every row, and for answers an engine is handed as for those somebody writes; what it finds wrong with a group is said at each of
  its fields. It is asked once the rules are through, so it sees what they work out, and about what has changed: not about every
  row again when one is added. One that nobody can answer is refused, as was written. What was refused is asked about again when the
  form is refused for it. The answer of a hidden field that keeps it (`clearOnHide: false`) is stored whatever a check says, as with
  every other rule ([0086](./docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md),
  [`MIGRATIONS.md`](./MIGRATIONS.md)). A form without such a rule is not affected.
- **Added: `checks` for `createApp`**, by which a server you compose is given them; it had no way to be. Each is waited for five
  seconds, and one that fails or is missing is named in the log. The server judges a response by the form first and asks about none
  the form refuses by itself, and it asks about `checksPerResponse` answers of one response at the most, 500 unless you say
  otherwise: a response can hold many thousand answers, and anybody may send one. And a publish says which checks the server does not
  have, since every response with an answer there is refused now.
- **Breaking, if your page adds something of its own to a response: it is stored as the answers to its form**, and what no field asks for is left out, and the reply names the first twenty of it, as `leftOut`. Give what you add
  a field ([0315](./docs/decisions/0315-a-response-is-kept-as-the-answers-to-its-form.md), [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Changed: a file is stored in a response as it was uploaded**, by its name, its size and its kind, and the field it is named in decides
  whether it takes it. A response that names more than 1000 files is refused.
- **Breaking, if your page begins drafts of a form that takes responses only from some: a draft is begun by whoever may send the form.** Anybody else is answered `403 forbidden`. Saving one takes its key, as before.
- **Breaking, if a program of yours calls the MCP tool `list_submissions`: an agent is handed a form's responses twenty at a time, and told whose words they are.** The tool takes `limit`
  and `after`. It handed over all of them.
- **Breaking, if you word the error codes yourself, or a rule reads very long texts: what a rule had too much to look at for is refused, with the
  new code `too_much`.** That is a `required`, `computed`,
  `visible`, `validate` or `skip` rule that spends its budget, or that reads a text of more than 16,384 characters. Such a rule was taken for one
  that says no. Your own
  sentences for error codes want one more.
- **Breaking, if a rule looks through its list for each of several hundred rows: the rules of a form share a budget of a million steps for each pass**, beside the 20,000 of each expression. A form filled in by
  hand comes nowhere near. A rule that looks through its own list for each row does at some three hundred rows
  ([0314](./docs/decisions/0314-the-rules-of-a-form-share-one-budget-a-pass.md), [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if a list of yours takes more than 1000 rows: a list holds 1000 at most, also where its author sets no `maxItems`.** That is the most `maxItems` can say. The engine
  offers no row past it, and the server refuses a longer list before it works out a rule, so what a list costs has a bound. A form that
  took more in one list takes them no longer ([0313](./docs/decisions/0313-a-list-holds-at-most-a-thousand-rows.md), [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if a rule works its pattern out: `matches()` takes a pattern written in the rule**, and publishing analyses it as it does a field's `pattern`. One
  worked out from an answer no longer compiles; to look for one answer in another there is `contains()`
  ([0312](./docs/decisions/0312-a-rule-writes-its-pattern-out-and-it-is-analysed.md), [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if a rule takes a time zone from an answer: it is written in the rule**, `at.getHours("Europe/Zurich")`.
  And `duration()` takes a text of 32
  characters at most, room for a number of each unit.
- **Breaking, if a pattern of yours is one the analysis cannot read: it is refused at publish**, `(?i:…)` for one, in a field as in a rule, with the complexity `unread`.
- **Breaking, if you call `@formancy/challenge` yourself, or the same functions from `@formancy/server-core`: a solved challenge is good for the form it was asked for, and is signed with its expiry.** `mintChallenge` takes `form`, and
  `verifySolution` takes it last. What a browser gets and sends is unchanged
  ([0310](./docs/decisions/0310-a-challenge-is-signed-whole-for-one-form.md), [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if a form of yours is nested more than 100 levels deep: it is refused with a reason**, `document.tooDeep`, counting each list and each object: 49
  groups inside one another. `validateSchema` threw a `RangeError` at some depth, and which one was up to the machine
  ([0311](./docs/decisions/0311-a-document-is-nested-a-hundred-levels-at-most.md)).
- **Breaking, if a picture's address begins with `/\`: the form is refused at publish**, and the renderers draw the option without the picture. A browser reads
  the backslash as a slash, so it was an address on another site and was taken for one on yours ([`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if you compose a server of your own from `@formancy/server-core`:** `createSubmission` can answer `too_many_checks`, and `filesToClaim` can refuse with
  `errors`, by field, where it only had `unknown`.
- **Breaking, if you have written a `FormEngine` by hand, for a test say: it needs `refusals()`**, how often the form was refused
  ([`MIGRATIONS.md`](./MIGRATIONS.md)).
- **Breaking, if you import one of these from `@formancy/core`, which has them no longer, since nothing called them and every form loaded them:** `arrayInsert`, `arrayRemove` and
  `arrayMove`, `dirtyClosure` of what `buildGraph` returns, and `reset` of `createInteractionState`. A row is added, removed and
  moved by the engine. The room is what the checks needed under the 20 kB the package allows itself.

### A renderer for Vue

- **Added: `@formancy/vue`, the renderer for Vue 3.5.2 and later.** `FormancyProvider` and `FormancyForm` as single-file
  components, `useField` and its like as composables, your own content in the slots `field-addition` and `field-beside`, and
  what a form needs of you under injection keys. Every field type and widget, held to the same cases as React's and Angular's,
  none skipped. A renderer and no builder: a form is made in either builder and is the same document. Its templates are
  compiled before it is published, so it runs under a policy that makes no code from text. A form drawn on a server is
  taken over in the browser as it is. Not tried: Nuxt
  ([0305](./docs/decisions/0305-the-vue-renderer-is-single-file-components-bound-to-the-engine-by-computed-refs.md)).
  The playground draws its form with it, if you press Vue, and the MCP server's `embed_a_form` explains it.

### The admin

- **Changed: the admin shows a form in three places, Form, Responses and History**, where it had seven tabs. Form has the
  ways to look at it: Build, Languages, which was "translations", Try it, which was "fill in", and JSON, which was
  "editor". Webhooks, which are the server's and not a form's, are in the list on the left and need no form open. The bar
  says the form's title and the version it was opened at, where it said the path and part of a hash, which History has.
  What was called a submission there is a response
  ([0296](docs/decisions/0296-a-form-has-three-places-in-the-admin-and-what-concerns-the-server-stands-outside-it.md)).
- **Added: a new form in the admin starts from a template.** "New form" asks what it is called, makes its address from that,
  and offers an empty form or one of the templates, which were on the website alone: a leave request, an expense claim, a
  registration, in English, German or French. What a template says to adapt stands over the form until it is published.
  It took a path typed into a box, and gave one question. And a form that is begun is in the list, marked as new, where
  it was in none until it was published, and can be given another address or thrown away
  ([0298](docs/decisions/0298-a-new-form-in-the-admin-is-named-and-starts-from-a-template.md)).
- **Added: the admin says that a form has changes that are not published**, in the bar and in the list, and asks before you sign
  out or, in the browser's words, before the page is closed. "Version 1" stood over a form that was no longer version 1, and a
  reload threw the change away.
- **Fixed: the admin keeps what somebody has written in a form and not published** when they open another one and come
  back. It came back as it was published.
- **Fixed: the admin keeps it through a session that runs out, too**, which one does after a quarter of an hour. Whichever
  call finds out asks for the sign-in, which says that the work is still there, and the same account goes on where it
  was. It is gone once they sign out or somebody else signs in, and so is a response begun under "Try it", which the
  next person at the browser was shown
  ([0297](docs/decisions/0297-what-was-begun-in-the-admin-outlives-the-session.md)).
- **Added: "Try it" shows a form before it is published**, and sends nothing of it. It said "could not be loaded (404)". A
  response that is sent takes the place of the form, with the way to it, where "Submitted." stood out of sight.
- **Changed: Publish in the admin says first what would change.** For a form that is out already: each change in a sentence by the name
  of its question, and how many of the newest responses the new version would no longer accept, and why: it tries 200 at the most, and as many as it gets
  through in a second, and says how many that were. A second press
  publishes it, on the same button too. Until now a version was there for good at one press, and what it did was found out by the next person to fill it in
  ([0306](./docs/decisions/0306-publishing-says-first-what-it-comes-to.md)).
- **Changed: the admin says what a publish came to right under its bar**, in every view, with "Try it" and "See responses" beside
  it. It stood at the end of a column longer than the window, and a refusal with it, so people pressed again. Publish is one
  button in the bar, and tells you what is wrong with a form that cannot be published, where it was grey. Refusals the server
  sends as a code, `unsafe_pattern` for one, are said in words
  ([0301](docs/decisions/0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md)).
- **Changed: Responses in the admin begins with the answers**, the newest first, each on a sheet of its own under the day it was
  sent, where a count of every question took the first window. The counts are under "Together". On a phone an answer ran down
  letter under letter and can be read now
  ([0302](docs/decisions/0302-responses-are-read-one-by-one-first-and-counted-a-press-away.md)).
- **Fixed: in the admin there is a way on where somebody else has published the same form meanwhile.** It said to compare the two and
  refused each further publish. It shows what they changed and what yours would change against theirs, and you publish yours over it,
  go on with theirs, or neither. What you had is set aside then, and can be had back.
- **Fixed: a form the admin could not load no longer opens as a new one.** After a fault of the server's, a lost connection
  or a proxy's own "not found", the template stood there, "never published". Publishing it put it in the place of the
  real form, with no word that there was one; the version before is still under History. The admin says what went
  wrong now and offers to try again.
- **Fixed: a form begun in the admin no longer replaces one that somebody else has published at its address meanwhile.**
  It became the next version of theirs, and neither was told. The version before is still under History.
- **Fixed: the admin no longer says "No responses yet." of a form whose responses it could not load**, or is still loading, nor
  "Nothing published yet" of versions. It says that, and offers to try again.
- **Fixed: the admin no longer says of every form, for a moment, that it cannot be opened**, while Build or Languages opens
  it.
- **Fixed: "Try it" and JSON draw a form in its author's arrangement**, as Build does. They left out its sections and their
  headings.
- **Fixed: Enter pressed twice on "Discard this form" keeps the form.** Whoever works with the keyboard also stays where
  they were after "Keep it", "Leave it" and "Try again", which put them at the start of the page.

### The server and the packages

- **Fixed: a long list no longer makes a form slow out of proportion.** A rule is handed the answers it reads and not all there are, and
  which fields a changed answer reaches is looked up.
- **Fixed: an answer too long for a rule stops the rules that read it**, and no others. One text of more than 16,384 characters stopped
  every rule of the form.
- **Changed: what takes longer than a step costs more than one**: a long text looked for in another, a pattern, a long amount.
- **Changed: which addresses a webhook may be sent to is decided from the address and not from how it is written**, and an IPv6 address
  outside the public range is refused. Those from `192.0.1.0` to `192.0.255.255` are taken now, but for the examples' range. A receiver on a private address needs `FORMANCY_WEBHOOK_ALLOW_PRIVATE`, as before.
- **Changed: a login does the same work whether or not somebody has the email.**
- **Added: `POST /forms/preview`**, which says what a publish would come to and publishes nothing: the version it would be, the changes,
  the warnings, and how the newest responses would fare. It takes what `POST /forms` takes and refuses what it refuses.
- **Added: a publish can say that there is no form yet**, with `x-formancy-schema-hash: none`, and is refused with
  `FORM_VERSION_CHANGED` where there is another. The very document that is there is answered with its version, as it is to
  any publish. `publishForm` takes `basedOnSchemaHash: null` for it. Without the header a
  publish goes over what is there, as before.
- **Fixed: `POST /forms` without a body is answered with 400**, as one without a path or a document is. It was a 500.
- **Added: `patterns` on a compiled `Program`, `capturePass` in `@formancy/expressions`, `rulePatterns` in `@formancy/core/authoring` and
  `MOST_ROWS` in `@formancy/spec`.**
- **Fixed: a form's title is written into the types of `formancy types` as text**, whatever is in it.

### What a form looks like and says

- **Added: Blueprint's measures are variables**: `--fm-control-size`, `--fm-control-pad` and `--fm-text-size`, beside
  `--fm-step`, which was one. A page with forms that are filled in all day sets four values, where it wrote rules of its
  own for each kind of control. The themes' README has a table and an example, and the playground's theme editor offers
  them.
- **Added: Blueprint can be dense, for a form somebody fills in all day.** `data-formancy-density="compact"` beside the
  theme's name: lower boxes, the labels before them, one question to a line. The playground's form is three tenths shorter.
  On a phone or a tablet nothing gets smaller, and on a narrow sheet the labels stay above their boxes. Without the
  attribute nothing changes. The playground has it among the themes
  ([0299](docs/decisions/0299-blueprint-has-a-compact-density-that-a-host-chooses.md)).
- **Added: `data-formancy-action="main"` for a button you draw under a field.** It wears what the button that sends wears, in the four
  themes, and the others beside it stay quiet. Two of them looked the same, whatever they did
  ([0307](./docs/decisions/0307-a-host-says-which-of-its-buttons-under-a-field-is-the-main-one.md)).
- **Fixed: buttons you draw under a field stand eight pixels apart in the four themes**, and from a sentence before them that is an
  element of its own. They stood three apart, and touched where they wrapped. And paragraphs there keep to each other.
- **Fixed: "Change", beside an answer that is checked before it is sent, is a button of the theme's.** It was the browser's own, grey and
  21 pixels high, in all four.
- **Fixed: in the four themes a single box to tick that has help keeps its label beside it.** The label stood at the end of
  the help, far from its box.
- **Fixed: in Blueprint a file picker is as high as the box beside it**, where it was a pixel and a half higher, and the
  questions of a matrix and the choices of a tag picker have the form's text size, where they took the page's.
- **Fixed: the error summary takes the focus when the form is refused, and not when its list changes.** It took it whenever its list
  became one that is not empty. On the second page of a form that was each field left with a mistake in it, so the focus went out of
  the next field while somebody typed there, and with a `check` it was each answer that came back. And it did not take it when a
  submit was refused a second time. A host that draws a summary of its own has `engine.refusals()` for it, which counts them.
  Keep the summary in the page: one that is put there only while there are errors takes the focus as it comes, as it did.
- **Fixed: a form without an error summary takes the focus to its first wrong field, also beside a form that has one.** In React and
  in Angular a refused submit looked for a summary in the whole page and left the focus to it, though it was another form's. With two
  forms in a page the focus stayed at the button, and nothing seemed to have happened.
- **Fixed: a field stops saying that it is being checked once its check is over.** Where a second answer was checked while the
  first was still out, or two fields were checked at once, `checking` could stay `true` until the answer changed again, and the
  control said `aria-busy` with it. `settle()` was not affected. In every release since `0.3.0`, in both renderers and in the
  snapshot a host reads.

### Angular

- **Fixed: in Angular a small negative number is stored as it was typed.** Typed a key at a time into a number field with no
  `grouping` and no `decimals`, `-0.5` was stored as `0.5`, with nothing said: the box was written with the answer so far
  before the next key, and minus nought is written "0". `1e5` became 5 in the same way. In every release so far, in the
  default controls and, for the sign, in Material's. React is not affected. A number pasted in was stored as it is.
- **Fixed: in Angular a date or a time keeps the rest when one part of it is taken out.** The whole box was emptied.
- **Fixed: in Angular formatted text is shown with the spaces somebody wrote, and no others.** Each run of it stood between
  two: `1**0** mg` was read as "1 0 mg", and a word that is bold in the middle was three. In every release since `0.2.0`, in
  the preview under the box and wherever a host shows an answer with `FormancyRichText`. What is stored is not affected, nor
  is React.
- **Fixed: in Angular a control says that its answer is being checked.** A `check` rule that is out was said by no control,
  in the default ones nor in Material's, so one looked finished to a screen reader that was not. Material's checkbox
  still says nothing: it hands no such thing on to the box inside it. In React the tag picker did not say it. A group of
  radios or ticks says nothing of it on purpose, since a busy one may not be read out; React's rating said it, and no
  longer does.
- **Fixed: in Angular a file field's picker says that it is required, and that it was refused.** Both stood beside it only.
- **Added: `FormancyBoxValue` in `@formancy/angular`**, `[formancyBoxValue]` in place of `[value]`, for a number, date or time
  box of a host's own; and `boxSays` in `@formancy/spec`, which decides when such a box is written.
- **Fixed: in Angular a chip of the tag picker has no space before its cross.** Seen where no theme dresses it.

### An editor a host supplies

- **Added: `update` on the editor a host supplies** (`RichTextEditorHandle`), optional, which is how it hears of all this
  ([0304](./docs/decisions/0304-a-hosts-editor-is-told-what-changes-by-one-call-it-may-leave-out.md)). An editor of your own
  without it goes on as it did, with what is described above. **If you wrap `createRichTextEditor` and add attributes or lock it
  yourself, do the same in `update`**, or the first change takes yours away.
- **Fixed: a rule that locks or opens a formatted text field does so in the host's editor as well.** The editor was told about its
  field when it was made and never again. A field that was locked when the form was drawn stayed locked in it, and could not be
  answered; one locked later went on taking what was typed. In both renderers, with `@formancy/tiptap`, in every release since
  `0.2.0`. The plain box is not affected.
- **Fixed: a host's editor says that its answer was refused, and names the words that say why.** They stood beside it only. It
  says that its answer is being checked, too. And in Angular, leaving the editor counts as having been in the field, as with any other
  control: what a `check` found wrong with its answer waited until the form was sent or its page left with Next.
- **Fixed: in React an editor that takes the place of another opens with the answer as it is.** Where the host handed the provider
  another factory, as one written in a component's body is with every render, the new editor opened with what the form had come
  with, and the next key in it wrote that over the answer.

### The site and the project

- **Changed: the playground draws one form, and a switch over it says with what: React, Angular or Vue.** It drew two, side by side
  where there was room, and on a laptop the second was four thousand pixels under the first. There is one engine now, so what you have
  typed stays from one renderer to the next, with what is wrong with it, and you stay at the question you were at, on a phone too. An address with
  `?with=vue` opens on Vue's. Submit shows what a server would be handed
  ([0308](./docs/decisions/0308-the-playground-draws-one-form-and-a-switch-says-with-what.md)).
- **Fixed: the headings of the playground's panes stay where they are as you go from field to field.** The browser moved them half out
  of sight, as it scrolled a field into view.
- **Fixed: the leave request and the patient registration say in words what is wrong with a date**, where whoever filled
  one in read `date_order`. They are written at spec version 5 for it. The patient registration also no longer warns at
  every publish.
- **Added: `TRADEMARK.md`, on whose the name is and what you may do with it without asking.** Say what you use, name a theme
  of yours as being for formancy, pass formancy on as it is. A fork takes a name of its own. The README and the site's
  footer say it in a sentence. Nothing changes for the code, which stays under Apache-2.0
  ([0295](docs/decisions/0295-the-name-is-a-trademark-and-one-page-says-what-may-be-done-with-it.md)).
- **Changed, on formancy.ai: Formancy Data's product page names 0.8.0**, released on 2026-12-25, and says what it brings: a
  filter over several values of a column, a search as you type, and a record's next step as a button. Every other sentence
  was read against it and stands. No `@formancy/*` package changes.

### What 0.18.0 knowingly does not have

What `0.17.0` listed still holds, but that deep nesting ended the check of a form in an exception (0311), that a response's error is unbounded by what
a rule reads (0314), and that the admin's Publish says nothing of what it changes (0306). New, or found while making this release:

- **There is no builder for Vue.** A form is made in the builder for React or for Angular (0305). Nuxt has not been tried.
- **A rule that looks through its list for each row is good for some three hundred rows**, three of them for 175. There is no cheap way yet to say
  that no two rows may be the same (0314).
- **What a response costs grows with the rules its form has.** A pass over them has a budget, and how many passes a form takes to settle is its
  author's. The worst responses found took one to four seconds a pass on a busy machine (0314; hazard D2).
- **A pattern the analysis runs out of time over is let through**, as before (0312; hazard D3).
- **An answer sent under a wrong key is not kept, and only `leftOut` in the reply says so**, for the first twenty (0315; hazard A4).
- **What a draft laid aside is stored with the response as it was sent**, under `__orphaned` (0315).
- **An agent that reads responses reads strangers' words**, and nothing keeps it from taking them for instructions but its key: give it a `viewer`'s
  (0315; hazard C8).
- **The admin has no page on the server for somebody to fill a form in**: the address of a form answers with its document.
- **The playground and the landing page are still dark** (0292; arc42 §11).

## 0.17.0 — 2026-12-24

**A minor release; the spec version stays 7.** The server's image brings the admin, so a form is built and published
and its answers read with the container alone. The builders can be used without a keyboard, and no longer take a
form's translations away. A saved draft keeps every answer when its form is published again, and its respondent is
told which questions are gone. A small form no longer keeps a server busy for minutes. And the admin is light.
`0.17.0` reads and writes what `0.16.0` does, so a document moves between the two either way; nothing stored
converts, no table changes, and a `Storage` of your own needs nothing. It is a minor release because some things a
host may rely on have changed, each marked **Breaking** below. A host on `^0.16.0` keeps `0.16.2` until it moves to `^0.17.0`.

- **Every container, from the published image or a checkout: the server now serves the admin's page at `/admin/`**, to
  whoever can reach it. Building a form and reading answers take a sign-in, as before. `FORMANCY_ADMIN=off` serves none.
  **A compose file from an earlier release does not pass that setting on**: take this release's along.
- **From `0.16.1` or `0.16.2`:** set `FORMANCY_VERSION=v0.17.0` and replace the container.
- **From `0.15.0` or `0.16.0`:** replace that container now, for the flaw in its Node that `0.16.1` below describes.
  From `0.15.0` read [`MIGRATIONS.md`](MIGRATIONS.md) first: saved drafts expire from `0.16.0` on.
- **From `0.14.0` or earlier:** replace that container too, for what `0.16.2` below says of its Node and of Fastify,
  and read `MIGRATIONS.md` first, from your release on.
- **An image built from a checkout:** update the checkout, then `docker compose up -d --build`.
- **From npm:** move the server and the renderer together, since the resume notice says a question in its words only
  with both. The source of `@formancy/challenge`, `cli`, `code-style`, `conformance`, `expressions` and `tiptap` changes in
  nothing but the number.
- **A catalogue of words of your own** gains `resume.changed` for the form, and `property.language`, `keys.redo.key` and
  `keys.redo.what` for the builder. Until you translate them, they read English. `keys.undo.key` and `keys.undo.what`
  speak of undo alone now, where they spoke of both: change yours with them.

What changed:

- **Added: the server's image comes with the admin.** Start it and open `http://localhost:4380/admin/`: build a
  form, publish it, read its answers. It took a checkout and a development server until now. Set
  `FORMANCY_ADMIN=off` for a deployment that is an API and nothing else, **and take the new compose file with
  it**: the one you have passes on only the settings it names, so with it the setting is read by nobody and the
  page is served. The page has a policy of its own and asks no other host for anything but the pictures a form
  names, and it works behind a proxy that serves formancy under a path. The image grows by about 20 MB, most of
  it the JSON editor
  ([0291](docs/decisions/0291-the-server-serves-the-admin.md)).
- **Fixed: the admin saves the answers as CSV.** "Download CSV" was a link, and a link does not carry the
  session, so the server answered every press with a `401`.
- **Changed: the admin's build asks for the API one step above itself**, where it asked under `/api` on its own
  origin. That matters only if you built it from a checkout and served it yourself. `createApp` takes
  `adminDirectory` for a server you compose.
- **Changed:** the server's answers say `x-content-type-options: nosniff`, where only a file did. What Fastify refuses
  before the server sees it, such as an address it cannot decode, does not.
- **Fixed: changing a label in a builder's property panel no longer takes the form's translations away.** On a
  form in several languages every box of words was empty — a field's label and description, a choice, a
  picture's description, a column's heading, a section's — and what was typed there replaced the text in every
  language at once. The boxes now show what the form says in its own language, a change goes to that language
  alone, and the panel says so. A duplicated field shares its texts with the original until one is reworded,
  and then only that one changes. Emptying a box and leaving it takes the text away in every language, save one
  the form cannot do without, such as a choice's label. Both builders, and so the admin and the playground.
  **In a form edited this way before, the lost words are still in its document**, under `i18n.messages`, by
  the ids the Translations tab lists as no longer used. No command puts such a reference back: in the schema
  editor, write `{ "$t": "<id>" }` in place of the text
  ([0288](docs/decisions/0288-a-translated-text-is-reworded-in-place.md)).
- **Added:** `inWords`, `languageEdited`, `offerFieldWords` and `offerLayoutWords` in `@formancy/builder-core`,
  which is how both panels do it, for a panel of your own. Such a panel has to copy a list's items by spreading
  them. The choices and columns editors have an event more, `onLeft` in React and `left` in Angular, for a box
  of words somebody has left empty. A builder catalogue of your own gains one message, `property.language`;
  until you translate it, it reads English.
- **Fixed: a field can be added to a form without a keyboard.** In both builders, and so in the admin and the
  playground, every command on the structure and on the arrangement was a key, and dragging, the one other way,
  does not answer to a finger. On a tablet nobody could add a question, duplicate one or remove one. "Add a
  field" is a button under the tree now, and each command in the legend below it is one too, undo and redo
  among them ([0289](docs/decisions/0289-every-command-of-a-tree-has-a-button.md)).
- **Fixed: an empty form answers to its keys.** With no field to focus, the structure tree ignored `a`, `p` and
  undo, which is when somebody needs them most. Deleting the last field leaves the focus on the tree, so
  Ctrl+Z brings it back.
- **Fixed: leaving a tree by Tab leaves it.** In React, somebody who tabbed from the tree into the property
  panel and typed found the focus back in the tree after the first letter, where the next ones were commands:
  a `d` duplicated the field, and Backspace, for a typing mistake, removed it. A dialog opened from a tree now takes the focus, and Escape closes it.
- **Fixed: "Move" in the arrangement moves the item it names.** The dialog kept the item by its place. Taking
  that item out while the dialog was open, by its key or by an undo elsewhere on the page, let the next one
  slide into the place, and that one was moved or wrapped. The dialog closes now when the form changes under it.
- **Added:** `treeCommands`, `layoutCommands`, `treeCommandFor`, `layoutCommandFor`, `historyCommandFor` and
  `isAboutARow` in `@formancy/builder-core`: what each tree can be told, by which key, in the author's language.
  A builder catalogue of your own gains `keys.redo.key` and `keys.redo.what`, and `keys.undo.key` and
  `keys.undo.what` now speak of undo alone, so `treeKeyHelp` and `layoutKeyHelp` answer with a row more. Angular's
  structure tree no longer keeps Escape from the page while none of its questions is open.
  `workbench.css` dresses the new button as the part `tree-add`; a stylesheet of your own needs a rule for it,
  and for the buttons in `builder-keys` and `layout-keys`.
- **Fixed: a small form that took minutes to check.** A valid form of 792 bytes, its
  arrangement nested 17 deep, took `validateSchema` 68 seconds, and one of 426 bytes with a mistake 8 deep over a
  minute. A mistake in each of many fields took time by the square of them: two and a half seconds for a
  thousand fields of a type it does not know. A server checks a form somebody publishes in the thread that
  answers everybody else, so whoever may publish could stop it. The first two take milliseconds now, and
  256 KB of empty fields or rules about a second. Not every form is bounded: some thousands of choices that read
  one another's answers still take seconds, and the record names what else is left
  ([0290](docs/decisions/0290-the-validator-is-compiled-from-the-schema-rewritten-to-be-checked-once.md)).
- **Breaking, if you match on the `code` or the `path` of an error under `/layouts`: a mistake inside an
  arrangement is said where it is.** A misspelled property was reported for the node
  and again for each one around it, as "is not one of the allowed values: ." with nothing after the colon. Both
  the code and the path are others now; `MIGRATIONS.md` has both.
- **Breaking, if you import `@formancy/themes/room.css`: it is light, and so is the admin.** White sheets on a tinted ground and one
  violet, where there was a dark room with glass and gradients. **The names of the colours are the same and every
  value is another**, `color-scheme` included, so a page of yours that imports `room.css` changes with this
  release. What to look at on it is in
  [`MIGRATIONS.md`](MIGRATIONS.md)
  ([0292](docs/decisions/0292-the-room-is-light-and-has-one-accent.md)).
- **Breaking, if you set `--wb-signal` yourself and import `workbench.css`: the text on it is `--wb-on-signal`**, white
  unless you set it, where it was `--wb-surface`. On a light signal, set it dark
  ([`MIGRATIONS.md`](MIGRATIONS.md)).
- **Changed: `workbench.css` has the same colours by default.** The signal was blue and is violet, and what the
  builder worked out was violet and is teal. No text is smaller than 13 pixels, a chosen row has a line all
  round, and the line round a box to type in can be seen, so the panes are taller than they were.
- **Added:** `--on-client` and `--chosen` in `room.css`; `--wb-on-signal`, `--wb-chosen` and `--wb-field-edge` in
  `workbench.css`: the text on the accent, the ground of a chosen row, and the line round something to type in.
- **Fixed: a long structure tree is no longer drawn over the button and the keys under it**, from some twenty
  questions on in a window of ordinary height. And read right to left on a phone, a builder's question stands on
  the screen, where it stood beside it.
- **Fixed: in the admin, "Fill in" shows the form on a sheet and in a theme**, as the other previews do.
- **Fixed: a respondent who comes back to a changed form is told which questions are gone.** The resume notice,
  `ResumeNotice` in React and `formancy-resume-notice` in Angular, listed every change between the two versions as
  a question "no longer on this form", a new one among them, by its path in the schema. It names the questions the
  person had answered that the form no longer asks, in their words, and where none is gone, it asks them to look
  their answers through. **It takes the server and the renderer of this release to say it in words**; the renderer
  alone names what was removed, by its path
  ([0293](docs/decisions/0293-the-server-says-which-answered-questions-a-form-no-longer-asks.md)).
- **Fixed: a saved draft keeps every answer when its form is published again.** Each of these lost one, or put it
  under another question:
  - A question became text on the form: the answer was dropped when the form was sent. It became a group, or a type the
    answer does not fit: the form was refused over an empty box. Both are kept in `__orphaned` now, as a removed
    question's answer is, and in a list in the `__orphaned` of their row.
  - A question became a group or a list, or a list a group: the answer was replaced once somebody typed there, or as the
    form opened, where the list starts with rows.
  - A column of a list was renamed: it came back empty, with nothing said of it. It has its answers now, in every row.
  - One question was deleted and another renamed to its key: the deleted one's answer stood under the other.
  - A question was renamed in one version and again in a later one: a draft from between came back with the box empty.
  - A page was still open on the old version when a rename was published, and saved the draft by the old key.
  - An answer was set aside under a path that already held one: the second replaced the first. It is `fax#2` now
    ([0294](docs/decisions/0294-one-match-says-which-field-is-which-and-a-drafts-answers-follow-it.md)).
- **Breaking, if you read the answers in a list by key: a removed column's go to `__orphaned` in their row** when a draft
  is resumed, where they stayed under the old key. Responses stored before keep them where they are
  ([`MIGRATIONS.md`](MIGRATIONS.md)).
- **Fixed: publishing over a form with a renamed group no longer reports its fields as removed and added**, at every
  publish after the rename. And a field renamed to the key of one deleted in the same edit is reported as renamed, and
  the deleted one as removed, with its rules, where it was the reverse.
- **Added:** `matchFields` in `@formancy/spec`, which field of one version of a form is which of another.
- **Added:** `migration.setAside` in what a resumed draft answers with, each question's `path` and `label`. A words
  catalogue of your own gains `resume.changed`; until you translate it, it reads English.
- **Breaking, if you pass the resume notice `labels`: they go by the question's path**, `fax` or `home.street`, where
  only `model.fields.fax` was ever found ([`MIGRATIONS.md`](MIGRATIONS.md)).
- **Changed, on formancy.ai: the landing page's row of figures ends on the templates**, how many are ready to
  start a form from, where it ended on the number of decision records, which says little to somebody choosing
  a form builder. The number is counted from the catalogue when the site is built. The records are still
  linked from the page. No `@formancy/*` package changes.
- **Fixed, on formancy.ai: the landing page names the address the admin is at.** It showed one on port 4382,
  which `docker compose up` never started.
- **Fixed, on formancy.ai: the row of figures is one row again.** From 2026-12-22 the last one stood alone under
  the others on every screen wider than a phone, beside an empty column.

### What 0.17.0 knowingly does not have

Everything `0.16.0` listed still holds, but that the release's actions no longer declare Node 20, and its checkout and
installs without a token have run with every release since; that ng-packagr is at 22.3; and that a newer Node for the
image is offered by Dependabot. And of what earlier ones listed, the admin is opened in a browser now, by
`scripts/admin-browser-test.mjs`. New, or found while making this release:

- **Any script on the server's own address can read the admin's session**, so a deployment that serves pages of its own
  there gives them the session (0291; hazard C4; arc42 §11).
- **The release's SBOM does not name what the admin in the image is built of**, Monaco among it, whose DOMPurify
  3.4.17 has two open advisories. Both are ways round an option Monaco's code nowhere sets (0291; arc42 §11).
- **Not every form is bounded in the time it takes to check, nor its errors in their size**: at the 256 KB a request may
  have, some thousands of choices that read one another's answers take up to eighteen seconds. It takes the role that
  may publish (0290; hazard D3).
- **A text that is reworded leaves its translations saying what it said before**, and the Translations tab does not mark
  them (0288; hazard D9).
- **The resume notice names a question in the form's default language**, whatever the person reads the form in, unless
  the host gives its words. It does not name one that a rule may hide while keeping its answer (0293; hazard B2).
- **A question that moved into a group or out of one comes back empty**, its answer kept aside, and **what is kept aside is
  sent with the form**, also what stood on a page the answers walked past (0294; hazard B2).
- **A saved draft does not say which version its page had open.** What an open page saves after a publish is found under
  its field's present key and its first, and under no other. Where that publish gave the key to another question, the
  answer stands under that one. And nothing is reported (0294; hazards B1, B2; arc42 §11).
- **A field renamed back to its first key says nothing of the one in between**, and a rename declared by hand from the
  last key nothing of the first, so a draft under the key not said has its answer kept aside (0294; hazard B1).
- **A key taken from a deleted question and given to one added later brings an older draft's answer with it**, since the
  draft's version does not have the other question (0294; hazard B1).
- **The playground and the landing page are still dark** (0292; arc42 §11).

## 0.16.2 — 2026-12-23

**A maintenance release: the server's file collector no longer leaves rows and files behind, and formancy is
built on Node 26 with what it depends on brought up to date.** A deployment whose forms take files should
take it; nothing in it is as urgent as `0.16.1`.

- **From `0.16.1`:** set `FORMANCY_VERSION=v0.16.2` and replace the container. Nothing in the database
  converts, no setting changes, and the spec version stays 7. The collector's first pass, fifteen minutes
  after the start, begins on what earlier ones left.
- **From `0.15.0` or `0.16.0`:** replace that container now, for the flaw in its Node that `0.16.1` below
  describes. From `0.15.0` read [`MIGRATIONS.md`](MIGRATIONS.md) first: saved drafts expire from `0.16.0` on.
- **From `0.14.0` or earlier:** replace that container too. Its Node 22.12.0 lacks ten security releases of
  its line, and by Fastify's own advisory somebody without a login can use up the server's memory
  ([SOUP-DECLARATION](docs/regulatory/SOUP-DECLARATION.md), *Known anomalies*). Read `MIGRATIONS.md` first, from
  your release on.
- **An image built from a checkout:** update the checkout, then `docker compose up -d --build`.
- **From npm:** `@formancy/server` has the collector's fixes and asks for postgres.js `^3.4.11`.
  `@formancy/angular` and `@formancy/builder-angular` are bundled without comments, and
  `@formancy/code-style` raises its peers to ESLint `^10.17.0` and Prettier `^3.10.3`. The source of the
  others changes in nothing but their number, save a comment in `@formancy/server-core`.
- **A `Storage` of your own** has to delete however many files `deleteFiles` names; one that gives each a
  parameter of its own in a single statement fails on a large pass, as formancy's did.

What changed, the server's part first:

- **Fixed: the file collector deletes the rows of the files it took, however many they are.** They went
  in one statement with a parameter a file, and the driver sends fewer than 65,534 in a query. A pass over
  about that many files or more removed their bytes and none of their rows, and every later pass took the
  same files again and failed the same way. In `0.16.0` and `0.16.1` no response lost a file by it, since
  none can claim a file a pass took: what stayed were the rows, with the names the files were offered under,
  and one client can get there on a public form that takes files. From `0.2.0` through `0.15.0` such a file
  could still be claimed, and a response naming it was accepted without it. The rows now go 5,000 at a
  time, and what an earlier release left goes with the first pass that reaches it. Coming from `0.15.0` or
  earlier, a response can still name such a file until the first pass, and one a saved draft names for as long
  as the draft is kept ([SAFETY-ANALYSIS](docs/regulatory/SAFETY-ANALYSIS.md) B10).
- **Fixed: a file the store refuses to remove no longer keeps the others from being collected.** The
  collector's pass stopped there and deleted no row. So one file always refused, such as one in a directory
  another user made, kept the row of every file it took, and the bytes of those each pass had not reached.
  Through `0.15.0` a response could still name a file such a pass had removed, and was accepted without it. A
  pass now goes past it, and leaves the rest to the next once refusals have taken a minute, as they do when an
  object store no longer answers. The log still has one `collector.failed` for such a pass, now written when
  it is done. A refusal of the object store's is read to its end, so that it does not keep its connection
  ([0287](docs/decisions/0287-a-pass-of-the-collector-goes-past-a-file-the-store-refuses-and-stops-once-refusals-have-taken-a-minute.md)).
- **Changed: `@formancy/server` asks for postgres.js `^3.4.11`, and its image carries it, for two fixes
  no advisory names.** Before 3.4.11 an object with an array under `raw`, handed to `sql(value)`, was
  taken for the text of a query, so a request's JSON could be SQL. The server makes no such call in any
  release, so it was not open to this; a host that shares its driver with the server gets the fix. And
  before 3.4.10 a query the driver could not build left a busy connection one answer behind, so that a
  later query was given another's rows or waited for ever: the file collector's delete could do it, on a pass
  too large for one query (the first entry). The driver stays on 3, which is still maintained: 4 is a
  rewrite first released on 2026-10-29.
- **Changed: fifty packages formancy is built, tested and drawn with are at their latest minor or
  patch, and pnpm at 12.30.1.** pnpm before 12.10.0 can be made to write outside its store, by a
  setting this repository does not use. Seven more advisories are fixed, six on `domutils` and one on `hono`,
  by an override and in the lockfile: `domutils` is under what draws the documentation, and `hono` comes
  with the MCP SDK, whose HTTP and AWS Lambda parts `@formancy/mcp` does not load. Three more are fixed in
  the server's image that neither `pnpm audit` nor Dependabot shows: Fastify 5.12.10
  (GHSA-7qrp-hgc9-5878, high, over HTTP/2, which the server does not speak), `@fastify/rate-limit` 11.3.0
  (GHSA-24mh-2vvh-5r45) and `@fastify/proxy-addr` 5.1.3 (GHSA-fmr2-3fr5-78g8, where `FORMANCY_TRUST_PROXY`
  is a link-local IPv6 address with its zone). Among the others there are recheck 4.6.2, jose 6.3.1 and
  drizzle-orm 0.45.4, all within the ranges published
  ([SOUP-DECLARATION](docs/regulatory/SOUP-DECLARATION.md), *Known anomalies*).
- **Changed: formancy is built, tested and released on Node 26, as the server's image runs.** CI and
  the release ran 22, which ends on 2027-04-30. What a host needs does not move: Node 22.19 or newer,
  and on 26 26.15.1 or newer, tested on 22.19.0, 24 and 26. The image's next Node is offered by
  Dependabot the day after it is out rather than after a week. For a contributor: Node 26, and pnpm by
  `npm install --global --allow-scripts=pnpm pnpm`, since Node 26 ships no corepack
  ([0285](docs/decisions/0285-ci-the-release-and-the-image-run-node-26-and-the-lowest-a-host-may-run-stays.md)).
- **Fixed: CI and the release no longer run a Node with CVE-2026-143945.** `.github/node-version`
  held `26`, for which `setup-node` takes the release the runner already has, and that was 26.15.0, so CI
  built and tested on it after the server's image had moved to 26.15.1. The file and the run on 26 in
  `compatibility.json` now ask for 26.15.1 or a later 26, and a test refuses a range that lets a flawed
  release through. The release job never ran on one: `0.15.0`, `0.16.0` and `0.16.1` were released on Node
  22.24.0, and this is the first released on 26. The images of `0.15.0` and `0.16.0` run 26.15.0, as
  `0.16.1`'s notes say.
- **Changed: the release runs five of its third-party actions at their newest major**, four of them on
  Node 24 rather than the Node 20 GitHub removed, and names the Cosign that signs, 2.6.6, where a new installer would
  have brought Cosign 3. What a reader runs to verify a release stays the same
  ([0286](docs/decisions/0286-the-release-signs-with-a-cosign-it-names-and-stays-on-2-until-3-has-signed-without-a-key.md)).
- **Changed: the JavaScript of `@formancy/angular` and `@formancy/builder-angular` has no JSDoc in it**,
  about a quarter less of it, since ng-packagr 22.3 bundles them. The type declarations keep theirs,
  which is where an editor reads it.
- **Changed: `@formancy/code-style` asks for ESLint `^10.17.0`, Prettier `^3.10.3` and typescript-eslint
  `^8.76.0`,** the versions its suite runs. `no-unnecessary-type-assertion` finds more in 8.76, seven
  assertions here, so a repository that takes it may have to remove some.
- **Changed, on formancy.ai: Formancy Report's product page describes 0.4.0, released on 2026-12-21, and
  Formancy Data's names 0.7.1, released on 2026-12-23.** Report's page gains what its release brought:
  translations and changes an AI model proposes and a person accepts, places to sign, and a form's photos
  and drawn signature in print. Every sentence of both was read against its release, and those that said
  more than the module does are corrected. The ones a buyer may have relied on: Report's server needs a
  Formancy Data licence in production, as its Data provider does; Report reads Formancy Data 0.5.0; a
  report it cannot draw as PDF/A-2b is refused; and a record of Data and its child rows are saved in one
  transaction, which a trigger on SQL Server can end early. The daily check `product-pages.yml` had failed
  since 2026-12-22. No `@formancy/*` package changes
  ([0273](docs/decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).

## 0.16.1 — 2026-12-22

**A security release of the server's image, and every deployment of `0.15.0` or `0.16.0` should take it
now.** Those images run a Node in which a request without a login can crash the server, and by the
Node.js project's account run code in it (CVE-2026-143945, the first entry below); `0.16.1`'s runs Node
26.15.1.

- **From `0.16.0`:** set `FORMANCY_VERSION=v0.16.1` and replace the container. Nothing in the database
  converts, no setting changes, and the spec version stays 7.
- **From `0.15.0`:** this is `0.16.0`'s upgrade too, so read its *Upgrade in this order* below and
  [`MIGRATIONS.md`](MIGRATIONS.md) first. **A saved draft expires from then on**: those already there
  are deleted with their answers thirty days after the upgrade unless they are saved again. Whoever
  cannot take that now builds `v0.15.0` from its checkout with `node:26.15.1-alpine3.25` in both `FROM`
  lines of `packages/server/Dockerfile`.
- **An image built from a checkout** of either has the same Node. Update the checkout, then
  `docker compose up -d --build`: without `--build` compose starts the image it has.
- **A host that runs `@formancy/server` from npm** on its own Node 26 moves that Node to 26.15.1 or
  newer, whatever version of the package it is on.

Of the npm packages, one changes beside its number: `@formancy/themes`, whose `workbench.css` now
dresses every button the builder draws. The rest of the entries are formancy.ai's site, playground and
documentation, and how the project is built.

- **Security: the server's image runs Node 26.15.1, for a critical flaw in the Node of the images of
  `0.15.0` and `0.16.0`. Replace a container of either now.** Those run Node 26.15.0, whose
  `JSON.parse` corrupts the process's memory on malformed, deeply nested input: by the Node.js
  project, somebody who can send the server JSON, and the public routes take it without a login, can
  crash it and run code of their own in it
  ([CVE-2026-143945](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability),
  CVSS 9.8). The exploit that project was shown ran code only where no HTTP reverse proxy stood in
  front of Node and the application sent the JSON back; it says that is no guarantee, and that a crash
  needs neither. Neither the limit on a request's size nor catching the error helps. The flaw is Node's
  and not the package's. Node 22 and 24 do not have it, and nor does an image up to `0.14.0`, whose Node
  22.12.0 lacks ten security releases of its own. Node published the fix on 2026-12-17 as an ordinary release, and `0.16.0` was
  released five days later without it.
- **`workbench.css` dresses every button the builder draws, wherever a host mounts it, and gives
  way to any rule of the host's.** It dressed them through `.wb-pane button`, the admin's pane, so
  a builder in a host's own pane drew the browser's button wherever no other rule reached: "Add a
  rule", a choice's Remove, "Add a choice", "Add “Other, please specify”", every button of a rule
  being written and the tree's and the arrangement's dialogs, in both builders; the playground's
  "Add a rule" was 77×21px in 13.33px Arial. The property panel, the logic panel, the arrangement
  pane and the dialogs now join the rule that dresses the panes added later, with its hover,
  disabled state and ring, and that rule now weighs nothing — every selector of it under
  `:where()`, the button's state included — so a host that says nothing about a builder's button
  gets it, and a host rule about it that weighs anything, a plain `button` being enough, wins
  wherever it stands. One that weighs nothing too, under `:where()`, wins only after
  `workbench.css`, since a tie goes to the later rule; and the theme's heavier rules for particular
  buttons, such as a comparison's quiet Remove, still beat a host's plain `button`.
  So, by the stylesheets and not measured, the admin's fields in the panes added later — the
  prompt, the relay, the scenarios, a datagrid's columns, a group inside a condition, the
  translations and the save block — now draw the admin's own ring, as its other fields do,
  rather than the workbench's; `.wb-pane` still says more there.
  Measured in Chromium on its demo page, the Angular starter's Material buttons in its panels are
  drawn as in `0.16.0` at rest and under the pointer, and take the workbench's ring, in the
  starter's colours, where they drew the browser's, and its fading when disabled, which the
  starter does not say.
  `scripts/builder-buttons-browser-test.mjs`, new in `pnpm test:browser`, reads each button in
  Chromium, and that the lightest rule a host can write still wins. "Add an arrangement" is in the
  arrangement pane and dressed by the same rule, but the playground never draws it, so nothing
  reads it.
- **The playground** (it is the site's, and no package ships it):
  - no longer scrolls sideways at 320 pixels, where the renderers' 22rem column held the page at
    381px and the builder's tabs held the Editor pane at 343px (and at 375, measured by hand);
    nor from the breakpoint at 1,025 pixels to 1,040, where the panes' minimums and the gaps
    between them did not fit; nor at 1280 with the text at twice its size, where the minimums
    alone were 1,888px. Each pane's minimum is its rem or its share of the row, whichever is
    less, and the rem wherever the row holds all three. `pnpm test:browser` now loads it at 320,
    asks every pane the switch shows, and the row at 1,025 pixels at both text sizes (WCAG 1.4.10);
  - marks the previews and the switches over them with the language they are drawn in, so German
    is no longer read as English, and each of the schema's problems with the builder's language,
    or English where the catalogue passes the validator's own English through (WCAG 3.1.2),
    and names each preview by its pane's heading, outside the mark. Not the builder, whose own
    words and the document's are in two languages until its parts mark their own; and a message
    the starter's French leaves untranslated, on purpose, is drawn in English inside a preview
    marked French;
  - shows each header select's longest choice whole wherever the header's line can hold it, and
    gives a select the whole line where it cannot: at 320 pixels the header read "Englis" and
    "Blueprin", and at 390 the theme's choice was 69px short. A switcher takes its own line where
    two do not fit, so the header is taller at 320, 233px from 175;
  - draws `#fff` in the theme editor's swatch as white, where any hex but six digits was black;
  - draws the Schema view's line numbers at 4.86:1, from 1.97:1 (WCAG 1.4.3);
  - lays the builder's toolbar out in its two rows from the first frame, where it broke into a
    second once the page's faces arrived and moved the builder: layout shift at load at 1920
    pixels is 0.002, from 0.073;
  - draws its own chrome one way where it repeats — one small uppercase label in the page's face,
    one heading height, one select, one focus ring, a pressed state on its buttons — on one scale
    of room and corners, and leaves the builder's parts to the workbench's ring.
- **Changed, on formancy.ai: a part opens on its heading, the landing page shows the paid modules
  once, and a product page opens on what its module makes.** Every band and page opened on a small
  uppercase label above its heading, so each said its point twice, and the landing page listed the
  three paid modules again in its licence section right under their cards. The labels and the
  gallery's area numbers are gone; the licence section keeps its paragraph saying the modules are
  not free and where to ask, and links none; a module's card names it before its sketch. A product
  page's example stands beside its words from 64rem, 159 pixels down at 1280×800 where it began 951
  to 984 pixels down, below the first screen, and its release sits in the offer beside the terms
  ([0280](docs/decisions/0280-a-part-opens-on-its-heading-the-landing-page-shows-the-paid-modules-once-and-a-product-page-opens-on-its-example.md)).
- **Changed, on formancy.ai: the site's pages share one shell, one content edge and one spacing
  scale**, decided once, in `shell.css` for the tokens and type and `chrome.css` for the bar, the
  footer and the backdrop, and checked in a browser. Measured on 2026-12-22 against `0.16.0`'s
  build: tabbing backwards left 25 controls under the sticky bar on the templates page and 3 on the
  landing page, and leaves none; with reduced motion asked for, six of eight pages still moved, and
  none does; the landing page could be scrolled sideways, 253 to 267 pixels on a phone as the hero's
  orbit turned, and cannot; at 1920 the wordmark began at 80 pixels and the headlines under it at
  160, 432 or 528 by page, and all begin at 160; and the layout shift on Formancy Data's page and
  the Angular page, 0.07 to 0.14 across runs, is 0.0001 or less, with the faces of each first screen
  preloaded and the headlines' serif falling back to a Georgia drawn to Fraunces' width and height.
  The landing page is 1,155 pixels shorter at 1280 and 2,035 at 375. The footer links the templates
  and the Angular page the bar hides on a phone, a German or French template is marked as such on
  its card and in its preview, the gradient a chosen control is drawn in keeps 4.70:1 for its ink
  where it was 4.30:1, and no word in the hero's studio is under 12 pixels. The legal notice and the
  privacy notice are drawn in the site's shell, its bar, footer, faces and share card, rendered by
  the build, and `pnpm build:web` refuses either with a script
  ([0281](docs/decisions/0281-the-sites-pages-share-one-shell-one-content-edge-and-one-spacing-scale.md)).
- **Changed, on formancy.ai: the running submission steps aside where it would cover something, and
  no band keeps a lane for it.** On `0.16.0`'s build it covered 78 lines of the landing page read
  down at 768 and 90 read back up, and 3 to 24 at the wider widths, since six parts of the page
  kept a lane for it from 62rem and the rest did not. Keeping one on every band, as this change first did, left a third of the
  screen empty at 768, put the module cards and the readings in their phone layouts there, and still
  let the panel cover the hero's form on the way back up; it was the lane
  [0053](docs/decisions/0053-the-page-is-the-product.md) had taken off for leaving the frame empty.
  Now no band keeps one; the panel is drawn from 62rem, and from there fades out in 80ms, and takes
  no pointer and no focus, wherever a heading, a paragraph, a grid or a window under it reaches its
  column, unless focus is already in it, which stepping aside would drop. Where it comes to rest it
  covers no line at 1000, 1280, 1440 or 1920 read either way; a page scrolled 48 pixels in less than
  the 80ms fade, and the frame or two it takes to start, can pass a line under it while it fades.
  It is on screen for a fifth to a half of the page where it was on nearly all of it
  ([0282](docs/decisions/0282-the-running-submission-steps-aside-where-it-would-cover-something-and-no-band-keeps-a-lane-for-it.md)).
- **Changed, on formancy.ai: the documentation looks like the site it belongs to, and reads on a
  phone and at twice the text size.** It was in its framework's own blue and the reader's own
  sans-serif, one click from a site and a playground that share a shell. It takes the site's violet,
  darkened in the light theme so that a link is 6.59:1 on white, and IBM Plex Sans and Mono, served
  from its own origin; light and dark still follow the reader's machine. And, measured on
  2026-12-22 against the build before it:
  - a table wider than the screen scrolls in a box with a shadow at the edge it runs past, a name
    from its heading and a place in the tab order, and is still a table to a screen reader; the
    self-hosting page's environment table was 573 pixels in a phone's 343 with nothing to say so;
  - with the text at twice its size the column keeps 437 pixels or more beside a sidebar, where it
    was 137 wide at 801 pixels and nothing at all at 1153 and 1280, and the header's controls stay
    in the window;
  - the home page says what formancy is on its first screen, where that began 2,155 pixels down a
    phone: its status is one paragraph, and the release each spec version needs and what the server
    has follow the introduction, every fact kept;
  - code wraps instead of scrolling sideways, but for two blocks whose columns only line up unwrapped;
  - the documentation links the playground, in its header and in a phone's menu, and the playground
    the documentation, both its links now on its header's first row: a row taller on a phone from
    375 pixels, and a row shorter from 1,025 to 1,074;
  - passing the pointer over a link to the rest of the site no longer logs an error: the page
    behind it was prefetched, which the documentation's own policy refuses. And on a phone the
    header's link home has its name, where a screen reader found an empty link.

  `scripts/docs-browser-test.mjs`, new in `pnpm test:browser`, reads each of these in Chromium. A page
  loads 60 to 99 KiB of faces where it loaded none
  ([0283](docs/decisions/0283-the-documentation-takes-the-sites-accent-and-faces-and-a-wide-table-scrolls-in-a-named-box.md)).
- **Fixed: 21 of the 23 published advisories on what formancy is built, tested and shipped with, one
  of them in the server's image.** The image carried semver 7.8.5, which takes 635 ms over a version
  range of 16,000 characters and four times that over twice the length; Fastify gives it the ranges
  its plugins declare and nothing of a request, and a fresh install from npm had the fix already. The
  admin's and the playground's schema editor goes to monaco-editor 0.58.0, whose own DOMPurify is
  3.4.17 where it was 3.4.8. Two advisories on that one stay open until a Monaco carries 3.5.0: both
  are ways round an option the editor does not use. The rest is what builds the documentation and
  runs the tests.
- **Changed: Dependabot opens a pull request for an advisory, and once a week for ordinary updates a
  week old.** GitHub listed the advisories and nothing followed from the list. It merges nothing,
  raises no published range that already admits a release, and holds TypeScript where Angular needs
  it. For a contributor: the CLA record exempts the bot by its own address
  ([0284](docs/decisions/0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)).
- **Fixed: the browser gate's sideways checks read the page before it had moved.** They scrolled
  with `scrollLeft` under the site's `scroll-behavior: smooth` and read the position back at once,
  so the landing page that slid 188 to 209 pixels at 1280 read 0. They scroll instantly now, and
  failed on the landing page at every width before the fix above. No `@formancy/*` package changes.

## 0.16.0 — 2026-12-22

**A minor release; the spec version stays 7.** `0.16.0` reads and writes what `0.15.0` does, so a
document moves between the two either way and nothing stored converts; no spec version is open.
Most of it is the server and the themes. The file collector takes a file before it removes
its bytes, so a file a submission has just claimed is no longer deleted under it (0270); a saved
draft holds the files it names, and a draft expires, thirty days after its last save unless the
deployment says otherwise (0271); replicas starting at once on one database take turns rather than
one failing (0272); every start replaces the version and audit triggers in place, so neither is
ever missing; a database first made by `0.1.0` checks a form's access as a new one does, and a start
that cannot add the check is refused (0274); and a change of a form's access is audited with what it
left and what it found, in the change's own commit, so a cleared allowlist is no longer recorded as
`unchanged` (0279). Every shipped theme draws a toggle as a switch rather than a checkbox (D7b);
shows on a chosen checkbox or radio that it is disabled, invalid or has the keyboard on it, and on
any checkbox or radio that it is both disabled and invalid, and draws every typeahead's arrow in its
room (D7a, D7c); shows a rating step disabled and invalid
(D7c); and under forced colours draws a chosen radio and rating step as chosen and a disabled
checkbox, radio or switch in GrayText (D7d). `@formancy/angular` and `@formancy/builder-angular`
declare `@angular/common`, which they import. On formancy.ai, a product page is dated by its own
reading and checked each morning against its module's latest release (0273, 0278), and the README
leads with what formancy does and the modules sold beside it (0275); neither changes a package. It
is the first release cut by GitHub's own actions on Node 24. It is a minor release because it
breaks a host, where a breaking change lands before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A
host takes it by choosing it**: one on `^0.15.0` keeps `0.15.0` until it moves to `^0.16.0`, which
is when the Breaking entries below apply, and a server run from `compose.published.yaml` runs the
tag `FORMANCY_VERSION` pins.

**Upgrade in this order.** The readers and the documents need nothing: `0.15.0` reads what
`0.16.0` writes, and the reverse. A deployment implementing `Storage` itself changes its storage
with the upgrade, since the port changes in three places and a storage on the old one does not
compile against `0.16.0`. Before it upgrades, a
deployment whose database was first made by `0.1.0`, and whose `forms.access_submit` was ever
written other than through the server, runs the query in [`MIGRATIONS.md`](MIGRATIONS.md) and corrects
what it finds, since `0.16.0` refuses to start on such a value. A deployment
that must keep what respondents typed and did not send for longer than thirty days sets
`FORMANCY_DRAFT_LIFETIME_DAYS` before it upgrades; the drafts already there are given thirty days
from the upgrade whatever it says, and `MIGRATIONS.md` has the statement for another lifetime. Then
the replicas, every one together, which from `0.16.0` all start: during a rolling upgrade a `0.15.0`
replica's collector still races a claim and takes a file a draft holds a day after its offer, and
its start takes no lock and drops the two triggers for a moment. `MIGRATIONS.md` says how to keep
the old replicas from collecting instead. The first start reads every saved draft, measured at
7.0–8.4 s for 100,000 drafts on 2026-12-18, and a start begun meanwhile waits for it.

**What a host sees change.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to do for the three
Breaking entries on `Storage`, for a host calling `setFormAccess` itself, for a reader of the audit
log's access entries, for a database first made by `0.1.0`, for starts that take turns and for
drafts that expire; each is told in full below.

- **Breaking, for anybody implementing `Storage`: `updateFormAccess` answers `FormAccess | null`
  and takes an `audit` builder**, called once inside the change's transaction, so the entry
  commits with the change or neither does; a storage whose method answers nothing fails to compile.
  **`setFormAccess` writes the entry itself**, given `actor` and `requestId`, so one a host wrote
  after it is now a second, and it rejects with an error named `StorageLostFormError` where the
  storage finds no form it had just found (0279).
- **Breaking, for anybody implementing `Storage`: `takeAbandonedFiles` replaces `abandonedFiles`,
  `deleteFiles` deletes only a file that is `collecting`, and `insertSubmission` answers an
  `InsertOutcome`**, where it answered a boolean and threw; a caller testing the boolean still
  compiles and is never told it was refused (0270).
- **Breaking, for anybody implementing `Storage`: `keepDraft(record, files)` replaces
  `upsertDraft`, `deleteExpiredDrafts` is new, and `DraftRecord` has `expiresAt`** (0271).
- **A draft expires**: one not saved for thirty days, or the deployment's lifetime, is answered
  `404 unknown_draft` on resume and deleted within the hour with its answers, which deletes what
  respondents typed and did not send (0271).
- **A start can be refused, and can wait**: on a database first made by `0.1.0` whose forms hold an
  access other than `authenticated` or `public`, with `UnknownFormAccessError` naming them (0274);
  and while another start makes the schema (0272).
- **A `form.access.changed` entry has a new detail**: `submit` and `allowedOrigins` as the change
  left them, `submitBefore` and `allowedOriginsBefore` as it found them, the allowlist in words and
  a list as JSON after `allowlist: `, where a list was joined with spaces; and a change whose entry
  cannot be written is not made, and answered `500` (0279).
- **A response naming a file that another response or the collector took after the server checked
  it is refused `422 unknown_file`**, where it was a `500`, and a response naming one file twice is
  stored (0270).
- **Every shipped theme draws these controls otherwise**: a toggle, a chosen checkbox or radio
  that is disabled, invalid or has the keyboard on it, a checkbox or radio both disabled and
  invalid, a rating step, Pop's chosen box in a chip and a typeahead's arrow (D7a to D7c); and,
  under forced colours, a chosen radio, matrix option and rating step, a disabled checkbox, radio or
  switch and a typeahead's active row (D7d).
- **`@formancy/angular` and `@formancy/builder-angular` take `@angular/common` as a peer**, at
  `^22.0.0`, which an Angular application has.
- **New API**, each told below: `FormAccess`, `InsertOutcome`, `DRAFT_LIFETIME_DAYS` and
  `namedFileIds` in `@formancy/server-core` (0279, 0270, 0271); `UnknownFormAccessError` in
  `@formancy/server` (0274); `createApp`'s `draftLifetimeDays`, and the draft sweeper
  `startBackgroundWork` starts beside the others (0271); and `unknownFiles` in a draft save's answer
  (0271).

**Fixed: a checkbox or radio both disabled and invalid shows both, in every theme; and a disabled
chosen checkbox in Blueprint and Dusk is seen to be chosen.** In Pop, chosen or not, and in Blueprint where
it was not chosen, a checkbox or radio both disabled and invalid was drawn pixel for pixel as one
only invalid, from `0.2.0`, the first to draw one, through `0.15.0`: the field's rules for disabled
and for invalid weigh the same, and invalid's comes later. It still could not be changed, and the
field said what was wrong in words beneath it; what was lost was seeing that it was locked. Now, as
on a rating step, invalid takes the edge, the ring or the shadow, and disabled the fill. Pop lays a
box both flat on its disabled fill and draws invalid's pink as its edge, 6.43:1 from the ink edge
either state alone keeps: a flat box casts no shadow to draw the pink in, and invalid's wash is
1.02:1 from the disabled fill. Only in Pop's own colours, since under forced colours the pink edge
would outweigh the GrayText that says disabled there. Blueprint keeps its red edge and ring and
fills the box with its chrome, or, chosen, with the faded ink a disabled chosen one takes, 2.73:1
from the red the change that painted invalid on a chosen box (below) filled it with, which left a
chosen circle both saying disabled by its inner ring alone, 1.13:1 from the paper one. Dusk and
Paper drew both already: Dusk its red edge and ring on its darker well, Paper its vermilion hairline
with the foot dotted.

Disabled, a chosen checkbox in Blueprint and Dusk was drawn, by the change that first painted the
state on a chosen box (below), on the fill a disabled one not chosen has, the chrome or the darker
well, with its tick faded, and said chosen by that tick alone: a stroke two pixels wide, it changed
13 and 9 pixels by 2:1 where a line along a side is 17. No release drew it so. In Blueprint it is
filled and edged with the faded ink now, as a chosen circle's dot already was, 2.39:1 from the
chrome, its tick in the paper. In Dusk it is filled with the dim ink a chosen circle's dot already
was, its tick in its own dark; but that fill is 2.09:1 from the well, a hair over the 2:1 a pixel is
counted at, so a chosen box and circle disabled are edged in the muted ink as well, 2.65:1 from the
edge of one not chosen. The fill cannot go further from the well: a chosen box both disabled and
invalid differs from a chosen one only invalid by its fill alone, 2.18:1 from the signal, and the
well and the signal are 4.55:1 apart. Contrasts are computed from the colours Chromium computes, on
2026-12-21.

A switch both disabled and invalid is not changed here. In every release from `0.2.0` through
`0.15.0` it was drawn pixel for pixel as one only invalid in Pop and Blueprint, on or off, and in
Dusk when on; Dusk's when off differed from one only invalid by its darker well alone, 1.15:1, as
disabled alone does, and Paper's by its dotted edge, 9 pixels by 2:1. After `0.15.0`, since the
change that made the toggle a switch (below), Pop's and Dusk's show disabled when on, by 262 and 499
pixels; Blueprint's, on or off, and Pop's when off are still drawn as one only invalid. Measured on
the playground's switch against each release's stylesheets, on 2026-12-21.
`scripts/toggle-browser-test.mjs` holds a switch both to every part invalid paints on it, in
computed values; nothing asks whether it shows disabled (arc42 §11).

`scripts/checked-browser-test.mjs` reads a checkbox or radio both disabled and invalid against one
at rest, against one only invalid, which it must differ from as disabled, and against one only
disabled, which it must differ from as invalid, in computed values and then drawn, chosen and not,
by the thresholds it holds the other states to; it fails unless the two together draw an edge
invalid changes in invalid's colour and keep each part either alone paints where the other leaves
it as at rest, which `scripts/disabled-and-invalid.mjs` now asks of a rating step and a box alike;
and it fails unless, disabled, invalid or both, a control chosen changes from it not chosen by 2:1
over as many pixels as a line along a side has, by one function in `scripts/seen-in-pixels.mjs`
that the rating step's and the forced-colours checks now share. Every cell seen or seen chosen, in
those checks and the switch's, is held as well to the pixel its count turns on, the line's-th
strongest of those that change by 2:1, which must change by 1.05 × 2:1 at the least; a switch that
is on, whose count is half of what it changes off, at that half. A cell a hair over the threshold
fails rather than passing on rounding, the mirror of a faint cell, and the least any passes by is
printed. Watched failing for an on switch with its pixels taken 15% weaker, Dusk's and Paper's
invalid in both renderers, which its count alone passed. A question with nothing in it to ask, as Pop's for the edge invalid draws
where it draws none, is printed as not asked rather than passed. Named as drawn fainter on purpose,
as disabled alone is there, each failing once drawn plainly: both against invalid alone on a box
not chosen in Blueprint, its chrome 1.03:1 from the wash, and in Dusk, its well 1.01:1 inside a
list, and in Paper, chosen or not, its foot dotted. `scripts/forced-chosen-browser-test.mjs` asks
a control both disabled and invalid under forced colours for the GrayText it asks of one only
disabled, which is what keeps Pop's pink edge to Pop's own colours. Failed on `main`, 38 checks in
both renderers: in Pop, chosen and not; in Blueprint, its box not chosen painted as one only invalid
and its chosen circle told from one by no pixel at 2:1; and on Blueprint's and Dusk's disabled
chosen checkbox and Dusk's circle, by too few pixels or by pixels 2.09:1. And again with each rule
taken out in turn: Pop's for both; Pop's media query, which let its pink edge outweigh the GrayText
under forced colours, 8 checks; Blueprint's chrome for a box both, which left it painted as one only
invalid; Blueprint's faded ink for a chosen one both, which the comparisons with each state alone
passed and the chosen comparison did not, the dot gone; in Blueprint and Dusk a disabled chosen box
put back on the chrome or the well with its tick faded; and Dusk's muted edge, which left its
disabled chosen box and circle told from one not chosen by their fill alone, 6 checks.

**Changed, for contributors: GitHub's own actions run on Node 24, and the release's checkout leaves
no token on disk.** Every CI job carried GitHub's warning that Node 20 is deprecated, for
`actions/checkout@v4`, `actions/setup-node@v4` and `actions/cache@v4`, and `v0.15.0`'s release run
for the first two and four more. Every workflow now runs checkout and setup-node at v7 and cache at
v6. The release job's checkout sets `persist-credentials: false`: its token can write the
repository, its later steps run `pnpm install` and fetch cdxgen with `npx --yes`, where a
dependency's install script could read a token kept on disk, and nothing there needs git to
authenticate. setup-node 7 exports no placeholder `NODE_AUTH_TOKEN` with the `.npmrc` it writes, so
the release's steps that do not name the token install with it unset, which pnpm 12.4.2 and npm
10.9.4 were seen to do with that `.npmrc` on 2026-12-21, locally and not on a runner. No pull
request runs the release job, so `v0.16.0`'s run is the first of both on a runner: the checkout
that keeps no token, and the installs with none set. `apps/docs/src/workflow-actions.test.ts` reads the workflows with a YAML parser and
fails on one of GitHub's actions below the first major of it that runs on Node 24, one named by a
branch, a workflow it cannot read whole, and a checkout in a job whose token can write that keeps
its credentials without a reason; it failed on `main` naming every use of the three, and on the
release job. The four third-party actions `release.yml` pins still declare Node 20, which GitHub
runs on Node 24, as it ran them for `v0.15.0`'s release; moving one is a new major whose first run
would be a release, recorded as debt (arc42 §11.2). No `@formancy/*` package changes.

**Fixed: a rating step shows that it is disabled and that it is invalid, and both at once, in every
theme, and which step is chosen still shows; Pop fills a chosen box in a chip with paper; and
Paper and Blueprint draw an invalid box or circle plainly.** A rating step is a label
holding a radio nobody sees, laid over it, and the number. Every theme's disabled and invalid rules
reach a field's radios, which on a rating are never seen, and none reached the step, so a disabled
rating and an invalid one were drawn exactly as an enabled, valid one, chosen or not, in every theme
and both renderers, from `0.4.0`, the first to draw a rating, through `0.15.0`. A disabled one still
could not be changed, and an invalid one still said what was wrong in words beneath it. Each theme
now draws both on the step in its own terms: Pop lays a disabled step flat on its disabled fill with
its edge and number in the muted ink, and gives an invalid one the wash and a pink shadow an invalid
box has; Blueprint fills a disabled step with its chrome, and draws an invalid one's edge in its red
over the wash; Dusk sinks a disabled step into its darker well, and rings an invalid one in the red;
Paper dots a disabled step's foot and fades its number, and draws an invalid one's foot in
vermilion. Where a state takes the colour that said chosen, the chosen step says it otherwise, since
a state that hid which step is chosen would hide the answer: Pop's keeps a ring of ink inside its
edge when disabled, and its yellow lifted in pink when invalid; Blueprint's keeps an edge two pixels
deep; Dusk's turns to a grey slab with its number in the text colour when disabled; Paper's foot and
number turn to ink when disabled, and its foot is drawn twice as deep when invalid. A step both disabled
and invalid shows both: invalid takes the edge, Pop's shadow or Paper's foot, and disabled the fill
or the number, as a checkbox or radio now does too (above). Only in a theme's own colours: a fill there would take away the
Highlight that says chosen under forced colours, and Paper's colours, which a fill does not set,
would be replaced there, its chosen number's ink in place of the HighlightText; so under forced
colours a step still draws neither state (arc42 §11).

`scripts/rating-browser-test.mjs`, new in `pnpm test:browser`, puts each theme on the playground's
rating in both renderers and asks Chromium that disabled, invalid and the two together paint the
step otherwise than at rest, chosen and not; that the two together paint it otherwise than either
alone, draw an edge invalid changes in invalid's colour, and keep each part either alone changes
where the other does not; and that under the pointer, read where the easing the pointer starts
settles, an invalid step is painted otherwise than a valid one: read on the way, Dusk's step, which
eases over 120 ms, was read as it was before the pointer came. It then
draws each step alone, and fails unless each state changes, by 2:1, as many pixels as a line along
one side of the step has, chosen and not, and chosen at least half as many as not; unless a step
both disabled and invalid is told by the same measure from one only invalid and from one only
disabled; unless in each state the step chosen is told from it not chosen; and unless the keyboard
on a step, invalid as well, changes every side by 3:1. Named as drawn fainter on purpose, as on
their checkboxes, each failing once it is drawn plainly: disabled on a step not chosen in Blueprint
and Dusk, which changes its fill alone by less than 2:1, and in Paper, whose foot is a hair and
whose number fades, invalid as well or not. Every margin is printed, how far a faint cell lies below
its line among them, and each mark is drawn to stand clear of its threshold rather than on it: in the
first version of this change Dusk's disabled chosen step said disabled by its number alone, its
muted edge 1.3:1 from the signal it replaced, and Chromium on Linux counted one pixel fewer of it
than the line. Failed on `main` in every theme and both renderers; on a step both disabled and
invalid drawn as one alone, as Blueprint's was where it was not chosen and Pop's where it was; and
again with each theme's rules taken out and with each mark that keeps a state or the chosen step
seen taken back.

In Pop a set of choices is a row of chips, the chosen one yellow, and the box inside a chosen chip
was to be filled with paper, as one not chosen is; the rule saying so weighed less than the one
filling every chosen box yellow, so from `0.2.0`, the first to draw Pop, through `0.15.0` a chosen
option's box was filled in its chip's own yellow, its tick or dot still drawn. Its ink edge, 13.08:1
from the yellow, always outlined it, and paper is 1.44:1 from the yellow, so this changes the fill
the box was meant to have, not whether it is seen. The rule names the field now, which gives it the
weight it lacked and no more: a chosen box that is disabled or invalid is drawn so as before.
`scripts/checked-browser-test.mjs` fails a theme whose options are chips with a fill of their own
where a chosen box's computed fill is the chip's, for a checkbox, a radio and a matrix option, and
fails if the playground draws no matrix to ask; failed on `main` in both renderers, and again with
the field taken out of the rule. The rule that was to draw the box smaller and without its own
shadow in a chip loses the same way, and is left so: in a chip that shadow is all that says a box is
disabled, and weighed to win, it left a disabled box changing its fill alone, by 1.17:1, which the
same check failed as not seen (arc42 §11).

In Paper an invalid checkbox or radio drew the foot of its hairline alone in vermilion, 2.40:1 from
the ink, from `0.2.0`, the first to draw one, through `0.15.0`, which changed a box by fewer pixels
than a line along one side has and a circle by fewer still, so the same check named both as drawn
fainter on purpose, a box 16 pixels of the 18 it is held to, measured on 2026-12-21, on the edge of
that answer. Its whole hairline turns now, with a pixel more of vermilion drawn round it, and the
check reads it as seen; it failed with the rule taken out.

In Blueprint an invalid checkbox or radio said so by a change of hue: the red edge of one not
chosen is 1.95:1 from the edge at rest, and the red fill of a chosen one 1.24:1 from the signal, so
the check named both as drawn fainter on purpose, the edge's strongest pixel within 3% of the 2:1
that would count it whole, and the field said invalid by its bar and in words. A box or circle that
is invalid is ringed in the red a pixel outside its edge now, chosen or not, 7.35:1 from the white
around it, and the check reads both as seen; it failed both cells as drawn plainly until they were
taken off its list. The check prints each faint cell's strongest change as a share of the 2:1 a pixel
is counted at, so the next cell that near is seen. Contrasts here are computed from the colours
Chromium computes, on 2026-12-21.

**Fixed: a change of a form's access that turned its origin allowlist off was recorded in the audit
log as leaving the list `unchanged`, in every release from `0.2.0` through `0.15.0`; and the entry
was written after the change, so one that could not be written left the change in force and in no
entry.** `PUT /f/:path/access` sent without `allowedOrigins` sets the form to no allowlist, so a
public form then takes an anonymous response from any site, and the `form.access.changed` entry it
wrote said `allowedOrigins: 'unchanged'`: a review of the audit log for when a form was opened to
every site found it recorded as no change to where it could be submitted from. An empty list, which
refuses every anonymous response, was recorded as `''`, which reads as nothing set, and no entry
said what the access had been. The entry now says what the access became and what it was — `submit`
and `allowedOrigins`, beside `submitBefore` and `allowedOriginsBefore` — with the allowlist in words
true to what the server does with it: `no allowlist: any origin, or none sent`,
`empty allowlist: every anonymous response refused`, or `allowlist: ` and the list as JSON, which
reads back as the list stored whatever its items hold. The access it was is answered by the write
itself, under the row's lock, so a change landing in between is the one recorded as replaced. And
the entry now commits with the change, as a publish's does: a change whose entry cannot be written
is not made, and the request answers `500`, where it was made and the server's log said only
`audit.unwritten`. What the route does is otherwise unchanged: a list left out is still no
allowlist. Read from each tag's code; `access-route.test.ts` reads the entry back through
`GET /audit` for a list left out, a list and an empty one, and failed on `main` in all three, and
the change committing with its entry is held there and against PostgreSQL. Entries already stored
are not rewritten, and a replica of `0.15.0` or earlier writes the old detail, after its change,
during a rolling upgrade; `MIGRATIONS.md` says how to read them
([0279](docs/decisions/0279-a-change-of-access-is-audited-with-what-it-replaced-in-the-same-commit.md)).

**Breaking, for anybody implementing `Storage` themselves: `updateFormAccess(formId, access, audit?)`
answers the access it replaced, and writes the audit row it is handed in the same commit as the
change.** It answers `{ accessSubmit, allowedOrigins }` as the form had them before the write, read
by the write under the row's lock, or `null`, writing nothing, when no form has the id. `audit`, when
given, is a function from that access to the `form.access.changed` entry, called once, inside the change's
transaction, so the row commits with the change or neither does: a function rather than a row,
because the row records the access replaced, which only the write knows. A storage written in
TypeScript whose method answers nothing — the shape every storage had through `0.15.0`, an object
literal's method with no `return` included — fails to compile: `null`, not `undefined`, because
TypeScript reads such a method as answering `undefined` wherever the type admits it. One written in
JavaScript that still answers nothing makes the change and keeps no entry, and the request answers
`500`, whose line in the server's log names `StorageLostFormError`. One that ignores `audit` keeps
no entry for any change, and nothing in the server notices: no type can require that a function be
called. **For a host calling `setFormAccess` itself**, it now writes that entry, given the `actor`
and `requestId` to name, so an entry the host wrote itself after it is now a second one; it answers
`{ ok: true }` and `{ ok: false }` as before, and rejects with `StorageLostFormError` where the
storage finds no form it had just found.

**Fixed: under forced colours a chosen radio is drawn as chosen in every theme, and so are a chosen
rating step and a disabled checkbox, radio or switch; and a typeahead's active row can be read.**
Forced colours draw a page in a palette its reader chose: the browser replaces every fill an author
gives with the system's and takes away every shadow. Every theme drew a radio's dot with one or the
other, so under forced colours a chosen radio was drawn exactly as one not chosen in every theme,
from `0.2.0` through `0.15.0`, and so was the radio of a matrix, from `0.4.0`, the first to draw
one. A chosen rating step, a fill and a coloured edge, was drawn as one not chosen in Pop, Dusk and
Paper, and in Blueprint only by its bolder number, from `0.4.0`, the first to draw one, through
`0.15.0`; and a disabled checkbox or radio as an enabled one in Pop, Blueprint and Dusk, and in
Paper by a few dots of its hairline. A typeahead's active row could not be read in any theme, from
`0.2.0` through `0.15.0`: each gave it the system's Highlight and HighlightText, and the browser
draws a plate of Canvas behind every text it adjusts, so the row was a block of Highlight with its
text white on white. Measured in Chromium's emulation on each release's stylesheets and today's
markup, so a range says what each release's theme does to that markup: until `0.9.0` a radio group
set `disabled` on no radio (hazard B6a, record 0210), so a disabled radio group's radios were drawn
enabled because they were. The checkbox's tick is an edge and the switch says on in the system's
Highlight, so both were seen. Under forced colours each theme now draws the dot as an edge in the
control's text colour, which the system keeps as it keeps the tick; fills a chosen rating step with
the system's Highlight and writes its number in HighlightText, the pair the system gives a chosen
item, with the number taken out of the adjustment so that no plate is drawn behind it, and the
active row of a typeahead the same way; and paints a disabled checkbox, radio or switch in GrayText,
the system's colour for disabled, every part of it, Paper's box and circle with the whole edge
dotted, its own sign for it. `scripts/forced-chosen-browser-test.mjs`, in `pnpm test:browser`,
emulates forced colours and puts each theme on a radio option, a checkbox option, a checkbox field,
a matrix option, a rating step and the toggle, in both renderers. It asks Chromium that chosen
paints a colour or an edge other than the ground's that not chosen does not; that a disabled
checkbox, radio or switch paints every part in GrayText, chosen and not; that a chosen rating step
is filled with the system's Highlight and its number is HighlightText, as the typeahead check asks
of the active row, since another pair drawn legibly passes the rest; and that a field says invalid
with an edge of its own in Blueprint and in no other theme. Then it draws each, and fails
unless chosen changes, by 2:1, at least as many pixels as a line along one side has, against the
same control not chosen; unless a chosen rating step's number has at least half the ink it has not
chosen, the pixels of its box that stand out by 3:1 from the box's commonest colour, and at least
as many as the box is tall, a number the check cannot find failing too; unless the
keyboard on a chosen one changes every side by 3:1; and unless disabled is seen on a chosen one.
`scripts/typeahead-browser-test.mjs` asks the same ink of a row arrowed to against the same row
before it is, in every theme and both renderers. Named in the check, each failing once it is drawn plainly:
invalid, which no system colour says, so the field's message says it in words, and Blueprint's
field by the bar on its leading edge as well, which forced colours keep and the computed half
holds; disabled in Pop, Blueprint and Dusk, whose GrayText the emulated palette sets a dark red
about 1.5:1 from its black text, so that no pixel changes by 2:1 and the computed half holds it; and
a rating step's disabled and invalid, which no theme draws on the step under forced colours. Failed on
`main` in every theme and both renderers, and again with each fix taken back (hazard D7d).

**Changed, on formancy.ai: Formancy Health's product page names 0.2.0, released on 2026-12-21.**
That release reads forms of spec version 1 to 7, where 0.1.0 read 1 to 4, so it reads the version
7 that formancy 0.15.0's admin writes, and carries such properties as help texts, example answers
and defaults into the Questionnaire. It attaches a PDF the host declares PDF/A-2b, naming Formancy
Report 0.3.0's Node renderer as what drew it, when the PDF's own metadata says it is one, and
refuses any other PDF declared PDF/A. That check reads what the PDF says of itself and does not
prove it conforms; veraPDF judges the synthetic corpus's letter alone. The page, read from 0.1.0's
`main`, said neither, and linked a heading of its README that 0.2.0 renamed; it now says both and
links the new one. The check `product-pages.yml` runs each morning compares the page with that
release. No `@formancy/*` package changes
([0273](docs/decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).

**Fixed, on formancy.ai: the daily product-page check reads each page's release from its file,
and the served page only where the site lets it.** Its first run on GitHub's runners, on
2026-12-21, said all three pages named no release, while each served the release its file
names, and it would have failed every morning. A page the runner cannot read is now a warning
with the answer's status; a served page naming another release than its file still fails. No
`@formancy/*` package changes
([0278](docs/decisions/0278-a-product-pages-release-is-read-from-its-file-and-the-served-page-only-where-it-can-be-read.md)).

**Changed, on formancy.ai: Formancy Data's product page names 0.7.0, released on 2026-12-21.** That
release brought records created from a CSV file and a lookup narrowed by another field, which the
page already described from `main`; the check `product-pages.yml` runs each morning compares the
page with that release. No `@formancy/*` package changes
([0273](docs/decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).

**Fixed: a field drawn with `widget: "toggle"` was drawn as a checkbox by every shipped theme, and
by Pop as on while it was off, in every release from `0.2.0` through `0.15.0`.** Both renderers draw
the toggle inside its field, where each theme's rules for a field's checkbox reach it, and they
outweighed its own: they name the field and an attribute, (0,3,1), and the toggle's named its part
alone, (0,2,0). So it was a square with the checkbox's tick, 28px in Pop, 20 in Blueprint and Paper
and 22 in Dusk, measured in Chromium on `0.2.0`'s stylesheets and on `0.15.0`'s. In Blueprint, Dusk
and Paper the checkbox's `background` also cleared the knob, which left an ordinary checkbox; in Pop
the knob stayed, a dot filling the box while it was off, and slid almost wholly out of the box when
it was turned on. `@formancy/themes` now names the toggle as the checkbox rules name it, a field and
an input with one attribute, so it wins by coming after them. At that weight a toggle that is on
also outweighs the field's disabled and invalid rules, so where one of them sets what the on toggle
sets it names an on toggle as well. In Paper and Dusk an on switch keeps the edge it has off, drawn
over the page, because that edge is what disabled and invalid redraw and on their fills the change
was not seen: Paper's dotted edge in its accent on the accent, its vermilion on the accent at
1.308:1, Dusk's invalid colour on its signal at 1.576:1. In Blueprint and Dusk the keyboard on a
switch now draws an outline: their focus, an edge in the signal and a faint ring, changed it by less
than 3:1, and Dusk's on switch not at all. Blueprint's knob is darker, since its ink stood out from
the on fill by 2.715:1. Where a rule that reaches the toggle said `background` and meant a colour,
it now says `background-color`, since the shorthand also clears the image the knob is drawn in: the
checked checkbox in Blueprint and Dusk, the checkbox with the keyboard on it in Paper, and the
disabled control in Blueprint and Dusk. That last gives a disabled control back what it draws in its
background: the arrow of a disabled select in Blueprint and Dusk and of a disabled typeahead in
Dusk, measured in Chromium, which Dusk's have lacked since `0.2.0` and Blueprint's select since it
first drew one, in `0.14.0`, read from each release's stylesheets; and the calendar and clock icons
of a disabled date or time input on iOS in those two, found by reading, since Chromium never applies
that rule. Under forced colours the knob is now a box of its own, an `::after` in the system's
colours: forced colours take a gradient out of a background, so until now the fill alone said on or
off there. And a form read right to left mirrors the switch, off at the right and on at the left.
`scripts/toggle-browser-test.mjs`, in `pnpm test:browser`, puts each theme on the playground's
toggle in both renderers and asks Chromium, at rest, disabled, invalid and with the keyboard on it,
off and on, in both reading orders and again under forced colours, for a pill with no tick whose
knob is at least half its height across and lies inside it at the side that says which. In a theme's
colours it also asks that disabled and invalid are painted the same off as on and that the knob
glides; under forced colours, that on is the system's Highlight, or its GrayText disabled.
`scripts/toggle-seen-browser-test.mjs` then draws each toggle and reads the pictures against numbers
and against each other, never against a kept one (0277): four in five of the knob's pixels against
its fill at 3:1, the keyboard on it changing every side of the pill by 3:1, and disabled and invalid
seen on an off toggle and at least half as plainly on an on one, naming each cell a theme draws
fainter than that on purpose. It prints the smallest margin each passed by. The first failed in
every theme before the change, and the second with each part of the change taken back (hazard D7b).
A disabled switch that is on does not read as live beside a disabled box: in Dusk it no longer
glows, and in Blueprint and Pop its edge is the one a chosen checkbox has disabled, not the signal
or the yellow. The first check fails an on toggle that casts a shadow an off one does not, disabled
or invalid; a disabled on toggle whose edges are not a chosen disabled checkbox's, read from the
same page, with Dusk named as keeping the edge its switch has off; and, disabled and invalid at
once, a toggle that loses anything invalid paints, which Dusk's rule taking the glow away did to the
invalid ring until it was put before the invalid rule. The README's themes picture is taken again,
with the switch in it.

**Fixed: a chosen checkbox or radio did not show that it was disabled or invalid in Pop, Blueprint
and Dusk, nor in Dusk that the keyboard was on it; and Blueprint's typeahead drew no arrow, while
Pop's and Dusk's let a long choice run under theirs. Every release from `0.2.0`, the first to draw
either, through `0.15.0`.** Pop, Blueprint and Dusk draw a checkbox and a radio themselves and say
chosen on the box with a `:checked` rule weighing (0,4,1), above a field's disabled, invalid and
focus rules at (0,4,0), so wherever both set a property the chosen state won. In Blueprint and Dusk
a chosen control that was disabled or invalid was painted exactly as an enabled, valid one; in Pop
it kept the state's shadow and lost its fill; and in Dusk the glow of the chosen state took the
place of the focus ring, so the keyboard on a chosen checkbox or radio changed nothing, which WCAG
2.4.7 does not allow. Paper draws its mark in `::before`, which no field rule reaches, and showed
each state. Measured in Chromium on each release's stylesheets, on the markup the renderers draw
today. `@formancy/themes` now paints the state on a chosen control in each theme's own terms. Pop
names it in its disabled and invalid rules, as it names the toggle, so the box takes the state's
fill and the tick or the dot still says chosen. Disabled, Blueprint fills and edges a chosen box,
and a chosen circle's dot, with its muted ink faded toward the chrome, and Dusk fills them with its
muted ink dimmed toward the inset and edges them with the muted ink itself (above), without the
glow: in each the muted ink alone would differ from the signal
it replaces by hue and hardly by lightness, 1.03:1 and 1.33:1, and the faded ink differs from it by
2.2:1, each computed from the hex values and the last read again from the pixels. Invalid, Blueprint draws its red where
the signal was, a change of hue, 1.24:1 against the signal, which the field's message says again in
words, and which a ring outside the edge now says as well (below); Dusk draws a ring in the invalid colour strong enough to be seen beside
the signal, since the red edge that says it at rest differs from the signal by 1.58:1. In Blueprint
and Dusk a checkbox or radio with the keyboard on it draws the outline the switch draws: their
field's focus, an edge in the signal and a faint ring, changes one by less than 3:1, chosen or not,
and no rule for the chosen state sets an outline. The typeahead's arrow rule named its part alone,
(0,2,0), and lost to the rule every control in a field shares, (0,3,0): Blueprint's `background`
took the arrow away, and the shared `padding` gave back the room kept for it, so in Pop and Dusk the
arrow lay 13 to 24 pixels from the end of a box that kept 13 or 14 for it. It now names the field
and the input, as the select's rule does, and names the arrow's side again right to left. Paper's
typeahead draws no arrow, on purpose. `scripts/checked-browser-test.mjs`, new in `pnpm
test:browser`, puts each theme on a checkbox option, a radio option and a checkbox field in both
renderers (the last the playground's toggle with its part name taken off, which is the markup both
draw for a checkbox field), at rest, disabled, invalid and with the keyboard on it, chosen and not.
It asks Chromium that each state is painted otherwise than at rest and that what it changes on a
control not chosen it changes on a chosen one; then draws each and compares the pictures with
numbers and with each other (0277): the keyboard on it changes every side by 3:1; disabled and
invalid change, by 2:1, at least as many pixels as a line along one side has, off and on, and on at
least half as many as off. A cell a theme draws fainter than that on purpose is named, with its
reason, printed as not read in pixels, and fails once it is drawn plainly: Blueprint's and Dusk's
disabled on a box not chosen, Blueprint's invalid, and Paper's disabled and invalid, drawn on its
hairline. `scripts/select-arrow-browser-test.mjs` now asks every enabled typeahead what it asks a
select, with Paper's named as drawing none, and asks each renderer's sheet for a select and a
typeahead of its own. The thresholds and the reading of pixels both checks and the switch's share
now live in `scripts/seen-in-pixels.mjs`. Each failed before the change in the themes above, and
again with each part of it taken back (hazards D7a and D7c). Under forced colours a chosen radio
was still drawn as one not chosen in every theme; that is fixed too, above.

**Changed, for contributors: CodeRabbit comments on a pull request and decides nothing.** By
default it added "Summary by CodeRabbit" to #400's description, which was taken out by hand before
the merge. Its defaults also offer to commit tests and fixes to the branch. `.coderabbit.yaml` now
turns off the summary (its comment's walkthrough still describes the change), those commits,
automatic approval, and ESLint, Biome and Oxlint, which repeat or argue with the lint CI runs by
`@formancy/code-style`'s rules. A test fails when one of these comes back, and on any setting or
value not read against CodeRabbit's schema, since CodeRabbit drops a file it cannot read and
returns to every default. Its check is not required, as no check here is. No `@formancy/*`
package changes
([0276](docs/decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)).

**Changed: the README leads with what formancy does and what is sold beside it, and working on
formancy moved to `CONTRIBUTING.md`.** The paid modules were named only in the licence section at
the very end, and a long block of status and limitations stood between the four steps and what
you can build. Formancy Data, Formancy Report and Formancy Health now follow the pitch and the
status, each with its card, its promise in the landing page's words and its terms, linking only its
product page: no address, no price and no demo to book, by the owner's decision, unlike the
product pages, which give an address
([0275](docs/decisions/0275-the-readme-names-the-paid-modules-after-its-pitch-and-sends-a-buyer-only-to-their-product-pages.md)).
A test holds the section to the site's cards and terms, and another resolves every relative link
and anchor in the root Markdown files the way GitHub does, since no build looks at them: the
status badge had linked `#formancy`, an anchor gone since the title became *formancy.ai*, and now
links *Status*. The status is two short paragraphs that keep the warning that formancy's own
server is not ready for a public deployment and link where the full account lives; the
development setup, running the source and building formancy.ai are in `CONTRIBUTING.md`, with a
pointer under *Development*, whose anchor still resolves. The hero and the playground pictures are
taken again, each cut to the form it shows so that its answers can be read at the README's width,
and the themes picture from the current site; the admin's is still 0.6.0's. No `@formancy/*`
package changes.

**Changed, on formancy.ai: a product page is dated by its own reading, and a daily check compares
the release it names with its module's latest.** Formancy Data's page still said 0.5.0 on
2026-12-20, after 0.6.0 was released on 2026-12-12, and nothing failed. It is read again: 0.6.0, records created from a CSV
file, and a lookup narrowed by another field. A workflow reads each served page's release every
morning and fails when it is not the module's latest on GitHub. No `@formancy/*` package changes
([0273](docs/decisions/0273-a-product-page-is-dated-by-its-own-reading-and-a-daily-check-compares-the-release-it-names-with-its-modules-latest.md)).

**Fixed: a response sent while the file collector ran could be answered `201` and then lose its
attachment, in every release from `0.2.0` through `0.15.0`.** A pass of the collector read the files
nobody had claimed that were a day old, removed their bytes one at a time, and then deleted their
rows by id; a submission's claim asks only that a file be `stored`, at any age. So a response naming
such a file — a draft resumed the next day — that was stored while a pass ran was accepted, and its
file's bytes and then its row were gone, with nothing logged: the submission still names the file,
which is missing only when somebody asks for it. The window was the whole pass, on each replica
every fifteen minutes; reproduced on 2026-12-18 against PostgreSQL through the submission route. A
pass now takes the files it will collect before it removes any bytes, moving them to a new state,
`collecting`, in one conditional write; and a claim takes only a file that is `stored`. The take
yields to a respondent: a file a claim is writing is left for the next pass, never waited for, so
the two cannot deadlock. A response naming a file a pass has taken is refused, and uploads it
again; bytes sent for one are refused `404`, `unknown_file`, as for a file that is not there. A
pass that dies partway leaves its files taken, never claimable again, and the next pass finishes
them. The server's first start of this release replaces the check on `files.state` to admit the new
state, without reading the table, and replicas starting together all start, since starts now take
turns (0272). Until every replica
runs this release, a `0.15.0` replica's collector keeps the old window open; `MIGRATIONS.md` has
both ([0270](docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)).

**Changed: a response whose file another response, or the collector, takes between the server's
check and its claim is refused `422` with `unknown_file`, and no longer answered `500`; and a
response naming one file twice is stored.** The claim inside the submission's transaction threw when
it matched fewer files than the response named, and the route answered the throw `500`, from
`0.2.0` — for two responses naming one file at once, the second of which lost there. It is now
answered as a retry of it is, `{ "error": "invalid", "errors": { "_files": ["unknown_file:<id>"] } }`,
naming the file, and nothing of the response is written. The count compared with the names also
took a file named twice for one another response had claimed, a `500`; a file is now claimed once
however often a response names it, and a refusal names it once (0270). Those are the `500`s this
removes, each raced against PostgreSQL; it does not make every failure of a claim a `422`.

**Breaking, for anybody implementing `Storage` themselves: the collector's two methods and
`insertSubmission`'s answer change, and a file has a fourth state.** `abandonedFiles` read the files
a pass would collect and left them claimable while their bytes went, which was the defect above; a
port offering that read invites the next storage to repeat it. `takeAbandonedFiles(beforeIso)`
replaces it: one atomic conditional write moves every file neither `claimed` nor `collecting` that
was created before `beforeIso` to `collecting`, and returns those with every file already
`collecting`, whatever its age — and waits for no row another transaction is writing, leaving it
out instead, so it can never deadlock with a claim. `deleteFiles` deletes only files that are
`collecting`.
`insertSubmission` answers an `InsertOutcome` — `{ stored: true }`, `{ stored: false, reason:
'id_taken' }` where it answered `false`, or `{ stored: false, reason: 'files_taken', files }` where
it threw — and writes nothing for either refusal. `FileRecord.state` may be `collecting`. A storage
that keeps the old methods fails to compile, as does a `switch` over the states checked to be
exhaustive, by a `never` in its `default` or a return type every branch must meet; any other
`switch` compiles and treats a taken file as its `default` does. **A caller that tested `insertSubmission`'s boolean**, `if (!stored)`, still compiles and is
never told it was refused, since an object is never false: read `stored`. `MIGRATIONS.md` says what
each must do, and `createMemoryStorage` is a second implementation to read beside your own (0270).

**Fixed: a saved draft lost the files it named a day after they were uploaded, in every release from
`0.2.0` through `0.15.0`.** The collector took every file nobody had claimed a day after it was
offered, whatever a saved draft said, so a respondent who attached a file, saved, and came back two
days later saw the file in the resumed draft and was refused `422 unknown_file` on sending it, and
uploaded it again. A saved draft now holds the files its answers name — read by the walk a
response's claim reads them by — and the collector leaves a held file alone. A file a draft lets go
of, saved again without it or deleted when the draft expires, is collected a day after the release
rather than a day after its offer, so one taken out and put back within the day is still there. A
response sent with the draft's token releases what it did not claim, collected a day after the save
that took hold of it. The server's first start of this release reads every draft's answers to hold the
files they already name, so an upgraded database does not lose them at its first pass
([0271](docs/decisions/0271-a-saved-draft-holds-its-files-and-a-draft-expires.md)).

**Added: a saved draft's answer names the files it could not hold.** `PUT /f/:path/drafts/:draftId`
answers `{ "version": 3, "unknownFiles": ["<id>"] }` when the answers name a file already collected,
never received or another form's, and `{ "version": 3 }` as before otherwise. The draft is saved
either way: a page learns the file is gone while the respondent is there to upload it again, rather
than at the response's `422`, which is unchanged (0271).

**Added: the draft sweeper, and `FORMANCY_DRAFT_LIFETIME_DAYS`.** A draft and its answers stayed for
ever: [0062](docs/decisions/0062-a-draft-carries-its-own-key.md) said a draft sweeper bounds a
draft's key, and none existed. A draft that holds its files would hold them for ever as well, so it
now has a lifetime: thirty days after its last save, set by `FORMANCY_DRAFT_LIFETIME_DAYS` in the
image or `draftLifetimeDays` for `createApp`, a whole number of days from 1 to 36500 or the server
does not start. `startBackgroundWork` starts a draft sweeper beside the others, hourly, which deletes
expired drafts and releases their files; a pass that fails is logged as `drafts.sweep.failed`. Both
compose files pass the variable, at 30 unless `.env` says otherwise (0271).

**Changed: a draft expires.** A draft not saved for its lifetime — thirty days unless the deployment
says otherwise — is answered `404 unknown_draft` on resume, as a draft that never existed is, and is
deleted within the hour with its answers. That deletes data respondents typed and did not send, which
is why the lifetime is the deployment's to set and is stated in the documentation. Every save
renews it; a resume does not. A save sent with an expired draft's key is kept as a new draft under
that key, holding what it carries. **A database upgraded from `0.15.0` or earlier counts every
existing draft's lifetime from the upgrade**, at thirty days whatever the setting, so no draft goes
at the first sweep; `MIGRATIONS.md` has the statement for a different lifetime (0271).

**Breaking, for anybody implementing `Storage` themselves: a draft is saved with the files it holds,
expires, and is swept.** A storage that saved a draft without its files left the collector to take
them, which was the defect above, so the port asks for both at once. `upsertDraft(record)` is
`keepDraft(record, files)`: it writes the draft and makes the files it holds exactly those of
`files` it can hold — a `stored` file of the draft's form — stamps each file it takes hold of anew
or lets go of with `record.updatedAt`, keeps one it already held from a take until it commits
without stamping it again, and answers `{ held }`. `DraftRecord` has `expiresAt`.
`deleteExpiredDrafts(nowIso)` is new: it deletes every draft whose `expiresAt` is at or before
`nowIso`, releases its files from `nowIso`, waits for no row another transaction is writing, and
answers how many went. `takeAbandonedFiles` leaves a held file and counts a file's day from the
later of its offer and its last stamp; `insertSubmission`, once stored, releases the holds of the
draft whose id is the submission's. A storage that keeps `upsertDraft` fails to compile.
`MIGRATIONS.md` says what each must do, and `createMemoryStorage` models the same holds (0271).

**Fixed: of two replicas starting at once on one database, one could fail to start, in every release
from `0.1.0` through `0.15.0`.** Every start makes the schema with statements meant to be run again,
never beside themselves: two starts at once both made a missing table, or both dropped and made
again the trigger that keeps a published version from changing, and PostgreSQL could refuse one, so
its replica did not start — a first deployment of two replicas, an upgrade of every replica
together, any two restarts at once. Reproduced on 2026-12-18 on a new database, on one already made
and on one being upgraded from `0.15.0`. A start now takes one advisory lock for the whole schema,
on a connection it reserves, and every other start waits for it; each statement still commits on its
own, so no start holds a table's lock longer than it did. A start waits for the whole of another's —
on the first start of this release, for as long as reading every draft takes — and behind a
connection pooler that hands out a server connection per transaction the lock can outlive its start;
`MIGRATIONS.md` has both
([0272](docs/decisions/0272-starts-that-make-the-schema-at-once-take-turns.md)).

**Fixed: every start left a published version unguarded for a moment, in every release from `0.1.0`
through `0.15.0`, and the audit log from `0.2.0`.** Every start dropped the trigger that keeps a
published version from changing and made it again, and did the same with the one that keeps the
audit log append-only, each in two statements that committed alone. Between the two, an `UPDATE` of a
published version, or an `UPDATE` or `DELETE` of an audit row, was not refused, from any connection —
a script, a console, a role other than the application's — and a start comes with every restart,
while other replicas serve requests. The server's own routes make neither write; the triggers are
there for every path that does not go through them
([0025](docs/decisions/0025-immutability-in-the-database.md)). Each start now replaces each trigger
in place, `CREATE OR REPLACE TRIGGER`, one statement with no moment between. Reproduced on
2026-12-20 on PostgreSQL 17.11 by a probe at every statement of a start, on `main`'s code after
`0.15.0`, whose trigger statements every tag from `0.2.0` has unchanged — read from each tag, not
run against it. The statement needs PostgreSQL 14 or later, inside the 17 and 18 the server is
declared for. A replica of `0.15.0` or earlier that starts during a rolling upgrade still drops them
as it starts.

**Fixed: `@formancy/angular` and `@formancy/builder-angular` did not declare `@angular/common`, which
both import, in every release from `0.2.0` through `0.15.0` — `@formancy/builder-angular` from its
first, `0.3.0`.** Both now take it as a peer, at `^22.0.0`, the range of their `@angular/core`, so a
package manager is told the package needs it and at which versions. Their shipped code imports
`NgTemplateOutlet` and `NgComponentOutlet` from it, which ng-packagr leaves for the application's
install to satisfy; but each manifest listed it only as a devDependency, and the manifests published
to npm name no devDependency, so a consumer's package manager was never told. An application has
`@angular/common` itself, so an install that places the package inside the project found it there.
Measured on 2026-12-20 with pnpm 12.4.2 and Node 24.21.0, by Node's own resolver: a probe package
declaring what these two declared, installed from its tarball beside `@angular/common` 22.3.3, asks
for `@angular/common` with `import.meta.resolve`. With `hoist: false` it resolves, through the
project's own `node_modules`, which holds pnpm's virtual store — not, as `0.15.0`'s notes below say,
a failure — and under pnpm's global virtual store (`enableGlobalVirtualStore`), which keeps the
package outside the project, it fails with `ERR_MODULE_NOT_FOUND`; the same probe declaring the peer
resolves there. An Angular application's build, whose bundler would meet the same import, was not
tried, nor was Yarn Plug'n'Play. `apps/docs/src/shipped-imports.test.ts`, which holds what a
published package's shipped source imports to its manifest, read formancy's own package names alone;
it now reads every package, an import of a `node:` built-in aside, and on `0.15.0`'s manifests fails
naming `@angular/common` in both
([0264](docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**Fixed: on a database first made by `0.1.0`, a form's access kept any value written to it, in every
release from `0.2.0` through `0.15.0`.** `forms.access_submit` arrived in `0.2.0` with a check
refusing anything but `authenticated` and `public` — in the `CREATE`, which reaches only a new
database. One made by `0.1.0` gained the column from an `ADD COLUMN IF NOT EXISTS` that carries no
check, and no later start added one, so a value written there by hand, `'Public'`, was kept. The
server reads anything but `public` as private, so no such value opened a form; but the database kept
what a new one refuses, under a comment saying the database keeps a form private by default.
Reproduced on 2026-12-20 on PostgreSQL 17.11, with `forms` in the shape `0.1.0` made and in the one
every start from `0.2.0` through `0.15.0` left after it, by those releases' own statements; a
database made by `0.2.0` or later always had the check. Every start now gives such a database the
check a new one has, by the same name, in one statement that adds it and reads every row to validate
it. **A start on a database holding a value the check refuses is refused**, with
`UnknownFormAccessError`, which `@formancy/server` exports for a host calling `bootstrapSchema` to
catch, its constructor not part of the API: its `paths` holds every such form, its message names
them, the first few where there are many, and gives the address of the section of `MIGRATIONS.md` to
read, since neither the package nor the image ships that file. Where reading the forms fails, the
message names what failed by its code alone, since a driver's words name the database's address, and
`unread` holds it. The start leaves the database as it found it — no check added, no value corrected — so
going back to the release before is unaffected. With one replica, the upgrade does not come up until
somebody corrects the value; `MIGRATIONS.md` has the query that finds such a value before upgrading,
and two ways to correct one. The first start on such a database holds back every read and every
write of `forms` — every request that opens, submits to or publishes a form — while the check reads
the table, measured at 14–24 ms for 100,000 forms
([0274](docs/decisions/0274-an-upgraded-database-checks-a-forms-access-as-a-new-one-does.md)).

### What 0.16.0 knowingly does not have

Everything 0.15.0 listed still holds, but the file collector's deletion of a file a submission has
just claimed, which it now takes before it removes the bytes
([0270](docs/decisions/0270-the-collector-takes-a-file-before-it-removes-its-bytes.md)), and the
Angular packages' undeclared `@angular/common`, which both now take as a peer. Among what still
holds:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A listing asked for no page is every submission** (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved** (0224).
- **Nothing is announced when a row is removed** (0219).
- **A version stored before 0.12.0 is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks (0226).
- **A tag picker's list has no row arrowed to**: Enter adds its first match (0227).
- **A program does not record that it was compiled reproducibly** (0228), and **`calls` and
  `inexact` are read from the checked expression**, so a value typed `dyn` is named in neither
  (0229).
- **A document's groups and rows are declared as before**, their members `dyn`, so a rule reading
  one is checked as it was (0231).
- **That a field's addition takes a row of its own, and none when empty, is held by nothing** but
  the rules themselves (0233).
- **A comparison through a list rule's own variable is not seen** at publish, and compares as text,
  wrongly if the two precisions differ (0238; hazard A12).
- **`timestamp()` compares to the millisecond**, and **a rule computes an instant to the
  millisecond**, so above precision 3 a computed answer's last digits are zeros added, not measured
  (0238; hazards A12, B12).
- **Two temporal fields a rule compares with each other cost a step to change** in a builder
  (0238).
- **Angular's typed control is not a `ControlValueAccessor`**, so a host using it in a Reactive
  Forms form binds `value` and `valueChange` itself.
- **A field without a precision keeps version 5's losses**: a date and time still resets supplied
  seconds to `00` when edited (0238; arc42 §11).
- **A rule an earlier builder wrote on a date and time is named only when its form is published
  again** (0235, 0236; hazard A11).
- **The typed control loses, at its edges**, has no clock picker, and its error cannot tell a
  missing digit from a missing day (0238; hazard B12).
- **Every rule still reads what a skipped page holds**, which is not stored (0246; hazard A3).
- **A form whose rules reach what they change themselves stops at a bound**, and nothing refuses
  one at publish (0247; hazard A2).
- **A rule computing a whole group or list is held to its shape, not its members'** (arc42 §11.2).
- **Inside a group, a row rule's whole read of what other row rules compute depends on the order
  the document lists them in**, and a path computed as the rule runs is read whole (0240; hazard
  A5).
- **A suggested value is stored as an answer, and nothing records that it was suggested**; a
  suggestion cannot be aimed at a field in a repeater's rows (0249, 0251).
- **A pair of suggestions handed in with both values keeps both, agreeing or not** (0250; hazard
  B13).
- **A choice is cleared only by a person's write**, and a required list a rule disables is left
  empty until the rule enables it (0253; hazard B14).
- **An adapter that ignores the answers `members` is handed checks a value against its whole
  list**, and a stored value's name is not asked again when the answers change (0252; hazard A7).
- **A number field with `grouping` or `decimals` is a text box**, with no spinner or stepping, and
  Angular Material draws it with the default control (0254; hazard A13).
- **A rounding mode's spelling is checked when the rule runs**, and a version 6 document's `dec` of
  a value the checker cannot type is published and fails when it runs (0255; hazards A14, E5).
- **A rule asking who is filling the form in, and an option a rule withdraws, are not access
  control** (0261, 0262; hazards A16, A17).
- **The server believes the roles a deployment's `senderRoles` answers**, and a directory that is
  down fails every read, resume and response of a form that asks with a `500` (0263; hazard A18).
- **A form opened read-only is a view, not access control** (0258; hazard B15).
- **A prepared form does not notice its document edited in place** (0260; hazard A15).
- **`setCurrentVersion` and `insertVersion` on the storage port still move a form without the
  condition a publish makes**; nothing in the server calls them (0266).
- **MCP's tools can publish a document in their older spec version over a newer one**, given a
  `basedOn` from `get_form` (0264).
- **What checks or previews a document with nobody behind it says no role** (0261, 0265).
- **ng-packagr stays at 22.1.1**, though every release of it is marked deprecated in favour of
  `@angular/build`'s library builder.
- **No connection pooler was run against the server** (0267).
- **`createApp` still starts no worker**, so a host composing it that does not call
  `startBackgroundWork` is not told; that function starts every worker, the draft sweeper now among
  them, on every replica that calls it (0268, 0271).
- **A newer Node in the image is still a change made by hand** (0259).

New, or found while making this release:

- **A switch both disabled and invalid is drawn as one only invalid** in Blueprint, on or off, and
  in Pop when off; a check holds it to every part invalid paints, and nothing asks whether it shows
  disabled (hazard D7b; arc42 §11).
- **Under forced colours a rating step draws neither disabled nor invalid**; invalid is said in
  words, and in Blueprint by the bar on the field's edge as well; and disabled, the system's
  GrayText, is told by hue alone in Pop, Blueprint and Dusk in the palette Chromium emulates, about
  1.5:1 from its text (hazard D7d; arc42 §11).
- **Disabled is faint by design** on a checkbox, radio or rating step not chosen in Blueprint and
  Dusk, a change of fill alone, and in Paper on a checkbox or radio's hairline, chosen or not, and
  on a rating step not chosen; the browser checks name each such cell and fail once it is drawn
  plainly (hazard D7c; arc42 §11).
- **In Pop an option's box inside its chip is drawn 24 pixels across with a shadow of its own**, not
  the 20 without one its rule asks for, since that shadow is all that says a box in a chip is
  disabled; nothing measures it (arc42 §11).
- **A draft expires, and nothing warns the respondent before it does**: the resume does not say
  when, nothing keeps a copy of one deleted, and a leaked key saves a new draft under it after the
  expiry, which the person's page resumes as theirs (0271; hazards B16, C5).
- **An abandoned draft keeps its files for its lifetime**, thirty days and a day where they stayed
  a day; a save and a claim of the same two files can deadlock, one answered `500`, which was not
  raced; and what decides a take begun before a save committed is PostgreSQL's re-test of the
  file's row, observed once by hand and run by no case (0271; hazard B10).
- **A rolling upgrade keeps `0.15.0`'s defects until its last replica stops**: its collector still
  races a claim and takes a file a draft holds a day after its offer, and its starts take no lock
  and drop the two triggers for a moment (0270, 0271, 0272; hazards B3, B10, D22).
- **A start waits for another's**, the first start of this release for as long as reading every
  draft takes; behind a pooler handing out a server connection per transaction its lock can
  outlive it, and a start cut off from the database holds it until TCP keepalive finds it gone,
  about two hours by default, neither run (0272; hazard D22).
- **A start on a database holding a form's access it does not know is refused until somebody
  corrects the value**, so with one replica the upgrade does not come up; and nothing compares the
  rest of an upgraded database with a new one (0274; hazard D23).
- **`PUT /f/:path/access` sent without `allowedOrigins` still turns the form's allowlist off**, as
  it always did; the entry now says so (0279).
- **The audit log keeps the entries that recorded a cleared allowlist as `unchanged`**, and a
  `Storage` implemented outside formancy that never calls `audit` keeps no entry for a change of
  access, and nothing in the server notices (0279).
- **Four third-party actions in `release.yml` still declare Node 20**, run by GitHub on Node 24; and
  neither the release's checkout that keeps no token, which a test holds in the workflow's text,
  nor its installs with no npm token set, tried locally, has run on a runner: this release's run is
  the first of both (arc42 §11.2).

## 0.15.0 — 2026-12-18

**A minor release, and the spec version moves to 7.** Version 7 is frozen with the `suggest` rule
kind it was opened for and what joined it while it was open — the `offered` rule kind and its
`option`, a sourced list's `optionsReads`, a `number` field's `grouping` and `decimals`, and, in a
rule, `dec` of a number, `round` with a rounding mode, `roundSignificant` and `hasRole` — and is
what this release writes: every new form declares `7`, whether or not it uses any of them, and
every release up to `0.14.0` refuses it, loudly (0269). **Upgrade every reader before the
documents**: `0.15.0` reads versions 1 to 7, and nothing stored converts. Besides spec 7, a form
can be opened read-only, and viewing it writes nothing (0258); a document's rules can be compiled
once and shared by every engine built over it (0260); the server can ask the deployment for the
roles of whoever sends a response (0263); a publish moves a form only from the version it read,
and two publishes of one form at once are answered as though one came after the other (0266); the
server's connections start at `READ COMMITTED` whatever the database's default, and it refuses to
start where they do not (0267); `startBackgroundWork` starts what the server runs beside its routes
for a host composing `createApp` itself (0268); and `@formancy/mcp` sends its API key where the
server reads one, which no release before did (0264).
It fixes places where the rules decided wrongly, in the browser, on the server's replay or both —
over an answer a hiding cleared, a computed rule that could not be worked out, a list a rule hides,
a list stored as `null`, a group a computed rule writes into, and in the order computed rules run
in (0247, 0251, 0248, 0240) — leaves a skipped page's answers out of what is stored (0246), checks
a sourced answer on a page against its list (hazard A7), and says a number with every digit
(0254). formancy runs on Node 22.19 or later, where it said 22.12, and the server's image on Node
26.15.0 (0256, 0259). It is a minor release because it breaks a host, where a breaking change lands
before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on
`^0.14.0` keeps `0.14.0` until it moves to `^0.15.0`, which is when the Breaking lists below apply,
and a server run from `compose.published.yaml` runs the tag `FORMANCY_VERSION` pins.

**Upgrade in this order.** Where a host runs the packages on Node 22.12 to 22.18, Node comes first:
the undici the server now asks for does not load below 22.15, and formancy says 22.19 (0256). Then
every reader of your forms — a server, a mobile build, a partner's embedded renderer — so that
none is on `0.14.0` or earlier when a document declares `7`; then the documents, which a builder on
`0.15.0` writes as `7`. A server with published forms finds, before it upgrades, any stored version
whose computed rules form a loop field by field, since such a version does not open from the
upgrade, and any version 6 rule calling `dec` of a number, which is refused when published again:
[`MIGRATIONS.md`](MIGRATIONS.md) gives the steps for both. A deployment that is to publish a form
calling `hasRole` gives `@formancy/server` its `senderRoles` first, since without them the server
refuses to publish one (0263). A deployment whose `DATABASE_URL` gives `statement_timeout` or
`default_transaction_isolation` a value, or that reaches PostgreSQL through a connection pooler,
reads [`MIGRATIONS.md`](MIGRATIONS.md) before it upgrades, since `0.15.0` refuses to start where its
connections would not run at `READ COMMITTED` (0267).

**What a host sees change.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to do for the Breaking
entries on `Storage`, a pool handed to `createPostgresStorage`, a server's published forms and a
host's tests, and the Node and MCP entries
say it themselves; each is told in full below.

- **A new form declares spec 7**, which every reader on `0.14.0` or earlier refuses (0249, 0269). A
  document calling `hasRole` is refused by an engine whose host passes no `capabilities.roles`, and
  by `@formancy/server`'s publish unless `createApp` is given `senderRoles` (0261, 0263).
- **Breaking: formancy runs on Node 22.19 or later**, where it said 22.12, and `@formancy/server`
  asks for `undici ^8.14.1` (0256). The server's image runs Node 26.15.0, which ships no corepack,
  so a Dockerfile built `FROM` it that ran `corepack` installs corepack first (0259).
- **Breaking, for anybody implementing `Storage`: `publishVersion` takes a `Publication` and
  answers whether it wrote**, as one atomic conditional write. And a publish declaring no base can
  now be refused `409 FORM_VERSION_CHANGED`, which a client treating every `409` as final may want
  to retry (0266).
- **Breaking, for a host handing `createPostgresStorage` a pool of its own: the pool must ask for
  `READ COMMITTED`**, by merging `SESSIONS_AT_READ_COMMITTED` into its connection parameters, or
  the storage throws as it is made (0267).
- **The server refuses to start where its connections do not start at `READ COMMITTED`**, as
  behind a pooler that drops the parameter over a stricter default, and on a `DATABASE_URL` giving
  `default_transaction_isolation` or `statement_timeout` a value other than its connections ask
  for (0267).
- **Breaking, for an agent's MCP configuration: a session token in `FORMANCY_API_KEY` is
  refused.** Mint a key with `POST /api-keys`. A `basedOn` must be a schema hash, and the server
  makes the comparison (0264).
- **Breaking, for a server with published forms**: a version whose computed rules form a loop
  field by field no longer opens, and every submission to it is a `500` storing nothing (0240); a
  version 6 document calling `dec` of a number is refused when published again, until it declares
  version 7 or writes `dec(string(price))` (0255).
- **Breaking, for a host's tests**, where a fake builds a type, a conformance driver implements a
  case's method or a test calls a source: `OptionsRequest`'s `answers`, `members`' second argument,
  the `answers` on each entry `sourcedAnswers` returns, and a source writing into the answers it is
  told, which throws (0252); `FormText`'s `separators`, a number question's `said` in a summary,
  and a driver's `shownOf` (0254); `FieldSnapshot`'s `computed`, and a driver's `offers` and
  `readOnlyOf` (0258); `FieldSnapshot`'s `withdrawn`, and a driver's `optionsOf` (0262).
- **A form version published before can store, refuse or show differently from the upgrade**, and
  responses stored before keep what they were stored with: what a page the answers walk past holds
  is not stored (0246); a sourced answer on a page is checked against its list (hazard A7); a
  computed rule that cannot be worked out holds nothing, and `value()` loses its key (0251); what a
  cleared answer decided is undone in the answer that cleared it (0247); a list a rule hides as the
  form opens holds no rows until it is shown (0248); a list stored as `null` reads as no rows, and
  a group a computed rule writes into is read whole (hazard A5); and a computed field reading a row
  inside a group waits for the rule that writes it (0240).
- **A person's change of an answer a list reads clears the choice made from the list**, so a host
  that prefills by `setValue`, the choice first and the answer its list reads after, loses the
  choice (0253).
- **A number in a sentence is said with every digit**, grouped in threes, with Latin digits and an
  ASCII minus in every language, so a language a host adds loses its own digits, its own grouping
  and U+2212 (0254).
- **`hasReadOnlyControl` answers `true` for `static` and `hidden`**, and a hidden field a computed
  rule writes draws nothing again (0258; hazard D21).
- **The engine prepares its document before it asks for capabilities**, so two of its refusals come
  in another order (0260).
- **`GET /f/:path` and a draft's resume return `roles` beside a form that asks**, where the server
  is given `senderRoles`; a page of a host's own adds them to its engine's capabilities only when
  the reply carries them (0263).
- **New API**, each told below: `prepareForm` and `createFormEngine`'s `prepared` (0260), its
  `readOnly` and `engine.readOnly` (0258), the engine's `submission()` (0246), `withoutWithdrawn`
  and `FieldSnapshot.withdrawn` (0262), `capabilities.roles` (0261), `callVersionErrors`,
  `ADDED_CALLS` and `compile`'s `specVersion` (0255), `numberSeparators` on React's
  `FormancyProvider` and `provideFormancyNumberSeparators` in Angular (0254), `senderRoles` on
  `createApp`, `ResolveSenderRoles` and `Publication` in `@formancy/server-core` (0263, 0266),
  `openDatabase`, `startBackgroundWork`, `SESSIONS_AT_READ_COMMITTED` and `confirmReadCommitted` in
  `@formancy/server` (0267, 0268), and
  the conformance suite's `expectShown`, `expectOffered`, `expectReadOnly`, `expectOptions` and
  `SUBMIT_COMMAND` (0254, 0258, 0262).

**Spec version 7 is frozen**, as of 2026-12-18, with the `suggest` and `offered` rule kinds and an
offered rule's `option`, a sourced list's `optionsReads`, a `number` field's `grouping` and
`decimals`, and, in a rule, `dec` of a number, `round` with a rounding mode, `roundSignificant` and
`hasRole`, each in an entry below; it adds no field type, widget or layout kind. It is first
released with `0.15.0`, which writes it for every new form, and `0.14.0` and earlier refuse every
document declaring it, so upgrade the readers before the documents. No version is open: version 8
opens when a construct needs one
([0269](docs/decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)).
Moving a document to 7 is one line, and a version 6 rule calling `dec` of a number, which fails at
every evaluation, works once its document is moved ([`MIGRATIONS.md`](MIGRATIONS.md)).

**Fixed: a publish that declared its base could replace a version published while the server
worked on it, and two publishes of one form at once could fail with a `500`.** The declared base
was compared with the version read before the write, not in it, from `0.3.0`, which brought the
declaration: the publish then listed the form's versions, took the next number and ran the form's
examples, and the write moved the form whatever had happened since. So another author's publish
landing in that span was replaced, and the declaring one answered `201` — for a builder and for
MCP alike, which has sent its `basedOn` to the server since the entry below. Landing after the
number was taken, it failed on PostgreSQL's unique version number with a `500` instead, as did two
publishes declaring nothing, two of one document and two first publishes of one path, read from
every release's code from `0.1.0`; reproduced on 2026-12-17 against PostgreSQL. The write is now
made only while the form is still the version the publish read, and the storage says whether it
wrote. A publish overtaken in between starts again from a fresh read, and is answered as though
the two had come one after the other: one that declared its base is refused
`409 FORM_VERSION_CHANGED`, with `current` as before, naming the other's version; one that declared
nothing lands as the next version, as 0092 has an undeclared publish do; the same document is the
republish of the version that holds it. On PostgreSQL the write runs at `READ COMMITTED` whatever
the database's default, since at a stricter level a publish waiting on another's is refused rather
than tested again. No database change is needed
([0266](docs/decisions/0266-a-publish-moves-a-form-only-from-the-version-it-read.md)).

**Fixed: where the database's sessions default to `REPEATABLE READ` or `SERIALIZABLE`, two requests
writing one row at once could be answered `500`.** At those levels PostgreSQL refuses a write that
waited for another transaction's row with `40001`, where at its own default, `READ COMMITTED`, it
tests the write again against the row the other committed; and `postgresql.conf`, the database, a
role or a connection string can make either the default. So a response sent again while its first
send was being stored was a `500` rather than `409 submission_token_spent`, from `0.5.0`; a
challenge's solution sent twice at once was a `500` rather than `400 challenge_spent`, from `0.2.0`;
a file's bytes sent by two requests, and a lease's settle after another request had taken the file
over, were `500`s rather than `409 busy`, from `0.5.0`; a draft saved twice at once, from `0.1.0`, a
form's examples kept twice, from `0.5.0`, and a form's access changed while a publish moved it, from
`0.2.0`, were `500`s rather than saved. One client's two requests counted at once by the rate limits
had one decided without a count — a sign-in refused `503`, a submission let through uncounted — and
the counter's sweep could fail, from `0.5.0`; and two replicas' outbox workers, file collectors or
challenge sweepers meeting on one row failed their pass, from `0.2.0`. Every connection the server
writes on now asks for `READ COMMITTED` as it starts, which PostgreSQL ranks above the server's, the
database's and the role's default, including one changed after the server started; each of those
races was run against PostgreSQL with a role's sessions at both stricter levels, and failed `40001`
before. Nothing to configure, and nothing added to a write: the parameter is sent once, as a
connection opens, and a challenge spent, a draft saved or a file's lease measured what it measured
before, against PostgreSQL in Docker on one machine
([0267](docs/decisions/0267-the-servers-connections-start-at-read-committed.md) has the method and
the figures, beside those of naming the level on a transaction around each write, which cost three
round trips).

**Changed: the server refuses to start where its connections do not start at `READ COMMITTED`, and a
connection pooler that does not know `default_transaction_isolation` may stop it connecting at
all.** Before it makes anything in the database, the server asks one connection what level it
started at, and refuses to start, saying so, when that is not `read committed` although it asked:
something set the level after the request, for each connection, and the server's writes would run
at that level with nothing saying so. A connection pooler between the server and the database does
one of two things with a startup parameter it does not know — no pooler was run for this release.
One that drops it leaves the connections at the database's default: a stricter default now stops
the server at start, where it answered `500` when two requests first met on a row; at
`READ COMMITTED` the server starts, and is right until somebody changes that default. One that
refuses it refuses the connection: the server cannot connect, and the error is the pooler's, not
formancy's. The storage's connections send the parameter from this release, so a pooler told to let
through only `statement_timeout`, which the rate limits' connections have sent since `0.5.0`, is now
sent one it does not know. What holds whatever the pooler does with it is the database's or the
role's own default kept at `READ COMMITTED`, PostgreSQL's own, which the start check then confirms —
once, at start ([0267](docs/decisions/0267-the-servers-connections-start-at-read-committed.md) lists
what it cannot see).

**Breaking, for anybody handing `createPostgresStorage` a pool of their own: the pool must ask for
`READ COMMITTED`.** Merge `SESSIONS_AT_READ_COMMITTED`, now exported, into the pool's connection
parameters — `postgres(url, { connection: { ...yours, ...SESSIONS_AT_READ_COMMITTED } })` — and run
`confirmReadCommitted(pool)`, also exported, where you start; or call `openDatabase(url)`, exported
too, which opens the database as the server's own start does: the storage and the rate limits'
counter, each refused before anything connects if the address would change what it asks for, then
the level confirmed, then the schema. The storage throws as it is made, naming the parameter, on a
pool that does not ask for the level or asks for another, because every write it makes is argued
from that level and would otherwise run at whatever the database says. The self-hosting page shows
a deployment composing `createApp` itself. Nothing changes for a deployment of the server's image.

**Added: `startBackgroundWork` in `@formancy/server`, which starts what the server runs beside its
routes — the outbox worker, the file collector and the challenge sweeper — and stops them with one
call.** A deployment composing `createApp` itself, as one passing `senderRoles` must, could not start
the outbox worker or the sweeper at all: neither was exported, `createApp` starts neither, and such a
deployment queued every webhook delivery for ever, kept every spent challenge, and said nothing.
The server's own start calls the same function, so a worker added later reaches both. `openDatabase`
takes the same `log` settings as `createApp`, so the database's notices and the rate limits' counter
say what happened in the same log. The image now sweeps spent challenges whether or not
`FORMANCY_CHALLENGE_SECRET` is set: without it there are none, and the hourly delete finds nothing
([0268](docs/decisions/0268-what-the-server-runs-beside-its-routes-is-started-by-one-function.md)).

**Fixed: a `statement_timeout` in `DATABASE_URL` undid the rate limits' bound, from `0.5.0`; the
server now refuses to start, before it connects, on an address giving it, or
`default_transaction_isolation`, a value other than the one its connections ask for.** The counter
ends a count it has given up on through its connections' `statement_timeout` (0170), and postgres.js
lays an address's own parameters over the ones the counter names, so `?statement_timeout=0` let an
abandoned count go on holding one of its four connections, and `?default_transaction_isolation=…`
would bring back the refused counts above — each silently, read from `0.5.0`'s code and from
postgres.js 3.4.9's, which every release since has used. The check reads the driver's own merge, in
any case, for the storage's pool as for the counter's, and the refusal names the parameter, never
the address; an address giving the same value, written the same way, starts — `1s` for the counter's
`1000` is refused, though PostgreSQL reads them as one. An address's `options` is left alone:
PostgreSQL applies it before the parameters, which outrank it, measured. A deployment whose address
gives either another value no longer starts until it is taken out; set it on the database or the
role if the rest of the server needs it
([0267](docs/decisions/0267-the-servers-connections-start-at-read-committed.md)).

**Breaking, for anybody implementing `Storage` themselves: `publishVersion` takes a `Publication`
and answers whether it wrote.** It took the new version, its audit row and, for a new form, the
form's record, moved the form whatever had happened since the publish read it, which was the defect
above, and answered nothing; a port offering that write invites the next caller to repeat it. A `Publication` names the version
the publish read as current, `replacing`, or a new form without one, and the method writes nothing
and returns `false` unless the form is still at `replacing`, or no form holds the new one's path —
atomically, as `insertSubmission` refuses an id already stored. A storage that keeps the old
signature fails to compile; one written in JavaScript would take the new argument and move the form
without the condition, so the fix would not reach it. What it must do is in
[`MIGRATIONS.md`](MIGRATIONS.md).

**Changed: a publish declaring no base can be refused `409 FORM_VERSION_CHANGED`.** One overtaken
on every one of the server's attempts — another publish of the form landing each time it tries —
is refused naming what is current, the body a declared publish gets. Before, it could not be
refused for a conflict: on PostgreSQL, overtaken once, it failed with a `500` instead. Starting
again forever would hold a request for as long as somebody else keeps publishing and run the form's
examples each time, so the attempts are bounded; a client publishing without the header that
treats any `409` as final may want to retry this one.

**Added: the playground shows a rule asking who is filling the form in**, with a *Viewing as*
switch over the form. `hasRole` was the one kind of rule a visitor could not watch answer: the
playground said no role, and its starter called it nowhere. The starter now has an internal note,
visible and required while `hasRole("reviewer")`; choose *A reviewer* and it appears, required, in
the React and the Angular preview at once, and the rules tab explains it for the same viewer. The page
opens as nobody, so it looks as it did. Switching builds both previews' engines again with the
answers each held, as Read-only does, because an engine draws the roles once a pass and is never
told they changed: the page does what 0261 asks of a host, one capabilities source per viewer, its
`roles()` closing over a list that never changes, and a new engine when the viewer changes. The
answers a switch carries seed those engines and no later ones: the Read-only switch, unreleased
before this, kept them for the document's text, and the Language switch, another demo and the
starter again, or an undo to the same text brought them back over whatever had been typed since. A
form being filled in now opens empty in another language, as it always did without a switch, and a
record opened read-only keeps its answers. In a form being filled in, what a reviewer typed in the
note goes on the way back, as a hidden answer does; a record opened read-only clears nothing, and
keeps it, hidden. A line under the switch, in the form's language, says the form, the Engine pane
and Rules follow it, and that the builders' scenarios and translation previews still judge with no
role. No package changed
([0265](docs/decisions/0265-the-playground-is-viewed-as-somebody-and-another-viewer-is-another-pair-of-engines.md)).

**Fixed: `@formancy/mcp` could not publish or list through any server**, in every release from
`0.2.0`, the first that carried it, through `0.14.0` — read from both releases' code. `publish_form`,
`list_forms` and `list_submissions` came back `401` and told the agent to check `FORMANCY_API_KEY`,
which was right: MCP sent the key as `authorization: Bearer …`, which the server reads as a session
token it signed, and the server finds an API key only in `x-formancy-api-key`, as its self-hosting
guide says. The header was never right. MCP sent the bearer from its first commit, and the server's
auth plane, five days older, has read keys from its own header since then and has not changed;
`get_form` and `propose_form_edit` read a public route and got the form, though a server given the
`senderRoles` below would have handed it out as to nobody. MCP sends the key in `x-formancy-api-key`
now, and nowhere else, so a session token from `/auth/login` in `FORMANCY_API_KEY`, which the old
header let in for the fifteen minutes it lives, is refused: mint a key with `POST /api-keys`, and a
`401` now says so. Nothing caught it because MCP's tests stubbed `fetch`, and two of them asserted the
bearer header. Its suite now runs the server tools through the protocol against a real
`@formancy/server` on loopback, with a key the server minted, and fails if either side renames the
header; the server and server-core are devDependencies of `@formancy/mcp` for it, which no consumer
installs. So that the server stays out of MCP's package, a guard fails when a published package's
shipped source imports a formancy package it does not depend on at runtime, and MCP's build fails when
it would carry a package from `node_modules` inside or import a formancy package that is not among its
runtime dependencies; before either, one import of the server built cleanly into 7.5 MB of it, and one
of server-core into MCP's bundle
([0264](docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**Fixed: `@formancy/mcp`'s `publish_form` with `basedOn` could replace another author's version without
saying so**, in every release from `0.4.0`, which brought `basedOn`, through `0.14.0` — read from
`0.4.0`'s and `0.14.0`'s code, and reproduced against a real server on 2026-12-16. It compared the hash with a version it
read first and then published without declaring it, so another author's publish landing between that
read and its write was replaced, with `ok: true` (SAFETY-ANALYSIS E4). It was reachable only where MCP
could publish at all: with a session token in `FORMANCY_API_KEY`, within its fifteen minutes (above).
The hash now goes with the publish as `x-formancy-schema-hash`, as a builder's does, and the server
makes the comparison; MCP reads nothing first. That narrows the window to the server's own, which
the entry above closes: the server reads the current version, does more work and then writes, and
now writes only while the form is still that version, for MCP and a builder alike. A
`basedOn` must be a schema hash, 64 lowercase hexadecimal characters, and anything else is refused
before a request: sent as it was, an empty one reached the server as no `basedOn` and published over
the other author's version, where `0.14.0`'s own comparison refused it. A refusal names the version now
current and hands back its document to redo the edit against; a `basedOn` for a path where nothing is
published is refused as such rather than as a `404`, and the agent is told to ask the person whether
to create the form there. Two answers change. A stale `basedOn` whose document is already the current
one was refused, and is now answered as the server answers any republish of the current document, a
`201` with the version that holds it and no new one, which loses nothing. And a form published in a
spec version newer than the tools read is no longer refused, since the comparison is the server's on
the hash it stored: given a `basedOn` from `get_form`, the tools can publish a document in their older
version over it, which `propose_form_edit` still will not compare, so nobody was shown what it drops
([0264](docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**Added: `@formancy/server` can ask the deployment for the roles of whoever sends a response**, so a
form whose rules call `hasRole` can be published, filled in and answered there. It composed its
capabilities with no roles and had no option for them, so it refused every such document at publish,
and a deployment wanting one composed `@formancy/server-core` itself. `createApp` takes
`senderRoles`, a function given the principal the server verified — a session it signed or an API
key it checked, `undefined` for anybody else — and the request, answering a list of strings, sync or
async. It is asked once a request and only about a form that asks — whether one does is the engine's
own answer, so a directory that is down or slow touches no other form — and its answer is copied and
frozen: `GET /f/:path` and a draft's resume return the list as `roles` beside the form, so the engine
a browser builds judges the person the server will, and the replay asks again, once the access
policy, the token and the version have let the response through, never reading the list the browser
sent or was handed — the server's view when the response is sent wins. An answer that is not a list
of strings, a function that throws, or one that has not answered within five seconds fails the
request with a `500` saying nothing, and is never read as no role, since a directory that is down or
stalled is not somebody holding none. The list reaches the browser whole, so answer the roles forms
ask about rather than every group a person holds. With the option set the publish gate judges a
document with nobody viewing, as a check does; without it nothing changes, no reply carries `roles`,
and such a document is still refused. `@formancy/server-core`'s `formToFill`, `resumeDraft` and
`createSubmission` take the same question as `senderRoles`, a `ResolveSenderRoles` function the
caller builds for the request, and ask it only for a form that asks and before anything is written:
a resume asks before it writes a draft's rebind past a changed form, so a directory that is down
fails that resume without moving the draft, and the next resume still reports what the change
took. A deployment composing server-core gets the same as the server, and whether a form asks stays
inside it, since that answer is kept by a hash only the use cases pair with the right document. A
failure at the replay costs an anonymous sender the challenge they solved, as every refusal after
the challenge does, though not the response's token. A page of your own adds `roles` to its engine's
capabilities only when the reply carries it, since a form that does not ask has none and a `roles()`
answering nothing is refused. The image sets none: the management roles are permissions over the server, and reusing them as a form's
would make the reviewer's form a lever on who may publish. The admin's fill pane reads the form and
resumes a draft signed in, as it sends the response, builds its engine with the roles handed out,
and says the engine's sentence for a document it cannot open; its editor and builder previews say no
role, as every preview does, so a document calling `hasRole` previews and publishes from the editor.
The pane also forgets the key to a draft only when the server says the draft is gone, a `404`: a
`500` from a directory that is down forgot it too, and lost a draft the server still held. And a
`422` now marks the fields it names rather than showing the word `invalid`, and says what it refused
when no field it names is on the page. A draft's resume is
sent `no-store`, as the read is, since it holds a person's answers. A deployment's function that
trusts a header the browser can write gives anybody any form, and the server cannot tell
(SAFETY-ANALYSIS A18). With the option set, reading a form that asks authenticates the credential it
carries, as the management routes do
([0263](docs/decisions/0263-the-server-asks-the-deployment-for-the-senders-roles.md)).

**Added: a rule can withdraw an option, and a value already chosen stays**, with an `offered` rule
in spec 7: `{ "target": "delivery", "kind": "offered", "option": "express", "cel": "country !=
\"DE\"" }`. A choice is often not the same choice for everybody — a status only an
administrator may set to *rejected*, a delivery option not offered to one country — and a document
could hide a whole field but not one of its options, so a host kept a document per viewer or
filtered the options in its own markup, where the replay and the builders could not see it. While
the expression holds the option is on offer; while it is false it is withdrawn from what can be
newly chosen, in every choice control of React, Angular and Angular Material — the select, the
typeahead, the radio group, the list of ticks and the tag picker. A value already chosen stays: the
engine never clears or refuses it, and the control still lists the field's own value, chosen,
because a record an administrator rejected would otherwise open empty for a reviewer, and the
reviewer's next save would store that. A rule that cannot be evaluated withdraws nothing, as a
broken `visible` rule shows its field. `FieldSnapshot.withdrawn` lists what is withdrawn now, and
`withoutWithdrawn` in `@formancy/core` is the one function every shipped control draws by, and a
control of a host's own can. `option` names one of the options a dropdown, a radio group or a list
of ticks lists itself, with no source — anything else is refused at publish as
`rule.unknownOption` — one rule per option; a field in a repeater's rows is refused as
`rule.offeredInRow`. Its expression may read the clock and `hasRole`, as a `visible` rule's may, and
not `random()`; one calling `hasRole("admin")` makes the document need `roles` wherever it is built,
the server's replay and publish included, so `@formancy/server` refuses to publish it unless the
deployment supplies `senderRoles` (0261, 0263). Both builders write it with the condition editor, as "Offer an option when", with
the option picked from the field's own and nothing picked until the author picks, and list each
rule with its option, in its remove button's name too; the rules overview says, by the option's
label, whether it is offered now, and `diffSchemas` names the option in each change's path and
sentence. Unticking a held box that is then drawn no more — a withdrawn option, or a row a list's
source no longer lists, which lost the focus to the page before this — hands the focus to the box
beside it, the next or else the one before, and with none left to the group, in both renderers and
Material. The conformance suite gains `expectOptions`, read by a
driver's `optionsOf` by each option's accessible name, and a case holding all three renderers to it,
`offered option` (`offered-option.json`); the drivers now tick a list of ticks by each box's name
rather than its stored value, which a renderer putting one option's name on another's box passed.
The playground withdraws express delivery for Germany. It is presentation, not access control: a withdrawn value
set directly, handed in or posted is kept and passes validation, on the server too (SAFETY-ANALYSIS
A17). `@formancy/core` measures 19.859 kB brotli with it, of its 20 kB budget
([0262](docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

**Added: a rule can ask who is filling the form in**, with `hasRole("reviewer")`, in spec 7. A form
often differs by who fills it in — a field a reviewer sets and an author may not — and a document
had no way to say so: a host kept two documents, or hid the field in its own markup where the
server's replay could not see it. The host says who is viewing as `capabilities.roles`, a function
answering a list of strings beside the clock, asked once a pass and frozen with it, so a replay
judges with the roles the server is handed and never with anything a browser sent. Every rule kind
may call it, `suggest` included; a reproducible compile refuses it, as it refuses the clock, since
its caller has nothing to capture the roles in. Roles are compared exactly, case included. A
document calling `hasRole` is refused when the engine is built over a host with no `roles`, rather
than when a rule runs, because a `disabled` rule that errors fails open: `!hasRole("reviewer")` over
a viewer nobody named would unlock the control it was written to lock. Whether a document calls it
is read from its compiled programs, skips and row rules included, so a spelling nobody thought of is
found. A `roles` that is not a function, or that answers anything but a list of strings, `undefined`
included, is refused with a `RangeError` on the pass that asked. On a later pass that leaves the
form as a clock that throws does: the write is kept, every rule keeps its last decision and
`submit()` throws until `roles()` answers again, so a host keeps it answering for the engine's life
and builds a new engine when the viewer changes. What checks or previews a document with nobody
behind it says no role — `runScenarios` by default, and so the builders' example panels, MCP's
`check_scenarios` and the server's kept examples; `engineRefusal`, and so MCP's `validate_form` and
the authoring loop; both builders' translation previews; and the playground as it opens — so a rule
asking for a role shows what somebody holding none sees. The publish gate keeps the deployment's own
capabilities: `@formancy/server` passes no roles unless the deployment supplies `senderRoles`
(0263), and without them refuses to publish a document calling `hasRole`, which it could replay no
response to; a deployment composing `@formancy/server-core` hands each request's roles in the
dependencies it passes. A version 6 document calling it is
refused at publish as a version error naming `hasRole(string)`, and does not compile for version 6,
as on 0.14.0. A rule asking for a role is not access control: an answer posted for a field it
disables is kept, as for any disabled field, and a field it hides still has its stored answer in
what the browser was handed. `@formancy/core` measures 19.535 kB brotli with it, of its 20 kB budget
([0261](docs/decisions/0261-a-rule-can-ask-who-is-filling-the-form-in.md)).

**Fixed: the builders' rules overview explained a call the document's version does not have as
though it ran.** It compiled each rule without the document's `specVersion`, so in an older
document a call version 7 added — `roundSignificant`, `dec` of a number and now `hasRole` among
them — was explained as deciding its field, where the engine refuses the
document or fails the rule as it runs: `dec(price) > dec("10")` in a version 6 document was said to
hold. It compiles for the document's version now, as the engine does, and such a rule cannot be
decided there; wrong since 0255 versioned those calls.

**Added: a document's rules can be compiled once and shared by every engine built over it**, with
`prepareForm(schema)` and `createFormEngine({ schema, prepared, … })`. Every engine compiled its
document's rules again, and a host building many engines over one document — a server validating a
batch of submissions, a list of records each calculated, a review screen per record — paid that
for every one: measured on Node 24.21 on 2026-12-14 by `packages/core/bench/prepared.mjs`,
building an engine over a template of five rules took 0.63–0.64 ms, and about 0.05 ms from a
prepared form; over a document of 102 rules, 13.6–14.3 ms and 0.80–0.86 ms. Only the document is
shared: answers, capabilities, locale, side and read-only stay each engine's, so one prepared form
serves the client and the server, a view and an editor. `prepared` must come from the very object
handed as `schema`: another one is refused, an equal copy included, and so is a lookalike
`prepareForm` did not make, which TypeScript rejects before it runs. A document edited in place
after it was prepared is not noticed and runs the rules it was prepared with; prepare it again.
`prepareForm` refuses what the engine refuses, in its words, so the engine now prepares its document
before it asks for capabilities, and two refusals come in another order. Built without a
capabilities source, a document with a rule that does not compile, a cycle, a row rule on a field
that is not a repeater, a top-level field named as a row variable or a call its version does not
have is refused for that, where it was refused for the capabilities its rules or a shuffled field
need; and so is one with a skip that does not compile, where another rule or a shuffled field asked
for them, a skip alone having been refused for itself already. And a skip that does not compile is
refused before a default its field refuses and before a form opened read-only on the server, as a
rule of any other kind already was. With the fix below, which moves a third, nothing else moved: a
form id the ids refuse is still refused first. An engine handed no prepared form prepares
its own, one path either way. `@formancy/core` measures 19.384 kB brotli with it, of its 20 kB
budget ([0260](docs/decisions/0260-a-documents-rules-are-compiled-once-and-shared-by-every-engine.md)).

**Fixed: a form whose only rules are skips, built without a capabilities source, said nothing a host
could act on**, in every release since `0.3.0` brought the skip: the engine's check for a
capabilities source counted every rule but a skip, so such a form passed it and failed as it opened,
with `TypeError: Cannot read properties of undefined (reading 'now')`. A skip is evaluated with the
capabilities as any rule is, so it is counted now, and the engine refuses to be built in the words it
uses for a form with any other rule. No such form opened before either, so nothing that worked
stops working. Counting them moves one refusal: built without a capabilities source, such a form
with a default its field refuses, or opened read-only on the server, is refused for the
capabilities first, as a form with any other rule is, where it was refused for the default or for
the server. It opened in neither case, then or now.

**Added: a form can be opened read-only, and viewing it writes nothing**, with
`createFormEngine({ …, readOnly: true })` and `engine.readOnly`. A host showing a stored record had
an ordinary form to show it in, and an ordinary form writes as it opens: handed a record, it pads a
list to its minimum, gives a list a rule shows its first rows and clears the answer a rule hides;
handed nothing, it is a new form, with the document's defaults and its suggestions. A host saving
what the form held after showing it stored a record nobody submitted. Read-only, the engine shows
what was stored, a computed value as stored, and writes nothing into it but an id for a row stored
without one (a row that is not an object, or whose `_id` is not a string, is replaced as the
editable form replaces it, an object with a minted id): no computed rule runs, since one worked out again would show the viewer's `today()` as
the day recorded and write its value into a branch a rule hides. A record stored without its
computed values shows them empty. The rules that decide what is drawn still read the stored
answers, with the viewer's clock where they ask for one. Opened with nothing it is an empty
record, not a new form; `setValue`, `touch` and the row commands do nothing, `canAddRow` and
`canRemoveRow` are false, and `submit()` throws. Any truthy `readOnly` opens it so, a flag read
from somewhere untyped failing closed, and with `mode: 'server'` the engine refuses to be built,
since the server's replay must clear what a hiding clears. No error is drawn, since nothing is
touched, and a wizard's Next leaves a page without judging it; `validate()` still answers. React
and Angular draw no submit, no **Check your answers** where `review` asks for it, and no control to
add, remove or move a row, and every box read-only. It is a view, not access control: a server
still refuses every write it did not authorise. The playground's Read-only switch opens both
previews again with the answers each holds. `@formancy/core` measures 19.123 kB brotli with it,
past its 19 kB budget, which the owner raised to 20 kB for this and the three changes planned after
it; `@formancy/react` 17.729 kB
([0258](docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).

**A choice from a source drawn as its answer is said by the source's name for what is stored**, in
a field a computed rule writes and in every field of a form opened read-only: it said the stored
key, `de` for Germany. It asks the source for names once, a `labels` request a source was not sent
for such a field before, and never searches; a key the source does not name is said as stored. In
Angular, a field that is read-only searches its source for nothing, as a disabled one does (0258).

**The conformance suite opens a fixture read-only**, with `"readOnly": true`, and reads what a
person can do with what is drawn: `expectOffered` whether the control a command path names is there
— `#submit`, exported as `SUBMIT_COMMAND`, beside `#next`, `#back`, `lines#add` and
`lines[0]#remove` — and `expectReadOnly` whether a field's box takes an answer, through the drivers'
new optional `offers` and `readOnlyOf`. A read-only case ships with an editable companion mounted
with the same record, which finds every control the first does not: without it, a driver that
could find no control at all would pass. The validator refuses a read-only fixture that presses,
with any step, a control such a form does not draw, or gives an answer with `set`, which no box
there takes, and `expectOffered` of Next or Back on a form without pages, which asserts nothing
(0258).

**Fixed: React kept the review open when the host swapped the provider's engine**, showing the new
engine's answers as checked, and for an engine opened read-only, ending in a Submit that threw. A
review is now of the engine it checked; one swapped in is drawn as its form (0258).

**Fixed: under React's StrictMode, a choice from a source said its stored value**, `de` for
Germany, where the source honours the request's `signal`: the value was marked as asked before the
request, StrictMode's rehearsal aborted it, and nothing asked again. The live chooser said it until
somebody searched; drawn as its answer, read-only or computed, it said it for good. A value is asked
again when its request is aborted unanswered, and the answer an aborted request gives anyway, from a
source that ignores its signal, is not read: read, it set the names again and asked again, a request
each round trip for as long as the form was open (0258).

**Fixed: a hidden field a computed rule writes was drawn, showing its value**, in React and Angular
since 0.10.0. A computed field whose own control has no read-only state is drawn as its answer in
words (0216), and a hidden field was taken for one: a person saw, in a box named by its label, a
value the document keeps out of sight. It draws nothing again. `hasReadOnlyControl` now answers
`true` for `static` and `hidden`, which read-only changes nothing about; asked the old way, a form
opened read-only drew every hidden field with its value and static text as an empty box. Held by
the `computed-hidden` and `read-only-hidden-and-static` conformance fixtures (0258, hazard D21).

**Changed: the server's image runs Node 26.15.0, the active LTS, where `0.14.0`'s ran 22.12.0
without ten security releases of Node 22.** The Dockerfile named `node:22.12-alpine`, which no
release moved, and Node published 22.13.1 on 2025-01-21 and nine more security releases of 22
since, by nodejs.org's release index; every image released here has none of them. The image now
runs 26.15.0, published on 2026-12-07, on Alpine 3.25.1, in both stages at the digest of its tag's
index, so a release pulls the base CI built; 22 ends on 2027-04-30, 26 on 2029-04-30. CI's `node`
job runs the engine and the server, its integration tests included, on 26 beside 22.19.0 and 24,
and a test holds the image to a major that job runs and to formancy's range, which stays
`>=22.19.0`. Node 25 and later ship no corepack, so the image installs pnpm with npm at the version
the root `package.json` pins, and a Dockerfile built `FROM` this image that ran `corepack`
installs it first. A newer Node is still a change made by hand
([0257](docs/decisions/0257-the-image-runs-an-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md),
[0259](docs/decisions/0259-the-image-runs-an-exact-node-26-the-active-lts-and-the-node-job-runs-the-server-on-it.md)).

**Breaking: formancy runs on Node 22.19 or later, where it said 22.12, and the server takes undici
8.14.1, for five advisories, four of them high.** The server delivers webhooks and reaches the
object store through undici, and every release of undici 8 declares Node 22.19, 8.10.2, which the
image held, as well. The releases that fix the advisories, from 8.12.2, do not even load on Node
22.12 to 22.14: they bind `zlib.createZstdDecompress`, which Node adds in 22.15. So a host on Node
22.12 to 22.18 upgrades Node first. `@formancy/server` asks for `undici ^8.14.1`, and CI's
`node` job runs the engine and the server on 22.19.0 and 24. A test now reads every package the
engine and the server install from the lockfile, and fails when one declares a Node the lowest
tested does not reach
([0256](docs/decisions/0256-the-lowest-node-is-one-every-package-the-engine-and-the-server-install-declares.md)).

**Fixed: `@formancy/server` 0.14.0, installed afresh from npm, does not start on Node 22.12 to
22.14, which it says it runs on.** Its `undici ^8.10.2` resolves to 8.14.1 today, which throws
`TypeError: Cannot read properties of undefined (reading 'bind')` as `dist/main.mjs` loads, before
the server reads its configuration: measured on 22.12.0 and 22.14.0, and it starts on 22.15.0. The
published image, built from the lockfile at undici 8.10.2, is not affected, and nor is an import of
the package's entry, which loads no undici. On 0.14.0, run it on Node 22.19 or later. Found when the
advisories were taken: the run at 22.12 passed on the lockfile's undici, and nothing read what undici
declares.

**Added: a rule can make a number field's answer an exact decimal, and round it by a mode or to
significant digits**, in spec 7. `dec(price)` is the decimal the answer prints as, the shortest
text that reads back to the same double, its exponent written out, so `round(dec(qty) *
dec(unitPrice), 2)` is 59.70 for 3 × 19.90, where `qty * unitPrice` is 59.699999999999996:
`dec` took a quoted string or an int, a number field is `dyn` to the engine, and `dec(price)` —
what the checker's hint, *convert the double or int side with dec()*, leads an author to write —
published and failed at every evaluation in 0.14.0; the hint now names a double as spec 7's.
`dec(x, 15)` keeps the first fifteen
significant digits instead, the fifteen a spreadsheet keeps, so a double some arithmetic left as
`1.2449999999999999` rounds to 1.25 as the sheet the author checks against does, not 1.24; the
decimal has the fewest places that hold its digits, so `dec(3, 15)` is 3 and a product of two adds
only those, and one whose exact digits still pass the twentieth place — `dec(4.0 / 3.0, 15) *
dec(10.0 / 7.0, 15)`, 28 places — is an error until a factor is rounded first.
`round(d, 2, "half-even")` rounds a half to the even neighbour, `"half-away-from-zero"` writing the
default out, and `roundSignificant(d, 3)` keeps three significant digits, 1.5 being `1.50`, in
every kind. What has no exact decimal is an evaluation error rather than a nearby decimal: `NaN`,
an infinity, more than 20 places, and a mode other than the two, which is found when the rule runs
— a computed field holds nothing meanwhile. Every count a call is handed is checked before any
work: an automated security review of this change found `roundSignificant(dec(1.5), 1000000000)`
building a billion-digit number before refusing it, 19.9 s on Node 24.21, in the browser and in
the server's replay of every response, and the step budget charges each of formancy's own
functions one step whatever it is handed. `round`, `divide` and `dec` already checked theirs. The
playground's line total is worked this way ([0255](docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).

**A document declaring version 6 or below that calls `roundSignificant`, `round` with a mode or
`dec` of a number is refused at publish**, as a version error naming the call, `version.call`, in
English, German and French; MCP's `validate_form` and a model's run in the builder say the same.
Packages 0.14.0 refuse the first two when the engine is built and fail the third at every
evaluation, so a document that says version 6 and calls one is a document version 6's readers
cannot read. `callVersionErrors` in `@formancy/core/authoring` is the check, and a call in a
program's `calls` now carries `arguments`, the type the checker gave each. The engine compiles a
document's rules for the version it declares, without what a later one added (`ADDED_CALLS`, and
`specVersion` on `compile`), so a version 6 rule calling `dec` of a number still fails at every
evaluation, as on 0.14.0, rather than coming to work in a document already published: a `visible`
rule that showed its field would hide it and clear what was typed, a `validate` rule that refused
every response would accept one. That also covers what the publish check cannot see, `dec` of a
value the checker cannot type: a row's member, `dyn()`, or any field in a rule comparing a field
with null (0255).

**Added: a number field can show its answer grouped and to a number of places**, `1'234.50`,
`1.234,50` or `1,234.50`, in spec 7. A `number` field may say `grouping: true` and `decimals`, 0 to
20, and the answer is still the number: a number field was the browser's number input, which shows
`1234.5` whoever reads it, and an author of a form about prices or amounts had no way to say how
its readers write them. **A person's answer is never shown with a digit dropped**: `decimals` pads
12.5 to `12.50` and leaves 12.345 as typed, and does not limit typing, since a display property
that cut or refused places would change answers — a `validate` rule refuses a third place where one
must. **Only a value a computed rule writes is rounded**, half away from zero on its decimal text,
so 1.005 at two places is `1.01` where `toFixed` gives `1.00`, in its read-only box, in the answers
checked before sending and in a submission read back; the form keeps, sends and computes with every
digit, so the server judges what the browser sent. With either property the field is a text box —
blurred, the answer as the field shows it; focused, the text being typed, shaped as the person
leaves, with the selection they made kept across that rewrite, so a Tab into the box selects all
of `1234.5` and a digit typed replaces it — and an entry is read strictly: in a field that groups,
the whole part in groups of three after a first that is not zero, or with none, and in one that
does not, no group separator at all, so `0.125` and `2.500` in a German form are neither 125 nor
2500; text that is no number is stored as typed, for the engine to refuse as `type`, never guessed
at, so `12,5` where the decimal separator is `.` is neither 125 nor 12.5, and a sign alone, the
first key of a negative number, is no answer yet, as the number input had it. The box asks for the
decimal keypad only where `min` rules a negative out, since MDN describes that keypad on iOS as
having no minus key; no device was checked. **The separators
are the form's**: the locale's the form is read in, or the host's, through `numberSeparators` on
React's `FormancyProvider` or `provideFormancyNumberSeparators(…)` in Angular, refused with a
`RangeError` where an entry could not tell them apart. They ride on the form's words, as
`FormText.separators`, so a field's box and its error cannot write a number two ways. Either
property beside a rating or a slider, which write the number out nowhere, is refused as
`number.displayOnWidget`, in English, German and French. Angular Material draws such a field with
the default control, as it draws a mask. Both builders offer the two properties. The conformance
suite gains `expectShown`, the exact text a control shows, read by a driver's new optional
`shownOf`, and a `number display` case, so React and Angular are held to the same text and not only
the same number ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

**Fixed: the answers checked before sending, a submission read back and the error under a number
field cut a number to three places**, in every release that said them. They said a number through
`Intl.NumberFormat` with its defaults, which keep three places after the separator: 0.0001 was said
"0", -0.0004 "-0" and 12.3456 "12.346", and a `min` of 0.0005 was said "Enter 0.001 or more", so a
person checking a dose before sending read a number the form did not hold, and one refused by a
bound read another bound (Node 24.21, ICU 78.3). Every digit is said now, by the one function the
boxes show a number with. A number in a sentence is still grouped, now in threes, with Latin digits
and an ASCII minus in every language: a language a host adds loses its own digits, its own grouping
and U+2212, which `Intl` gave it; English, German and French read as they did. A reader in a
region, `de-CH`, reads the region's separators in the words, `1'500` on Node 24.21, where the
language's, `1.500`, were said ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

**Fixed: the admin's summary of responses printed a number question's range as `String` writes a
double and rounded its mean on the double**, since the admin first summarised responses (0206): a
lowest of 1e-7 read "1e-7", a mean of 1.005 read "1", since the double nearest 1.005 lies below it,
and a mean of 1e21 read "999999999999999900000". The range is said now with every digit, as its
field shows an answer, and the mean rounded on its decimal text to the field's places, or to two,
both in the separators of the document's language, as a submission read back is. The mean is
padded to its places, so one of 3 reads `3.00`. Each number question in `GET /f/:path/summary`
carries them as `said`, beside the numbers, so a client need not say them again
([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).

**Added: a list from a source can be told the answers it depends on**, the cantons of the country
chosen, the rooms of the building named in the same row. A sourced `select` or `selectboxes` may
carry `optionsReads` in spec 7, the data paths of the other answers its source is told, written as a
rule's target is — `country`, `address.country`, `sites[].building` — and every `OptionsRequest` now
carries `answers`, keyed by each entry as written, from the field's own row, with a field nobody
answered left out and `{}` for a field reading nothing. A source was told nothing of the other
answers, so a host that wanted a narrowed list read the engine from its own `resolve`: its list was
not asked for again when the country changed, and the server, which has no engine, checked a value
against the whole list and stored a canton of another country as a member. The search now asks again
when an answer it reads changes, and aborts the one in flight, and the rows asked for with the old
answers leave the list as soon as one changes rather than when the new search answers, so nobody
chooses from the old country's cantons meanwhile; a new query keeps the rows through its search, as
before. A change that leaves the answers holding what they held — a field touched, a list of ticks
set again to the same ticks — asks nothing. The names of what is stored are asked once, with the
answers as they were. **The server asks `members(values, answers)`**, with the answers worked out by
the same function from what was submitted, once for each source and set of answers, so a value is
checked against the list for the answers as they were submitted; **an adapter that ignores the
second argument checks against its whole list, as before**. **What a source is told is a frozen copy
of each answer**: handed the form's own lists, a `members` that sorted one in place rewrote the
response that was stored and sent to webhooks, after the replay had judged it, and a `resolve` that
did so rewrote the answer the form held without telling it. Such a write now throws, and on the
server the submission is refused as the source unavailable. The validator refuses an entry naming no
field, a group, a repeater, a static field, the field itself, a field in the rows of a repeater the
reader is not in, or a list that reads the reader back (below), each in its own words, in English,
German and French
([0252](docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). **A
choice is cleared when a person changes an answer its list reads** (below); one a rule's change
leaves standing is refused at submission with `option` by a source reading the answers. A host's
`resolve` and `members` compile unchanged; a host's tests that build a request or call `members` do
not (below). An `optionsReads` without an `optionsSource` is said as `shape.required`, and so, from
the same mapping, is a rule's `message` without a `code`, which was ajv's untranslated English. The
spec reference now shows a list's ceiling and that it repeats nothing, beside its floor. The
playground's *Where to collect it* reads a new *Area to collect it in*, and its source offers the
points in the area chosen. The spec barrel measures 20.079 kB brotli with it and React's 17.149 kB;
`@formancy/core` does not move.

**Added: a choice is cleared when a person changes an answer its list reads**, as cascading selects
do: change the country, and the canton chosen from the country's list goes, and the town chosen from
the canton's goes with it, in the same write. Left in place, the canton was the field's answer while
the control offered another country's cantons around it, and the person heard of it at submission,
where a source reading the answers refused it — or never, where the adapter ignores them. The engine
does it, for both renderers, when a write through `setValue` changes what the list's source is told,
and wherever the list is — on another page, hidden by a rule that keeps what it hides, or disabled —
since a stale choice kept out of sight would be submitted, or shown again, under an answer it was
not chosen for; a required list a rule disables is then left empty, and the form unsendable, until
the rule enables it. A value written again as it was clears nothing, and a write holding the choice
too — a group, a row, a list or the whole form — keeps it. **Only a person's write clears**: a
rule's, a value handed over and the server's replay clear nothing, so the server judges what the
browser sent. A choice the new list would still offer is cleared too, since the engine does not ask
the source. **Lists that read one another are refused**, at each entry that closes the loop and with
the loop named, since each would empty the next and they could never all be answered. **A host that
prefills by `setValue`, a choice first and the answer its list reads after, now loses the choice**:
pass `initialValue`, write the answer read first, or write both in one write. An example's `changes`
are written through `setValue` in the order written, as `runScenarios` always has, so an example
writes the answer read first too
([0253](docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md)).
The playground's pickup point is emptied when its area changes. `@formancy/core` measures 18.911 kB
brotli with it, of its 19 kB, and the spec barrel 20.146 kB with the refusal of a loop.

**Fixed: a source whose `resolve` threw, rather than returning a promise that rejects, was never
reported**, in both renderers, ever since a field could name a source. Thrown from the debounce
timer, the search escaped every `.catch`: the field said it was searching for as long as the form was
open, and the error reached the page uncaught. Thrown from the request that names what a draft
holds, it reached the framework's error handling, which in React unmounts a root with no error
boundary, so the whole form went. A source can throw by mistake, and now also by writing into the
answers it is told, which are frozen
([0252](docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)). Each
request is now settled through a promise, so a throw is a source that failed, as a rejection is: a
search says *The options could not be loaded*, and a name that does not arrive leaves the stored
value shown.

**Fixed: a computed rule that could not be worked out kept what it last wrote, in the browser
only**, in every release through `0.14.0`, read from `0.1.0`'s and `0.14.0`'s engines. **A computed
field now empties while an input it reads is empty**, and fills again once the input is answered:
where its expression cannot be evaluated, or its result is not an answer the field holds, the
field's value is removed, and the rules after it in the same pass read it empty
([0251](docs/decisions/0251-a-computed-rule-that-cannot-be-worked-out-holds-nothing.md)). The
server's replay of a submission works every computed value out again and holds nothing where it
cannot, so a value the browser kept was one the server never stored, and a rule reading it judged
by another value in the browser than on the server: measured on 2026-12-12 against `main`, a total
kept at 0 walked the browser past a payment page that the replay showed, and refused the response
for want of a card number on a page the person was not shown; and a fee of 60 worked out from a
default in a group a new form opens hidden made the browser require a receipt the replay did not.
An emptied input was one road to it; a group hidden as a new form opens, with a default or a
suggestion in it, a group typed into and then hidden, a result of the wrong shape after a good one
and a host writing a whole group were others, and a repeater a rule computes whole kept its rows the
same way. `value()` loses the key rather than holding `null`. For a total that counts an empty input
as nothing, say so in the rule, `(qty == null ? 0.0 : qty) * 10.0`, as `concepts/logic.md` shows.
**A rule reading a computed value reads it empty while an input is**, as on an untouched form, and
fails as its kind fails: a field shown by `total > 100.0`, hidden while the total was 50, is shown
again once the quantity is emptied, and asked for if it is required, where it stayed hidden by the
50 kept; the server decides the same. Say what an empty total means to it,
`total != null && total > 100.0`. A form whose computed value hides what it is worked out from,
which stopped still in a wrong state, now turns over with each answer given elsewhere in it. On
the server, a body no browser sends with an answer in a branch its own rules hide no longer stores a
value worked out from the answer it strips; responses stored before keep what they were stored with.
**A suggestion is unchanged**: one that cannot be worked out keeps its last value, which is sent as
an answer and stored as sent. `@formancy/core` measures 18.690 kB brotli with it, inside its 19 kB
budget.

**Fixed: a write to the whole form told no field it had changed.** A host loading a whole value
through `setValue([], …)` — a draft restored, a form reset — saw every field go on showing what it
showed before: no field listener and no engine listener was called, and a field's snapshot read
before the write was served again after it, while `value()` held the new value. The wires a write
reaches were matched against the root's, which is empty, as against a field's, and matched none.
A write to the root now reaches every field. Measured on `main`; `0.14.0`'s engine matches the wires
of a write the same way, read from its source. It matters more now that a write holding both fields
of a pair answers both.

**Added: two suggestions that read each other are a pair, which fill each other whichever is
typed.** Litres and cubic metres, francs and euros: two fields that are one quantity in two units,
where a person types whichever figure they have and expects the other worked out. A `suggest` rule
on each, reading the other, was refused as a cycle, which left the conversion to host code that the
server's replay does not run. Two suggestions reading each other, with nothing else in a loop with
them, are now the one loop a form may have: only one of the two is filled at a time — in a new form
the later, from the earlier — and typing either takes the other back, so it is filled from the one
typed, even if somebody answered it before. That is the one exception to a typed suggestion staying
the person's for good, and it is meant: the figure typed last is the one the person means. Every
other loop through a suggestion is still refused — a ring of three, a suggestion and a computed rule
reading it back, a pair with a longer loop through it, two pairs sharing a field — since whether a
pair is alone is asked of the whole form before the engine orders it, and a form without a pair is
ordered and refused as before. **A pair handed in with both values keeps both**, agreeing or not: a
draft, a prefill or the server's replay fills neither, so that they agree is a `validate` rule for
the author to write. **Emptying one leaves the other at its last conversion**, sent as an answer,
since a rule over an empty field writes nothing; rules that suggest nothing for nothing,
`litres == null ? dyn(null) : litres / 1000.0`, empty the other too. Pairs in groups are allowed; spec 7 is unchanged but for the description of
`suggest`, and the playground's order form converts drinks between litres and glasses
([0250](docs/decisions/0250-two-suggestions-that-read-each-other-are-a-pair.md)). `@formancy/core`
measures 18.666 kB brotli with it, past the 18.5 kB budget it had, so the budget rises to 19 kB: the
owner chose letting the pair in over shrinking unrelated code to make room, and 0.334 kB is left.

**Added: a field can suggest a value until somebody answers it, and spec version 7 opens for
it.** A `suggest` rule's expression fills its field in a new form, and follows what it reads, until
the first value is written there — typed, chosen or set, even the one suggested, even an empty one —
and from then on the answer is the person's: a date of a visit that starts as today, a name on a
badge that starts as the name given. Neither existing construct could do it: a `default` is a
literal filled once, and a `computed` field is the engine's, read-only, which is what 0181 gave up
"a computed default somebody could change" for. A form opened from a draft, a prefill or the
server's replay of a submission is not filled, so **a suggested value reaches the server as an
answer** and is stored as sent; nothing records that it was suggested. Once a hiding has cleared a
field, nothing is suggested into it until it is shown, since the server's replay would read the
field empty there; in the pass that hides it, the form's first among them, a suggestion is still
written and read before it is cleared, as a default is, and a computed rule that cannot then be
evaluated over the emptied field holds nothing (the first entry above). And a suggestion that stops being
evaluated keeps, and submits, the last value it wrote. It is refused in a repeater's rows, on a group, a repeater or a static field, and beside a
`default` or a `computed` rule; both builders offer it only where it would be taken
([0249](docs/decisions/0249-a-field-can-suggest-a-value-until-somebody-answers-it.md)).
**Spec version 7 is frozen** with it and what joined it while it was open
([0269](docs/decisions/0269-spec-7-freezes-with-the-rule-kinds-properties-and-calls-it-gained.md)): a document a builder on this code
writes declares `"7"` and is refused by every reader on `0.14.0` or earlier, so upgrade the readers
before the documents (`MIGRATIONS.md`). On formancy.ai the footer says which spec version is the newest frozen,
read from `MIGRATIONS.md` when the site is built, and no longer pairs a spec version with the
packages' version: paired with the version the code writes it would have said that `0.14.0` speaks
spec 7, and even the newest frozen version is in no release between its freeze and its release. `@formancy/core` measures
18.354 kB brotli with it, inside its 18.5 kB budget.

**Fixed: a list a rule hid was given its first rows before any rule had run, and the rules decided
by them**, in every release through `0.14.0` — measured on 2026-12-11 against `main` and read from
`0.1.0`'s engine; no release between was run. The engine topped every list up to its `minItems`
before the first pass, whatever it was handed and whether or not a rule hid it. Where a rule read
the list while it was hidden — a reason asked for only while there are no children, the children's
list shown only once somebody has some — the server's replay of what the browser sent read the rows
it added, hid the reason, cleared it and refused the response for want of the reason the person
gave: every such response was refused. A draft of it opened with the reason cleared, and a hidden
list with `clearOnHide: false` stored the rows it was given, though nobody saw them. A list the
first pass hides now gives back the rows it was topped up with and is given its first rows when it
is shown ([0248](docs/decisions/0248-a-list-a-rule-hides-is-given-its-first-rows-when-it-is-shown.md));
what that pass cleared from a value handed over — a draft, a prefill, the replay — is given back as
it was handed where its field ends shown and empty, and a field given back that has a check asks it
as the form opens. **Fixed with it: the lists were topped up one at a time while the rules already
ran**, so a pass between two top-ups read the later list empty, and a rule erring over its row kept
what it computed over none — a form could ask for a field the server's replay never shows; measured
on 2026-12-12 against `main`. They are topped up in one write now. `@formancy/core` measures 18.1 kB brotli
with it, and its budget rises from 18 to 18.5 kB, a figure chosen to let the fix in. A short
submission whose list is shown is still topped up rather than refused, as
[0184](docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md) decided. **Fixed with it: a
list shown while its page was walked past met the person below its minimum** when the page was
walked into, and refused the form — nothing topped it up then, and a skip held it back as it was
shown; measured on 2026-12-12 against `main`. A skip no longer holds a list back. From the upgrade, a
list a rule hides as the form opens holds no rows in `value()` or a draft until it is shown.

**Fixed: a rule reading an answer that a hiding cleared decided as though it were still there**, in
every release through `0.14.0` — found on 2026-11-27 by the random walks of hazard A2 and read from
`0.1.0`'s engine; no release between was run. The rules of a pass read the answers as the pass
began, and a `visible` rule's clear reached the store, not what the pass read, so nothing read it
until the next answer. In the browser a field the cleared answer showed stayed shown, a value
computed from it stayed, and a `required` it switched stayed switched, while the server's replay of
what the browser sent started without the answer: the browser refused what the server accepted, or
sent what the server refused, and where the cleared answer had hidden a required field, the error
came back on a field the browser did not show, leaving the person nothing to answer. A pass that
clears an answer now runs again, as one that fills a default or tops a list up did, at most once more
for each place a rule runs — in the browser a row rule once for each row, on the server each rule
once, since a client chooses the rows it sends
([0247](docs/decisions/0247-a-pass-runs-again-over-an-answer-a-hiding-cleared.md)). A chain settles
within that; a form whose rules reach what they change themselves — a field shown only while it does
not hold its own default — stops there rather than running forever, and nothing refuses one at
publish. Those re-runs after a default or a top-up had no bound before. Three things change with it.
**A computed field in a branch a `visible` rule hides and clears no longer stays in the value**: the
rules of a pass still read what it computes, and the pass removes it before it ends, where the
browser kept it from the next answer on and sent it, and a draft kept it (hazard A4); one with
`clearOnHide: false` keeps what is computed into it, as before. **An answer a host's `setValue`
puts into a field a rule hides and clears, or that a row carries as it is moved into a place whose
field is hidden, is removed in that answer**, and what it decided is undone with it, as for an answer
handed in when the form opens. Before, it stayed in the value the browser sent and decided what the
form showed, and the server, deciding by it as well, stored the response without it. **A value handed over — a draft, a
prefill, the server's replay — is filled with no field's default while it first settles**, a field
it shows again included (A10). From the upgrade, what a cleared answer decided is undone in the
answer that cleared it; responses stored before keep what they were stored with.

**Fixed: a page a `skip` rule walks past had its answers stored**, in every release since `0.3.0`,
the first with a `skip` rule — measured on 2026-11-26 against `main` and read from `0.3.0`'s code; no
release between was run. A skipped page's fields were hidden from validation, as
[0087](docs/decisions/0087-a-page-can-be-walked-past.md) says, and what was in them was stored all
the same: an answer a client sent for a skipped page, a passport number typed before the person said
they need no visa after all, and a default on a page skipped from the start (hazards A4 and A10).
The server now stores, and hands to a webhook, the engine's new `submission()`: `value()` without
each field, group and list on a page the answers walk past, whole, unless its own `clearOnHide` is
`false` ([0246](docs/decisions/0246-a-skipped-pages-answers-are-left-out-of-what-is-stored.md)). `value()`
is unchanged — what a binding sends, what a draft keeps and what the server replays — so every rule
judges as it did and the replay judges what the browser judged. That costs a stored response that
can hold a field shown because of, or a value computed from, an answer it does not hold (A3), and a
skipped page that, walked back into, finds what was typed there. Two other repairs were built and
not shipped: pruning the answers from the store let a skip that reads its own page undo itself, and
leaving them out of `value()` made the replay judge without answers the browser judged with. And a
field on a skipped page with a `visible` rule of its own shared one switch with the skip, so the
browser's next pass showed it again: a required one held the form up with an error on a page nobody
could reach, where the replay of the same answers accepted it (A2). A skip and a `visible` rule are
now two reasons to hide a field, and either hides it. A host storing what a binding hands over
without replaying it should store `submission()` from its own replay instead. From the upgrade, a
form version published before stores none of what a client sends for a page its answers walk past,
but what a field there keeps with `clearOnHide: false`; it still refuses an answer there that its list
does not offer, since the rules read it; responses stored before keep what they were stored with, and
never migrate. The review a person checks before sending, and an example's `absent`, read
`submission()` too, so neither shows a skipped page's answer as one that is sent.

**Fixed: a sourced answer on a page was never checked against its list**, in every release since
`0.2.0`, the first with a membership check — measured on 2026-11-27 against `main` and read from
`0.2.0`'s code; no release between was run. The server asks a deployment's
source whether a `select` with an `optionsSource` holds a value it offers, walking the answers from
the schema, and the walk took a page for a group: it looked for the page's key in the answers, found
nothing, and asked about none of the fields on it. So on any paged form a value the list does not
offer was stored (hazard A7). A page now contributes nothing to the walk, as it contributes nothing
to a data path, by the one function the walk for files already used. From the upgrade, a paged form
version published before refuses, with `option`, a sourced answer it accepted.

**Fixed: a list stored as `null` could not be counted by a rule**, in every release through `0.14.0`,
read from their engines' code. Validation takes a repeater handed `null` for no rows, so an API body
can send one, but the pass read every top-level name as stored and only an absent one as empty:
`size(lines)` against `null` could not be evaluated, so a computed `count` over it was never written
and a `visible` rule reading it failed open, on the server's replay too: a field the rule hides was
shown and what was typed into it stored. A `required` rule failed open the same way, so a
submission without the answer was stored; a `validate` rule failed closed, so a body with no rows
was refused, and a `skip` rule did not skip, so the page's required question was asked and the body
refused for that. Inside a group, `{ "order": { "lines": null } }`, the `has(order.lines)`
guard the guide recommends answered for an absent list and failed open for a null one. A form with a
rule that writes into the repeater's rows answered the other way at the top level, since that pass
reads the list back as `[]`, so one form read two ways, depending on whether it had a row rule. A list
stored as `null` now reads as no rows in every rule — at the top level, and inside a group, where
the `has()` guard now answers for it as it does for an absent list (hazard A5); what was stored is
not rewritten, so `value()` still says `null`. A group stored as `null` is not read as empty,
because validation refuses it. From the upgrade, a form version published before refuses a body it
accepted (a field a `required` rule makes required over such a list is now asked for), fills a
computed field it left empty and strips a hidden value it kept, and accepts a body a `validate`
rule could not vouch for, or that was refused for a question on a page a `skip` rule did not skip,
because the rule could not be evaluated; responses stored before keep what they were
stored with, and never migrate.

**Fixed: a rule reading a group that a computed rule writes into could not be evaluated**, in every
release through `0.14.0`, read from their engines' code. The rules of one pass read one set of
answers, and what a computed rule wrote went into it at its target's top-level name, which for a
field in a group is the group's: a rule computing `addr.zip` left `addr` as the zip itself for every
rule after it, and a row rule in a repeater inside a group left the group as the repeater's rows. So
whenever the computed rule had written, which once its inputs are answered is every pass, a computed
field reading the group after it was not written (it kept what it had), and a `visible`, `required`
or `disabled` rule reading it failed open, on the server's replay too: a field the rule hides was
shown and what was typed into it stored, and a field it makes required was not asked for and a
submission without it stored. What a rule writes is now read back into the pass whole, a field with
its group around it (hazard A5). From the upgrade, a form version published before refuses a body it
accepted, fills a computed field it left empty and strips a hidden value it kept; responses stored
before keep what they were stored with, and never migrate.

**Fixed: a computed field reading a row of a repeater inside a group showed a value the server did
not store**, in every release through `0.14.0`, read from their engines' code. The pass runs the
computed rules in the order of what they read, and that order was worked out on top-level names: a
read of `order.lines[0].twice` was a read of `order`, and nothing ordered it after the row rule
writing `order.lines[].twice`. So the field ran first and read the rows as the pass before had left
them. Measured on `main`, with `first = size(order.lines) == 0 ? 0.0 : order.lines[0].twice`: the
quantity changed from 2 to 3, the row showed 6 and `first` 4, and the server's replay of those
answers stored no `first` at all; earlier releases were not run. At the top level the
order was right. A computed rule now depends on the fields it reads, not on their top-level names
(0240, hazard A5). From the upgrade, a form version published before computes such a field from the
rows as they stand, in the browser and on the replay; responses stored before keep what they were
stored with, and never migrate. A row rule in a repeater inside a group that reads a list inside
a group, or any group, whole keeps what every release's code gave it: it waits for no row rule of a
list inside a group, and runs at main's place, after the rules on every top-level field and then in
the document's order. The order keeps main's place for these rules where it can. In the cases
measured it gives main's values — a row count, the row before, the last row, two lists counting each
other, a count between a row rule and the member it reads through `item`, a top-level rule waiting
for a row rule in a group, and the running total and the counts below in both document orders — but
in the one measured case where a read into a row now waits for the rule it names, which then
computes this pass where main was a pass behind; it is not shown to equal main's order in general. A member another row rule
computes is this pass's value if that rule runs first and the pass before's otherwise, and the rule's
own member always the pass before's, so such a read can take a computed member a pass behind where
main took it fresh, or fresh where main took it a pass behind: a running total down such rows, a
count of another list's computed members, or of the row's own list's, can change with the order the
document lists the rules in, and the replay can store none. Recorded as debt, not fixed.

- **A computed field in a group may read another field of its group**, and a chain through a group
  that does not come back to the field it started from is accepted. `addr.label = "in " + addr.city`
  was refused as `Dependency cycle: addr -> addr`, and `addr.zip = code` beside `code = addr.city`
  as `addr -> code -> addr`, since a field and its group were one node, and nothing said so. A cycle
  is named by its fields now, as `addr.label -> addr.label`, rather than by their top-level names,
  which said which group and not which rule.
- **A rule writing inside a field another rule computes whole runs after it**, so a row rule on a
  list computed whole fills its field at the top level. It could run before the rule writing the
  list, which then replaced what it had written, and the field stayed empty in the browser and on
  the replay; inside a group it ran last, and was right. Measured on `main`; the same order is in
  every release's code, and whether each release let a rule write a whole list was not checked.
- **A row reading a member of a group another rule computes whole in its row waits for it.**
  `lines[].x = item.sub.z * 2.0` beside `lines[].sub` computed whole: `item.sub.z` was a node of its
  own on `main`, not `lines[].sub`, so nothing ordered the two: the browser showed 4 and 10, and
  the server's replay of those answers stored no `x`. Both show and store 4 and 10 now. Measured on
  `main` only.
- **A row at the top level may read another row of its list by position.**
  `lines[].x = lines[0].qty * 1.0`, and `lines[].y = lines[0].x + 1.0` beside
  `lines[].x = item.qty * 2.0`, were refused as `lines -> lines[].x -> lines` and
  `lines -> lines[].y -> lines`, since the read was cut to the list. Read as the field it names, the first reads nothing a rule writes and the second waits
  for the member it reads, so both are accepted and compute the same in the browser and on the
  replay.

**Changed: `@formancy/angular` and `@formancy/builder-angular` are built and tested with Angular
22.3.3**, where they were with 22.1.7, and `@angular/build` 22.3.1. Their peer ranges stay
`^22.0.0`, and CI's install test still runs at 22.0.0 as well as the newest 22, so an application on
any Angular 22 takes them as before; `@angular/material` and `@angular/cdk` are tested at 22.3.3.
The move is for the development tools' advisories: `@angular/build` 22.1.8 pinned vite 8.1.5 and
piscina 5.2.0, and `@testing-library/angular` brought `@angular/router` 22.1.7, each with one
published; the workspace's vite moves to 8.4.2 and Vitest to 5.1.2, within their ranges, for the
same reason. The Analog Vite plugin moves to 2.9.8 with them: 2.7.2 does not await the hash
`@angular/build` 22.3 now initialises, and every build with it fails. ng-packagr stays at 22.1.1:
every release of it is now marked deprecated in favour of `@angular/build`'s library builder, which
is a change of its own.

**Changed, on formancy.ai: the product pages no longer list what each module does not do yet.**
They are where a buyer decides, and each module's own pages, which they link, say it in full with
the reasons; the status keeps the release, its date and the developer-preview mark, and now stands
across the page. Health's page still says it is not intended as a medical device, its intended
purpose rather than an absence. No `@formancy/*` package changes
([0245](docs/decisions/0245-a-product-page-says-what-its-module-makes-and-does-and-leaves-what-it-does-not-do-yet-to-the-modules-own-pages.md)).

**Changed, on formancy.ai: Formancy Report's sample invoice shows its Swiss QR Code.** The
landing page's card and Report's product page drew an empty square with the Swiss cross where the
code goes, which read as unfinished; they now draw the code Report's own sample carries, encoded
from its payment data by Report's encoder, uqr 0.1.3, as Report does, and Report's page prints on
the slip what the code says, under SIX's notice to separate it before paying in. The firm and the
customer are invented and the account is SIX's example QR-IBAN, which no bank books. The landing
page's HTML grows by 3.5 kB gzipped and its script by 0.5 kB; no `@formancy/*` package changes
([0244](docs/decisions/0244-reports-example-draws-its-samples-own-swiss-qr-code-encoded-as-report-encodes-it.md)).

**Changed, on formancy.ai: the landing page, the templates gallery and the Angular page are sent
as HTML with their words in it.** Each was an empty root its script drew into, so a crawler or a
link preview that runs no script read its head and nothing else: not the landing page's argument,
its section on the paid modules with their terms or its footer's links, not one template and none
of the Angular page's code. The site's build renders them by the step that renders the product
pages, and in the browser each page's script takes the markup over rather than drawing it again,
so the page behaves as before, `?og` included. Until the script has run, the forms show their first
state and answer nothing, which a `<noscript>` line says under the landing page and the gallery;
a template's download link works without it. The landing page's HTML grew from 1,975 to 12,316
bytes gzipped, measured on 2026-11-26, and its script is unchanged. `pnpm build:web` fails a page
of the site's build sent with an empty root, or with a style attribute the site's policy would
refuse, and `pnpm test:browser` one the browser drew again instead of taking it over. No `@formancy/*` package changes
([0243](docs/decisions/0243-every-page-of-the-sites-own-build-is-sent-as-static-html-and-taken-over-as-sent.md)).

**Added, on formancy.ai: a product page for each paid module, and a section of the landing page
showing what each makes.** A search for what Formancy Data, Formancy Report or Formancy Health
does found no page of this site that said it, and every page the site builds was an empty root to a
crawler that runs no script. `/products/data/`, `/products/report/` and `/products/health/` say
what each module makes and does, its release and its terms, each in the site's
shell with a head of its own, and are rendered to static HTML when the site is built, so their words
are in what the server sends; the sitemap lists them. Each ends on the module's demonstration
and a question about a production licence, since the licence's table left a buyer to find the
address in small print. The landing page gains a card per module, after self-hosting and before
the licence, with a sketch of its output drawn in HTML and CSS: an order list and record, an
invoice with its Swiss QR-bill, a FHIR QuestionnaireResponse. The
licence section's line on Formancy Report now says what Report's README does: PDF and Word,
printed in Node or in a browser. Every link to a module, there and on the pages, says *not free · paid in
production* beside it; the footer now links each module to its product page, and the bar gains
one link, *Paid modules*, which names none of them. A product page shared in a chat app or a post
shows its module's own card, the module's name, its promise and its terms beside its example,
drawn by the site as its own card is, since the site's card would show formancy under the module's
title; and each page places itself under formancy.ai with a breadcrumb for a search result. The
landing page's descriptions still lead with the visual form builder and now say what the paid
modules make, as paid, and its structured data names each module by the address and words its
product page gives it. What the pages say of each module was read
from its repository on 2026-11-25 and is dated on the page, since nothing here reads it again; the
landing page is sent as HTML too, by the entry above. No `@formancy/*` package changes
([0242](docs/decisions/0242-each-paid-module-has-a-product-page-sent-as-static-html-and-the-landing-page-shows-what-each-makes.md)).

**Added, on formancy.ai: the paid modules' pages in the sitemaps, and a link to each module from
every page of the site's shell.** Formancy Data, Formancy Report and Formancy Health are served
under formancy.ai, and a search engine was told of none of them: the sitemaps listed this site's
pages and the documentation alone, and only the landing page's licence section linked the modules.
`sitemap-pages.xml` now lists Data's examples and demo and Health's demo, and the sitemap index
lists Report's own sitemap of its product pages; Report's Studio stays out. The footer of the
landing page, the templates page and the Angular page links each module by its name, Report to its
English product page, each with *not free · paid in production* beside the link. Both read one list, `apps/site/src/paid-modules.json`, and
`pnpm build:web` fails when either sitemap does not list what it says. Nothing here checks that
those pages are there or may be indexed, which their repositories decide. No `@formancy/*` package
changes ([0241](docs/decisions/0241-the-sitemaps-name-the-paid-modules-pages-and-every-pages-footer-links-them.md)).

- **The Angular starter's preview says why the engine refused a document, instead of throwing.** A saved
  or half-written form whose rule does not compile is a valid document the builder can hold, and the
  engine only refuses it when the preview builds it; the effect threw and the pane went blank with the
  reason in the console. The pane now shows the engine's message, as the admin's build pane does, and
  draws the form again once the document builds.

**Fixed: the server's image carried five dependencies at a release with a published advisory.**
Fastify 5.12.5, find-my-way 9.9.0, ip-address 10.7.2, fast-uri 3.1.8 and 4.2.1, and zod 4.6.5
move to 5.12.9, 9.10.2, 10.7.7, 3.1.9 and 4.2.4, and 4.6.7, each within the range
`@formancy/server` already asks for, so an image built from this lockfile carries the fixes; a host
installing the package afresh from npm resolves them already. `@formancy/mcp`'s MCP SDK, hono,
`@hono/node-server`, body-parser and qs move the same way, to 1.32.2, 4.13.24, 2.1.11, 2.4.0 and
6.17.2, as do the build tools' cross-spawn, postcss-selector-parser, source-map-js, sharp and
smol-toml, which no package carries. No manifest changes. undici moves with the Node formancy runs
on, above.

**Breaking, for an agent's MCP configuration.**

- **A session token in `FORMANCY_API_KEY` is refused** by every tool that needs the server. Through
  `0.14.0` it was the only credential MCP could publish or list with, for the fifteen minutes it
  lives, since a key went where the server does not read one (above). Mint a key with
  `POST /api-keys` and set that
  ([0264](docs/decisions/0264-mcps-server-tools-are-tested-against-the-real-server.md)).

**Breaking, for a server with published forms.** [`MIGRATIONS.md`](MIGRATIONS.md) says how to find
one and what to write instead.

- **A version whose computed rules form a loop field by field, which every release's graph of
  top-level names did not see, no longer opens.** A read now waits for every computed rule that
  writes what it reads, by field path. The one exception is a row rule in a repeater inside a
  group reading a list inside a group, or a group, whole, which waits for no row rule of a list
  inside a group, only for the other rules writing into what it reads (above). So a
  loop main's graph missed is refused, at the top level as well as inside groups, and every release
  through `0.14.0` published one. A rule outside a group's rows that reads them, a top-level row
  among them, waits for their row rules as a field outside a top-level list's rows always waited
  for those. Measured on `main`, where each was accepted:
  - inside a group, `count = double(size(order.lines))` read as
    `order.lines[].share = item.qty / count`, which computed right, is refused as
    `count -> order.lines[].share -> count`; its rewrite reads the count in the row,
    `order.lines[].share = item.qty / double(size(order.lines))`, which is accepted. The same count
    kept inside the group, `order.count`, was refused already, as `order -> order`, and still is;
  - `first` computed from `order.lines[0].x` and read back by the rows computed nothing once a row
    was there;
  - a row reading another row's member by position, `order.lines[0].x`, showed values the replay
    did not store;
  - at the top level, `lines[].sub.z = double(size(item.sub))`, and `lines[].x` reading
    `size(item.sub)` beside `lines[].sub.z = item.x * 2.0`: `item.sub` holds the member;
  - loops that reach into a row, or read a list or a group across levels whole: two lists of one
    group by position, a top-level row and a row in a group by position, a row in a group reading a
    top-level list whole that its row reads back, and a top-level row reading a group whole whose
    list reads the top-level list back.

  A version stored with one still answers its public read, the engine refuses to open it in the
  browser, every submission is a `500` storing nothing, and publishing it again is a `422`
  `invalid_logic` naming the cycle, which leaves the version in place. Building each stored version
  with this release's engine finds every one; `MIGRATIONS.md` gives the steps.
- **A version 6 document calling `dec` of a number field, which `0.14.0` published, is refused when
  published again**, as `version.call`, until it declares version 7 or writes `dec(string(price))`,
  which 0.14.0 reads. A version stored with one is not checked again, and its `dec` of a number
  still fails at every evaluation, as on 0.14.0: a `visible` or a `disabled` rule fails open, a
  `validate` rule refuses every response, a `required` or a `skip` rule does not apply, and a
  computed field holds nothing. Declaring version 7 is what makes the rule work, in a new version
  ([0255](docs/decisions/0255-a-double-becomes-an-exact-decimal-and-rounding-takes-a-mode.md)).

**Breaking, for a host's tests.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each. A
host's own `resolve` and `members` compile and work unchanged; what breaks is code that builds or
calls them (0252).

- **`OptionsRequest` has a required `answers`**, in `@formancy/react` and `@formancy/angular`, so a
  request built by hand — a test calling a source, a source that wraps another — does not compile
  until it gives one: `answers: {}` for a field that reads nothing.
- **`members` takes the answers as a second argument**, so a test calling it as
  `ServerOptionsSource` declares it, with the values alone, does not compile until it passes them:
  `{}` for a field that reads nothing.
- **Each entry `sourcedAnswers` returns carries `answers`**, so a test that compares them whole
  expects `answers: {}` beside each answer of a field that reads nothing.
- **A source or an adapter that writes into `answers` throws**, since they are frozen copies; on
  the server the submission it was asked about is refused as the source unavailable.
- **`FormText` has a required `separators`**, in `@formancy/core/words`, the separators the form
  writes numbers with: a `FormText` built by hand — a fake in a host's test — does not compile until
  it gives one. One from `createFormText` has it ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
- **A number question in a summary has a required `said`**, in `@formancy/core/summary`: a
  `QuestionSummary` of kind `number` built by hand — a fake summary in a host's test — does not
  compile until it gives one. One from `summariseAnswers` or `createSummary` has it
  ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
- **A conformance driver without `shownOf` fails the `number display` case**, saying so, rather
  than passing a look it never read. A driver for a renderer implements it; one with no DOM skips
  the case by name, with its reason ([0254](docs/decisions/0254-a-number-field-shows-grouping-and-places-and-stores-the-number.md)).
- **`FieldSnapshot` has a required `computed`**, in `@formancy/core`, and so React's `FieldBinding`,
  which extends it: a snapshot built by hand — a fake in a host's test of its own control — does not
  compile until it gives one. One from the engine has it. It says a rule computes the field, as
  `readOnly` did until a form could be opened read-only, and is what a number is rounded by where
  it is shown: rounded by `readOnly`, a person's stored 12.345 shows as 12.35 in a form opened
  read-only ([0258](docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
- **A conformance driver without `offers` and `readOnlyOf` fails the `read only form` and
  `read only form editable` cases**, saying so, and one that drops `readOnly` from its mount
  options fails the first: it finds the submit a form opened read-only does not draw. A driver for
  a renderer implements both and passes `readOnly` to the engine ([0258](docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
- **`FieldSnapshot` has a required `withdrawn`**, in `@formancy/core`, and so React's
  `FieldBinding`: a snapshot built by hand does not compile until it gives one, `withdrawn: []` for a
  field no `offered` rule withdraws from. One from the engine has it
  ([0262](docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).
- **A conformance driver without `optionsOf` fails the `offered option` case**
  (`offered-option.json`), saying so, rather than passing options it never read. A driver for a
  renderer implements it, reading each option by role and accessible name inside the control the
  field's name finds, and throws for a choice drawn as a typeahead or a tag picker, on which the
  validator now refuses `expectOptions`; one with no page skips the case by its name, *an option a
  rule withdraws is not offered, and an answer that holds it keeps it*, with its reason
  ([0262](docs/decisions/0262-a-rule-can-withdraw-an-option-and-a-value-already-chosen-stays.md)).

### What 0.15.0 knowingly does not have

Everything 0.14.0 listed still holds, but a computed field whose options come from a source, which
is now said by the source's name for what is stored, as every field of a form opened read-only is
([0258](docs/decisions/0258-a-form-can-be-opened-read-only-and-viewing-it-writes-nothing.md)).
Among what still holds:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A listing asked for no page is every submission** (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved** (0224).
- **Nothing is announced when a row is removed** (0219).
- **A version stored before 0.12.0 is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks (0226).
- **A tag picker's list has no row arrowed to**: Enter adds its first match (0227).
- **A program does not record that it was compiled reproducibly** (0228), and **`calls` and
  `inexact` are read from the checked expression**, so a value typed `dyn` is named in neither
  (0229).
- **A document's groups and rows are declared as before**, their members `dyn`, so a rule reading
  one is checked as it was (0231).
- **That a field's addition takes a row of its own, and none when empty, is held by nothing** but
  the rules themselves (0233).
- **A comparison through a list rule's own variable is not seen** at publish, and compares as text,
  wrongly if the two precisions differ (0238; hazard A12).
- **`timestamp()` compares to the millisecond**, and **a rule computes an instant to the
  millisecond**, so above precision 3 a computed answer's last digits are zeros added, not measured
  (0238; hazards A12, B12).
- **Two temporal fields a rule compares with each other cost a step to change** in a builder
  (0238).
- **Angular's typed control is not a `ControlValueAccessor`**, so a host using it in a Reactive
  Forms form binds `value` and `valueChange` itself.
- **A field without a precision keeps version 5's losses**: a date and time still resets supplied
  seconds to `00` when edited (0238; arc42 §11).
- **A rule an earlier builder wrote on a date and time is named only when its form is published
  again** (0235, 0236; hazard A11).
- **The typed control loses, at its edges**, has no clock picker, and its error cannot tell a
  missing digit from a missing day (0238; hazard B12).

New, or found while making this release:

- **Every rule still reads what a skipped page holds**, which is no longer stored, so a stored
  response can hold a field shown because of, or a value computed from, an answer it does not hold
  (0246; hazard A3).
- **A form whose rules reach what they change themselves stops at a bound**, in whichever state its
  last pass left, and nothing refuses one at publish (0247; hazard A2).
- **A rule computing a whole group or list is held to its shape, not its members'**, so a member of
  another type is written, and the response is refused with a `type` error on a field nobody can
  type into (arc42 §11.2).
- **Inside a group, a row rule's whole read of what other row rules compute depends on the order
  the document lists them in**, so a running total down such rows can be a pass behind and the
  replay can store none, recorded as debt rather than fixed; and a path computed as the rule runs,
  `lines[int(n)].qty`, is read whole (0240; hazard A5).
- **A suggested value is stored as an answer, and nothing records that it was suggested.** A
  suggestion that stops being evaluated, or cannot be worked out, keeps and submits the last value
  it wrote, and a suggestion cannot be aimed at a field in a repeater's rows (0249, 0251).
- **A pair of suggestions handed in with both values keeps both, agreeing or not**, and emptying
  one leaves the other at its last conversion; that they agree is a `validate` rule the author
  writes (0250; hazard B13).
- **A choice is cleared only by a person's write**, so a list reading a computed or a suggested
  answer keeps a choice made under the old one; a choice the new list would still offer is cleared
  too; and a required list a rule disables is left empty, and the form unsendable, until the rule
  enables it (0253; hazard B14).
- **An adapter that ignores the answers `members` is handed checks a value against its whole
  list**, as before, and nothing tells a deployment that its adapter does (0252; hazard A7); and
  **a stored value's name is not asked again when the answers change** (0252; arc42 §11.2).
- **A number field with `grouping` or `decimals` is a text box**, with no spinner and no stepping
  by the arrow keys, and Angular Material draws it with the default control; text that is no
  number is stored as typed until it is corrected; and it asks for the decimal keypad only where
  `min` rules a negative out, by MDN's description of that keypad on iOS, with no device checked
  (0254; hazard A13).
- **A rounding mode's spelling is checked when the rule runs**, so `round(d, 2, "half-up")`
  publishes and errs at every evaluation; and **a version 6 document's `dec` of a value the
  checker cannot type is published, and fails when it runs**, as on `0.14.0` (0255; hazards A14,
  E5).
- **A rule asking who is filling the form in, and an option a rule withdraws, are not access
  control**: an answer posted for a field a role disables, or a withdrawn option posted, is kept
  and passes validation, on the server too (0261, 0262; hazards A16, A17).
- **The server believes the roles a deployment's `senderRoles` answers**, and the list reaches the
  browser whole. A directory that is down fails every read, resume and response of a form that
  asks with a `500`, and one that stalls holds each for five seconds, a bound chosen rather than
  measured; and removing the option strands a current version that asks (0263; hazard A18; arc42
  §11.2).
- **A form opened read-only is a view, not access control**: it keeps a hidden answer, decides what
  is drawn with the viewer's clock, and shows a record stored without its computed values with
  them empty (0258; hazard B15).
- **A prepared form does not notice its document edited in place**, and an engine built from it
  runs the rules it was prepared with (0260; hazard A15).
- **`setCurrentVersion` and `insertVersion` on the storage port still move a form without the
  condition a publish now makes**; nothing in the server calls them (0266).
- **MCP's tools can publish a document in their older spec version over a newer one**, given a
  `basedOn` from `get_form`, and `propose_form_edit` will not compare such a form, so nobody is
  shown what the publish drops (0264).
- **What checks or previews a document with nobody behind it says no role**: the builders' example
  panels and translation previews, MCP's `check_scenarios` and `validate_form`, and the server's
  kept examples, so a rule asking for a role shows there what somebody holding none sees (0261,
  0265).
- **`@formancy/angular` and `@formancy/builder-angular` import `@angular/common` without declaring
  it as a peer.** An application has it, so a hoisting install finds it; where an install does not
  hoist it, read from how pnpm and Yarn resolve and not tried here, the import fails as the
  application starts (arc42 §11.2).
- **ng-packagr stays at 22.1.1**, though every release of it is now marked deprecated in favour of
  `@angular/build`'s library builder; moving to that is a change of its own.
- **The file collector can still delete a file a submission has just claimed**, as every release from
  `0.2.0` could: a claim committing between the collector's read and its delete loses the file's
  bytes, then its row (SAFETY-ANALYSIS B10; 0055).
- **No connection pooler was run against the server**: one that drops the isolation level's startup
  parameter stops the server at start over a stricter default, and one that refuses it refuses the
  server's connections (0267).
- **`createApp` still starts no worker**, so a host composing it that does not call
  `startBackgroundWork` is not told; that function starts every worker on every replica that calls
  it, and the collector needs the file store handed to it as well as to `createApp` (0268).
- **A newer Node in the image is still a change made by hand** (0259).

## 0.14.0 — 2026-11-16

**A minor release, and the spec version moves to 6.** Version 6 is frozen with the property it was
opened for, `precision` on a `time` or `datetime` field, and is what this release writes: every new
form declares `6`, whether or not a field uses `precision`, and every release up to `0.13.0`
refuses it, loudly. **Upgrade every reader before the documents**: `0.14.0` reads versions 1 to 6,
and a version 5 document reads as it did. Besides spec 6, the condition editor writes a date and
time as the instant its author chose, a publish names a date or time compared with text not written
as its answers are, a host may draw content of its own beside a select's or a typeahead's box, and
a select in a shipped theme keeps room for its arrow, and in Blueprint has one. It is a minor
release because a host can see it, where a breaking change lands before 1.0
([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on `^0.13.0` keeps
`0.13.0` until it moves to `^0.14.0`, and a server run from `compose.published.yaml` runs the tag
`FORMANCY_VERSION` pins.

**What a host sees change.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to do for the first three.

- **A new form declares spec 6**, which every reader on `0.13.0` or earlier refuses (0238, 0239).
- **The condition editor writes a date and time as an instant in UTC**,
  `departs > "2026-10-08T08:30:00Z"`. A rule an earlier builder wrote keeps its wall clock, and is
  named as a warning when its form is published again (0235, 0236).
- **A publish refuses a rule comparing a field with a `precision` across widths**, as
  `invalid_logic`, and names in the `201`'s `warnings` one comparing any other date or time with
  text not in its shape (0238, 0236).
- **A shipped theme's select rule weighs one attribute more**, so a host stylesheet restyling its
  arrow needs a selector at least as strong as
  `[data-formancy-theme] [data-formancy-part='field'] select:not([multiple])` (D7a).
- **`FormancyForm` and `formancy-form` take `fieldBeside`**, drawn after a select's or a
  typeahead's box; a form without it is unchanged (0237).
- **New exports** for a time or an instant with a precision, in `@formancy/spec`,
  `@formancy/expressions`, `@formancy/core/authoring` and `@formancy/builder-core`, and the typed
  control itself in `@formancy/react` and `@formancy/angular`, listed below. Their new words,
  `error.shape.day` and the builder's `refuse.precision*`, fall back to English where a host has not
  translated them.

**Added: a time or a date and time can be recorded to the second, or to a fraction of one, with
`precision` on a `time` or `datetime` field, in spec version 6, which is frozen with it.** A test run's
start, its end and the steps between had no room below the minute: a `time` answer was `HH:MM`, and
a date and time's control showed minutes, so an edit set its seconds to `00`. A reading from a
device's log to the microsecond was refused as `shape`, since no answer could carry a fraction of a
second. `precision` says how many digits follow the seconds, 0 to 9, counted as a
database counts them in `timestamp(p)`, so that what is collected is what its storage keeps; every
answer to the field has that width, `09:30:00.123` or `2026-10-08T09:30:00.123456Z`. Absent,
nothing changes: a time is still `09:30`, a date and time still ends in whole seconds, and the
control is still the browser's, to the minute
([0238](docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).

- **The control is typed, in React and Angular**: every declared digit is shown and typed into, a
  date and time on the person's own clock and stored in UTC with its fraction copied digit for
  digit, never rounded and never passed through `Date`, which keeps milliseconds. It writes only
  when the person types, so a value supplied and never touched is submitted byte for byte. An
  entry that stops short is refused as `shape`, never completed. Angular Material draws such a time
  with the default control, as it does a masked text
  ([0132](docs/decisions/0132-material-draws-what-it-has-an-equivalent-for.md)).
- **A paste** of a whole time, or of a whole instant with `Z` or an offset, is the answer at any
  width, an offset turned into the same instant in UTC. Digits that fit, or text with each separator where
  the control writes it, are typed. Anything else, and a paste of nothing, changes nothing. It is
  decided once, by `pasteOutcome` in `@formancy/spec`, so no two controls read a paste two ways.
  **A drop is read the same way**, as a paste over the whole field: read as typing instead, a
  dropped `2026-11-15T13:03:27.415Z` lost its `Z` to the mask and was stored in Zurich as
  `…T12:03:27.415Z`, complete, valid and an hour off.
- **The engine checks an answer at the field's width**, in the browser and on the replay, and on a
  field with a precision **refuses a day the calendar does not have**, such as 30 February, as
  `shape`. A field without a precision accepts it, as `0.13.0` does.
- **A bound is written at the field's width**, or the document is refused as `bounds.width`, and
  on a day that exists, `bounds.noSuchDay`. A `default` of another width keeps the form from
  opening. A computed date and time is written padded to the width, and not at all when a digit
  other than zero falls beyond it: never rounded. A rule computes to the millisecond, so above
  precision 3 the digits past it are zeros added, not measured.
- **A publish refuses a rule comparing such a field across widths**, with a literal or with another
  field of another shape, because text of two widths orders wrongly and never compares equal. The
  sentence says what to write for what is compared: a literal at the field's width, or on a date
  and time, where the literal is an instant, both sides through `timestamp()`; one precision for
  two fields of one type, or for two dates and times `timestamp()` on both; and nothing for a date
  against a date and time, since which day an instant falls on depends on a zone the rule does not
  have, nor for a time against either, since a time of day names no day. `timestamp()` is offered
  nowhere else: on a time or a date it is an error, and a `visible` rule that errors shows its
  field. `opens != ""` on such a field is refused with the test that asks whether it was answered,
  and `opens == ""` with the one that asks whether it was not. A comparison through a list rule's
  own variable, `steps.all(s, s.at >= startedAt)`, is not seen: give the fields compared there one
  precision, or, for two dates and times, compare them with `timestamp()`, which compares to the
  millisecond and no finer.
- **An error, a submission read back, the type `formancy types` prints and a model's briefing for
  examples** each say the answer at the field's width; a date and time with a precision is read back
  to the second, with every digit after it.
- **The playground's starter** has a date and time to the millisecond and a time to the second
  with a bound.
- **The condition editors write a literal at the field's width.** On a time or a date and time that
  declares a `precision`, both builders' value box is the same typed control the renderers use, with
  its mask as the hint, and the literal is written at that width: digits typed on the author's own
  clock become the UTC instant with the fraction copied, `at > "2026-11-15T13:03:27.415Z"`, and a
  pasted instant is kept as that instant. Before, a rule on such a field was written at version 5's
  width and refused at publish as a comparison across widths. A field without a `precision` keeps the
  browser's box ([0238](docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)).
- **Changing a field's precision in a builder carries the field and its rules along, or refuses.**
  Setting `precision` in the property panel used to change that property alone, so the field's
  `earliest`, `latest` and `default` were left at the old width and the validator refused the
  document at once, and a literal in a rule that compares the field stayed at the old width and was
  refused only at publish. Now the bounds, the default, the text of each such literal and the value
  the visual editor reopens the rule from are written at the new width when that names the same
  moment: widening pads with zeros, narrowing cuts only zeros, and a time that loses its precision
  becomes `HH:MM` when its seconds are zero, since `HH:MM` has always meant seconds 00.
  `08:00:00.250` at precision 3 cannot become precision 0 without moving by a quarter of a second,
  so the change is refused, and the document is left as it was: a bound in the validator's own
  sentence, and a default and a rule literal each in a sentence of the builder's naming it, pointed
  at that default or that rule, since the validator holds no default to a width and reads no rule's
  condition. A default left behind used to be accepted, and the form then refused to open. A field
  inside a page is carried like any other. A rule comparing two such fields with each other,
  `opens < closes`, is right only while both have one shape and no edit to one field changes the
  other, so a change that would split a pair that is alike is refused, naming the other field; the
  author removes the rule, changes both and writes it again. To go from one precision to another,
  type over the number: clearing the box first removes the precision, which is exact when nothing
  written at the field's width has digits the removal would drop (a time's seconds and fraction, a
  date and time's fraction), and otherwise refused. The builder never guesses a value. The rewrite
  changes only the characters of the literal, so the author's spacing and quotes survive
  ([0238](docs/decisions/0238-a-time-or-an-instant-declares-its-precision.md)). Saved examples are
  not rewritten. A host that translates the builder's words adds the refusals'
  `refuse.precisionRule`, `refuse.precisionForm`, `refuse.precisionPair` and
  `refuse.precisionDefault`.
- **For an integrator**, new and public: `temporalShape`, `temporalAnyShape`,
  `temporalShapeRegExp`, `temporalAnyShapeRegExp` (the same shapes precompiled, so a host's own
  check need not compile a pattern), `temporalExample`, `temporalDateExists`, `temporalEntryMask`,
  `typedFromStored`, `storedFromTyped`, `pasteOutcome` and the type `TypedTemporalType` in
  `@formancy/spec`; `comparedFields` and its type
  `ComparedFields`, and `rewriteComparedLiterals`, which writes the strings a field is compared with
  again in place, in `@formancy/expressions`, refusing with a `policy` error coded
  `rewrite_literal_not_plain` for a literal written with an escape or as a raw or triple-quoted
  string, `rewrite_broke_source` when the result would not parse and `rewrite_changed_comparisons`
  when it would compare something else, and passing a parse error through;
  `crossWidthComparisons` and its type `CrossWidthComparison`, and `inModel` and `rowScopeOf`, which
  say which field a rule's read names, in `@formancy/core/authoring`; `isTypedTemporal`, and
  `precision` on `ConditionField`, present on a time or a date and time that declares one, in
  `@formancy/builder-core`. The typed control is public too, for a host that draws a time or an
  instant of its own: `TypedTemporalInput` and its props type in `@formancy/react`, and the
  directive `FormancyTypedTemporalInput` in `@formancy/angular`, each taking the stored answer and
  reporting the stored answer. A host that translates the renderer's words adds one,
  `error.shape.day`, the shape error on a date and time with a precision, which also asks for a day
  that exists; its `{format}` is an answer as the person types it, `2026-10-08 09:30:00.000` on
  their own clock, since the stored form's `T` and `Z` have no place in the control's mask.

Version 6 is frozen with `precision` alone, and no version is open: version 7 opens when a
construct needs one ([0239](docs/decisions/0239-spec-6-freezes-with-the-property-it-opened-for.md)).
`0.13.0` and earlier refuse every document declaring `"6"`, not only one using `precision`, and
this release writes `"6"` for every new form, so upgrade the readers before the documents
([`MIGRATIONS.md`](MIGRATIONS.md)). A change to `precision` is `field.changed` and lossy, and
submissions already stored keep the width they were written in. The builders' property panels
offer `precision`.

**Fixed: the published schema called version 5 open**, in every release from `0.8.0` through
`0.13.0`. Its `specVersion` description, which an editor shows an author, said "version 5, which
is open, a field's `description`" after version 5 froze on 2026-10-27, and named none of its other
properties; validation never reads it. It now says what each version added and no version's
status, which [`MIGRATIONS.md`](MIGRATIONS.md) holds, and a check fails while it calls any version
open.

**Fixed: the condition editor wrote a date and time as the author's own wall clock**, in every
release through `0.13.0`. On a date-and-time field it wrote what its local date-and-time box held,
`departs > "2026-10-08T10:30"`, and that was compared as text with answers stored in UTC with
seconds. So such a rule was off by the author's offset from UTC, two hours in Zurich in October,
and one using *is* never held for anybody. The editor now writes the instant the author chose,
read in their own zone and written as every answer is, `departs > "2026-10-08T08:30:00Z"`, in both
builders ([0235](docs/decisions/0235-a-date-and-time-in-a-condition-is-the-instant-its-author-chose.md)).
A rule an earlier builder wrote keeps its expression, because nothing recorded which zone it meant:
[`MIGRATIONS.md`](MIGRATIONS.md) says how to find and replace one.

**Added: a publish names a date or time compared with text not written as its answers are.** A
rule compares a temporal answer as text, which orders as time does only between strings of the
answers' one shape. So `leave < "2026-1-5"`, `opens == "9:30"` or the editor's old
`departs > "2026-10-08T10:30"` holds at the wrong moment, and `==` holds for nobody. Each such rule
is now a sentence in the `201`'s `warnings`, naming the rule, the field, the literal and the shape.
The form is published all the same, because refusing would make documents valid today invalid
tomorrow
([0236](docs/decisions/0236-a-temporal-field-compared-with-text-not-in-its-shape-is-named-at-publish.md)).
`@formancy/expressions` exports `comparedLiterals`, every place an expression compares a field with
a string, with its types `ComparedLiteral` and `ComparisonOperator`, and `@formancy/core/authoring`
exports `misshapenTemporalLiterals` and its type `MisshapenTemporalLiteral`.

**Fixed: a select in a shipped theme looked like a text box**, in every release through `0.13.0`.
Each theme takes the platform's arrow off a select and draws its own, with room kept for it at the
end of the line. But the rule every control shares outweighed the select's own, because `:is()`
weighs as much as its heaviest branch, an attribute. In Blueprint it took the drawn arrow away, so
a select gave no sign that it opens, and typing into it as into a text box changes the choice. In
every theme it gave back the room kept for the arrow, so a long choice ran under it. The select's
rule now outweighs it, and right to left each theme draws the arrow at the left, where its room
moves to; no theme did before (hazard D7a, [#345](https://github.com/sharkysan/formancy.ai/issues/345)).
A host stylesheet that restyles a theme's select arrow needs a selector at least as strong as the
theme's, which is now one attribute stronger: `[data-formancy-theme] [data-formancy-part='field'] select:not([multiple])`.

**Added: a host may draw content of its own beside a select's or a typeahead's box, on the box's
line.** `FormancyForm` in `@formancy/react` and `formancy-form` in `@formancy/angular` take
`fieldBeside`, the sibling of `fieldAddition`: a function from a field's path to the host's content,
a React node, or a template, which Angular gives the path and the field's binding. A select and a
typeahead draw it after their box, the two wrapped in `data-formancy-part="field-control-row"` and the
content in `data-formancy-part="field-beside"`; the field's status and error stay under the box, and
no other control draws it. Every theme draws the box and a button there as one field, its frame,
underline, fill or shadow, and an invalid field's mark, carried across the button; anything else
there is laid out on the box's line and not dressed. The button is the box's height and at least
44px wide, its icon sized to the text, and drawn unavailable alike as `:disabled` and as
`aria-disabled`, which keeps it in the keyboard's order. Nothing is wrapped where it gives nothing,
so a form without it is unchanged. Formancy Data asked for it: under each lookup
its host draws a text button that opens the record the answer points to, on a line of its own that
reads as the form's rather than the answer's, and it will draw the first of those as an icon button
joined to the box ([0237](docs/decisions/0237-a-host-may-add-content-beside-a-fields-control.md)).
The playground draws an Open beside the pickup point and a Clear beside the country, which is
unavailable while the country is empty and while a rule disables it, since the engine takes a value
set on a disabled field.
`FormancyFieldBeside`, `FormancyFieldBesideContext`, `FORMANCY_FIELD_BESIDE` and `injectFieldBeside`
are exported from `@formancy/angular`.

**Fixed: on a phone, the playground scrolls nothing under its pane switch.** Below the breakpoint the
switch sticks to the top of the window, over what scrolls under it, and the browser counted that band
as in view: a box given the keyboard by Tab while its top lay there stayed there, hidden whole, and a
typeahead's list scrolled into view kept its first rows under the switch's buttons. The playground's
`scroll-padding-top` now gives the band to the switch. The browser gate's check that nothing is drawn
over the pickup point's open list failed on it now and then, whenever the starter's shuffled *Add to
your order* took a line more and left the list there.

**Fixed: the admin's fill pane saves a change made the moment it draws the form.** It began
listening in an effect, which React runs a task after the commit that draws the form, so a change
made in between, by whatever fills a field as soon as it appears, scheduled no save, and no draft
was started until something changed again. It now listens from that commit. Found when two of its
tests, which change a field straight after finding it, failed now and then in CI; the drafts page
now tells a host to subscribe before the form can be changed.

**0.13.0 published with the token, so no release has yet used trusted publishing**, as 0.13.0's
notes said the next would tell: its run logged pnpm's `Skipped OIDC` 404 for every package, and the
registry names the maintainer's account as its publisher. The token stays
([`RELEASING.md`](RELEASING.md),
[0230](docs/decisions/0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)).

### What 0.14.0 knowingly does not have

Everything 0.13.0 listed still holds. Among it:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A computed field whose options come from a source is said by its stored value** (0216).
- **A listing asked for no page is every submission** (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved** (0224).
- **Nothing is announced when a row is removed** (0219).
- **A version stored before 0.12.0 is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks (0226).
- **A tag picker's list has no row arrowed to**: Enter adds its first match, so a later match is
  chosen by typing until it is first (0227).
- **A program does not record that it was compiled reproducibly**, so a caller handed one cannot
  ask (0228).
- **`calls` and `inexact` are read from the checked expression**, so a value typed `dyn` is named
  in neither (0229).
- **A document's groups and rows are declared as before**, their members `dyn`, so a rule reading
  one is checked as it was (0231).
- **That a field's addition takes a row of its own, and none when empty, is held by nothing** but
  the rules themselves, since jsdom sees no CSS and the browser gate checks no addition (0233).

New, or found while making this release:

- **A comparison through a list rule's own variable is not seen.**
  `steps.all(s, s.at >= startedAt)` publishes whatever the two precisions are, and compares as
  text, wrongly if they differ. Give the fields compared there one precision, or compare two dates
  and times with `timestamp()` (0238; hazard A12).
- **`timestamp()` compares to the millisecond**, cutting the rest, so a rule using it cannot tell
  apart two answers closer than that; and **a rule computes an instant to the millisecond**, so
  above precision 3 a computed answer's last digits are zeros added, not measured (0238; hazards
  A12, B12).
- **Formancy Data does not read a column's precision yet.** That is its own work, and not in this
  release.
- **Two temporal fields a rule compares with each other cost a step to change.** A change to one's
  precision that would give them two shapes is refused in the builder, naming the other; the
  author removes the rule, changes both and writes it again (0238).
- **Angular's typed control is not a `ControlValueAccessor`.** `FormancyTypedTemporalInput` takes
  `value` and emits `valueChange`, so a host using it in a Reactive Forms form binds the two
  itself.
- **A field without a precision keeps version 5's losses**: a date and time still resets supplied
  seconds to `00` when edited. Declaring a precision is the remedy (0238; arc42 §11).
- **A rule an earlier builder wrote on a date and time is named only when its form is published
  again** (0235, 0236; hazard A11).
- **The typed control loses, at its edges** (0238; hazard B12):
  - a supplied value wider than its field shows the digits that fit and looks complete, and an
    edit drops the hidden ones;
  - a wall clock that happens twice, on the night the clocks go back, is read as the earlier
    instant, so a one-digit edit there can move the answer by an hour;
  - an instant whose local year leaves 0000–9999 shows an empty control.
- **The typed control has no clock picker**, and its shape is fixed and ISO-like,
  `YYYY-MM-DD HH:MM:SS` and the digits, not the person's locale (0238).
- **The error under it cannot tell a missing digit from a missing day**: both are `shape`, so on a
  date and time with a precision it asks for both (0238).

## 0.13.0 — 2026-11-05

**A minor release; the spec version stays 5.** `0.13.0` reads and writes what `0.12.0` does, so a
document moves between the two either way and nothing migrates. A host may now draw content of its
own under a field, in either renderer; Formancy Data shows there the record a lookup points to.
`@formancy/expressions` gains three features Formancy Report had been working around: a variable may
be declared by member, a program says which functions it calls and where its arithmetic is not
exact, and an expression can be asked to refuse the clock and randomness. Two styles the product
wrote where a strict content security policy refuses them now go through the CSSOM: the Angular
signature surface's `touch-action`, which such a policy left to a fallback, and the TipTap editor's
white space, without which its surface collapsed runs of spaces. formancy.ai is now served under a
content security policy for each of its sections, and the browser gate fails on anything they
refuse. It is the first release that may publish through npm's trusted publishing (0230). It is a
minor release because a host can see it, where a breaking change lands before 1.0
([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on `^0.12.0` keeps
`0.12.0` until it moves to `^0.13.0`, and a server run from `compose.published.yaml` runs the tag
`FORMANCY_VERSION` pins.

**What a host sees change.** Nothing a host has written stops working, so
[`MIGRATIONS.md`](MIGRATIONS.md) has no section for this release.

- **`FormancyForm` and `formancy-form` take `fieldAddition`**, drawn last in a field's wrapper as
  `data-formancy-part="field-addition"`; a form without it is unchanged (0233).
- **A variable may be declared by member** in `@formancy/expressions`, and one so declared is
  refused when read whole, as `variable_read_whole` (0231).
- **A compiled program carries `calls` and `inexact`**, and **`compile` and `check` take
  `reproducible`** (0229, 0228).
- **`@formancy/tiptap` writes no `<style>` into the page.** A page that relied on TipTap's
  injected `.ProseMirror` rules no longer gets them. The surface's white space is an inline style,
  which a theme cannot override (0234).

**The Angular signature field and the TipTap editor write no style a strict content security
policy refuses.** Both broke the claim that formancy needs no configuration under one. The
first time a browser here was served such a policy and watched, two styles were refused:
- **`@formancy/angular`'s signature surface** wrote `touch-action: none` in its template, which
  Angular sets as an attribute. Refused, the surface was `touch-action: auto`, and only the
  fallback that cancels each touch from a listener kept the page from panning. It is now a
  style binding, written through the CSSOM.
- **`@formancy/tiptap`** let TipTap write ProseMirror's base rules into a `<style>` through
  `innerHTML`, so the editing surface collapsed runs of spaces as they were typed. The editor
  is now made with `injectCSS: false`, and it sets the white space ProseMirror needs on the
  surface through the CSSOM when it mounts. A page that relied on TipTap's injected
  `.ProseMirror` rules no longer gets them. A theme cannot override the white space, since an
  inline style outranks a stylesheet
  ([0234](docs/decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)).

**formancy.ai is served under a content security policy for each of its sections.** The site's
pages, the Angular starter, the playground and the documentation each admit their own files by
path, never `'self'`, and only what each was measured to need. Each refuses every connection,
form and frame, but the documentation's search index and the starter framed by the site.
Trusted Types are required on the site's pages and the starter. Every response also carries
`nosniff`, no referrer, no camera, microphone or location, and `no-transform`, so that
Cloudflare injects nothing the policies would then refuse. `pnpm build:web` writes them into
`apps/site/dist/_headers`. `pnpm test:browser` serves the site under the same rules, opens every
page the site holds, and fails on anything a policy refuses. It also fails on any inline style
in the playground not written by Monaco, so the renderers, builders and editor are watched
needing no policy to admit one
([0234](docs/decisions/0234-the-website-is-served-under-a-policy-for-each-section.md)).

**A host may add content of its own under a field.** `FormancyForm` in `@formancy/react` and
`formancy-form` in `@formancy/angular` take `fieldAddition`, a function from a field's path to
the host's content: a React node, or a template, which Angular gives the path and the field's
binding. It is drawn as the last thing in the field's wrapper, after its label, help, control and
error, as `data-formancy-part="field-addition"`, which every theme dresses, its links and buttons
as the theme's own; nothing is drawn where it gives nothing, so a form without it is unchanged.
Formancy Data shows the record a lookup points to under the lookup, where it had to put it in a
strip above the form, since its host may not style the paper
([0233](docs/decisions/0233-a-host-may-add-content-under-a-field.md)). The playground shows the
chosen pickup point under its field. `FormancyFieldAddition`, `FormancyFieldAdditionContext`,
`FORMANCY_FIELD_ADDITION` and `injectFieldAddition` are exported from `@formancy/angular`.

**The legal notice and the privacy notice say what was checked, and are no longer drafts.** The
brackets #277 left open are answered: there is no register entry or VAT number; the pages ask no
other site for anything and keep no cookie, and in storage only the documentation's theme choice;
Cloudflare delivers them, with a Network Error Logging header, and receives mail for
info@formancy.ai by Email Routing, read from the live site on 2026-11-04; mail is kept while an
enquiry needs it; and the demonstrations of Data, Report and Health at `/data/examples/`,
`/report/` and `/health/` set no cookie, use no storage and request nothing but their own files,
read the same day. `pnpm test:browser` now fails when a page keeps anything in the browser the
privacy notice does not name, and when the notice does not name a key it allows
([0232](docs/decisions/0232-the-website-keeps-nothing-in-a-browser-the-privacy-notice-does-not-name.md)).

**A variable may be declared by member, so each member is checked as its own type.** In
`@formancy/expressions`, a declaration may be an object of member declarations, nested as deep as
the value: `{ row: { amount: 'decimal', copies: 'int' } }`. `row.amount` is then a decimal to the
checker, a member the declaration does not name is refused with a hint naming those it does, and
`row` read whole is refused as `variable_read_whole`, because in a list, a map or a branch it would
hand its members on as `dyn`. When the expression runs, each member is converted as a variable of
its type is. Declared as a `map`, every member was `dyn`: the checker passed `params.copies + "x"`
and refused `row.amount == dec("1")`, so Formancy Report spliced each member into a flat variable
and compiled again for every read (#259,
[0231](docs/decisions/0231-a-variable-may-be-declared-by-member.md)). `MemberDeclarations` is
exported. A form's groups and rows are declared as before, their members `dyn`.

**A compiled program says which functions it calls and where its arithmetic is not exact.**
Beside `references`, a `Program` from `@formancy/expressions` carries `calls`, each function it
calls with the span of the call, and `inexact`, each place it computes through a double, named
where the double is outermost, or divides integers. `int(double("4.35") * 100.0)` is an `int`
that evaluates to 434, and a caller could not tell it from an exact one; its `inexact` now names
`double("4.35") * 100.0`. Formancy Report found such places by re-spelling the source and
compiling again, which a change to an error code would have defeated without a word. Both are
read from the checked expression, so a value typed `dyn` is named in neither
([0229](docs/decisions/0229-a-program-says-what-it-calls-and-where-it-is-not-exact.md)).
`FunctionCall` and `InexactStep` are exported.

**An expression can be asked to be reproducible.** `compile` and `check` in
`@formancy/expressions` take `reproducible: true`, which refuses `now()`, `today()` and `random()`
whatever the kind allows, as `function_not_allowed` at the call, with the reason in the hint. A form
captures all three with the submission, so it never needs this; a caller that renders the same
values twice and must print the same thing has nothing to capture them in. Formancy Report found
each call by re-spelling the source and compiling again, which a spelling it missed would get past
([0228](docs/decisions/0228-an-expression-can-be-asked-to-be-reproducible.md)). No document can ask
for it, and a form's rules compile as before.

**Every package trusts the release workflow to publish it, by npm's trusted publishing.** Each
published `@formancy` package trusts a run of `release.yml` in this repository's `npm`
environment, set up on 2026-11-01, and pnpm tries that before the token. The token publishes
without a one-time password, and a changelog of GitHub's, of 2026-07-31, gives January 2027 as the
target for such a token to lose direct publishing. No release has published this way yet, so the
token stays as the fallback until one has. The next release's log, and the registry's record of
who published each version, which for 0.12.0 is the maintainer's account, say whether it did
([0230](docs/decisions/0230-every-package-trusts-the-release-workflow-in-the-npm-environment-to-publish-it.md)).

### What 0.13.0 knowingly does not have

Everything 0.12.0 listed still holds. Among it:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A computed field whose options come from a source is said by its stored value** (0216).
- **A listing asked for no page is every submission** (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved** (0224).
- **Nothing is announced when a row is removed** (0219).
- **A version stored before 0.12.0 is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks (0226).
- **A tag picker's list has no row arrowed to**: Enter adds its first match, so a later match is
  chosen by typing until it is first (0227).

New, or found while making this release:

- **A program does not record that it was compiled reproducibly**, so a caller handed one cannot
  ask (0228).
- **`calls` and `inexact` are read from the checked expression**, so a value typed `dyn` is named
  in neither (0229).
- **A document's groups and rows are declared as before**, their members `dyn`, so a rule reading
  one is checked as it was (0231).
- **That a field's addition takes a row of its own, and none when empty, is held by nothing** but
  the rules themselves, since jsdom sees no CSS and the browser gate draws no addition (0233).

## 0.12.0 — 2026-10-31

**A minor release; the spec version stays 5.** `0.12.0` reads and writes what `0.11.0` does, so a
document moves between the two either way and nothing migrates. It fixes a denial of service every
release from `0.2.0` shipped: the analysis that refuses a `pattern` that can be made to backtrack
read it without the `u` flag the engine runs it with, so a pattern such as `(\p{L}+)+` was
published, and one answer to it could hold the server's CPU. **A deployment that upgrades should
republish every form with a pattern**, because a version stored before is not analysed again until
it is ([`MIGRATIONS.md`](MIGRATIONS.md)). It also scrolls a typeahead's list to the row a person
arrows to, stops four places in the packages writing an answer of an unexpected shape as
`[object Object]`, fixes two defects in the admin's fill pane, and publishes
`@formancy/code-style`, the lint rules and the format the formancy repositories share, which CI now
holds every file to. It is a minor release because a host can see it, where a breaking change lands
before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on `^0.11.0`
keeps `0.11.0` until it moves to `^0.12.0`, and a server run from `compose.published.yaml` runs the
tag `FORMANCY_VERSION` pins.

**What a host sees change.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change.

- **A pattern that published before can be refused at publish**, with its field and complexity, as
  any pattern that backtracks is (0226).
- **The interfaces a host implements declare `this: void` on their functions**, so an object
  literal written in their place whose function reads `this` no longer compiles (0225).
- **A typeahead's list scrolls to the row arrowed to**, and the page with it when the list runs
  past the window (0227).
- **A code node bound to an answer that is not text, a number or a boolean draws nothing**, and a
  response read back in words says such an answer as JSON.

**A pattern that backtracks with Unicode semantics is refused at publish.** The engine runs a
field's `pattern` with JavaScript's `u` flag, and the analysis that refuses a pattern that can be
made to backtrack ([0045](docs/decisions/0045-reject-backtracking-patterns.md)) read it without.
Without `u`, `\p{L}` is the letter p and a brace, so `(\p{L}+)+` was analysed as another
expression, rated linear and published. Every release from `0.2.0` through `0.11.0` did this, and
anyone who could reach such a form could hold the server's CPU with one answer: measured on
Node 22, 26 letters and a NUL took the engine 392 ms, four times as long for every two letters
more. `@formancy/spec` now defines how a pattern runs, `anchoredPattern` and `PATTERN_FLAGS`, and
the validator, the engine and the analysis all read it
([0226](docs/decisions/0226-a-pattern-is-analysed-as-it-runs.md)). A version published before is
not analysed again until it is republished; MIGRATIONS says how to find one.

**A typeahead's list scrolls to the row a person arrows to, in both renderers.** Focus stays in
the text box and the row is named by `aria-activedescendant`, so the browser scrolled nothing, and
a theme draws the list shorter than a long one: measured in Chromium on the playground's starter,
after End the last of twelve languages sat 168 px below Blueprint's list while a screen reader
named it. The row now asks to be scrolled into view with `block: 'nearest'`, which moves the list
only as far as it takes, and moves the page too when the list runs past the bottom of the window
([0227](docs/decisions/0227-the-row-arrowed-to-is-scrolled-into-view.md)). The call is skipped
where there is no `scrollIntoView`, as in jsdom, so a host's own tests are untouched.

**`@formancy/code-style` is a new package: the ESLint rules and the Prettier format the
formancy repositories share.** Repositories lint and format alike only while they hold the
same rules, and a copy in each lets a rule changed in one differ in the others until somebody
copies it again. Published, the module is a version each pins. `eslintConfig` makes a
repository's ESLint configuration from its own paths, `prettierConfig` is the format, and
`EXTENSIONS` and `FILES` name the files both tools read. ESLint, Prettier and TypeScript are
peers the repository brings. Nothing a form, a builder or the server runs imports it, and
`pnpm test:e2e:install` installs it from its tarball and lints a file with it.

**CI fails a change that breaks the lint rules or the format**
([0225](docs/decisions/0225-the-four-repositories-lint-and-format-by-one-set-of-rules-published-here.md)).
Style was held by habit, and a promise nobody awaits or an `any` from a parse by nobody: CI's
`verify`, and a release before it publishes, now run `pnpm lint`, `@eslint/js`'s and
typescript-eslint's type-aware recommended rules at error, and `pnpm format:check`, Prettier over
every TypeScript and JavaScript file, both from `@formancy/code-style`. Every file was formatted
in one commit, which `.git-blame-ignore-revs` has blame skip, and every finding fixed; the five
that were defects are the entries below. A branch begun before the format conflicts with it
wherever the format rewrote a line the branch changed: merge `main`, resolve, and run
`pnpm format`. Interfaces whose functions need no `this` — `FieldBinding` and `UploadOptions`
in both renderers, core's `UploadQueue`, server-core's `ServerDeps` and `AuthDeps`, and the
builder's `PromptRun`, `DraftRun`, `TranslationRun` and `Relay` — now declare those functions
with `this: void`, which says they may be passed on detached, as
`@typescript-eslint/unbound-method` reads it. They are still methods, so an implementation's
parameters are checked as they were. The one thing refused that compiled before is an object
literal written in their place whose function reads `this`, which `this: void` makes `void`
(TS2339): passed on detached, it would have lost its `this` anyway.

**The React builder named the Remove button of a translated choice "Remove [object Object]".** A
choice whose label is a message reference, which a translated form holds, had its label written
out as a string, so five translated choices were five identical, meaningless announcements to a
screen reader. It names the choice by its value, as the Angular builder already did. Found by
`@typescript-eslint/no-base-to-string`, which the repository now runs.

**A code node bound to an answer that is not text, a number or a boolean draws nothing, in both renderers.**
An object or a list stored in the field was written out as `[object Object]` (or its items joined)
and drawn as a scannable code of that. A submission is untrusted and the engine keeps what it is
given, so the code is now drawn only from a string, a number or a boolean.

**An expression that returns a record with numeric `seconds` and `nanos` keys returns the record.**
Evaluating an expression took any such object for one of CEL's durations and returned the
string `[object Object]`; CEL's own durations carry `seconds` as a bigint, so the branch never served
one. A form's data can hold a record with those keys, and an expression handing it back gave a
string that said nothing of it.

**A submission read back in words, and a rule's explanation of why a field is hidden, say an
answer of an unexpected shape as the data it is.** A quantity, a tick or a choice holding a record
was said as `[object Object]` in a response's text (an uploaded item that is no file record too) and in "it is …" beside a rule; both now give
its JSON, which a reviewer can read. A submission is untrusted, so the shape of an answer is not
the shape its question takes. One function says it for both, `answerAsStored`, which
`@formancy/core/words` now exports, so that the builder's explanation and the submission read back
cannot say one answer two ways; a host saying an answer its question does not take can call it too.
A value that is no record or list is said as `String` says it, as before: JSON would have thrown on
a bigint, which a host's answers can hold though a stored submission cannot, and written NaN as
"null", which reads as nothing answered.

**The admin's fill pane posts the answers, not the outcome of pressing Submit.** The form hands
its handler `{ ok, errors, data }` and the pane sent that whole object as the response, so the
server received the answers under a `data` key beside `ok` and `errors`, and a form the respondent
had not filled in validly was sent as readily. It now sends `data`, and sends nothing when the
form refused. Found by `@typescript-eslint/no-misused-promises` on the async handler.

**The admin's fill pane starts one draft, however slowly the server answers.** A save made while
the server was still starting the draft, by somebody typing on past the quiet, found no draft yet
and started a second, which replaced the first in what the page remembered and left the first on
the server with nothing to finish it. A save made meanwhile now waits for the start under way.
Found when CI, slowed by coverage, typed past a test's 60 ms quiet; the drafts page now tells a
host to do the same.

### What 0.12.0 knowingly does not have

Everything 0.11.0 listed still holds. Among it:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A computed field whose options come from a source is said by its stored value** (0216).
- **A listing asked for no page is every submission** (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved** (0224).
- **Nothing is announced when a row is removed** (0219).

New, or found while making this release:

- **A version stored before 0.12.0 is not analysed again until it is republished**, and nothing
  searches the stored documents for a pattern that backtracks (0226).
- **A tag picker's list has no row arrowed to**: Enter adds its first match, so a later match is
  chosen by typing until it is first (0227).

## 0.11.0 — 2026-10-30

**A minor release; the spec version stays 5.** `0.11.0` reads and writes what `0.10.0` does, so a
document moves between the two either way and nothing migrates. It fixes a crash `0.10.0` shipped:
a repeater a computed rule writes could not be drawn once the rule had written a row, and `0.10.0`'s
own notes said only that it was drawn as an ordinary one. It fixes three things a person on a
keyboard or a screen reader met in a repeater or a field with no control: focus fell to the page
after a row was removed, a full repeater said nothing of why its Add button went, and a field drawn
with no control could not be reached from the error summary. And it reads a form's responses a page
at a time: the listing pages, the summary is counted on the server a page at a time, and a number
question with very many answers no longer throws. The server answers one route more,
`GET /f/:path/summary`. It is a minor release because a host can see it, where a breaking change
lands before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on
`^0.10.0` keeps `0.10.0` until it moves to `^0.11.0`, and a server run from
`compose.published.yaml` runs the tag `FORMANCY_VERSION` pins.

**What a host sees change.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change.

- **A computed repeater's rows are stored with an `_id`**, as every other repeater's are, where they
  were stored without one; `canAddRow` and `canRemoveRow` say `false` for it, and its row commands
  do nothing (0218).
- **A repeater with a `maxItems` draws a status region**, `repeater-status`, a part a host's own
  theme may want to style (0220).
- **A field drawn with no control puts its control id on the sentence in its place**, so its
  label's `for` names a paragraph (0221).
- **The first start builds an index on `submissions`**, and a response sent while it builds waits
  for it (0222).

**A summary is counted a response at a time, and a number question with very many answers has
one.** The summary kept every answer to a number question and found its range by spreading them
into `Math.min`, which throws past the engine's argument limit: measured on Node 22, 120,000 answers
threw where 100,000 passed. So a large form's `/f/:path/summary` answered 500. A number now keeps
its count, sum and bounds. `createSummary` in `@formancy/core/summary` counts one submission at a
time, and `summariseAnswers` is it over a list. The server counts a page of a thousand responses
at a time, so it holds a page and the counts, not every response of the form
([0224](docs/decisions/0224-a-summary-is-counted-a-response-at-a-time.md), which supersedes that
part of 0223).

**A form's responses are summarised on the server, and the admin reads them a page at a time.** The
admin counted the summary in the browser, from every submission the listing handed over, so it had
to ask for all of them. `GET /f/:path/summary`, behind `submission.read`, now answers one summary per
version with responses, newest first. The server counts with `summariseAnswers`, the function the
admin called, against each version's own document, so the counting rules are written once. The
admin draws it, and lists submissions fifty at a time, with *Show more submissions* for the next
([0223](docs/decisions/0223-responses-are-summarised-on-the-server.md), which supersedes that part
of 0206).

**A form's submissions can be read a page at a time.** `GET /f/:path/submissions` answered every
submission of a form in one reply, read into the server's memory to send it. `?limit=` now asks for
at most that many, newest first, between 1 and 1000. The reply's `next` asks for the following page
with `?after=`, and is `null` on the last. A page is read from where the last one ended, a
response's time and id, so a response stored while somebody pages is never listed twice or
skipped. A cursor that names no place is refused, `400 bad_cursor`. Without either parameter the
reply is every submission, as before: a client that ignored `next` would otherwise take the first
page for all there is. The first start of this version builds an index on `submissions`, and a
response sent while it builds waits for it
([0222](docs/decisions/0222-submissions-are-listed-a-page-at-a-time.md)).

**A field drawn with no control is reached at the sentence that says why.** A file field where
the host takes no uploads, and a choice whose source the deployment does not have, draw a sentence
saying so instead of a control. Nothing carried the field's control id, so a required one was named
in the error summary by a link that did nothing, and `useGoToField` with its path focused nothing
(hazard D4, a known anomaly since `0.7.0`). The sentence now takes the id and `tabindex="-1"`;
in a list of ticks, whose fieldset keeps the id, focus moved by it falls to the sentence. A screen
reader landing there hears why the question has no control. In both renderers and under Material
([0221](docs/decisions/0221-a-field-with-no-control-is-reached-at-its-sentence.md)).

**A full repeater says so where its Add button was.** At a repeater's `maxItems` the Add button
goes (0184), and nothing said why: a person who had added the third of three recipients saw it
disappear, and a screen reader, whose focus had moved into the new row, heard nothing. Now the
place where the button was says *No more can be added: 3 at most.* It is a polite status region
drawn while the repeater has room, so it is heard as the repeater fills. It speaks when the engine
says no row can be added, so the sentence and the missing button agree. Not on a repeater a rule
computes. New: the part `repeater-status`, which every theme styles, and the word `repeater.full`
in English, German and French ([0220](docs/decisions/0220-a-full-repeater-says-so.md)).

**Focus follows a row a person adds, removes or moves.** A repeater's rows are changed by buttons,
and neither renderer said where focus went afterwards. Removing a row drew its button out with it,
and adding the last row the maximum allows drew out Add, so focus fell to the page and the next Tab
started from the top of the form. Moving a row to an end did the same. Now Add takes focus into
the new row's first control. Remove takes it into the row now in its place, or the row before it,
or to Add when none is left. A move keeps it on the moved row's button for the same direction, or
the other one at an end, so pressing it again moves the row on. Both renderers, in rows and in a
data grid ([0219](docs/decisions/0219-focus-follows-a-row-a-person-adds-removes-or-moves.md)).

**A repeater a computed rule writes is drawn, and is the rule's row by row.** A rule may compute a
whole repeater, its expression returning the rows. The rows it wrote carried no row id, and both
renderers key a row by its id, so once the rule had written a row, drawing the repeater threw
`Row 0 of "…" has no _id` — `0.10.0`'s entry below says only that it was drawn as an ordinary
repeater. Until the rule wrote a row, it was: its rows' fields said they were not read-only, and a
row could be added and typed into. While the expression could not be evaluated, the rule wrote
nothing back, so that row stood on the screen and the server, which drops what arrives for a
computed field, stored none of it (hazard A3). And a minimum of rows was met with an empty one,
which the server's replay stored for a submission that sent nothing. Now a field inside a computed
one is read-only, and `setValue` on it does nothing. A computed repeater's rows are not topped up,
and `addRow`, `removeRow` and `moveRow` do nothing on it, as `setValue` on a computed field does.
`canAddRow` and `canRemoveRow` say `false`, and both renderers draw no button to add, remove or move
a row. The rows a rule writes are given ids by position, the same each run, so **a computed
repeater's rows are stored with an `_id`**, as every other repeater's are, where they were stored
without one. A submission stored earlier keeps its rows without
([0218](docs/decisions/0218-a-computed-repeater-is-the-rules-row-by-row.md), which supersedes that
part of 0216).

### What 0.11.0 knowingly does not have

Everything 0.10.0 listed still holds, but the computed repeater, a field drawn with no control and
the admin counting in the browser, each fixed above. Among what still holds:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).
- **A computed field whose options come from a source is said by its stored value** (0216).

New, or found while making this release:

- **A listing asked for no page is every submission**, read into the server's memory to send it,
  so a client written before paging keeps working (0222; arc42 §11.2).
- **A summary read while responses arrive counts a list that moved**, where the single read was a
  snapshot (0224).
- **Nothing is announced when a row is removed.** Focus lands in the row in its place, and a
  screen reader hears that control, not that a row went (0219).

## 0.10.0 — 2026-10-29

**A minor release; the spec version stays 5.** `0.10.0` reads and writes what `0.9.0` does, so a
document moves between the two either way and nothing migrates. It fixes three things earlier
releases drew wrong. The review before sending left out a question nobody answered, which
`0.8.0` and `0.9.0` listed as a limit. A list of ticks naming an options source drew none of its
rows, from `0.3.0`. And a computed field whose control has no read-only state was drawn as an
ordinary control, so in Angular the screen could show an answer the form did not hold (hazard
A3), from `0.6.0`. It also takes the tools only an author runs out of the engine's barrel, which
every form loads: with the fixes above it measured 17.97 kB against its 18 kB gate, and it
measures 16.06 kB. The server's code changes only in the path it imports those tools from. It
is a minor release because a host's code and tests can see it, where a breaking change lands
before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing it**: one on
`^0.9.0` keeps `0.9.0` until it moves to `^0.10.0`, and a server run from
`compose.published.yaml` runs the tag `FORMANCY_VERSION` pins.

**Breaking, for a host.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each.

- **`runScenarios`, `expressionProblems`, `unknownReferences` and
  `MIXED_NUMERIC_LITERAL_EXAMPLE` are imported from `@formancy/core/authoring`**, with their
  types. An import of one from `@formancy/core` fails to compile (0217).
- **A computed field whose control has no read-only state is a read-only text box** holding its
  answer in words, so a test that found a computed tick box by role `checkbox` finds a `textbox`
  saying *Yes*. A control a host registers by type is not mounted for such a field; one
  registered for its path still is (0216).
- **The review lists a question left unanswered**, and so does `answersToReview`, with `answered:
  false`, so a test that expected the empty review on a form with optional questions left
  unanswered finds them listed (0214).

**An author's tools leave the engine's barrel, for `@formancy/core/authoring`.** Every form loads
`@formancy/core`, held to 18 kB since 0208, and it measured 17.97 kB, so almost any change to the
engine would have failed the gate. Three of its exports are what an author's tools run on a
document and no form ever calls: `runScenarios`, `expressionProblems` and `unknownReferences`. They,
`MIXED_NUMERIC_LITERAL_EXAMPLE` and their types are now a fourth entry, `@formancy/core/authoring`,
and the barrel, measured with every chunk it imports, is 16.06 kB. **Breaking** for a host that
imported any of them from `@formancy/core`: [`MIGRATIONS.md`](MIGRATIONS.md) says what to change
([0217](docs/decisions/0217-what-no-form-runs-leaves-the-engine-barrel.md)).

**A computed field shows the engine's answer, in words, and nothing in it can be changed.** Only a
box a person types into has a read-only state, so a tick box, a choice, a list, a ranking, a
matrix, a rating, a slider, a picker, rich text, a file or a signature that a `computed` rule
writes was drawn as an ordinary control. A person could tick or choose in it, and the engine
refused the change. The Angular binding went on showing it — measured, a ticked box over `false` —
so the screen said one answer while the form held another (hazard A3). Each is now drawn as its
answer in words — *Yes*, a choice by its label, a list joined as the language joins one — in a
read-only text box labelled by the field. Like a computed number's box, it stays in the tab order
and is never disabled. A `disabled` rule is no longer needed as a workaround. It is decided where
each renderer picks a field's component, so Material's controls are covered too. A control a host
registers for that path still wins; one registered for the type is not used for such a field. A
host's test that found a computed tick box by role `checkbox` finds a `textbox` saying *Yes* —
[`MIGRATIONS.md`](MIGRATIONS.md) says what to change. New: `hasReadOnlyControl` in
`@formancy/core`, `answerInWords` in `@formancy/core/words`, and in the playground's item rows a
computed tick box, *Ten or more* ([0216](docs/decisions/0216-a-computed-answer-is-read-not-operated.md),
which supersedes that part of 0181).

**A list of ticks draws its source's rows, as tick boxes or as a tag picker.** Since spec 3 a
`selectboxes` may name an `optionsSource`, and the server checks every value of its answer, but
neither renderer drew the source's rows: tick boxes over a source were an empty group and a tag
picker a combobox with nothing in its list, and a tick would have stored nothing, since `ticked`
kept only values the document lists. Now tick boxes ask the source once, as a plain select does,
and a tag picker asks with what is typed, as a typeahead does. What the form already holds is
ticked and its chips named, from one request for every unnamed value. A sourced answer is stored
in the order ticked, since no order is written. Each says what its list leaves out in the select's
or the typeahead's words. A failed list of ticks says so and draws a **Try again** button, which
keeps the focus while it asks and hands it to the first box once the rows arrive. In Angular the
source is no longer asked twice under a tag picker. New: the parts `checkbox-status`,
`tagpicker-status` and `checkbox-retry`, which every theme styles; the words `options.failedTicks`
and `options.retry`; a `ticks` control in `optionsStatus`; and in the playground, a tag picker over
its pickup points ([0215](docs/decisions/0215-a-list-of-ticks-draws-its-sources-rows.md)).

**The review before sending names a question left unanswered.** With `review` on, the list of
answers left out an optional question nobody answered, so one skipped by mistake was missing at the
moment the form asks the person to check, from a list that read as complete. It now lists every
question the form asks, in its place: answered ones in words, the rest as *Not answered*, each with
its Change. A question a rule hides, a skipped page holds, a rule disables or computes, and a
`hidden` field are not asked and have no line. The review and a submission read back take one walk
over the answers, so they agree about what was answered, and a submission read back still lists
only what was sent. `ReviewedAnswer` gains `answered`, an unanswered answer is drawn as the
`review-unanswered` part, which every theme sets apart, and the catalogue gains `answer.none` in
English, German and French. A host's test that expected the empty review on a form with questions
left unanswered now finds them listed
([0214](docs/decisions/0214-the-review-names-a-question-left-unanswered.md), which supersedes that
part of 0204).

### What 0.10.0 knowingly does not have

Everything 0.9.0 listed still holds, but the review, which now names a question left unanswered
([0214](docs/decisions/0214-the-review-names-a-question-left-unanswered.md)). Among what still
holds:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **Nothing records that the person looked at the review** before sending (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **The admin counts in the browser**, over every submission it fetched (0206, 0207).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **A field drawn with no control**, such as a file field in a deployment that takes no uploads,
  has no element carrying its id. A summary link to it does nothing, and `useGoToField` with its
  path moves to its page and focuses nothing, read from their code.
- **Under Material, a field's description and its count sit outside the form field** (0211).
- **The images published before `v0.9.0` keep only BuildKit's provenance** (0209).

New, or found while making this release:

- **A computed repeater is drawn as an ordinary repeater.** The engine refuses every change to
  its rows, and its add and remove buttons and its rows' controls are drawn to take them (0216;
  arc42 §11.2).
- **A computed field whose options come from a source is said by its stored value**, not its
  row's label, since nothing asks the source for it (0216).

## 0.9.0 — 2026-10-29

**A minor release; the spec version stays 5.** `0.9.0` reads and writes what `0.8.0` does, so a
document moves between the two either way and nothing migrates. It fixes the control defects
`0.7.0` and `0.8.0` shipped knowing about: a radio group, React's rating and a signature that a rule
disables took an answer, a required tag picker said nowhere that it was required, and a signature's
typed box carried none of its field's error or required state. It also fixes two found after `0.8.0`
was published: under Material, eight controls drew no description, and the server image carried
none of GitHub's build provenance, though `RELEASING.md` told a verifier to check it. Two rules now
hold every type and widget, in each renderer and under Material: a field a rule disables has nothing
a person can operate, and a field names no id it does not draw. And a host can take a person to a
question. The server's code is unchanged since `0.8.0`. It is a minor release because a host's
tests can see it, where a breaking change lands before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)).
**A host takes it by choosing it**: one on `^0.8.0` keeps `0.8.0` until it moves to `^0.9.0`, and
a server run from `compose.published.yaml` runs the tag `FORMANCY_VERSION` pins.

**Breaking, for a host's tests.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each.

- **A signature's typed box is named after its field**: *Signature: type your name*, where it was
  *Type your name*. A host that reworded `signature.typed` keeps its own words, without the field's
  label, until it adds `{label}` (0212).
- **A required tag picker carries `aria-required` on its box and names no hint**, so a test that
  looked for the hint by its id finds nothing (0211).
- **A radio group, a rating and a signature that a rule disables take no input**, so a test that
  clicked one and saw the answer change sees it unchanged (0210).

**A host can take a person to a question.** `useGoToField()` in `@formancy/react` and
`injectGoToField()` in `@formancy/angular` return a function that takes a field's path and does what
the error summary's links do: move a paged form to the field's page, wait for it to be drawn, and
focus into its control — a group's first option, past a tab its layout hides it behind. A host's own
list had only the control id, which reached nothing for a group, whose id is on a fieldset, or for a
question on a page not drawn. The summary's links and the review's Change call the same function, so
there is one per renderer where there were two
([0213](docs/decisions/0213-a-host-can-take-a-person-to-a-question.md)).

**A signature's typed box says what its field says, and is named after it.** The box a name is
typed into is the signature's control — the label points at it and the error summary's link lands
there — and it carried the field's control id and nothing else of the field's: a screen reader
there heard the box and not the problem, and a required signature did not say so. Its name was
*Type your name* under the visible label *Signature*, which the name did not contain, a WCAG 2.5.3
failure no axe rule reports. It carries all of the field's control props now, and the word
`signature.typed` puts the field's label first: *Signature: type your name*
([0212](docs/decisions/0212-a-signatures-box-says-what-its-field-says.md), which supersedes that
part of 0186). A host's test that found the box by *Type your name* exactly, or a host that reworded
the word, has something to change — [`MIGRATIONS.md`](MIGRATIONS.md) says what.

**A required tag picker says it is required, and Material draws a field's description.** A tag
picker is a list of ticks drawn as one combobox, and the engine decided it was a group from its type,
so a required one carried no `aria-required` and pointed its box at a required hint nothing drew:
nothing said the field was required, to a screen reader or to a theme (hazard D4, every release
since `0.3.0`). It is one control to the engine now, and says it as one. And under Material, eight
controls — the text, the paragraph, the number, the date, the time, the select, the checkbox and the
toggle — named the field's description in `aria-describedby` and drew no element carrying it, so
spec 5's help text was not on the page; `0.8.0`'s entry below said Material drew it. Each draws it
under its box now. Both are held by a rule over every type and widget, in each renderer and under
Material: a field made required, described and sent empty names no id that is not drawn
([0211](docs/decisions/0211-every-id-a-field-names-is-drawn.md)). A host's own test that looked for a
required tag picker's hint finds none, and finds `aria-required` on its box.

**A field a rule disables takes no answer, whatever draws it.** A radio group's radios were never
disabled with their field, in either renderer; React's rating put `disabled` on a `div`, where it
disables nothing; and a signature's typed box, its Clear button and its drawing surface took input
under the rule, in both renderers and under Material — so a click, a keystroke or a stroke changed
the answer of a field the form had made read-only, and Clear erased it. Each was recorded as a
known defect in `0.7.0` and `0.8.0` (hazard B6a). Now each radio carries `disabled`, the signature's
box and Clear do, and its surface says `aria-disabled` and takes no stroke, nor any more of one
under way when the rule lands. And it is held over every control: a test in each renderer, and
under Material, draws every type and widget the spec has under a `disabled` rule and fails on
anything inside that a person could still operate — the rule 0186 holds the control id to, now
for `disabled` ([0210](docs/decisions/0210-a-disabled-field-has-nothing-to-operate.md)). A host
whose own test clicked a disabled radio group and saw the answer change now sees it unchanged.

**The server image carries GitHub's build provenance, as `RELEASING.md` said it did.** It said
`gh attestation verify` checked the image's provenance, and the command answered 404 for every
image there has been, `v0.2.0` to `v0.8.0`: the workflow's `provenance: mode=max` makes BuildKit's
provenance, kept inside the image's index, and nothing made GitHub's. Found verifying `0.8.0`
after it was published. The release now attests the image with `actions/attest` by the digest it
pushed, from the next release on; the images already published keep only BuildKit's, which
`RELEASING.md` now says how to read, behind the cosign signature on the index. The command takes
`--repo sharkysan/formancy.ai`, since `--owner` asks the organisations' endpoint and this
repository is a user's ([0209](docs/decisions/0209-the-image-carries-githubs-build-provenance.md)).

### What 0.9.0 knowingly does not have

Everything 0.8.0 listed, and so everything 0.7.0 listed, still holds but the control defects
above. `focusControl` stays unexported, since `useGoToField` and `injectGoToField` take a path and
do what a host needed it for
([0213](docs/decisions/0213-a-host-can-take-a-person-to-a-question.md)). Among what still holds:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen
  (0197; hazard A10).
- **The review lists only what will be sent**, so a question skipped by mistake is not pointed
  out there (0204).
- **A rule's message is said for its code wherever the field carries it**, and nothing checks a
  message against its rule (0198; hazard D20).
- **The admin counts in the browser**, over every submission it fetched (0206, 0207).
- **React's bundle is over its 4 kB budget**, and only core's budget is a gate (0208).
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator (0185).
- **A field drawn with no control**, such as a file field in a deployment that takes no uploads,
  has no element carrying its id. A summary link to it does nothing, and `useGoToField` with its
  path moves to its page and focuses nothing, read from their code.

New, or found while making this release:

- **Under Material, a field's description and its count sit outside the form field**, so they
  are not inside the element that carries the field's path (0211).
- **The images published before this one keep only BuildKit's provenance**: `gh attestation
  verify` answers 404 for `v0.2.0` to `v0.8.0`, and `RELEASING.md` says how to read what they
  carry (0209).

## 0.8.0 — 2026-10-28

**A minor release, and the spec version moves to 5.** Version 5 is frozen with the batch it was
opened for — a field's `description`, `autocomplete`, `placeholder`, `default` and `shuffle`, an
option's `exclusive` and `keepPlace`, and a `validate` rule's `message` — and is what this release
writes: a form authored in the builder declares `5`, which every release up to `0.7.0` refuses,
loudly. **Upgrade every reader before the documents**: `0.8.0` reads versions 1 to 5, and a
version 4 document reads as it did. It is a minor release because it breaks a host, where a
breaking change lands before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host takes it by choosing
it**: one on `^0.7.0` keeps `0.7.0` until it moves to `^0.8.0`, which is when the Breaking list
below applies, and a server run from `compose.published.yaml` runs the tag `FORMANCY_VERSION`
pins. Besides spec 5: answers are checked for the shape their type stores, errors are said in the
form's language rather than shown as codes, a form can be reviewed before it is sent, the admin
reads and summarises every version's submissions, `@formancy/cli` prints a form's type, and the
published JavaScript is a third smaller.

**Breaking.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each.

- **An answer of another shape than its type stores is refused**, with `type`, in the browser and
  on the server's replay — including against form versions published before: an object for a
  text field, a string for a number, `''` for anything but text, `null` for a list. A submission
  that was accepted can now be refused with `422` (0189).
- **A field's errors are drawn as sentences, not codes**, by both renderers and Material: a host's
  test or a third-party driver that read a code from the error's text reads it from
  `data-formancy-code` on its `span` instead, and the summary's entry is `{label}: {problems}`
  (0191).
- **A form the builder writes declares spec 5**, which every reader on `0.7.0` or earlier refuses
  (0194, 0201).
- **`BuiltInErrorCode` gains `exclusive`** (0199), so a host's own `Record<BuiltInErrorCode, …>`
  does not compile until it names it. **`FieldIds` gains `count`** and **`FieldSnapshot` gains
  `messages` and `optionOrder`** (0198, 0200, 0203), so a host that builds either by hand — a test
  double, say — must add them.
- **A field with a `maxLength` draws a character count and a `role="status"` region of its own**
  (0203), so a host's test asking a page for its one status region may find two.

For a host taking spec 5 documents: one with `shuffle` needs `capabilities` even with no rules,
and the engine refuses one whose `default` its field would refuse (0197, 0200).

**The published JavaScript carries no JSDoc, and is a third smaller.** The bundler kept every
exported function's documentation in the JavaScript as well as the declarations, where an editor
reads it. Every package built with tsdown now leaves it out, keeping legal comments and pure
annotations; the declarations are unchanged. Measured: `@formancy/core` 25.8 → 17.8 kB — within its
18 kB budget for the first time, which is now a gate — React 26.1 → 15.2, the spec 30.1 → 16.3
([0208](docs/decisions/0208-the-published-javascript-carries-no-jsdoc.md)).

**A version's document can be read, and the admin reads old submissions through theirs.**
`GET /f/:path/versions/:version`, behind `form.read`, answers the document a version was published
with — looked up among this form's own versions, under the number's one spelling, and 404
`unknown_version` otherwise. The admin reads each submission, and summarises each version, through
the version it answered, where it read only the current one's
([0207](docs/decisions/0207-a-versions-document-can-be-read.md)).

**The admin summarises a form's responses.** Above the submissions, question by question: how many
answered, how many chose each option with its share, a number's range and
mean — one summary per version, each against the questions that version asked.
`summariseAnswers`, in a new entry `@formancy/core/summary` that no form loads, does the counting, a repeater's questions over every row
and a matrix row by row ([0206](docs/decisions/0206-a-forms-responses-are-summarised-by-question.md)).

**An error summary's link reaches a question on another page.** On a paged form a failed send lists
every page's problems while showing the first page with one, and a link to a question on a page not
drawn did nothing — the person was told what was wrong and could not get there. The link now moves to
the question's page and focuses it, in both renderers ([0205](docs/decisions/0205-a-summary-link-goes-to-its-questions-page.md)).

**The logic panel lists what a rule says.** A rule that rejects an answer is shown with its message,
in the document's own language, beside its kind and its expression, in both builders — before, an
author could write a message and never read it back (`ruleSays` in `@formancy/builder-core`;
[0198](docs/decisions/0198-a-rule-says-its-own-message.md)).

**The answers can be checked before they are sent.** With `review` on React's `FormancyForm` or
`[review]` on Angular's `formancy-form`, the last step offers **Check your answers** where it would
send. It validates the whole form as sending would and goes to a problem if there is one;
otherwise it shows every answer in words under its question, each with a **Change** back to that
question's page and control, and the form is sent from there. Off unless asked for. Both renderers
draw `answersToReview` from `@formancy/core/words`, and `answersInWords` now gives each line the
`field` it answers, a matrix's own for its rows. The playground turns it on
([0204](docs/decisions/0204-answers-can-be-checked-before-they-are-sent.md)).

**A field with a limit counts while somebody types.** A text or a long text field with a `maxLength`
shows, under its box, the limit, then what is left, then how many too many — counted as the engine's
check counts, named in the control's `aria-describedby`, and spoken by a polite live region only once
typing pauses, never on load. Both renderers and Material; `countSentence` in `@formancy/core/words`
says it, `FormancyCharacterCount` is exported for a host's own control, and every shipped theme styles
the `count` part. A limit used to be met only as an error after it was passed. Field ids gain
`count`, and `buildFieldProps` takes the field's definition to read what it needs from. A counted
field draws a `role="status"` region of its own, so a host's test that asked a page for its one status
region may now find two — the site's gallery test did
([0203](docs/decisions/0203-a-limit-is-counted-while-typing.md)).

**"Other, please specify" in one step, in both builders.** On a radio group, a dropdown or a list of
ticks, the property panel adds an `other` option that keeps its place, a text field straight after
the choice, and the rules that show and require it while "Other" is chosen — one edit, one undo.
Nothing new in the format: it is three constructs an author could put together by hand, written as
the condition editor writes them, so the text is its own answer under its own key
(`addOtherOption` in `@formancy/builder-core`; [0202](docs/decisions/0202-other-please-specify-is-a-command.md)).

**Spec version 5 is frozen**, with the batch it was opened for: a field's `description`,
`autocomplete`, `placeholder`, `default` and `shuffle`, an option's `exclusive` and `keepPlace`, and a
rule's `message` — properties only. It is what this package writes, and a reader pinned to 0.7.0 or
earlier refuses it, so upgrade the readers before the documents. No version is open; version 6 opens
when a construct needs one. "Other, please specify" was not a construct and left the batch
([0201](docs/decisions/0201-spec-5-freezes-with-the-batch-it-opened-for.md)).

**Options can be shown in a shuffled order (spec 5).** `shuffle` on a radio group, a list of ticks or a
ranking shows the options in an order the engine chooses once, from the `random()` it is given, and
keeps for its life; an option with `keepPlace` — "None of these", "Other" — stays where it is written.
The order is on the snapshot as `optionOrder`, applied by every renderer with `inOptionOrder`, and
**nothing stored follows it**: `ticked` now orders by the options as written, so it takes no order
argument. A host rendering a shuffled form must pass `capabilities`, even with no rules; without them
the engine refuses the form, naming `random()`. Refused on a dropdown and a matrix, whose order is
their meaning ([0200](docs/decisions/0200-options-can-be-shown-in-a-shuffled-order.md)).

**A list of ticks can say "none" (spec 5).** An option marked `exclusive` — "None of these",
"Prefer not to say" — is chosen alone or not at all: ticking it clears the others, ticking another
clears it, and the engine refuses a list holding it with anything else, as `exclusive`, so the server
refuses one posted past the controls. Every control — React's and Angular's lists and tag pickers,
and Material's — computes its next answer with `ticked` from `@formancy/core`, so none can store
what the engine refuses. Only on a list of ticks; the builder offers it there as "Only on its own".
Before, a person could answer "None" and "Nuts" at once, and it was stored as both
([0199](docs/decisions/0199-an-option-can-be-chosen-only-on-its-own.md)).

**A rule says its own message (spec 5), and the builder stops telling people their answer is
`condition`.** A `validate` rule's code was shown as it is written — `notPositive` under a
quantity — because no catalogue knows an author's word, and every rule the builder wrote had the
code `condition`. A validate rule may now carry `message`, text or a catalogue reference, said for
its code under the field, in the error summary and for a server's verdict, in the form's
language. It needs a code no other rule on the field shares. The snapshot carries the resolved
messages as `messages`, and `errorSentence` takes them as a fourth argument; `FieldSnapshot` is now
declared in `snapshot.ts`, exported as before. The builder asks for the message before it adds a
rule that rejects an answer, gives the rule a code of its own, and extracts the message for
translation; in a document older than spec 5 it asks nothing and writes no code, so the engine's
`invalid` is said instead ([0198](docs/decisions/0198-a-rule-says-its-own-message.md)).

**A field can start answered (spec 5).** `default` on a text, long text, hidden, number, tick box,
date, time, date and time or choice field is the answer **something fresh** starts with: a form
opened with nothing handed in, a row added, a field shown again after its hiding cleared it. A
draft, a prefill and the server's replay start exactly as handed in, because filling them would
put back an answer somebody cleared or store one nobody sent; `withDefaults` from
`@formancy/core` gives a prefill the defaults explicitly. The engine refuses to open a document
whose default its field would refuse, with the check every answer gets, and the builder keeps a
default through a change of kind only where the new field accepts it. The server now replays a
submission with no data as `{}` rather than as a new form. A default left alone is stored as the
person's answer, indistinguishable from one chosen
([0197](docs/decisions/0197-a-default-is-where-something-fresh-starts.md)).

**A text, long text or number field can show an example of its answer (spec 5).** `placeholder`
— text or a catalogue reference, in the form's language — is drawn in the empty box by both
renderers and Material, extracted by the builder for translation, and refused in a version 4
document. It is an example, **never the label**: it disappears once somebody types and many
screen readers never announce it, so the label stays required and the property's description
says what goes where. On a masked field the author's example replaces the `+41 __ ___ __ __`
shape, which is still drawn when there is none
([0196](docs/decisions/0196-a-placeholder-is-an-example-never-the-label.md)).

**A field can say what its answer is, for autofill (spec 5).** WCAG 1.3.5 asks a field about the
person filling the form in to name its purpose, and nothing could. `autocomplete` on a text, long
text, number, date or choice field — `email`, `given-name`, `postal-code` — is now set on the
control by both renderers and Material, offered by the builder from the schema, and refused in a
version 4 document. The list is the standard's input purposes **without the password and
payment-card ones**: every answer here is stored, and a hint inviting a browser to put a card
number into a submission is not one to offer
([0195](docs/decisions/0195-a-field-says-what-its-answer-is-for-autofill.md)).

**A field can carry help text (spec 5), the first construct of version 5.** Help text had nowhere to go but the
label, which made every control's accessible name a paragraph. A field, a group, a page or a
repeater may now carry `description` — text or a catalogue reference — drawn under the question
by both renderers and Material (under Material by its radio group and list of ticks only — the
other eight controls drew none until 0211; corrected after release), named in the control's `aria-describedby` so it is read out after
the name, resolved in the form's language by the engine, styled in all four themes, offered by
the builder's property panel and extracted for translation. A version 4 document carrying a
`description` is refused by name, and a form the builder writes now declares 5, which 0.7.0
refuses. Translation extraction also picks up an option picture's `alt` and a matrix row's
label, which it never did ([0194](docs/decisions/0194-spec-5-opens-with-a-fields-description.md)).

**A submission is read back in words.** The admin's submissions tab printed each submission
as its JSON — `{"country":"CH"}` — which is what the server keeps, not what anybody answered.
`answersInWords` in `@formancy/core/words` now reads each answer back under its question: a
choice by its option's label, a list joined as the language joins one, numbers and dates as the
reader writes them, a matrix row by row, files by name, fields in a group or a row under their
container. An answer the document cannot name is said as stored rather than dropped. The admin
shows every submission this way, through the version it was made on, with the stored JSON one
disclosure away ([0193](docs/decisions/0193-a-submission-is-read-back-in-words.md)).

**A field can be duplicated, and its type changed, in both builders.** Neither was possible:
changing a type meant deleting the field and adding another, losing its label, options and
the rules aimed at it, and duplicating meant adding it again by hand. `d` on the structure tree
now puts a copy straight after the focused field, under a key of its own, with every rule about
it aimed at the copy — including rules that read other fields, since the copy stays in the same
form. The property panel's *Kind of question* changes the type among the single-answer types
the document's version allows, keeping the properties the new type takes and giving a choice
its first option. `duplicateField`, `changeFieldType`, `retypeTargets` and their `…AndSay`
forms are exported from `@formancy/builder-core`. A changed type is lossy for a published form,
as the diff at publish says: a resumed draft has that answer refused for its old shape
([0192](docs/decisions/0192-a-field-can-be-copied-and-its-kind-changed.md)).

**A field's errors are said, not shown as codes.** The renderers drew the engine's codes —
`required, minLength` under a question, in English under a German form — and the error summary
set them into a translated sentence. Each code is now a sentence in the form's language with
the field's own limit in it ("Enter at least 5 characters.", "Attach at most 3 files.",
"Frühestens: 3. Mai 2027."), from `errorSentence` in `@formancy/core/words`, which both
renderers and Material call. The sentences are ordinary words (`error.required`,
`error.minLength`, …) in English, German and French, so a host changes them as it changes a
button. The codes are unchanged in `submit()`, the API and the conformance fixtures. The error
text now holds one `span` per sentence carrying `data-formancy-code`, which is where the
conformance drivers read the code; a third-party driver that split the text on `", "` must read
it there instead, and the suite now fails a message whose text is its own code. The summary's
entry is `{label}: {problems}`, with `{codes}` still given to a host's own wording of it.
`FormancyErrorText` is exported from `@formancy/angular` for a host's own control
([0191](docs/decisions/0191-an-error-is-said-not-coded.md)).

**A form has a type: `formancy types` prints what its submissions hold.** A new package,
`@formancy/cli`, declares a `formancy` bin whose one command takes a form's JSON and prints
the TypeScript type of its submission data, with `--out` to write it and `--name` to call it
something other than the form's id followed by `Answers`. The roadmap claimed such a command
for months before one existed; it exists now because every answer's shape is checked by the
engine, so the type is true of stored data rather than of the documentation. The type comes
from `answersTypeScript` in `@formancy/spec`, for a build script that has the document
already. Every key is optional, `null` is unanswered exactly where the engine says so, and a
choice is a union of its options' values. `SignatureAnswer` is now exported from
`@formancy/spec`, which the printed type imports
([0190](docs/decisions/0190-a-form-has-a-type.md)).

**Every answer has the shape its type says, or it is refused.** The engine read a value's
type only where a constraint needed it, so a `text` field with no length, pattern, format or
mask stored an object posted for it, a `number` with no bounds stored a string, and every
`hidden`, `richtext` and optional `checkbox` stored whatever arrived. The format now states
each type's answer as data — `ANSWER_KINDS` in `@formancy/spec` — and the engine checks it
first, for every field, in the browser and on the replay: a value of another shape is
`type`. `null` stays unanswered for a single answer and is refused for a list, a matrix and
files; `''` is an answer only to a text field; a group holds an object, which nothing checked
because a group is not a field; an answer a rule hid but kept is checked for its shape, though
for nothing else; a `static` field stores nothing. **A
submission that was accepted can now be refused** with `422`, including against form
versions published before. A computed result that does not fit its field is no longer
stored: `42.0` into a text field used to store a number, and a decimal — the documented way
to add up money — stored an object that made the form impossible to submit; a decimal into
a number field is now stored as the number it writes. `StoredFile` moves into
`@formancy/spec`, and both renderers re-export it
([0189](docs/decisions/0189-every-answer-has-the-shape-its-type-says.md)).

**The documentation names no other form product.** The roadmap's *Measured against the
competition* is now *What an adopter weighs*, and the architecture introduction describes the
architecture formancy reacts against rather than naming a vendor. A sentence about what another
product charges for or leads with is true on a day, and nothing here can keep it true — the reason
0141 took the comparison off the Angular page, now applied everywhere a reader takes as current.
The changelog and the decision records keep the names they were written with, because they record
what was argued at the time; `apps/docs/src/other-products.test.ts` fails if a name comes back
anywhere else ([0188](docs/decisions/0188-the-documentation-names-no-other-product.md)).

**The release's SBOM describes what a consumer installs, and is checked before anything is
published.** Until now it was cdxgen over the pnpm workspace, made after `pnpm publish`, and its
one check was that the CEL evaluator appeared somewhere in it. `0.6.0`'s, read from its release
page on 2026-10-21, passed that check and named none of the packages it released, marked
Playwright, TypeScript, Vite, ng-packagr and Angular's builder as required, and named no tslib,
which both Angular packages depend on. It is now made from the tarballs the release publishes,
installed by npm as a consumer installs them, with no install script run and no peer, and
`scripts/sbom.mjs` refuses one that leaves out a published package at the release's version or a
dependency a package's manifest declares — before publishing, where a refusal still leaves the
version free. It names no peer, so neither React and Angular, which the host brings, nor
`@tiptap/extension-list`, which a consumer's npm installs for `@formancy/tiptap`; and it names the
versions npm resolved on the release day, which the server image, built from the lockfile and
carrying this SBOM as its attestation, need not hold
([0187](docs/decisions/0187-the-sbom-describes-what-a-consumer-installs.md)).

### What 0.8.0 knowingly does not have

Everything 0.7.0 listed still holds: a radio group, React's rating and a signature that a rule
disables still take an answer, a required tag picker says nowhere that it is required,
`focusControl` is not exported, and a version stored with a field keyed `__proto__` cannot be
opened. New, or found while making this release:

- **A default left alone is stored as the person's answer**, indistinguishable from one chosen,
  and a required field with a default is answered before anybody reads it (0197; hazard A10). The
  review before sending shows it, and nothing records that the person looked.
- **The review lists only what will be sent**: a question nobody answered has no line, so one
  skipped by mistake is not pointed out there (0204).
- **A rule's message is said for its code wherever the field carries it**, so a rule whose code is
  one the engine reports itself — `min` — words the engine's error too, and nothing checks a
  message against its rule (0198; hazard D20).
- **The admin counts in the browser**, over every submission it fetched, and fetches one whole
  document per version that has submissions (0206, 0207).
- **React's bundle is over its 4 kB budget**, which was written for a tree-shaken entry while the
  figure is the whole barrel; which it meant is not settled, so only core's budget is a gate
  (0208).

## 0.7.0 — 2026-10-21

**A minor release, and the spec version does not move.** Version 4 is still the newest and
frozen, so `0.6.0` and `0.7.0` read each other's documents, save one that keys a field or a
matrix row `__proto__`: `0.7.0` refuses it, and no release could store an answer under it. What
moves is how every reader of an answer reads a value, one key the validator refuses, and which
element carries the control id of a radio group, a set of tick boxes and a signature. No
dependency changes and nothing is stored differently, but a host can break, so this is a minor
release, where a breaking change lands before 1.0 ([`MIGRATIONS.md`](MIGRATIONS.md)). **A host
takes it by choosing it**: `npm install`, as the quickstarts run it, wrote `^0.6.0` for a host
that installed `0.6.0`, and that range does not take `0.7.0`, so such a host keeps `0.6.0` until
it moves to `^0.7.0`, which is when the Breaking list below applies; a server run from
`compose.published.yaml` runs the tag `FORMANCY_VERSION` pins, which has no default. A package
such a host adds later without a version comes at `0.7.0`, and pins the `@formancy` packages it
depends on to `0.7.0` exactly, beside the host's `0.6.0` ones: add it as `@0.6.0`, or move every
package at once.

**Breaking.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each.

- A form keying a field `__proto__` is refused at publish with the new code `key.unstorable`. A
  version published before with such a field still answers its read, and every submission
  with a `500` until it is republished without the key; the engine refuses to open it in the
  browser too. One with a matrix row so valued still opens, and takes no submission that
  answers that row.
- A published form keying a field after a name every object has — `constructor`, `toString`,
  `valueOf` — is read by its own answer on the next submission, without a republish: a required
  one left empty is refused where it was stored, and a rule reading it unanswered reads `null`,
  so a field such a rule shows stays hidden until there is an answer. A required field keyed
  `length` is no longer answered by a list sent in its group's place.
- `parsePath` and `formatPath` throw on `__proto__`; `getAt` reads only what a value holds as
  its own, a key only out of an object and an index only out of a list; and `evaluate` reports
  `missing_variable` for a declared name the bag does not hold as its own.
- A deployment's lists and checks are found only among the members its objects hold as their
  own, so one a host hands in through a prototype — a getter or a method a class defines, a
  member an `Object.create` inherits — is not found: a form naming such a list is refused at
  publish, an answer to one stored before is refused `503 source_unavailable`, and such a check
  answers `check_unavailable`. Read from the code, not measured.
- A host's test that found a signature by `getByLabelText` and the field's label now finds the
  typed box as well as the drawing surface, and throws on two. Find the box by its role and its
  own name, *Type your name*, and the surface as an image.
- `SchemaErrorCode` gains `key.unstorable`, so a host's catalogue typed as
  `SchemaErrorSentences`, which asks for every code, does not compile until it words it. Typed
  as `SchemaErrorWords`, which takes any subset, it compiles and shows the sentence in English.

**Fixed: a field keyed after a name every object has was answered by what the object
inherits**, in every release through `0.6.0`. A path was read with `value[key]`, which finds
`constructor`, `toString`, `valueOf` and the rest of `Object.prototype`'s on any object. So a
required field keyed `constructor` and left empty counted as answered by `function Object` — an
anonymous `{}` was stored with `201` where the key `contractor` was refused `422` — the renderer
was handed the function as the field's value, a `visible` rule reading it showed what it was
meant to hide and the builder's rule overview explained it as undecided, the export printed the
function's source, a draft's rename to it was never applied, and a draft resumed after a field
keyed `toString` was removed came back with `Function.prototype.toString` set aside under
`__orphaned` as its answer. A list or a check the deployment supplies was looked up the same
way: a `select` sourced from `constructor` was published against a deployment that configures
other sources, and its answers stored unchecked (hazards A1, A7, B11). Every reader of an
answer now reads what the value holds as its own, and a deployment's lists and checks are found
among their own names
([0185](docs/decisions/0185-an-answer-is-what-the-value-holds-as-its-own.md)). Found behind
CodeQL's alerts 30 and 31 on `setAt`, which are not prototype pollution: the write goes into a
fresh object, and the paths come from the published document. CodeQL closed both as fixed on
its analysis of `main` on 2026-10-19, read from GitHub's API on 2026-10-20.

**Fixed: a group, a row or a matrix answer holding an answered `constructor` could not be read
by any rule**, in every release through `0.6.0`. The expression library, `@marcbachmann/cel-js`,
tells a map by its `constructor` member, so every rule reading such an object failed: a
`validate` rule refused the submission and a `visible` rule showed what it hides.
`@formancy/expressions` now hands the library such an object as a `Map`, and charges every
member read out of it as it charges any read, so the budget holds as it did.

**Fixed: a list answered a field keyed `length`**, because a list holds its own: `{ "address":
[] }` was stored for a form whose `address.length` is required, and `[1, 2]` for one asking
`length` at the top. A path now reads a key only out of an object and an index only out of a
list, as a write puts them.

**Fixed: a translation a locale lacked showed a function where its id is a name every object
has.** A French reader of a form whose message `toString` was written only in English was
handed `Function.prototype.toString` as the label; `resolveText` and `resolvedLocale` now read a
catalogue's own messages and a document's own catalogues, so the English is the fallback as for
any other id.

**Refused: `__proto__` as a field's key or a matrix row's value**, which every frozen spec
version accepted and no release ever stored an answer under: written, it replaces the object's
prototype, so what was typed was lost, and the server's parser refuses a body that carries it.
`validateSchema` refuses it with `key.unstorable`, said in German and French by the builder's
catalogues, and `parsePath` and `formatPath` refuse it too, so the engine will not open a
document with a field so keyed — loud on purpose, where it lost an answer quietly. A write
defines what it puts as the value's own member, so a path that reaches `setAt` without
`parsePath` changes no prototype either.

**The cost of the engine's reads is measured; the copy into a `Map` is not.** A keystroke over
5,000 subscribed fields went from 0.32–0.38 to 0.49–0.60 ms in `packages/core/bench/perf.mjs`,
and to 0.91 ms in one run of the seven, inside its 1 ms budget, and the engine's bundle and the
spec's barrel each grew 0.3 kB ([§9.3](docs/architecture/09-quality-requirements.md)). An object
holding its own `constructor` is copied into a `Map` once per evaluation, and no benchmark here
evaluates an expression.

**Fixed: the error summary's link to a radio group, a set of tick boxes or a signature took
nobody anywhere**, in both renderers and in Angular Material, in every release through `0.6.0`
that drew them: the signature since it arrived in `0.3.0`, and Material since it arrived in
`0.4.0`. Each link goes to the field's control id, and a failed submit on a page without a
summary moves focus by it too, but these three drew no element with the id: focus stayed on the
link, the page did not scroll, and a failed submit whose first invalid field was one of them
left focus on Submit (hazard D4). A radio group's and a set of tick boxes' fieldsets now carry
the id, as the rating's, the ranking's, the matrix's and the repeater's groups do, and focus
moves into the first option; a signature carries it on the box its name is typed into, which the
field's label now labels. **No option's id changes**: each is still `<control id>:<value>`. Each
renderer's tests, and Material's, now hold the rule over every field type drawn with a control,
and each of its widgets
([0186](docs/decisions/0186-a-fields-control-id-names-its-group-or-its-control.md)).

### What 0.7.0 knowingly does not have

Everything 0.6.0 listed still holds. New, or found while making this release:

- **A radio group a rule disables still takes a choice**, in both renderers: its radios are not
  disabled with the field. Measured on 2026-10-20 in jsdom, where a click on an option stored
  it in React and in Angular; Material's radio group is disabled and took none. Neither
  renderer has disabled them in any release, read from their code (hazard B6a). **React's
  rating takes one too**: `disabled` sits on its `role="radiogroup"` element, which disables
  nothing, and its radios carry none. Measured the same day, all eleven radios of a 0–10 rating
  were enabled and a click stored `3`; drawn so since the rating arrived in `0.4.0`, read from
  the code. Angular's rating, which Material draws, disables each radio.
- **A signature a rule disables still takes a typed name or a drawing, and its Clear button
  erases the answer**, in both renderers and under Material, which draws the default signature:
  measured on 2026-10-20 in jsdom, a stroke was stored and Clear turned a typed `Ann` into no
  answer (hazard B6a). Its typed box is not described by the field's error, so a screen reader
  taken there from the summary hears the box and not the problem, and its name, *Type your
  name*, does not contain the visible label *Signature*: a WCAG 2.5.3 (Label in Name) failure
  that no axe rule reports, measured in React.
- **A required tag picker says nowhere that it is required.** Its text box is described by a
  hint whose id no element carries, and has no `aria-required`, in both renderers: measured on
  2026-10-20 in jsdom, and drawn so since `0.3.0`, read from their code (hazard D4).
- **`focusControl` is not exported**, nor the event that first opens a tab a layout hides a field
  behind, so a host moving focus by a group's id, which names a fieldset that takes no focus,
  has to move it to the first control itself. A field drawn with no control — a file field in a
  deployment that takes no uploads, a select whose source the deployment lacks — still has no
  element with the id, and its summary link still does nothing.
- **A version stored with a field keyed `__proto__` cannot be opened**, and nothing finds such
  versions for an operator: search the stored documents for the key.
- **A group keyed `constructor` holding a field keyed `prototype`**, or a matrix so keyed with a
  row so valued, is valid, and the server's parser refuses every body that answers it with a
  `400`.
- **The builders' translation views read a catalogue by id as they did**, so a message
  `toString` that French lacks is not listed as missing, though the person filling the form in
  French reads the English.
- **The renderers look up a host's option sources by name as they did**, so a field sourced from
  `constructor` in a browser whose host supplies none by that name fails as a source that cannot
  answer, rather than as one that is missing.
- **A submission is not required to be an object.** One sent as a list is stored with `201`
  unless a required field asks it something, and members the form does not define are stored as
  sent.
- **A map an expression builds holds no `constructor`, `prototype` or `__proto__`**: the library
  leaves those keys out of a literal, so `{"constructor": 1}` evaluates to `{}`, and a `computed`
  field writing such a map out loses the member without an error.

## 0.6.0 — 2026-10-18

**The spec version does not move.** Version 4 is still the newest and frozen, so `0.5.0` and
`0.6.0` read each other's documents. What moves is how the engine validates a repeater, a hidden
group and a computed field, the renderers' controls over an options source and their tag picker,
what an example is told about a list, one server route, a published palette and the landing page.

**Breaking.** [`MIGRATIONS.md`](MIGRATIONS.md) says what to change for each.

- `resolve` answers a list or a page, so code that treated the answer as an array does not
  compile until it narrows it, with `Array.isArray` or `acceptRemoteAnswer`. A source that only
  implements `resolve` compiles unchanged.
- A plain select says `options.failedListed`, `options.cappedListed` and `options.searchOnly`
  where it said `options.failed`, `options.capped` and `options.tooShort`; a host's own words for
  those reach only the typeahead. A language a host adds says the new ids in English until it
  words them.
- A field a rule disabled no longer searches, so over a source that answers `labels` with
  nothing it shows its stored value itself.
- A published form whose repeater has `maxItems` or `required`, or a rule aimed at it, now
  refuses submissions it stored before, without being republished, and a `validate` rule aimed at
  a repeater refuses every submission if it was written wrong. A field in a group a rule hides is
  no longer drawn or validated, and `clearOnHide: false` on a group or a repeater keeps its
  answers. `addRow` and `removeRow` throw past a bound, and `canAddRow` and `canRemoveRow` say so
  first.
- Only its rule writes a computed field. A value set on it, or handed in by a draft, a prefill or
  a request body, is dropped, so a field whose expression cannot be evaluated yet is empty where
  it used to show the earlier value.
- `GET /model` on a server with no model answers `200` with `{ "provider": null, "model": null }`,
  not `404`. Read the provider: a string is a model, `null` is none.

**Fixed: a repeater's `maxItems`, `required` on it and every rule aimed at it were enforced by
nothing**, in the browser or on the server, through `0.5.0`: too many rows, or none where they
were required, were stored, and a rule aimed at the repeater failed open (hazard A1). A repeater
is now validated as a field is, neither renderer offers a button past a bound, and the error
summary names it ([0184](docs/decisions/0184-a-repeater-is-validated-as-a-field-is.md)).

**Fixed: what a rule hid, it hid only at its own wire.** A required field in a group a rule hid
made the form impossible to send, on the server too; a repeater's rows on a page the answers walk
past were validated; and `clearOnHide` on a group or a repeater was ignored. A rule now hides or
disables a group with its fields and a repeater with its rows.

**Fixed: a computed field could be typed over, and the server could store what was typed**, in
every release up to `0.5.0`. While an input its expression reads was empty, a typed value stood,
and the server stored a total sent without that input (hazard A3). The field snapshot now says
`readOnly`, and both renderers and Material draw its text, number and date controls `readonly`
([0181](docs/decisions/0181-a-computed-value-is-the-engines.md)).

**Fixed: a tag picker a rule disabled could still be changed**, in every release since `0.3.0`:
a chip's remove button and a list left open under the rule changed its answer, and in Angular the
box took typing. Both renderers now disable all of it with the field (hazard B6a).

**Fixed: a control over a source said what its person could not act on**, measured on `0.5.0`:
a plain select asked its reader to type, a React one whose source failed once stayed failed, an
Angular one searched three times for one choice, and a field a rule disabled searched and spoke.
A plain select now has sentences of its own and asks again when the person comes back after a
failure; a disabled field asks only for the name of what it holds, and says nothing.

**Fixed: an example naming a list was told the form had no such field**, in every release since
`0.4.0`. It is told what the path names and how to name a row instead, `colleagues[0].fee`, and
an example expecting a field to be visible in a row the list does not have now fails
([0182](docs/decisions/0182-a-list-is-filled-row-by-row.md)).

**Fixed: every sign-in without a model logged a failed request**, the `404` above, which teaches
whoever reads the console to step over failures
([0183](docs/decisions/0183-no-model-is-an-answer.md)).

**Fixed: the published schema defaulted `specVersion` to `"3"`**, so an editor completing from it
started a document a version behind the `"4"` the package writes.

**Added: a source may say its list goes on.** `OptionsSource.resolve` may answer one page,
`{ options, more, withheld? }`, so a source backed by a database no longer looks complete or
claims a total of `limit + 1`. A malformed page is refused whole and shown as a failed source.
New in `@formancy/spec`: `acceptRemoteAnswer`, `capRemoteAnswer` and the page's types; what a
control says is decided once, by `optionsStatus` in `@formancy/core/words`
([0177](docs/decisions/0177-a-source-may-say-its-list-goes-on.md)).

**Added: the admin's palette, as `@formancy/themes/room.css`.** Formancy Data and Formancy
Report copied the admin's `:root` by hand, so a colour moved here moved nothing there; now they
import it. It holds the admin's custom properties at their values, sets `workbench.css`'s
colours to them and loads no face. Import it after `workbench.css`. Its names are API from now
on ([0178](docs/decisions/0178-the-rooms-palette-is-published.md)).

**Added, on formancy.ai: the three paid modules, each marked not free.** Formancy Data, Formancy
Report and Formancy Health are source-available, free to evaluate and develop with, and paid in
production. They sit under the page's *Apache-2.0. The whole thing.*, each with *Not free · paid in
production* beside its own links; Formancy Health is linked before its first release. No
`@formancy/*` package changes ([0179](docs/decisions/0179-the-paid-modules-are-named-as-not-free.md),
[0180](docs/decisions/0180-formancy-health-is-named-before-its-first-release.md)).

### What 0.6.0 knowingly does not have

Everything 0.5.0 listed still holds. New, or found while making this release:

- **A control believes its source.** A page saying `more: false` while more rows match is a
  silently partial list, and nothing in the browser can check `withheld` either (arc42 §11.2).
- **One sentence at a time.** Rows withheld go unsaid beside `more` or a cap, and a sentence
  about the list stays up, rather than *Searching…*, while the next search runs.
- **A failed select is asked again only when the person comes back to it**, not while they stay
  on it.
- **`room.css` loads no faces**, and the playground and the landing page still declare rooms of
  their own that nothing holds to it.
- **Nothing checks the paid modules' terms** the landing page states, nor the pages it links to,
  which those repositories deploy.
- **A computed field drawn as a tick box, a choice, a slider or a picker is not read-only.** A
  change in one does not take, though the Angular binding can go on showing it; give such a field
  a `disabled` rule. No theme styles `[readonly]`, so a read-only box looks like an editable one.
- **No expression adds up a list.** There is no `sum`; the logic page says what a form can do
  instead.
- **A `selectboxes` naming a source draws no rows**, in either renderer.
- **A submission with fewer rows than `minItems` is topped up with empty rows**, as the browser
  opens the form, so it is refused only where a field in those rows is required (0023). At
  `maxItems` the add button goes, and nothing says why unless the author does.
- **A group a layout places whole keeps its heading while a rule hides its fields**, since a group
  has no snapshot of its own (arc42 §11.2).
- **A deployment that configures no sources checks no sourced answer**, at publish or at
  submission, and the server's image is one (hazard A7).

## 0.5.0 — 2026-10-11

**The first release since `0.4.0`, and the spec version does not move.** Version 4 is still the
newest, and it is frozen, so a document `0.4.0` wrote is read unchanged, and one this release
writes is read by a reader pinned to `0.4.0`. What moves is around the document:

- **A model edits a form, translates what a language is missing and drafts examples.** It does
  each under review, and each is checked against the form's examples before it lands. On
  formancy.ai the visitor carries the model's turn to a chat of their own, so the site asks no
  other host for anything
  ([0154](docs/decisions/0154-the-website-makes-no-request-to-any-other-site.md),
  [0160](docs/decisions/0160-a-person-carries-the-models-turn.md)). A deployment can give its
  builders a model of the operator's choosing, asked through the server so that its key never
  reaches a browser
  ([0165](docs/decisions/0165-a-deployments-model-is-asked-through-its-server.md)).
- **A deployment keeps a form's examples, and publishing runs them**
  ([0166](docs/decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).
- **The renderers' own words are in the form's language**: English, German or French
  ([0171](docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
- **The server is harder to misuse.** It keeps a request log, counts every rate limit once
  across replicas, stores a response sent twice once, answers a failure without saying what was
  thrown, refuses a NUL character rather than failing on it, and serves a file under any name
  its respondent gave it.

**Upgrading from `0.4.0`: what breaks, and for whom.** Each item is an entry below, and where an
implementation or stored data has to move, it is a section of [`MIGRATIONS.md`](MIGRATIONS.md).

- **A host whose engine is built in German or French.** The renderers' buttons, accessible
  names and announcements are in that language now, so a test that finds a German form's
  controls by their English names stops finding them. The builders' catalogue loses
  `translations.previewSubmit`.
- **A host that submits anonymously without the admin.** It sends back the
  `X-Formancy-Submission-Token` its form was handed out with, or is refused
  `400 submission_token_required`. The renderers send nothing, so nothing in them changes.
- **Anybody implementing `Storage` themselves.** `insertSubmission` answers whether it stored
  and refuses an id already stored, `hasSubmission`, `getExamples` and `keepExamples` are new,
  and `updateFile` is replaced by `leaseFile`, `settleFile` and `releaseFile`. A lookup by an id
  or a path its column cannot hold finds no row rather than failing.
- **Code that calls `authorForm`, `proposalStatus` or an `AskModel` directly.** `authorForm`
  resolves with `ended: 'unreachable'` where it rejected, `proposalStatus` takes the run's
  `result`, an `AskModel` takes a second argument, and a prompt built by hand needs `kind`,
  `attempt` and `limit`. Each is a compile error rather than a silent change, except the first.
- **A client that read the words of a `5xx`.** A failure on the server says its status and
  nothing of what was thrown
  ([0172](docs/decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)).
- **A client that sends a NUL character in any string.** The body is refused
  `400 nul_character`, with a pointer to where the character is. A user created with one in their
  password can no longer sign in
  ([0173](docs/decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)).
- **A stylesheet that gave the Angular builder's own `formancy-*` elements a box.** They take no
  part in layout now, so style the part inside
  ([0174](docs/decisions/0174-the-builders-hosts-take-no-part-in-layout.md)).
- **A deployment that set `FORMANCY_FILES_DIR` or `FORMANCY_S3_ENDPOINT` to an empty string.**
  The server reads either as unset now, where an empty directory meant the working directory.

Newest first, as it was written. Nothing was published in between, so there is no `0.5.0`
anywhere that means something narrower.

**Fixed: a file named outside Latin-1 could not be downloaded, and the `500` said why in Node's
words.** A file's name goes into the download's `content-disposition` and a form's path into its
export's, and Node refuses to write a header holding anything but a tab, printable ASCII and the
bytes 0x80–0xFF. So a file a respondent named `日本 €.pdf`, or one whose name a script gave a
control character, could not be read back, and a form published at a path with a line break or in
Japanese could not be exported: each a `500` whose body was Node's
`{"code":"ERR_INVALID_CHAR","message":"Invalid character in header content [\"content-disposition\"]"}`
— past the fix below that withholds a 5xx's words, because the error's own reply failed on the
same header and Fastify's last resort writes it without running a hook. Now **a name is encoded**
as RFC 6266 and RFC 8187 have it:
`attachment; filename="__ _.pdf"; filename*=UTF-8''%E6%97%A5%E6%9C%AC%20%E2%82%AC.pdf`, the exact
name in `filename*`, which RFC 6266 has a reader prefer, and a name in plain ASCII keeping the
header it had. A name in Latin-1, `café.pdf`, which went out as one raw byte, is `caf_.pdf` in
`filename` now, with the name in `filename*`; a client that reads only `filename` sees that. `"`,
CR and LF were deleted from a name before, and are encoded now. **An error's reply drops a header
Node would refuse**, so a header a route gets wrong costs the client its answer and not Node's
words, and **a fault answered under a 4xx the reply already had** — a refusal whose header could
not be written — says only that status rather than the fault's words
([0175](docs/decisions/0175-a-name-goes-into-a-header-encoded.md)). The download has had this
since `0.2.0` and the export since `0.1.0`, by their source; the failures were measured on the
code just before this change, not on those releases.

**Fixed: in the admin, a field's name ran on from the last line of the form's examples.** The
Properties column draws the examples above the field's properties, and the workbench theme
rules off every section from the one above it except the property panel, which it expects
first. The admin's stylesheet now gives the panel the same rule, gap and spacing as the logic
panel under it whenever something is drawn above it.

**Fixed: the Angular builder laid its panes out differently from the React one.** On the
Translations tab the table a translator works in was squeezed into the narrow column of two,
with the preview pushed under it, and in another language the model's review was squeezed the
same way. Angular draws every component in an element of its own, and the element for the
review, empty on the default language, took the first cell of the pane's grid. In the
playground, the field tree under the prompt box and the arrangement's node panel also sat 14px
higher than in React, and the options editor's "Choices" had 13px above it that React's does
not have. **Every element `@formancy/builder-angular` draws a component in now takes no part in
layout**, as the renderer's have since 0079: `display: contents`, set through CSSOM so a strict
`style-src` needs no nonce. **A stylesheet that gave a `formancy-*` element a box — a margin, a
border, a grid placement — no longer applies; style the part inside it**, as a stylesheet for the
React builder always has. "Choices" is a label for its list rather than a heading, as it is in
React. `pnpm test:browser` now measures every part of the two builders against each other in
five views of the starter, which failed on formancy.ai as deployed
([0174](docs/decisions/0174-the-builders-hosts-take-no-part-in-layout.md)).

**Fixed: a NUL character in a request was a `500`, and two lines at `error` anybody could write.**
PostgreSQL holds no U+0000 in `text` or `jsonb`, and nothing looked before asking it: a NUL in a
form's path — `GET /f/contact%00-us`, the public read no limit counts — a sign-in's email, a
submission's answers, a draft, a schema, a form's examples, a file's name or type, an origin or an
API key's name failed in the database, each a `500` and two lines at `error`, the failure's and
the request's, as often as anybody liked. The in-memory storage every other test runs on holds one, so only real
PostgreSQL saw it. Now **a NUL in an address names nothing**: the route answers as it does for
anything that is not there — `404 unknown_form` for a form's path — and asks for a session first
where it needs one. **A body with one in any string or member's name is refused as malformed**,
before any route runs, `400 {"error":"nul_character","pointer":"/email","message":"…"}`, the JSON
Pointer saying where it sits so a host can say which answer to correct; a sign-in's is the same
answer for every address, so it says nothing about which have an account
([0173](docs/decisions/0173-a-nul-character-names-nothing-and-a-body-with-one-is-refused.md)). The
body is refused whole, which costs three answers that used to be given: a sign-in whose password
has a NUL is `400` rather than `401`, and a user created with one through `POST /users`, which
accepted it, cannot sign in; a model request with one in its text is not sent; and a submission
with one in an answer the form would have dropped, a hidden field's, is refused rather than stored
without it. Every other control character, and the bytes of a file, are accepted as before.

**Fixed: a request that failed on the server told whoever made it what was thrown.** A 5xx was
Fastify's default reply, whose `message` is the thrown error's own: for a database error the
failing query and its parameters, for a full disk the path it could not write — handed to anybody
who could make one happen, and on the public plane anybody could, with a file's id that is not a
uuid. The request log had stopped writing those words; the reply had not. Now a 5xx says its
status and nothing of what was thrown,
`{"statusCode":500,"error":"Internal Server Error","message":"Internal Server Error"}`, and keeps a
`code` only when the error was made to be answered, as `RATE_LIMIT_UNAVAILABLE` is; a 4xx still
says what to fix, and a route that answers a 5xx itself keeps its words. The log's
`request.failed` line, with the error's kind and code, is written as before, because the reply is
replaced on its way out rather than by an error handler of our own, which would have taken
Fastify's line about the error with it
([0172](docs/decisions/0172-a-5xx-says-nothing-of-what-was-thrown.md)). **A file's id that is not a
uuid is `404 unknown_file`**, to read it or to send its bytes, and a response naming one is
refused as naming an unknown file, where each was a `500`: PostgreSQL refuses to compare a `uuid`
column with it, which the in-memory storage every other test runs on never does. A delivery's,
replayed, is a `404` too. **Sending a file's bytes is limited as offering one is** — thirty a
minute per address, counted apart, `429` before the body is read, and admitted uncounted while the
count cannot be had — because it was the one public route beside a form's read with no limit,
nothing said that was meant, and every attempt is read whole, up to the deployment's ceiling on a
file. A NUL byte in a form's path or a sign-in's email stayed a `500` here, now without words; the
entry above fixes it.

**Added: the renderers' own words are in the form's language.** A form's questions are the
author's, translated in the document; everything a renderer says around them — Next, Back,
Submit, a repeater's buttons and where a row is, a ranking's, a file's Cancel uploading and Try
again, the required hint, the error summary's heading, and every live region's announcement
while a file is sent, a list is searched or a code is scanned — was an English literal in React,
Angular and Material separately. So a form whose reader chose German asked its questions in
German around English buttons, and told a screen-reader user its progress in English. Now
those words are one catalogue, `@formancy/core/words` — a second entry the engine never
imports — in English, German and French, read in the language the questions are read in: the
engine's locale where the document has a catalogue for it, and the document's default where it
has not, never the browser's. `resolvedLocale(schema, locale)`, new in `@formancy/spec` beside
`resolveText`, which reads through it, says which; read in the engine's locale alone, a French
reader of a form written in English and German got English questions over French buttons. A
host that builds a German engine gets German buttons without saying so twice. A host adds a
language or changes a word a message at a time, keyed by locale, through `FormancyProvider`'s
new `words` or `provideFormancy(engine, { words })`; English fills what it leaves out, and is
itself a language a host can change — `{ en: { 'form.submit': 'Send' } }` applies to a form
with no catalogue too. `submitLabel`, and a repeater's own `addLabel` and `removeLabel`, still
win. A count follows the rules of the language its message is in, and a list of files is joined
as that language joins one — the sentence's, so a host's Italian does not put an "e" into an
English sentence. Both builders' translation previews, the admin's fill pane and the site's
template gallery stopped naming the form's button in their own English, which had put *Submit*
under a French or German form. React reads the words with `useFormText()`;
Angular with `injectFormText()` and the `formancyText` pipe, which a registry's own controls can
use too. A test reads every renderer source and template and fails on a literal word on screen;
it found 154. The conformance drivers press the renderers' own controls by these words in the
mounted locale, and a new fixture drives a German form through them in React, Angular and
Material — which found the Angular driver comparing a page's raw label to the step on screen,
so a page labelled by a message reference was never recognised; fixed
([0171](docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).

**Breaking, for a host whose engine is built in German or French:** its renderers' buttons,
accessible names and announcements are now in that language where they were English, so a
host test that finds a German form's controls by their English names stops finding them. The
resume notice's paragraph for a draft that cannot be submitted is three sentences rather than
one with an emphasised phrase spliced into it, because a translator cannot move such a phrase;
the English still says it *cannot be submitted*, emphasised. The conformance drivers no longer
pass `submitLabel`, so a renderer certified with them is held to its default submit word. The
builders' catalogue loses `translations.previewSubmit`, so a host's builder translation that
names it no longer compiles against the message type. What
stays one language, and is listed as debt: a field's error is the engine's code (`required`)
shown as a code, and `addLabel` and `removeLabel` are plain strings in every spec version.

**Fixed: behind more than one replica, every rate limit allowed that many times itself.** Each
limit counted in the process that answered — `@fastify/rate-limit`'s default store — so behind N
replicas, which the deployment view draws behind a reverse proxy, thirty submissions a minute per
address were thirty per replica, ten guesses at a password ten per replica, and the model's ten
requests a minute per session, which the operator pays for, ten per replica. Now every limit counts
in the PostgreSQL the deployment already runs, through a store of the plugin's own interface: one
row per route and client in a new unlogged table, `rate_limit_counters`, which the server adds on
start, counted by one upsert that takes the row's lock, so two replicas counting one client are
counted one after the other, and the window runs on the database's clock. There is nothing to
configure and no setting to turn it off; measured on one machine, it costs a limited request about
half a millisecond. **The counter opens four connections of its own** in each replica, beside
storage's ten, so that one which cannot answer — a lock held on its table — holds up only the
limited requests: on storage's connections, a dozen limited requests under such a lock stopped
every route, unlimited ones included. A count abandoned at the bound is ended by the database's
`statement_timeout`, and one still waiting to be sent is dropped. **When a count does not come back
within a second**, each limit does what it declares: submissions, drafts, challenges and file
offers go through uncounted — each needs the database for its own work anyway, and refusing them
for a fault in the counter would take every form down — while a sign-in or a request to the model
is refused with `503` and `RATE_LIMIT_UNAVAILABLE`, because guessing a password and spending the
operator's key are what those two limits are for; a flood that slows the database is enough to
refuse every sign-in while it lasts. The request log says so once, as `ratelimit.unanswered`, and
again as `ratelimit.answering` when counting resumes — by what failed, `RATE_LIMIT_TIMEOUT` for a
database too slow, and never by the driver's words, which name the database's address — and a
refused sign-in is written on its route with its `503` and `RATE_LIMIT_UNAVAILABLE`; the answer to
the client says nothing about the database. Every route's limit is written with
`limited(budget, 'admit' | 'refuse')`, so none can leave that unsaid, and the check that each
names the window the plugin reads now reads the limits as Fastify registers them rather than the
source text, beside new ones that each counts in the store `createApp` was given and that every
route a request without a session reaches has one, but a form's read and a file's bytes. The
admin's sign-in no longer calls a `429` or a `503` a wrong password. `createApp` takes the store as
`rateLimitStore`, and an embedding that does not pass `createPostgresRateLimitStore(databaseUrl)`'s
store still counts per process; [`MIGRATIONS.md`](MIGRATIONS.md) has the table's grants, the
connections and the new answer. Webhooks still want one replica: the outbox takes no row lock
([0170](docs/decisions/0170-a-limit-is-counted-once-in-the-database-every-replica-shares.md)).

**Added: a response is stored once, under the id it was handed with its form.** 0.2.0 named
"no submission token bound to the form version" as the gap that kept the public plane off a
public deployment, without saying what the token would stop, so that came first
([0169](docs/decisions/0169-a-response-is-stored-once.md)). A token cannot stop a script that
never loaded the form: a script reads the form for one like any browser, which is why 0059
rejected exactly this token as a defence, and what prices a script is the proof-of-work
challenge. A submission against another version was already refused by the schema hash. What
was open was **one response stored twice** — a retry after an answer that never arrived, which
with the challenge on simply solves a new one; an exact replay where the challenge is off; any
copy from a signed-in client — each a submission with its own id, audit row and webhook, and
nothing to tell it from a second respondent. Now `GET /f/:path` hands out `submissionToken`, new
on every reading and sent with `Cache-Control: no-store`, naming the id the response will be
stored under and signed for that form with `FORMANCY_AUTH_SECRET`; starting a draft and resuming
one hand out one naming the draft, the same on every resume, so a draft resumed a month later
still submits, once. The id is the submission's primary key: a response sent again is answered
`409 submission_token_spent` with the stored id, and nothing is stored, delivered or audited a
second time — two sends at once included, which the insert decides. A refused attempt — invalid
answers, a stale hash, an unsolved challenge — spends nothing. The token binds no version, which
the hash does, and does not expire. `@formancy/server-core` gains `formToFill` and the
`token_required`, `token_invalid` and `token_spent` outcomes of `createSubmission`, and
`startDraft` and `resumeDraft` return `submissionToken`; `@formancy/server` exports
`SUBMISSION_TOKEN_HEADER`. The admin's *fill in* tab sends the form's token, and the draft's once
it has one; once the response is stored — `201`, or `409 submission_token_spent` — it forgets the
draft, and a save still waiting when Submit was pressed no longer starts a new draft for the
answers just sent, which the next visit resumed and could send a second time. Hazards A8 and
D18. The public submission routes moved to `routes/submissions.ts` and
`createSubmission` to `server-core`'s `submitting.ts`, which took `app.ts` and `use-cases.ts`
under the size budget. Redrawing the submission flow also removed three things the documentation
said and the code never did: storing the schema hash on each submission, proceeding on an older
version whose diff is compatible, and caching the compiled program by hash.

**Breaking, for a host that submits anonymously without the admin: send the token back.** An
anonymous `POST /f/:path/submissions` without `X-Formancy-Submission-Token` is refused `400
submission_token_required`, and one this server did not sign for that form — forged, another
form's, or signed under a key it no longer has — `400 submission_token_invalid`. Send the
`submissionToken` that came with the form, or the draft's once a draft has started: a reload
resumes the draft, and only its token makes the response sent again after one the same response.
There is no window in which the old request still works, because a window is a time in which a
response is stored twice. The renderers send nothing, so nothing in them changes; a signed-in
submitter or an API key may leave the header out and is stored under a fresh id, as before. A
`409` now means the response was already sent as well as `FORM_VERSION_CHANGED`, so tell them
apart by `error`. Changing `FORMANCY_AUTH_SECRET`, or restarting without one, refuses once the
response of everybody filling in a form, who reads the form again for a new token.

**Breaking, for anybody implementing `Storage` themselves:** `insertSubmission` now returns
whether it stored, and must refuse an id already stored — atomically, writing nothing else — and
`hasSubmission(id)` is new. `@formancy/server`'s PostgreSQL storage needs no change to the
database: the id was already the primary key. What each must do is in
[`MIGRATIONS.md`](MIGRATIONS.md).

**Added: the server keeps a request log, and a line is built from a list of fields.**
`@formancy/server` constructed Fastify with `logger: false`, so nothing told an operator why a
request had failed — a `500`, a webhook that never went, a respondent refused for somebody else's
traffic behind an unnamed proxy — and what the process did write was worse than nothing: its three
background workers printed a failed pass's error whole, and a Drizzle query error's message is the
query followed by its parameters; postgres.js printed every database notice whole to standard
output. Now the server writes a JSON line to standard output for every request — its method, its
route as registered (`/f/:path/drafts/:draftId`, never the path that was asked for), its status,
how long it took and its request id — at `error` when the status is a 5xx, so `warn` keeps a
route's own `502` or `503`, and one for every error that answered a request, `request.refused`
for a 4xx and `request.failed` for a 5xx, naming what was thrown by its class and its code, never
by its message or its stack. Every request includes the ones Fastify's own line misses: a URL it
cannot decode and an over-long path parameter, refused before routing; a request arriving while
the server closes, refused with a `503`; and a client that left before its answer was sent, a
`request.abandoned` line with no status. Every audit row carries the id of the request that wrote
it: `@formancy/server-core`'s `publishForm`, `keepExamples` and `createSubmission`, which write
their row inside their own transaction, take an optional `requestId` for it, and without it a
publish's and a submission's row named no request. A route, a worker or a database notice adds a
line only as an event from a fixed list. A line is assembled from a list
of fields, each kept only when its value is of that field's kind, so a body, a query string, a
header (`Authorization`, cookies, the API key, the challenge, a draft's key), a file's name, an
answer, a password or an email has nowhere to go — by construction, because a filter over text
knows only the shapes it was written for and an answer has none. `FORMANCY_LOG_LEVEL` sets the
level: `info` when unset, pino's other names, or `off`; anything else stops the server at startup.
`.env.example` and both compose files pass it through. `createApp` gains a `log` option and keeps
no log without one, so a host that embeds it decides what its output is for, and the libraries
still write nothing (0115); `startFileCollector` gains one too, and without it writes a failed
pass to standard error by the same rule. An integration test drives every route family on real
PostgreSQL with values planted in what each request sends, and finds none of them in the log; it
replaces the assertion that the logger was off. **What it costs:** an error in the log says what
was thrown, not where or why, and the log cannot say which form a line was for — the audit log
names a subject. And a `500` still answers its client with the error's message, Fastify's default
reply, which this does not change. "The server writes no log at all", in what `0.2.0` listed as
knowingly missing, is no longer true
([0168](docs/decisions/0168-the-log-is-built-from-a-list-of-fields.md)).

**Fixed: every deployment's admin asked Google for its faces and jsDelivr for its editor.**
formancy.ai's own pages stopped on 2026-10-09; the admin, which a deployment runs for its
operators, still linked Google Fonts and left Monaco's loader at its jsDelivr default, so
each operator who opened it told both their address. It now serves its faces from Fontsource
and Monaco from its own origin, through the Vite plugin the playground used, now one module
both apps share. `apps/admin/src/no-other-host.test.tsx` reads the admin's page for any
address on another host and checks where its Monaco loader looks; it failed on main with the
three Google addresses and the CDN. The admin also gains Vite's client types, which its
`import.meta.env` needed.

**Fixed: the relay pane said every request included the form; it now says what each one
carries.** The pane a person carries a model's turn through said one sentence for every request
— *"Copy puts the whole request on your clipboard, including the form"*. That is true of a
model's edit, which carries the whole document, and it overstated the two other requests the
playground, and any host, makes through the same relay: a translation
([0161](docs/decisions/0161-a-model-translates-only-what-is-missing.md)) and a request for
examples ([0162](docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md)) each
carry part of the form and never its rules — which the drafting part said beside a relay pane
saying the opposite. A sentence about what leaves the page that is wrong in either direction is
one this repository will not make. Now every prompt names its kind: `AuthoringPrompt.kind`, one
of `MODEL_REQUEST_KINDS`, set by `authorForm`, `translateCatalogue` and `draftScenarios` on
every turn. `relayLeaves(kind, text)` in `@formancy/builder-core` chooses that kind's sentence,
and both relay panes draw it, in English, German and French, each naming what that request
carries. A test checks each run's request against a list of what its sentence claims, and pins
the sentence beside that list in all three languages, so a reworded sentence fails it and the
list has to be read again; the words themselves are not parsed. **Breaking for a prompt built
by hand:** `kind` is required, as `attempt` and `limit` are, so a host test or a wrapper that
builds an `AuthoringPrompt` itself has to name one; an `AskModel` that receives prompts is
unchanged. The catalogue key `relay.leaves` is replaced by `relay.leaves.authoring`,
`relay.leaves.translation` and `relay.leaves.scenarios`. The server path still names a request
by its briefing, so a kind claimed beside a briefing formancy did not write is refused as
before ([0167](docs/decisions/0167-the-relay-says-what-each-request-carries.md)).

**Added: a deployment keeps a form's examples, and publishing runs them.** Examples with their
answers written down are the one check that tells a working condition from the one that was
asked for, and the builders run them, review a model's edit against them and draft them — but a
deployment kept none. Its admin drew no scenario pane, and publishing, the last moment before a
version is frozen, ran nothing. Now the server keeps, per form, its examples and the fictional
sample they start from, beside the form and never in a version, since a version is immutable and
examples change while the form does not. `GET` and `PUT /f/:path/examples` read and replace
them, for whoever may edit the form (`form.publish`), a change audited as
`form.examples.changed` with counts and never the examples. A list with anything that is not an
example keeps nothing and says which item and why: `readScenario`, new in
`@formancy/builder-core`, decides what an example is for the server and for the drafting part's
reading of a model's answer alike, and what is already kept is read through it on the way out,
so a row edited in the database is named and left out rather than handed to the admin, whose
runner threw on it and took the whole admin down. **A publish runs them** against the version the form has and
the one being published, as the server replays a submission and from the kept sample, and the
`201`'s `warnings` names each that held and no longer does, with what was expected and what
happened. It never refuses: a rule changed on purpose stops its old example holding, and the
person decides. The admin draws the scenario pane over them in the build tab, saves a removal or
a kept draft back one save after another — a save that fails is said and puts the server's list
back, and nothing made on the list it replaced is sent, so the screen cannot show one list while
the publish runs another — drafts through the server's model when it has one,
and hands the same examples to the prompt pane's review
([0166](docs/decisions/0166-a-deployment-keeps-a-forms-examples-and-runs-them-at-publish.md)).

**Breaking, for anybody implementing `Storage` themselves: it gains `getExamples` and
`keepExamples`.** The examples are kept where the publish can read them, and the publish reads
them through the port; `keepExamples` writes the list and its audit row in one commit, as a
publish does. `@formancy/server`'s PostgreSQL storage adds the `form_examples` table on start;
there is nothing to run. What each method must do is in [`MIGRATIONS.md`](MIGRATIONS.md).

**Added: on formancy.ai, the starter suggests what to ask a model.** A visitor could ask a
model of their own for a change, the French the starter is missing, or examples, through the
relay — and met an empty box, with nothing to say that adding a country is where a condition
gets written backwards, that the starter's French is half-finished on purpose, or that
drafting needs a sentence of what the form should do. So beside each of the three panes, in
both builders, the starter now offers something to try, each chosen for what it shows there:
*Add Austria to the countries, and ask only people in Switzerland for a canton*, whose answer,
turned round, the starter's examples name in the review before Apply
([0159](docs/decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)); *Email me a
copy of every order*, which a form cannot do and a model is asked to decline
([0158](docs/decisions/0158-a-model-may-decline.md)); the French the starter is missing; and,
under the examples, a sentence about express delivery, a rule the starter has no example of.
A suggestion with words only fills in the box, and asks and sends nothing; the French one puts
its request at the top of the builder for the visitor to carry, as the pane's own Ask does, and
opens the pane on French. None can be pressed while the run it would fill waits; the French
only where the pane's own Ask would ask for something — not while its answer is under review,
which asking again would forget, not once nothing in French is missing, and not on a form
with no French, where the request would ask for a language the form does not have. Other
demos show none: the suggestions are about the starter's fields. The playground's
accessibility audit now covers the Angular builder's *Fields* and *Translations* as well,
since each builder draws the suggestions itself.

**Added: a model for the builders on formancy's own server, of the operator's choosing —
Claude, OpenAI's models or Grok.** A deployment had no model: the admin drew no prompt pane,
and an operator who wanted one had to write an `AskModel`, whose shortest form puts the
provider's key in the page for anybody to read, or an endpoint of their own, whose obvious
form lends every editor's session the operator's paid model under any instructions. Now
`FORMANCY_MODEL_PROVIDER` (`anthropic`, `openai` or `xai`), `FORMANCY_MODEL_API_KEY` and
`FORMANCY_MODEL` give the server one, off unless all three are set; half of them, or a provider
formancy has no adapter for, stops the server at startup, and no provider has a default model,
because a default goes stale when the provider retires it. A port in `@formancy/server-core`,
`Completer`, has two adapters in `@formancy/server`: Anthropic's own SDK, with adaptive
thinking, and OpenAI's SDK on the Responses API for OpenAI and xAI, each at an address the
adapter names, streamed, and read by how the response ended before its text — a refusal is a
decline, an answer cut off at the limit is never half a document. `POST /model/complete` takes
`{ kind, user }` for the three requests the builders make, and **the server writes the
briefing** from `@formancy/builder-core`'s new `MODEL_REQUEST_KINDS` and `modelBriefing`; a
system part in the request is never read, which narrows what the key pays for to those
three kinds without closing it: the person's instruction is free text. It takes
`form.publish`, ten requests a minute per session, and a body cap of its own — sized to the
translation of the largest form the server publishes, which repeats each question for every
answer and so is larger than the form — abandons the provider's call when the browser goes
away, before anything is sent if it went while its session was checked, and audits each
request as `model.asked` without its text. A server with a model will not start with the
`*_CUSTOM_HEADERS` variable its provider's SDK reads set, since nothing else stops those
headers going with every form. `GET /model` says which. The admin draws the prompt pane, and
gives the Translations tab the same ask, when the server has a model, saying where a request
goes; with none, nothing new is drawn. Both compose files pass the variables through, and
`.env.example` documents them. `@formancy/server` gains `@anthropic-ai/sdk` and `openai`, and
the server image the `builder-core` package and, as an optional peer of both SDKs, `zod`. The
draft routes moved to a plugin of their own to make room in `app.ts`, and the check that every
route's rate limit names `timeWindow` now reads the route plugins as well as `app.ts`, since
it would otherwise have stopped seeing the draft routes when they moved
([0165](docs/decisions/0165-a-deployments-model-is-asked-through-its-server.md)).

**Fixed: on formancy.ai, a translation or examples asked of a model are no longer lost when
the visitor looks elsewhere while their chat answers.** An entry below fixed this for the
prompt pane and left two runs to their parts: the Translations tab's review, which ended with
its tab and its language, and the drafting part under *Fields*, whose drafts belonged to the
session they were drafted in — and the playground opens a new session every time *Build* is
shown. So a visitor who asked for the French, or for examples, and looked at the JSON, another
tab or the other builder, came back to nothing, and the answer they pasted had nowhere to go.
`@formancy/builder-core` now holds both the way `createPromptRun()` holds the prompt pane's,
each for what it is about. `createTranslationRun()` is held for its language: it keeps the
language asked for, the proposal and what *Translate the rest* builds on; `TranslationsPane`
takes it as `run`, `<formancy-translations-pane>` as `[run]`, and a pane given one opens on that
language, waiting or with its review. Under any other language the pane says where the run is —
*A model is translating into fr. Choose fr to follow it, or to stop it.* — and draws no review,
no Stop and no Ask, so a French proposal is never reviewed or applied as German. Once the run's
language has left the form, when the person undoes adding it, no pane can be drawn under it, so
every language says so and offers the run's Stop, or its Discard once it has answered, rather
than a choice that is not there (`translationOn`, given the form; the sentences in English,
German and French). Apply does nothing while *Translate the rest* waits, because the rest would
then be held for no language. `createDraftRun()` is held for its
form, by the form's id, because the id is what stays when a page opens the same text in a new
session: `ScenarioPane` takes it as `drafting`, `<formancy-scenario-pane>` as `[drafting]`, a
pane over any session of the form shows its drafts judged against the form as it is, and a pane
over another form shows none and cannot keep them (`draftsOn`). The words typed are the run's
too. The playground holds both beside the prompt pane's run, hands them to both builders, and
discards all three when another demo is chosen. A part given no run holds its own as before:
the translation's ends when the part goes or another language is chosen, the drafting's when
the part goes or is handed another session. What the three holders share — a stop for every
run, and an ending that lands only on the run still in flight — is written once. Held runs are
the host's to end, and two documents with one id are one form to held drafts
([0164](docs/decisions/0164-a-translation-is-held-for-its-language-and-a-draft-for-its-form.md),
superseding part of [0161](docs/decisions/0161-a-model-translates-only-what-is-missing.md),
[0162](docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md) and
[0163](docs/decisions/0163-a-models-run-belongs-to-the-host.md)).

**Fixed: a layout address that was not a position could write to every array's
prototype.** The builder session's layout commands take a path of positions, typed as
numbers. A caller nothing type-checks, such as an agent's JSON, could pass `'__proto__'`
instead. That passed the bounds check, because NaN compares false both ways, so the node it
found was `Array.prototype`, and `setLayoutNodeProperty` defined the property there for the
whole process. A path step must now be a whole number wherever builder-core looks a layout
node up by position. CodeQL reported it (js/prototype-polluting-assignment).

**Added: examples drafted by a model from what the author says the form should do.** An
example with its answer written down is the only check that tells a rule that compiles from
the rule that was asked for, and the scenario panes and the review of a model's edit run them
— but nothing wrote one, so a form without examples got nothing from either. Asked the way
`authorForm` asks, with the whole document, a model writes the example the rule passes, which
agrees with the rule whether it is right or wrong. `draftScenarios` in `@formancy/builder-core`
asks with `scenarioPrompt` instead: the fields an example can name, by data path, with their
types, labels and options; the error codes the engine reports; where examples start; the
names already taken; and the author's words — never a rule's condition, a pattern, a bound,
or which fields are required. The answer is read item by item, so one broken item is listed
with why rather than costing the others, and the model is asked again only when nothing in it
is an example. `draftVerdict` runs a draft with the scenario pane's own options whenever it is
drawn, so it shows the verdict the panel will give it. `keepDraft` refuses a name already
taken and a draft naming a field the form does not have, and keeps a draft that fails:
that is where the person decides whether the example or the rule is wrong. `ScenarioPane` in
`@formancy/builder-react` draws the drafting part when given `ask` as well as `onChange`, and
`<formancy-scenario-pane>` in `@formancy/builder-angular` when `[ask]` is bound and `removable`
is set; nothing reaches the host until Keep. A model's reason for declining is quoted beneath
the status, as `draftQuotes` decides for both. The part says the request never carries the
rules, and to start a new chat for it, since a model that saw the form earlier in the same chat
has seen them. Its words are in English, German and French. The playground hands its relay
to both builders' scenario panes, and a draft kept joins the open form's examples. `@formancy/core` gains a type, `BuiltInErrorCode`, against which the codes the
engine pushes are typed, so the vocabulary a model is told cannot drift. `Scenario` gains an
optional `because`, which nothing runs
([0162](docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).

**Changed: a model answering another request ends a run `busy`, not `unreachable`.** The
playground's prompt pane and scenario pane ask one relay, which carries one turn, so either
can be refused while the other's turn waits. The refused run said the model could not be
reached — untrue, since nothing was asked — with the relay's English beneath it under any
language, and while a draft waited that was the prompt pane's own run. The relay now rejects
with `ModelBusyError`, exported from `@formancy/builder-core`; `authorForm` and
`draftScenarios` end `busy` with no reason, and both panes say another request is waiting, in
the person's language. So does `translateCatalogue`, whose translations pane asks the same
relay from its own tab and says it as the prompt pane does. `AuthoringResult.ended` and
`TranslationResult.ended` have one more value: a host that switches over every ending has one
more to word, and a host whose own model takes one request at a time can reject with
`ModelBusyError` to get the same sentence
([0162](docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md), superseding
part of [0160](docs/decisions/0160-a-person-carries-the-models-turn.md)).

**Fixed: on formancy.ai, a model's turn is no longer lost when the visitor looks
elsewhere while their chat answers.** A run belonged to the prompt pane that asked, and a
pane taken off the screen stopped it (0157). Through the relay a turn waits as long as a
person takes to carry it, and the prompt pane is under *Build → Fields* in one builder, so
looking at the JSON, another tab or the other builder stopped the run, cleared the relay's
turn, and left the answer pasted afterwards nowhere to go. `createPromptRun()` in
`@formancy/builder-core` now holds a prompt pane's run — the instruction, whether it waits,
what it came to, the proposal held for review — wherever the host chooses, and `PromptPane`
takes it as `run`, `<formancy-prompt-pane>` as `[run]`. A pane given one leaves it running
when it goes, and the pane drawn next shows it waiting or with its answer; Stop ends it from
any pane showing it. The playground holds one at the page beside its relay, hands it to both
builders, and discards it when another demo is chosen — before, the starter's turn waited
above the wizard. A pane given none holds its own and stops it when it goes, as before. A
host that holds a run is the one to end it: nothing stops it because a pane went. Once a run
has answered, its box is the person's again and may say something else by the time the
review is read — typed in the other builder, say — so the review names the words the run
was asked with, *In answer to “…”*, in English, German and French. And a relay pane drawn
over a turn already waiting — back from *Schema*, in the other builder, or the Angular
builder drawn again for another language — leaves the focus on the control the visitor used,
rather than taking it to Copy; a turn that arrives still does. The translations pane and the
scenario pane's drafting are held the same way since the 0164 entry above
([0163](docs/decisions/0163-a-models-run-belongs-to-the-host.md), superseding part of
[0157](docs/decisions/0157-a-models-turn-can-be-stopped.md) and
[0160](docs/decisions/0160-a-person-carries-the-models-turn.md)).

**Fixed: an example's `absent` on a field inside a group or a repeater's row checked
nothing.** `runScenarios` looked each `absent` path up as a key at the top of the submission,
where `home.street` or `items[0].note` never is, so the expectation held whatever the form did
— green in the scenario panel, in the review of a model's edit and in `check_scenarios`. It
is now read through the path, like every other key of an example. An example that names
such a path and passed may now fail: that is it checking for the first time
([0162](docs/decisions/0162-an-example-is-drafted-from-what-the-author-said.md)).

**Added: a model can be asked for the messages a language is missing, and its answer is
reviewed message by message.** The playground's starter has a French catalogue left
half-finished on purpose, and the Translations tab marked every missing message — and
nothing helped fill them. Asked through the prompt pane, a model would have rewritten the
whole document, its review one line per language, free to replace a person's translation
or the English with every check passing. Now `@formancy/builder-core` asks for exactly what
is missing. `translationPrompt(form, locale)` builds the request from the form alone: every
live message with no target in that language, never an orphan, each with where the form
uses it, and the language's existing translations for the register — no rule, and not the
document. `translateCatalogue` asks on the shared loop, again for an answer that is not the
catalogue file or is one for another language, and keeps a partial answer, listing what is
still missing and dropping ids it did not ask for. A target of nothing but spaces counts as
left empty, because written, it would show a blank label in place of the English.
`proposeTranslation` writes only what is still missing, through the catalogue import into a
copy of the form, so the import's rules apply. It marks a translation made from a source
that has changed since the model was asked — judged by the source the request sent, not the
one the model wrote back, which can be anything — and one equal to its source, which is
kept, and returns an `EditProposal` with a row per message. `applyProposal` applies it:
refused if the form moved, one undo step otherwise. `TranslationsPane` and
`<formancy-translations-pane>` take `ask` and draw nothing new without it. With it, a review
part — `TranslationReview`, `<formancy-translation-review>` — shows the source beside what
was there and what is proposed, the marks, and the form as it would read in that language,
with Apply, Discard and *Translate the rest*, in English, German and French. An answer that
writes nothing is not held for review (`translationToReview`): the part says whether the
model left every message empty or a person translated what it wrote first, lists what was
dropped, and offers Ask again. The playground hands both builders' translations panes its
relay. The review is only as good as its reader's command of the language, and once applied
a model's message cannot be told from a person's
([0161](docs/decisions/0161-a-model-translates-only-what-is-missing.md)).

**Fixed: a model's answer that opened a code fence and never closed it took quadratic time
to read.** The reader looked for the fence with a pattern that backtracked on such text.
`authorForm` has read every answer this way since it shipped, and with the relay a person's
paste reaches the reader directly, so a long one could hang the tab. CodeQL found it
(js/polynomial-redos). The fence is now found with `indexOf`, and `answers.test.ts` reads
200,000 characters of an unclosed fence within its time budget, which failed before.

**Added: a model whose turn a person carries, and the playground's AI uses it.** The
playground's "describe a change in words" was played by a stand-in: a `window.prompt` that
showed the last line of the request and asked the visitor to type a whole form document. So
nobody could use a real model on formancy.ai, which may ask no other site for anything
(0154). Now `createRelay()` in `@formancy/builder-core` is an `AskModel` whose turn the
person carries: the page shows the exact request, the visitor copies it into a chat of their
own, pastes the answer back, and every check after that runs in the tab, the review included.
The relay decides three things once, for both builders: one turn at a time, a second request
refused rather than queued; a paste with no JSON object in it held back without costing an
attempt, unless the person says to use it anyway; and a stop clearing the turn, so a late
paste is never proposed for the next request. `RelayPane` in `@formancy/builder-react` and
`<formancy-relay-pane>` in `@formancy/builder-angular` draw it: the briefing folded away, the
request read-only, Copy — the follow-up alone on a retry, the whole request for a new chat —
the text selected when the browser refuses the clipboard, and a link to a chat only when the
host names one. Each turn takes the focus to Copy, described by the turn and what to do with
it, because from then on the page is waiting on the person and nothing else said so; each
starts with an empty answer box. Their words are in English, German and French, including
what leaves, said of the pane alone because a package cannot know what the rest of a host's
page sends: *"This pane sends the request nowhere. Copy puts the whole request on your
clipboard, including the form; pasting it into a chat gives it to that service under your own
account."* The playground names Claude as that chat, in one place, and puts no prompt in a
URL. A pasted
answer is not bound to the request it answers; the review's diff against the form the run
was asked about is what shows one that answered something else
([0160](docs/decisions/0160-a-person-carries-the-models-turn.md)).

**Added: a model's proposal is checked against the form's examples before it lands.** A rule
turned the wrong way round — `country != "CH"` where `country == "CH"` was meant — passes every
check the model loop makes, and the review listed one changed rule. The examples that tell the
two apart ran only after Apply, in the scenario pane. `proposeEdit` in `@formancy/builder-core`
now takes the form's examples, `{ scenarios, initialValue, mode }`, runs them against the
document as it is and as the proposal would leave it with `runScenarios` and
`comparedToLastRun`, and the proposal carries `examples`: what would stop holding and what would
hold again. `proposalHeading`, new, gives the review a heading that names what would stop
holding, and `proposalStatus` adds both, in English, German and French. Both prompt panes take
`scenarios`, `initialValue` and `mode`, as the scenario panes do, and the playground passes the
open form's examples to both builders' prompt panes. Apply stays enabled, because a rule changed
on purpose stops its old example holding. A rule no example pins gets no warning. With no
examples — none passed, or an empty list — `examples` is `undefined` rather than an empty
verdict, because a check that never ran has not passed. `EditProposal`
has a new field, so an `EditProposal` built by hand rather than by `proposeEdit` must add it
([0159](docs/decisions/0159-a-proposal-is-checked-against-the-forms-examples.md)).

**Added: a model may decline, and a decline ends the run after one turn.** Asked for
something the format cannot express — "email me every submission" — a model had no answer but
a document. It wrote one, the checks refused it, it was asked again, and the run spent every
attempt before saying *"3 attempts, and the document still did not work"*: a call paid for
each time, and a person sent to reword an instruction no wording could fix. The briefing now
offers `{"declined": "<why>"}`, spelled with `DECLINE_KEY`, new in `@formancy/spec`, and
`authorForm` ends on that answer with `ended: 'declined'` and the model's reason. Only an
object whose only key is `declined`, holding a reason, is a decline, so a form titled
"declined" is still a form. One with no reason does not end the run: the next turn asks the
model for the reason, showing the briefing's example, rather than letting the schema tell it
to remove the key and write a document — for a request no document can satisfy, the partial
one the briefing asks it not to write. `AuthoringProblem.kind` gains `unexplained-decline`
for that turn. Both prompt panes say *"Nothing was applied. The model declined
this request."* in English, German and French, and show the reason as text where the problems
would be. `declinedAnswer(reason)`, new in `@formancy/builder-core`, is what a host's
`AskModel` returns when its model service refuses a request itself, so that ends the run the
same way rather than as a model that could not be reached. The playground's stand-in dialog
shows how to decline. A decline is the model's claim, and nothing checks it. `ended` and
`AuthoringProblem.kind` have a new member each, so a direct caller that handles each by name
meets one it has not seen
([0158](docs/decisions/0158-a-model-may-decline.md)). The spec bundle's figure in §9.3 is
re-measured at 25.5 kB, up from 25.2, for the constant, the comment that ships beside it, and
the briefing's new line.

**Fixed: the examples panel compared a new document's run with the last document's.** Both
builders' scenario panels name what stopped holding, or holds again, since the last run.
A pane kept on screen while its host opened another document compared the new document's
run with the old one's by name, and said examples had broken, or been repaired, that had
never been run against it. It is now compared only with the last run over the same session.
The rule is `createRunHistory` in `@formancy/builder-core`, new and exported, so both panes
apply it from one place (0091).

**Added: every form in the playground has its own examples.** The starter's examples were
the page's only list, so on the wizard or any template the panel ran them against a form
without their fields, and failed. Each template already carries examples and a fictional
sample to start them from, and the playground showed neither. Now the panel runs the
template's own examples from its sample. The sample is never loaded as answers. The wizard
has no examples and says so. An example removed from one form stays removed when the
visitor comes back to it.

**Fixed: a model that could not be reached was reported as "0 attempts, and the document
still did not work."** When the host's `AskModel` rejected — the network down, a key refused —
both prompt panes caught the error and built a failure by hand with `attempts: 0`, filing the
error's message as an answer that was not JSON. So a person reworded an instruction that had
never reached a model. The status now says *"Nothing was applied. The model could not be
reached: …"* with the host's message, in English, German and French — or the sentence without
one when what the host threw has no words of its own: `undefined`, an event, an empty string,
which had read "…reached: undefined" or ended on the colon. The playground's stand-in
model had the same shape: cancelling its dialog answered with an empty string, while its
comment said it handed back the current document. The empty string failed as not JSON and
opened a dialog for every remaining attempt. Cancelling now ends the run as unreachable. Each
case failed on `main` first.

**Changed: `authorForm` resolves when the host's model throws, instead of rejecting. This
breaks a direct caller.** The run ends as `{ ok: false, ended: 'unreachable', reason }`, with
the error's message as `reason`. Every failure now carries `ended`: `gave-up`, `stopped` or
`unreachable`. A `catch` around `authorForm` no longer fires, and code that read `ok: false` as
"the document did not work" has to read `ended`. `proposalStatus` takes the run's `result` in
place of `attempts` and `failed`, so a caller of it gets a compile error rather than a silent
change. **Also breaking, at compile time: code that calls an `AskModel`.** A wrapper around one
— logging, a cache, a host's test calling its own — has to hand on the new second argument, and
a prompt built by hand needs `attempt` and `limit`. Required on purpose: a wrapper that dropped
the turn would compile and leave the request it wraps impossible to abandon. An `AskModel`
*written* with one parameter is unaffected. Why: the rejection left each pane to decide what
had happened, and both decided wrongly
(the fix above). One function in `@formancy/builder-core` now decides
([0157](docs/decisions/0157-a-models-turn-can-be-stopped.md)).

**Added: a model's run can be stopped.** Both prompt panes show **Stop** while a run waits, and
stop the run when they are unmounted or destroyed. Stop is drawn only while a run waits, so when
it goes with the focus — pressed, or the run ending under it — *Write it* takes the focus back
rather than leaving it on the page's `<body>`. Underneath, `authorForm` takes `stop` from the
new `createStop()` and races each turn against it, so a run ends at once even when the host
ignores the stop. An answer that arrives afterwards is discarded rather than proposed, where it
would read as the answer to whatever was asked next. `AskModel` takes a second argument, `turn`,
whose `onCancel` tells the host so it can abandon the request:
`const c = new AbortController(); turn.onCancel(() => c.abort())`. A callback rather than an
`AbortSignal`, because `@formancy/builder-core` has no DOM types. An `AskModel` written with one
parameter still compiles and is still stopped. Each prompt also carries `attempt` and `limit`,
and from the second turn `followUp`, the complaint alone, for a host that keeps a conversation
with its model. `user` is unchanged. The quickstart for agents now shows an `AskModel` calling
the host's own endpoint, with the key on the server.

**Fixed: the playground's Angular builder lacked two panes the React one has.** Under
*Fields* it had no prompt pane, so describing a change in words could only be tried in React,
and under *Arrangement* nothing showed the selected layout node's properties, so a table's
columns or a section's label could not be set there. Its host's comment said the two builders
drew the same panes, and nothing compared them. `two-builders.test.tsx` now does, on every
tab, by the parts each builder draws. Also fixed: every switch to Angular first drew the
examples as none and then as the page's, because the page's lists reached the builder only
after its first render. The status is a live region, so "No scenarios." could be announced
before the examples' own status.

**Fixed: the playground's examples could not be removed.** The React builder's scenario panel
was handed the starter's examples as a constant and nothing to tell when one was removed, so
it drew no Remove button at all — and a page that listened but kept the constant would have
drawn one that did nothing. The page now keeps the examples the way it keeps the blocks: one
list, started from the starter's, held in memory for the visit and handed to both builders,
so an example removed in either is gone from the other. The scenarios are the host's
([0111](docs/decisions/0111-a-scenario-panel-names-what-stopped-holding.md)), and the
playground is the host here. `two-builders.test.tsx` removes one in each builder and looks for
it in the other, and again after a trip to the Schema view and back, which unmounts the Build
pane, so a list kept inside it would start again; those cases failed before.

**Added: the playground's Angular builder lists the examples too.** Its host says its panels
mirror the React pane's, and the scenario panel was not among them, so a visitor who chose
Angular saw no examples — the one check that catches a rule written backwards. It now mounts
`formancy-scenario-pane` from `@formancy/builder-angular` over the page's list, from the same
filled-in starter the React panel starts from, with a Remove that hands the shorter list back
to the page.

**Added: the playground has a Translations tab, in both builders.** `TranslationsPane` and
`formancy-translations-pane` shipped in `@formancy/builder-react` and
`@formancy/builder-angular` and were mounted only in the admin. So a visitor to formancy.ai
could watch the starter's half-finished French fall back to English, and could not see the
other half of the feature: where a translator finds what is missing and fills it in. Build
now has *Translations* beside *Rules* in either builder; choose French there and every
untranslated message is marked beside its English. No package changed.
`two-builders.test.tsx` reaches the tab by name in both builders and compares its table with
the starter's own catalogue, and the playground's accessibility audit now covers the pane.
The README said that in French "most of the form is French while three labels stay English",
which was wrong — most of the starter's messages have no French — and it no longer counts.

**Fixed: behind a reverse proxy, every respondent shared one rate-limit budget.** Every limit
on the public plane counts the client's address, and the server built Fastify trusting no
proxy — so behind the proxy the deployment view draws, every request came from the proxy's
address and the thirty-first submission in a minute was refused whoever sent it. A new
setting, `FORMANCY_TRUST_PROXY`, names the proxies — an address, or a comma-separated list of
addresses and CIDR ranges — whose `X-Forwarded-For` the server then believes. Unset keeps the
old behaviour, which is still right with nothing in front. **A value that is not addresses and
ranges stops the server at startup**, including values Fastify itself accepts: a hop count,
which Fastify, underneath the server, ignores because a count cannot tell the proxy from a
client that connects directly; `true`, which would let any client choose the address it is
counted by; and a name for a range, such as `uniquelocal`, or a netmask, which spell a range
nobody reading the setting can see (decision 0156). The limits are still counted per
process. Both compose files pass the setting through. **Name the proxy's own address, not the
compose network's range:** the range holds the network's gateway, and Docker hands
connections to a published port over from the gateway — with Docker 29.8 on Linux, those
from the machine itself and from other containers, and with the range named, 31 submissions
from the machine each writing its own `X-Forwarded-For` were all admitted. The self-hosting
guide has an override file that pins the proxy's address and stops publishing port 4380
behind it, and says what a proxy on the host itself costs instead. Hazard D14 in
`SAFETY-ANALYSIS.md` is new. Webhook health and delivery replay moved
to a route plugin of their own to make room, with no change to either.

**Fixed: a download from the object store was cut off at thirty seconds.** The S3 store
bounded each request with `AbortSignal.timeout`, which covers the body as well as the wait for
an answer, so a file still streaming when it ran out failed mid-download however steadily it
was arriving — and how long a download streams is mostly the downloader's connection, which
backpressure carries back to the store. The timeout now bounds the store's silence instead:
the wait for the response headers, then each wait for the next chunk, and not the time a chunk
spends with the downloader. A store that stops answering is still abandoned, and the error now
says which wait ran out (`no answer within …`, `no data within …`) rather than `The operation
was aborted due to timeout`. Two consequences, recorded as debt in arc42 §11 rather than fixed:
a downloader that stops reading is no longer cut off at thirty seconds by the store, and nothing
else in the server cuts it off either, as with the local store; and an upload is still bounded
as a whole, because the store answers a PUT only once it has every byte. Unit tests serve a body
that trickles past the timeout and a reader that pauses past it, and both failed before. Why
this and not a longer timeout, a setting, or undici's own `bodyTimeout`:
[0155](docs/decisions/0155-the-object-store-is-timed-on-its-silence.md).

**Fixed: formancy.ai asked other sites for its type and its editor.** Every page of the site
loaded its faces from Google Fonts, and the playground loaded Monaco from jsDelivr, so opening
any of them told those companies the visitor's address. The faces are now served by the site
from Fontsource's packages — Archivo keeps its width axis and Fraunces its optical size — and
the playground serves its own copy of Monaco's build. The copy is whole, so the deployment
grows by far more than a visitor ever fetches; both are measured in the record. The playground
also sets a content security policy holding pictures and connections to its own origin,
because it renders documents a visitor or a model wrote, and an option's picture may name any
host. `test:browser` now opens each kind of page the site serves with every request to another
origin aborted and named, and fails on any
([0154](docs/decisions/0154-the-website-makes-no-request-to-any-other-site.md)).

**Changed: the Pop and Paper themes name Fontsource's variable faces.** Fontsource calls a
variable face `Archivo Variable` and `Fraunces Variable`, so a page self-hosting them that way
drew Pop and Paper in their fallbacks. Pop now asks for `'Archivo', 'Archivo Variable'` and
Paper for `'Fraunces', 'Fraunces Variable'`; a page loading the plain family is unaffected.

**Fixed: a `.txt` or `.json` file could not be attached — its upload was refused as
`no_body`.** Fastify parses `text/plain` and `application/json` bodies itself, and the server's
catch-all byte parser only ever saw the types with no parser of their own, so those two reached
the upload route as a string or an object whatever the form's `accept` list allowed, and a
`.json` file that was not valid JSON was refused before the route ran. The upload route now has
a Fastify context of its own whose only parser hands any body over as bytes, and a text, JSON or
empty file is kept byte for byte — tested on PostgreSQL, failing first. The same move takes the
catch-all off every other route, which keeps Fastify's JSON and text parsers: a body of any
other type is answered 415 there, where it used to be read as raw bytes up to the file ceiling
rather than the request body cap. A submission sent as `application/octet-stream` is the case
the tests hold.

**Fixed: an upload's offer accepted a size that is not a whole number of bytes.** A fractional
size reached the `integer` column and failed there as a 500 that named the query; a negative one
was stored, and no upload could ever match it. Both are refused with 400 `invalid_request`
before a row is written. Zero is a size.

**Changed: `FORMANCY_MAX_FILE_BYTES` must be a whole number from 1 to 2147483647, or the server
does not start.** That is the most `files.size`, a PostgreSQL `integer`, can record: a larger
ceiling let an offer through the route and failed it at the insert, and a fractional one passed
the old check. `createApp` refuses a `maxFileBytes` outside the same range, for a deployment that
embeds the server. The rule lives in the new `upload-settings.ts`, and a test reads the column's
precision from the database, so the ceiling cannot outlive the column.

**Fixed: a slow upload could take an accepted submission's attachment away from it**, in every
release since uploads arrived in 0.2.0. The `PUT` that receives a file's bytes wrote the row
back as it had read it before the write — and, from 0.4.0 with a scanner, before the scan:
`stored`, with no submission. A second `PUT` for the same file, sent while the first was still
being scanned or written, could be stored and claimed by a submission first; the first then put
the claimed row back to unclaimed — for the collector to delete a day later — and wrote its
bytes over the ones the submission was accepted with. The supplied clients never send that
second `PUT`: the file field's **Try again** runs the uploader again, and the admin's uploader
offers the file anew, under a new id, every time. It comes from a proxy or HTTP library
retrying the request, an integrator's uploader that sends the bytes again without offering
again, or whoever holds the file's id, on purpose. Reproduced on real PostgreSQL against
0.4.0's route, with a scanner held open and, without one, with the write held open. One request
at a time now receives a file's bytes: it holds a two-minute lease on the row, a second request
is answered **`409 busy`** before its bytes are scanned, the lease is checked again before the
write, and the row is settled only while the file is still offered and the lease is still that
request's. A refusal by the scanner gives the lease back before it replies, so the same file
sent again is not busy, and a release that fails does not replace the reply. What this does
not close: a request whose scan and write together outlast the lease can
still replace the bytes, though never the row — and the supplied clamd adapter does not prevent
it, because its 30-second timeout is for silence on the connection, not for the whole scan.
Nothing records that it happened beyond the `409` that request is answered with, and a test
asserts it so that closing it is deliberate
([0153](docs/decisions/0153-a-file-is-received-by-one-request-at-a-time.md), B10 in
[`SAFETY-ANALYSIS.md`](docs/regulatory/SAFETY-ANALYSIS.md)).

**Breaking, for anybody implementing `Storage` themselves: `updateFile` is replaced by
`leaseFile`, `settleFile` and `releaseFile`, and `FileRecord` carries `receivingUntil`.** Each
new method is one conditional write that answers whether it matched, as `spendChallenge` does.
`updateFile` set the row from whatever its caller held, which was the defect above, and a port
offering such a write invites the next caller to repeat it. `@formancy/server`'s PostgreSQL
storage adds the nullable `receiving_until` column to `files` on start; there is nothing to run.
What each method must do, and why, is in [`MIGRATIONS.md`](MIGRATIONS.md).

**Fixed: the object store could not be used through either compose file — the server
restart-looped.** Both files passed `FORMANCY_FILES_DIR` to the server as a literal path, so
a deployment that set the `FORMANCY_S3_*` variables as `.env.example` says handed the server
two stores, and it refused them — `Set FORMANCY_FILES_DIR or FORMANCY_S3_ENDPOINT, not both`
— on every restart; measured with the published `v0.4.0` image, and the same in every
release since `0.2.0`. The files now read `${FORMANCY_FILES_DIR-/var/lib/formancy/files}`,
so `.env` can blank the directory, and the object-store block of `.env.example` does, with
`FORMANCY_FILES_DIR=""`. **The server reads an empty `FORMANCY_FILES_DIR` or
`FORMANCY_S3_ENDPOINT` as unset**: an empty directory used to resolve to the working
directory, and an empty endpoint to demand four more settings. Blanking therefore needs a
server with this change; `v0.4.0` and older read the empty string as a directory. **A `.env`
that sets `FORMANCY_FILES_DIR` to some other path is now honoured** where compose ignored
it, and is a directory inside the container unless a volume is mounted there too.
`compose.test.ts` follows the object-store block through both files and asks the server's
store settings — now a function of the environment rather than lines in `main.ts` — which
store results. Its pass-through check reads the parsed environment's keys, where a comment
naming a variable used to satisfy it, and its check that a secret stays mandatory in both
files no longer skips a name with a digit in it.

**Fixed: `compose.published.yaml` said nothing was in the registry.** `v0.2.0` to `v0.4.0`
are, checked 2026-10-09; `v0.1.0` and `latest` are not. The self-hosting page said the same
of its example version.

**Corrected: the documentation named `@formancy/cli`, which does not exist.** The roadmap
said `npx @formancy/cli types` emits a TypeScript type per form — given as the reason formancy
does not copy form.io's untyped per-form API — and the migration guide and the versioning page
said `@formancy/cli migrate` rewrites documents forward. No such package was ever built, so the
one command a reader could copy was a 404 from npm. Migrating a document is `upgradeSpecVersion`
from `@formancy/spec`, a function, and those pages now say so; a command-line tool and a type
per form are listed under what does not exist yet, with what it would take. Two sentences
naming "a script, the CLI or an agent" lose the CLI. Nothing had compared the pages with the
manifests: `apps/docs/src/package-references.test.ts` now reads every package's name, whether
it is published and the commands it declares from the workspace manifests, and fails when a
page names a package that is not there, has `npx` or another runner fetch one that is
unpublished or has no command to run, installs a private one, or runs a `formancy…` command
nobody declares.

**Changed: an option's picture is drawn smaller in every shipped theme.** All four themes drew
it 7rem wide in a 4:3 frame — 112 by 84 pixels, whatever the screen — so the playground's two
delivery pictograms made a two-option question mostly picture, and it was reported as too big.
They are 4rem wide now, 64 by 48 pixels, the same fixed shape so a row of pictured options
still lines up. A stylesheet that wants them larger sets `inline-size` on
`[data-formancy-part='option-image']`.

**Fixed: a static text and a repeater could not be picked up on the preview.** Both
renderers drew a static text as a bare paragraph and a repeater's fieldset naming nothing,
while every other field carries `data-formancy-field-path`, which the builder's arrange
surface finds fields by. Both now carry it — so a published form has the attribute on those
two elements as well, and a selector for it matches a repeater's fieldset too. The surfaces
also walk past a repeater row's field, which no arrangement places, to the repeater around
it. A test in each renderer derives the types from the spec and requires each placed field
to name itself ([0150](docs/decisions/0150-every-field-an-arrangement-places-names-itself.md)).

**Fixed: a layout that places a group drew nothing — both renderers threw.** The validator
accepts a group's path as a field node and the arrangement pane offered one, but neither
renderer had a drawing for it, so the form did not render at all; the playground's demo block,
a group, placed whole, broke the preview. A group placed whole is now drawn as its fields under
its label, as a labelled section is, on the page its fields are on — decided once in
`@formancy/core` (`placedGroup`, `placedPage`) and read by both renderers, and held by a new
conformance fixture. **Validation is stricter in one case:** a group placed whole beside one of
its own fields is refused as `layout.placedInGroup`, since the field would be drawn twice; any
document doing that threw before, so none that rendered becomes invalid. `unreferencedPaths` no
longer lists the fields of a placed group, nor a group one of whose fields is placed. The
renderers emit two new parts, `group` and `group-heading`, which every theme dresses
([0151](docs/decisions/0151-a-group-placed-whole-is-drawn-as-its-fields.md)).

**Fixed: the Angular starter's date field had no calendar button in Chrome and Edge.**
Material's stylesheet hides Chromium's own calendar and clock buttons on every `matInput`,
because its datepicker brings a toggle of its own, and `@formancy/angular/material` draws a
date as the platform's input instead — so a date could only be typed there. Measured in all
three engines: Chromium lost the button, Firefox kept its own, WebKit draws none either way.
The starter's stylesheet puts Chromium's back, the Angular guide gives the rule to every
application using the adapter, which ships no CSS, and `test:browser` checks that the
starter's date field shows the button
([0149](docs/decisions/0149-a-material-date-keeps-the-platforms-calendar-button.md)).

**Fixed: after one drop on the playground's preview, nothing in its Angular preview could be
picked up again.** The arrange surface marked what could be dragged when it rendered, and the
Angular preview it holds is redrawn after that, on Angular's schedule — 33 nodes could be
picked up before a drop and none after. A field a rule shows had the same problem without a
second framework: its own slot mounts it, and the canton appeared unmarked once Switzerland was
chosen. Both surfaces now keep their marks up with the DOM, by observing what arrives in the
tree under them while arranging is on, and `test:browser` checks that a preview offers as much
after a drop as before, and that the canton can be picked up
([0148](docs/decisions/0148-the-arrange-surfaces-marks-follow-the-dom.md)).

**Added: a rule in a repeater row says, row by row, what it does now and why.** The rules
overview gave such a rule no verdict, because it reads an `item` the form as a whole does not
have — so a note required in one recipient's row and not another's had no reason shown, and a
row rule that cannot be decided, which shows its field in every row, could not be found there.
`explainRows` in `@formancy/builder-core` evaluates each row as the engine does — `item` with
every field of the row present, null where empty, and `index` — and both builders draw a
verdict per row under the rule. `explainRule` still gives such a rule none
([0147](docs/decisions/0147-a-rule-in-a-repeater-row-is-explained-row-by-row.md)).

**Fixed: a node dropped in the space between two others on the preview lands between them.**
A browser reports a pointer in that space as over the container, so a field dropped between
two fields in a section landed above or below the whole section, and between two top-level
nodes — where the form itself names no layout node — no drop was offered at all. Both builders
now ask `gapNeighbour` in `@formancy/builder-core`, which reads the gap from where the
container's children were drawn and aims at the nearer of them; a gap only ever moves, never
makes a row. The renderers emit nothing new, so a published form is unchanged, and
`test:browser` drags into the space in both renderers' markup
([0146](docs/decisions/0146-a-drop-between-two-nodes-is-read-from-where-they-were-drawn.md)).

**Fixed: everything a document can say has a spec version, and the check reads it from one
ledger.** 0.4.0 said its freeze check covered field types and widgets but not properties or
rule kinds. Writing that check found a rule kind outside version 2's list taken to be version
3's, a layout kind outside version 1's taken to be version 2's, and two version 2 properties,
`columns` and `span`, never named: a version 1 document carrying one was refused only through
the widget or the table that carries it. Every property, rule kind and layout kind now has its
version in `version-ledger.ts`, keyed by the type that lists them, so a property added to
`FieldDef` without one is a compile error, and a test derives from the document schema what a
document may say and requires each to be refused one version early. A property with no sentence
of its own is reported as the new code `version.property`, translated in German and French
([0145](docs/decisions/0145-a-version-for-everything-a-document-can-say.md)).

**Fixed: one mark everywhere.** The documentation drew its own mint mark on dark green, the
site's and the playground's favicons a darker violet and teal than the site's bar, and the
Angular starter had no favicon. Every copy is now the site's favicon in the site's palette,
the touch icon is re-rendered from it, and a test compares them all
([0144](docs/decisions/0144-one-mark-and-the-sites-favicon-is-it.md)).

**Fixed: every part of both builders is dressed by `@formancy/themes/workbench.css`.** The
prompt pane was a textarea at the browser's default size and in its default monospace, beside
a grey native button, because nothing styled it — and neither did anything style the
scenarios, blocks, a datagrid's columns, a group inside a condition, a layout node's
properties, two layout dialogs or the translations, which only the admin's own stylesheet
dressed, for the admin. A test now derives the parts from both builders' sources and fails
for one the workbench does not select. The workbench gains one token, `--wb-caution`, for a
change that costs some answers and a translation still missing
([0143](docs/decisions/0143-the-workbench-dresses-every-part-a-builder-draws.md)).

**Corrected: three documents said uploads are not scanned.** The documentation's front page,
the self-hosting guide and the SOUP declaration's list of what is still absent all said so, while
0.4.0 scans every upload before keeping it when a deployment runs ClamAV
([0131](docs/decisions/0131-an-upload-is-scanned-before-it-is-kept.md)) — and the SOUP
declaration said so too, a section earlier. No check caught it: each is a sentence about what
the server does not do, and nothing compares such a sentence with the server.

**Fixed: the Angular starter looks like the Material application it is.** Material's type
tokens name Roboto with no fallback and nothing loaded it, so every Material label was drawn in
the browser's serif; the builder beside the form had no styling; and the submit and repeater
buttons were the platform's. The starter now loads Roboto itself rather than from a font
service, dresses the builder with `@formancy/themes/workbench.css` recoloured by Material's
tokens, and dresses the controls Material does not draw in those tokens too — through the
`data-formancy-part` hooks, in its own stylesheet, which is yours to change
([0142](docs/decisions/0142-the-angular-starter-is-dressed-in-materials-tokens.md)).

**Fixed: `@formancy/angular/material`'s radio and tick groups carry the default group's
hooks.** The fieldset around Material's radios and ticks is the adapter's own markup and had
none of `data-formancy-part="field"`, `"label"`, `"required-hint"` or `data-state`, so a
stylesheet that reached the default group's required hint missed Material's, and *required*
stood as bare text before the radios.

**Removed: the SurveyJS comparison from formancy.ai/angular-form-builder.** The page makes its
case about formancy alone: the starter running, the install, saving and opening a form, and the
tested versions ([0141](docs/decisions/0141-the-angular-page-compares-with-no-other-product.md)).

### What 0.5.0 knowingly does not have

`RELEASING.md` asks a release entry to say this, because the absence a reader discovers
for themselves is the one that costs them a day. Everything 0.4.0 listed is still true
unless it appears below; these are the ones this release adds or changes.

- **Two kinds of word on a form are still one language.** The renderers' own words follow the
  form's language now, so 0.4.0's first item no longer stands as written. A field's error is
  still the engine's code, `required` or `minLength`, under a German question, and a repeater's
  `addLabel` and `removeLabel` are plain strings in every spec version, not `Text`.
- **The SurveyJS comparison is gone from formancy.ai**, so 0.4.0's caveat about re-reading it
  no longer applies.
- **The server is still not ready for a public deployment.** The README says so, and arc42
  §11.2 says what each gap costs. Among them:
  - While the rate-limit counter cannot answer, the public plane is not limited. Submissions,
    drafts, challenges and file offers are admitted uncounted rather than refused, so that a
    fault in the defence is not an outage of every form.
  - Behind a reverse proxy that `FORMANCY_TRUST_PROXY` does not name, every respondent shares
    one budget.
  - Webhooks still want one replica, because the outbox takes no row lock.
  - There is no resumable or multipart upload, and a file's bytes pass through the server on
    their way to the object store, so the request body cap is also the largest single file.
  - Neither compose file runs an object store. A fresh Garage node accepts no data until a
    layout is assigned, which compose cannot declare.
  - A file's name has no length of its own, only the body cap's, and percent-encoding makes
    each non-ASCII character six to twelve characters of the download's header. What a proxy in
    front of the server does with a header that long was not tried.
  - A form's path may hold any character but a NUL, line breaks and control characters
    included. The export names its file encoded now, so such a path no longer fails it, but
    nothing refuses the path when it is published.
- **A model's answer is only as good as its review.** Through the relay, nothing binds a pasted
  answer to the request it answers, so an answer from another chat or an earlier turn is
  checked and proposed like the right one, and the review's diff is the only defence. A model's
  translation is reviewed only as well as its reviewer reads the language.
- **A form's examples are saved whole, and the last save wins.** Two people changing one
  form's examples at once replace each other's list. The publish runs them against the
  published version and names only what this publish changes, on the thread answering it.
- **Nothing opens the admin in a browser.** It needs a server behind it, and the browser gate
  opens formancy.ai's pages only, so the admin's layout and its requests are checked by hand.
  The Angular builder is measured against the React one part by part now, in the playground
  only, since the admin is React.
- **No spec version is open.** As in 0.4.0, the next construct that changes what a document may
  say costs a version 5, with its migration note and an upgrade for every pinned reader.

## 0.4.0 — 2026-10-09

**The first release since `0.3.0`, and it freezes spec version 4** — with the two survey
types it was opened for, `ranking` and `matrix`, beside the `rating` and `slider` widgets
and the `step`, `mask` and option `image` properties. A document written against version 4
will validate against every future release that speaks it, and no version is open. A reader
pinned to `0.3.0` refuses a version 4 document, loudly: upgrade the readers before the
documents.

Newest first, as it was written. Nothing was published in between, so there is no `0.4.0`
anywhere that means something narrower.

**Fixed: the error summary named fields by their data path.** Unless the host passed `labels`,
both renderers listed a failed submit's problems as "email: required" — the key, as a link's
accessible name — for a field whose document gives it a label. The summary now uses the field's
own label in the form's language, and the key only for a field that has none. The Angular test
had pinned the old text.
**Spec version 4 is frozen.** It holds the `ranking` and `matrix` field types, the `rating`
and `slider` widgets, and the `step`, `mask` and option `image` properties; a document that
validates against it now will validate against every release that speaks it. **No version is
open**: the next construct that changes what a document may say opens version 5. The freeze is
a test as well as a heading — a field type or widget in no version's list fails the spec's
suite, where it used to be taken for the newest version
([0140](docs/decisions/0140-spec-4-freezes-with-the-two-types-it-opened-for.md)).

**Spec 4: `matrix`, a field type.** One question asked of several rows, with the same answers
for each: `rows`, and the field's `options` as the columns. The answer is `{ row: column }`
for each row answered, `{}` untouched, and a required matrix needs every row — a matrix half
answered has not been answered. Both renderers draw a group per row of radios named by column,
so arrow keys move within a row and every answer is reached by role and name; the four form
themes dress the options as they dress radio options. The builder edits the rows with the
options editor, under the words "Rows" and "Add a row" — taken by name, they were offered as a
text box asking for JSON — and the condition editor reads a matrix as answered when any row is
([0139](docs/decisions/0139-a-matrix-answers-one-question-per-row.md)).

**Fixed: a ranking accepted pictures on its options and drew none.** A picture is refused on a
ranking and on a matrix now, as it is in a dropdown.

**Fixed: four themes kept a side when a form was read right to left.** Ten padding and
margin shorthands named a left unlike their right — a tag picker's chips, an error message, a
file row, a repeater legend, a drop cap — and two rules floated left. They are block and
inline longhands and `float: inline-start` now, and the theme check refuses both spellings; it
knew `padding-left` and not `padding: a b c d`. Found by the real-browser gate the first time
a control that borrowed a chip's padding was on screen when the form was mirrored.

**Spec 4: `ranking`, a field type.** Options put in order; the answer is the chosen values
in the order chosen, most preferred first. It starts empty rather than in the options'
written order, because an order nobody chose is not an answer, and `minItems`/`maxItems`
bound how many are ranked ("your top two" is `maxItems: 2`). Both renderers draw it as
two lists of buttons named after their option — move up, move down, take out, rank —
keyboard-first, with focus following the option being moved; there is no drag. The engine
refuses a repeated value, a value nobody offered and a string where an order belongs, on
the server as well. The builder offers it with two starter options, and the condition
editor treats it as a list. A version 3 document carrying one is now refused: the version check
answered "3" for every type newer than 2, so it would have **accepted** a document that
says version 3 and that no version 3 reader can read
([0138](docs/decisions/0138-a-ranking-stores-the-order-chosen.md)).

**The job application template is a wizard.** Its questions are on three pages, each drawn
in the template's layout, so the gallery has a form answered a step at a time; pages hold no
data, so its sample answers and behaviour cases did not change. A gallery card now reads its
languages and its steps from the template rather than printing "3 languages" on every card.

**Fixed: the two renderers drew a paged form with a layout differently, and both wrongly.**
React drew the whole layout on every step, so a later page's questions were on the first —
answerable, and not checked by Next; Angular dropped the layout for any paged form. Both now
draw it a page at a time: each step is the layout holding that page's fields, with no empty
section or tab for a page somebody is not on. The decision is `layoutNodeShows` in
`@formancy/spec`, which both ask
([0137](docs/decisions/0137-a-paged-forms-layout-is-drawn-a-page-at-a-time.md)).

**`@formancy/conformance`: a fixture can name a layout.** `layout` on a fixture and on
`MountOptions`; the validator refuses one the document lacks. A new fixture holds both
renderers to the paragraph above, so **a third-party driver must now pass the layout to its
form** — it failed nowhere before only because no fixture asked.
**formancy.ai/angular-form-builder.** A page for somebody looking for an Angular form builder,
with the Angular starter running in it — the real application, built from the repository and
served at `/angular-form-builder/demo/`, not a recording — the install command, an editor
component, the save-and-reload code, the versions CI runs, and a comparison with SurveyJS
part by part: renderer, visual builder, backend. What it says about SurveyJS is dated and
links SurveyJS's own pages, because it is true on a day and this repository cannot keep it
true. The install command and the snippet are checked against the packages they name
([0136](docs/decisions/0136-the-angular-page-runs-the-starter.md)).

**The Angular starter saves the form being built, and opens on it.** `saved-form.ts` keeps it
in the browser's storage and is the one file to change to keep it on a server; a saved form
that is no longer valid is not opened, since a session refuses one by throwing. The starter is
now built with a relative base, so it can be served from any path, a copy of it included.

**Fixed: the site's footer said "Spec version 2".** It was typed, and stayed at 2 while the spec
reached 4. It is now the version the spec package writes.

**Blocks: a piece of a form saved to use again.** Both builders save the focused field —
usually a group or a repeater — as a block with `b`, and offer blocks in the add palette
beside the field types. A block carries the rules that read only inside it and the words its
labels name; inserting one makes its keys unique (`country` becomes `country2`), renames a
word the form already says differently, and re-roots and renames every rule it carries, so
the canton still shows only for Switzerland — one edit, which undo takes back. A rule reading
a field outside is left behind and the builder says how many. The host keeps blocks: a
builder takes `blocks` and hands back each one saved (`onSaveBlock` in React, `blockSaved`
in Angular), and only a host that binds the list gets the `b` command. The playground starts
with an address block and shares one list between its two builders. Why a copy rather than a
reference, and what a block refuses to carry, is in
[0135](docs/decisions/0135-a-block-is-a-field-with-its-rules.md).

**A tested compatibility matrix.** The lowest and newest versions of React (19.0.0 and the
newest 19), Angular (22.0.0 and the newest 22, with Material at the same version) and Node.js
(22.12.0 and 24) are each a CI run, read from one file, `compatibility.json`, which a test holds
to the ranges the packages declare. The React run now renders a form with that React rather
than only bundling it; the Angular run is new — the packed Angular packages installed into an
Angular project at that version, built by it and run in Chromium. The documentation has a
Compatibility page saying what each run proves and what is not tested
([0134](docs/decisions/0134-the-versions-it-says-are-the-versions-it-runs.md)).

**An Angular starter: `apps/angular-starter`.** An Angular application with the form builder
and the form it builds side by side — `@formancy/builder-angular` editing an expense claim,
and the claim filled in, drawn with Angular Material, re-made whenever the document changes.
Everything a host decides is in three files; its README says how to take it out of the
repository and how to send files to a formancy server
([0133](docs/decisions/0133-the-angular-starter-is-the-builder-and-the-form.md)).

**Angular Material, as a registry: `@formancy/angular/material`.** `provideFormancyMaterial()`
draws text, paragraph, number, date and time in `<mat-form-field>`, a list as the platform's
`<select>` under `matNativeControl`, and ticks and radios as Material's. Everything Material
has no equivalent for — a mask, a typeahead, a rating, a picture on an option, a file — is
drawn by the default control, so nothing disappears. It is held to the same conformance
fixtures as the default controls, axe included. `@angular/material` and `@angular/cdk` are
optional peers, needed only by an application importing `/material`
([0132](docs/decisions/0132-material-draws-what-it-has-an-equivalent-for.md)).

**Fixed: an error summary's link did nothing for a control whose id is on its host.** Both
renderers' `focusControl` now moves focus to the first control inside an element that cannot
take focus — which a design system's checkbox, Material's included, puts the engine's id on.

**An upload can be scanned before it is kept.** Set `FORMANCY_CLAMD_HOST` and every upload's
bytes go to a ClamAV daemon before they are stored: clean is kept, a finding is refused with
its name — which the file field shows as the reason it was not attached — and a scanner that
cannot be reached refuses the file too, with "try again", because configuring a scanner is a
promise that nothing unscanned gets in. A refused file is never in the store and cannot be
claimed by a submission. The adapter speaks clamd's own INSTREAM protocol, so it adds no
dependency; `Scanner` is a port, so any other scanner fits behind it. Measured once against
ClamAV 1.5.4: set `AlertExceedsMax` in `clamd.conf`, or an archive that expands past clamd's
limits is answered clean without being scanned
([0131](docs/decisions/0131-an-upload-is-scanned-before-it-is-kept.md)).

The admin's uploader passes on what the server said when it refuses bytes after they
arrived, rather than "The upload failed (422)".

**Each file is its own upload.** A file field shows every file it is sending — waiting its
turn, uploading with how far it has got, or refused with the uploader's reason — with a way
to cancel it, to try it again, or to dismiss it; the picker stays open while files upload;
attached files can be moved up or down; and an image picked in the session gets a thumbnail.
What happens to each file is `@formancy/core`'s (`fieldUploads`), read by both renderers.
The thumbnail is decoded and drawn on a canvas rather than loaded from an object URL, so it
needs no `blob:` in a page's `img-src`
([0130](docs/decisions/0130-each-file-is-its-own-upload.md)).

**`Uploader` takes `(file, options)`.** `options.field` is the data path a server reads
(`items[].receipt` in any row), `options.signal` is aborted when the person cancels, and
`options.onProgress(sent, total)` draws the bar. An uploader of the file alone still is one;
code that calls an `Uploader` itself has to pass the options. The admin's preview uses all
three: it offered every file against the first file field in the form until the renderer
said which field a file was for, and it now sends the bytes by XHR, because `fetch` cannot
report an upload's progress.

**Fixed: a file finishing after its row moved was attached to another row.** A row that moves
remounts its controls, and the field wrote the finished file to the position it had when the
file was picked — measured, a taxi receipt landed on the hotel row. Uploads now belong to the
form, found by the row's identity, and a finished file goes to its own row wherever it is, or
to none if the row was removed.

The playground's uploader copies the bytes into the tab in pieces and reports each, so its
progress bar is of real work; it kept only a handle on the file on disk before.

**A rule on a field in a repeater row, from the builder.** The logic panel addressed such a
field by its dotted path, `items.note`, which no field has, so every rule written on one was
refused. It is now addressed as the engine scopes it, `items[].note`; the condition may compare
the fields of its own row, offered as "Quantity in this row"; and renaming a row field, the
repeater, or unwrapping a group in the row carries the target, the condition (`item.qty`) and
the editor metadata along — before, renaming a row field succeeded and left every rule in the
row reading its old name, with nothing but a warning at publish. The playground's starter has
one ([0129](docs/decisions/0129-a-row-rule-is-written-in-the-row.md)).

**Fixed: a list compared in a repeater row failed open on a fresh row.** In a row an
untouched list is null, not `[]` as at the top level, so `compileCondition` — exported, and
already accepting `items[].tags` — wrote `"gift" in item.tags`, which throws there; a
`visible` rule then showed the field it was meant to hide. It now writes
`item.tags != null && "gift" in item.tags`. The guide's advice to use `has()` "for a path
inside a group or a row" was wrong for a row, where every key is present and `has()` is
always true; it now says `!= null`, and the table is checked against the engine.

**Every rule in the form, and why a field is hidden now.** Both builders have a rules overview
(`RulesOverview`, `formancy-rules-overview`): every rule grouped under the field or page it is
about, in the form's order, with its condition in words — "Show this field when Country is
Switzerland or (Age is at least 18 and Terms is Yes)" — or as CEL where somebody wrote it by
hand. Given the answers a host's preview holds, and that preview's clock, each rule says what
it does now and why: "Hidden now. Country is Switzerland: no — it is Germany". A rule that
cannot be decided says so and says what that does — a `visible` rule that fails shows the
field it was meant to hide, which is the case nothing on screen explained before. The verdicts
are tested to agree with the engine for the same answers. The playground has a Rules tab fed
from the form pane: change an answer and watch the reason change
([0128](docs/decisions/0128-a-form-says-why-a-field-is-hidden.md)).

**The condition editor nests one level, offers what a field can take, and no longer fails
open.** Both builders' logic panels can write "(A and B) or C": a group of comparisons
inside a condition, joined its own way. The comparisons offered follow the field — before
and after for a date, contains for text, at least and at most for a number, includes for a
list of ticks — and so does the value control: a choice's own options by label, yes or no
for a checkbox, a number or date box. Rebuilding it found four shipped defects, all fixed: a
builder-written `visible` rule on a field inside a group showed its field on every
untouched form (the read into a null group threw, and a rule that throws fails open); so did
a bound on an empty number; a field inside a page was compared at its tree path,
`about.country`, which no field has; and a choice whose value looks like a number was
compared as a number. The editor now guards every read (`has()`, `!= null`, a length for a
list), and the draft and every edit to it live in `builder-core`, so the two builders cannot
disagree. **Rules written by an earlier builder keep their expression** until written again;
the logic documentation's table shows how to recognise an unguarded one
([0127](docs/decisions/0127-a-condition-nests-one-level.md)).

**Choices with pictures** (spec version 4). An option on a radio group or a set of checkboxes
can carry `image: { src, alt? }`, drawn inside the option's label so pressing the picture
chooses it and its text alternative joins the option's name. The answer is still the option's
value. A picture on a dropdown or a tag picker would draw nothing, so the validator refuses
it and the builder does not offer it — both builders' choice editors offer a picture address
and a description exactly where one can be shown. A picture comes from an `https://` address,
a path on the showing site, or the picture itself as a `data:image/` address; one from another
site tells that site who opened the form, and the schema says so. The playground's delivery
options have pictures, every theme draws them, and a picture changed between versions diffs as
compatible ([0126](docs/decisions/0126-an-option-may-carry-a-picture.md)).

**A list whose contents are wrong is no longer also an "unknown property".** An option value
one character too long also reported *Unknown property "options". Check the spelling* — ajv
calls a property unevaluated when the branch declaring it fails. The structural half now
treats a property whose contents failed as already judged, so the author sees the one real
problem. And the rule vocabulary moved from `types.ts` to `rules.ts`; the exports are
unchanged.

**Input masks** (spec version 4). A `text` field can carry `mask`: `9` takes a digit, `a` a
letter, `*` either, and any other character is written by the control — `(999) 999-9999`.
**The answer holds only what was typed**, so it stores `5551234567`, and restyling the mask
never orphans a stored answer. The engine refuses an answer that does not fill the mask with
the code `mask`, so a payload posted straight at the server is held to it too. Where a typed,
deleted or pasted character lands is one function in `@formancy/spec`, `editMasked`, which
both renderers call: the caret stays where you type, backspace after a bracket deletes the
digit before it, and a pasted `+41 79 123 45 67` is read as nine digits rather than as the
`41` the mask writes plus seven. The builder offers `mask` on text fields in English,
German and French, the playground's starter has a masked phone number, and `diffSchemas`
treats a mask added or changed as a tightening
([0125](docs/decisions/0125-a-mask-stores-what-was-typed.md)). To make room for the rule,
`validate.ts` gave its ajv half to `structural-errors.ts` and left the size allow-list.

**A theme preset can be brought back.** The theme editor's download was a file you could keep
and never carry on editing. That CSS patch is now the preset: **Import CSS** reads it back
and the editor opens where it was left. It is read by the browser and filtered by the same
rule the editor discovers tokens by, so it can set exactly what the editor offers — and what
it cannot apply is said rather than dropped: a token the theme does not declare, another
theme's tokens, or a declaration on `:root` that the theme's own root would override before
it reached a control. An import replaces the edits in progress. Nothing persists, as before:
the file is the preset ([0124](docs/decisions/0124-a-theme-preset-is-the-patch-read-back.md)).

**The builder reads right to left, and a bundler can no longer quietly undo it.** Verifying
the builders under `dir="rtl"` found four things. The drag surface measured the pointer from
the left, so a field aimed at the right of another in an Arabic or Hebrew form landed on its
left; `arrangeDrop` now takes the `direction` the browser computed, and both surfaces pass
it. The bar that marks a selected tree node, the active navigation item, the active
typeahead option (Paper) and all four drop indicators is an inset `box-shadow`, which CSS
cannot write logically, and stayed on the left; each now has a `:dir(rtl)` pair. The source
check that keeps the themes in reading order never read `workbench.css` — it kept only the
stylesheets that style a form — and its `background-position` case stopped removing `:dir()`
rules once a stylesheet had two; both fixed, and it now checks inset bars per rule. And with
every source check green, Chromium still drew the bar on the left: **Vite's default CSS
target had Lightning CSS rewrite every `:dir(rtl)` as `:is(:lang(ar), :lang(he), …)`**, which
follows a page's language rather than its direction. The site and playground now build for
`CSS_TARGET` (Chrome 120, Firefox 113, Safari 16.4), the browser gate fails on the rewrite in
what they serve, and **a host bundling the themes needs the same target** — the themes
README says how ([0123](docs/decisions/0123-the-builder-reads-right-to-left.md)).

**Why the validator refused an edit, in the author's language.** The refusal an author meets
most — *Another field already uses the key "email"* — came from the validator as one English
string, inside a builder that otherwise spoke German, and translating it would have meant
matching the English. Every validator error now carries a `code` and the `values` its
sentence names beside its unchanged English `message`: `{ path, message, code, values }`.
The English for every code is `SCHEMA_ERRORS` in `@formancy/spec`; German and French are
`SCHEMA_ERRORS_DE` and `SCHEMA_ERRORS_FR` in `@formancy/builder-core`, which a language
carries as `errors` (`createBuilderText({ …, errors })`), and a session's refusals are said
through `text.error`. The server's 422 for an invalid schema and the MCP tools return the
two new fields too — additive, nothing that read `message` reads anything different. The
compiler checks every validator call against the placeholders of its sentence, so a value
a sentence names cannot be forgotten and shown as `{key}`
([0122](docs/decisions/0122-a-validator-error-has-a-code.md)). The Angular getting-started
page still said a property's title stays English, a release after it stopped; it shows the
whole language now.

**§9.3's figure for `@formancy/spec` was 5.2 kB short.** It said 14.0 kB "for the whole
barrel", and the guard behind it agreed, because both measured `dist/index.mjs` alone —
while the barrel imports a chunk it shares with `/validate`. Found when the validator's
sentences moved into that chunk and the figure did not move. The guard now follows the
barrel's imports, and the figure is 21.6 kB, of which the sentences are about 2.4.

**Property labels and field type names in the author's language.** A German builder's
panel still said "Required", "Minimum length" and "Single-line text": those are the spec's
JSON Schema's words, which the reference documentation reads too, and they had stayed
English to keep one source. They still live in the schema, in English — and German and
French translations sit beside it, keyed by that English, in `SCHEMA_WORDS_DE` and
`SCHEMA_WORDS_FR`. A language carries them (`createBuilderText({ …, schema })`) and the
property panels, the palette, the locked-types note and the label a new field starts with
all read them; a German author's new field is labelled "Einzeiliger Text" now, not
"Single-line text". The set of texts is derived from the schema, so rewording a description
there fails `schema-words.test.ts` until both translations follow, rather than drifting
back to English unseen ([0121](docs/decisions/0121-the-specs-words-are-translated-beside-it.md)).

**The builder speaks French.** `BUILDER_MESSAGES_FR` ships complete beside German, held to
the same rules by `messages.test.ts` — every message English has, the same placeholders,
nothing empty — and the playground's Language switch now gives a French builder as well as
French form text. Written in the register French software uses, the polite imperative,
with French spacing before `:` `;` `?` and inside « ». French counts 0 and 1 alike —
"0 champ" — which `Intl.PluralRules` knows and a test pins, because a test for `=== 1`
would have said "0 champs" ([0114](docs/decisions/0114-the-builder-speaks-the-authors-language.md)).

**Every surface of both builders speaks the author's language.** The translations, prompt
and scenario panes and the drop surface over the rendered form were the last; each read
the catalogue now, and the three decisions both builders had still written by hand are
`builder-core`'s: what a drop on the form does and says (`arrangeDropAndSay` — a wrap now
names both items rather than "them"), what the prompt pane's live region says
(`proposalStatus` — "1 change, none of which affect" is "1 change, which does not affect"),
and the scenario panel's (`scenarioStatus` — "1 of 3 do not hold" is "1 of 3 does not
hold"). The playground's Language switch changes the builder as well as the form: choose
Deutsch and both builders are German
([0120](docs/decisions/0120-a-sessions-language-is-fixed-for-its-lifetime.md)). A session's
language is fixed for its lifetime, as an engine's locale is, so the switch opens the same
text again — and drops the undo history, which is the cost.

What stays English, deliberately: a property's title and description, which are the spec's
JSON Schema's words; a validator's or parser's message, which is its package's; and the
problems the model is told, which the prompt pane shows as they were told. The pseudo-
language check now knows a document's word with the punctuation a renderer set beside it
in one text node — Angular's `: Gone`, which React renders as two.

**"Every refusal a session issues" was not every refusal.** The change that moved the
builder's words into a catalogue said so, and four were still English in `session.ts` —
removing the default language, extracting a property that is not text, and two about
layout settings — while a rename a rule could not follow set an English clause into a
German refusal. They are in the catalogue now, and
`apps/docs/src/builder-sentences.test.ts` reads every string in `builder-core` through
the TypeScript compiler and names any that reads as a sentence, so the next one fails the
build wherever it is written
([0119](docs/decisions/0119-a-sentence-in-builder-core-comes-from-the-catalogue.md)).

**An uploaded file that is not a translation file said "file.messages is not iterable".**
`importCatalogue` threw on it, and both builders showed the exception's text to a
translator as the reason. It refuses in words now — and both translation panes had been
dropping every outcome `importCatalogue` returned, so a refusal would have been a
silent no-op after an upload. They show it; a file that is not JSON says so in the
builder's words rather than the parser's. The translation commands moved from
`session.ts` to `translation.ts`, and the orphan list stopped walking the document a
second way.

**The logic panel speaks the author's language in both builders.** What a rule does, the
comparisons, the join, the numbered labels and every button come from the catalogue;
the rule kinds and operators through `ruleKindLabel`, `ruleKindHint` and
`operatorLabel`, which read the same ids `RULE_KIND_CHOICES` and `OPERATORS` take their
English from, and the numbering — "Field", or "Field 2" once there are two — through
`comparisonLabel`, which both panels had written by hand
([0114](docs/decisions/0114-the-builder-speaks-the-authors-language.md)).

**A rule's remove button said "Remove the visible rule on canton"**: `visible` is the
format's id for the kind, not a word in any language a builder speaks. It names the rule
by what it does now — "Remove the rule “Show this field when” on canton" — in both
builders. A host or test that looked for the old name finds the new one. The check and
calculation boxes show their examples in the session's language, and the Angular panel
shows them at all.

**The property editors speak the author's language, and the two options editors are one
shape.** The panels are generated from the spec's JSON Schema, so most of what they show
is the schema's own words; what is the builder's is in the choices and columns editors and
in what the layout panel calls a node. Those now come from the catalogue, handed to each
editor by its panel rather than found ambiently, because the language belongs to one
session and two builders on a page can speak two
([0118](docs/decisions/0118-an-editor-is-handed-its-language.md)). Used on their own,
`OptionsEditor` and `ColumnsEditor` take a `text` and default to English, so nothing
changes for a caller that passes none.

**The Angular options editor named each choice's box "Label"** — the same name as the
panel's own Label for the field, so a screen reader asked for "Label" could not tell
which. It is "Choice label", as in React, with the label before the value, the React
editor's words for an empty list, and the same parts: the workbench theme, written
against the React editor, left the Angular one unstyled. "Add a choice" and the layout
panel's heading are decided once in `builder-core` (`nextChoice`,
`layoutPropertyHeading`); the new choice's label is written into the document in the
author's language.

**The arrangement pane offers the same things in both builders, and says them in the
author's language.** Reading the two panes side by side to move their words into the
catalogue found that they did not offer the same things for one document
([0117](docs/decisions/0117-the-arrangement-pane-offers-the-same-in-both-builders.md)):

- **The Angular pane could not place a field.** It listed the fields the arrangement
  leaves out under "Not in this arrangement" and offered three containers when asked to
  add something — the mistake the heading pointed at was one it gave no way to fix. It
  had no code in its palette, nothing to say about a form with no arrangement, and
  dialogs that only Cancel could close. It has all four now.
- **The React pane announced a drop as "Moved."** without saying what; it names it now.
- The wrap dialog had two names; both builders ask "What should go beside Email in a
  row?".

What the palette offers, what a new node is, what may be wrapped with what, and every
sentence a command produces now come from `builder-core` (`arrangement.ts`), and both
panes render them. Adding is its own component in both builders, which takes the React pane
off the size allow-list.

**German put a node in the wrong case.** "Abschnitt mit eine Zeile": after *mit* German
takes the dative, and the first catalogue used one form for a node in a list and a node on
its own. The list forms are dative now ("einer Zeile") and a node about to be added has its
own ("eine Zeile"). English "a tabs" is "a set of tabs". The German catalogue moved to its
own file, `messages-de.ts`.

**The structure tree speaks the author's language, in both builders — and saying it once
found three things both builders said wrong.** Every command on the tree is announced in
a live region, and for somebody building by keyboard with a screen reader that sentence is
the only evidence of what happened. Both builders worked the sentences out by hand from
the same copied logic, and moving them into `@formancy/builder-core` (`spoken.ts`) to
translate them once showed the copies had been wrong together
([0116](docs/decisions/0116-what-a-builder-says-is-decided-once.md)):

- **A drag named the wrong field.** Dragging Customer onto City announced "Moved City." —
  the drop handler's own argument, the row under the pointer.
- **Unwrapping a group in a form with pages called it a page**: "Removed the page Billing
  address. Its 2 questions are on Details now."
- "Added Page 1, holding the 1 fields that **were** at the top level" — the count was
  pluralised by hand and the verb was not. Likewise "Signature need a later spec
  version", and the locked types are now joined "A and B" rather than "A, B".

Everything the tree shows — its name, the empty state, both dialogs, the locked-types
note, the legend, every announcement — now comes from the session's language. The legend's
key names are translated (`Entf`, `Strg`) and its letters are not, because they are
bindings. `label` on `FormancyBuilder` in both packages defaults to the session's words
instead of an English literal. The Angular builder reads its words through a pure pipe,
`'tree.empty' | builderText: text()`, memoised on its arguments.

`builder-core` also publishes `pseudoLanguage()` and `untranslated()`: every message
marked, and whatever on screen is outside the marks and not the document's own words,
named. Each builder's tree is walked through every state it can show and held to that —
one judgement for both, so they cannot disagree about what counts as English left behind.
The other panes still word their own text and move next.

**`@formancy/builder-angular` logged two lines to the console on every ↓ keypress**
in its structure tree — `PROBE before …` and `PROBE after …`, a debugging probe left
in the key handler since the package was introduced, and so in 0.3.0.
An application embedding the builder had its console filled with somebody else's
diagnostics, and nothing could notice: the tests assert on the DOM and the browser gate
collects page errors, not log lines. The probe is gone, and
`apps/docs/src/console.test.ts` now refuses any reference to `console` in a published
package somebody imports — a library's console is its host's
([0115](docs/decisions/0115-a-library-writes-nothing-to-its-hosts-console.md)).

Looking at the one package allowed to write found a wrong statement in the regulatory
set: hazard C3 said the server emitted "no output of any kind". It has no request log,
which is what the integration test asserts — but its three background workers print a
failed pass's error to standard error, unredacted, and a Drizzle query error carries
the query's parameters. C3 and the SOUP declaration now say so.

**The builder can speak the author's language — the core of it, in this change.** Both
builders were English and written inline, and so was `@formancy/builder-core`: every
refusal a session issues, the move palette's "Section with A and B, between C and D", the
label a new field starts with. A German team building a German form read all of it in
English, and the React and Angular builders each held their own copy of the words, which
is two implementations of one decision with nothing to notice when they part
([0114](docs/decisions/0114-the-builder-speaks-the-authors-language.md)).

`builder-core` now has one catalogue, English and a complete German, and
`createBuilderText({ locale, messages })` returns the function a builder calls for every
word. `createBuilderSession(document, { text })` refuses in that language and exposes it
as `session.text`; `describeTarget`, `describeLayoutTarget`, `flattenLayout`,
`describeLayoutNode` and `newFieldOfType` take it and default to English, so a caller that
never asks for a language sees no change. Both builders already pass `session.text`
wherever they call those, so a German session's refusals, move targets, layout names and
starter labels reach the screen in German. **The builders' own buttons and headings are
still English** — they move next, and until then a German builder is half German.

- **Whole sentences per noun, not a noun in a template**, because "Empty {kind}" has no
  correct German: "Leerer Abschnitt", "Leere Zeile".
- **`Intl` decides plurals and lists.** The old joiner was `', '` plus a final `" and "`
  — English grammar in code, with the one word nobody could translate.
- **A locale the runtime has no data for is English**, not the machine's: measured, `xx`
  resolved to `gsw-CH` on a Swiss machine, and one document's layout tree joined "A und
  B" there and "A and B" in CI.
- **A missing placeholder stays visible** — "No field at {path}." rather than a sentence
  that hides that a value never came.
- `RULE_KIND_CHOICES` and `OPERATORS` read their English from the catalogue instead of
  holding a second copy; a rule kind with no message does not compile.

`builder-core` is the first isomorphic package to use ECMA-402, and the SOUP declaration's
required environment says so. Navigation moved from `session.ts` to `navigate.ts` on the
way, and the file's size ceiling went down with it.

**Right to left was true by accident, and now something fails when it stops being
true.** Every shipped theme had zero physical directional properties and twenty to
twenty-nine logical ones — not because anybody decided it, but because the person
writing them reached for `padding-inline-start` out of habit. A fact that holds by
habit holds until somebody types `padding-left` because that is what their fingers do,
and then an Arabic or Hebrew form has its labels, its error marks and its repeater
controls on the wrong side of the control they belong to. This product ships no layout
of its own, so a theme's stylesheet is the whole of the answer.

`apps/docs/src/themes.test.ts` refuses a stylesheet that names a side — nine properties
by name — with a guard on the guard, because an assertion of absence is satisfied by a
theme that positions nothing.

**And looking for the guard found the defect it had been told to ignore.** The first
version of the rule excluded `background-position`, on the grounds that it takes a side
as a *value* and the pattern would have to understand the difference. All four themes
that draw an icon did exactly this:

```css
background-position: right 0.75rem center;
padding-inline-end: 2.5rem;
```

The padding moves with the reading order and the icon does not, so the two part company
and the icon lands **on top of** the text. CSS has no logical `background-position`, so
the side is named twice now — `:dir(rtl)` on the control rather than an `[dir='rtl']`
ancestor, because direction is inherited and a form inside a right-to-left page with no
attribute of its own would be missed. The guard checks each side named outside a
`:dir()` rule has its opposite inside one.

**It is held by a source check and by nothing else, and that is said rather than
implied.** Those rules live inside `@supports (-webkit-touch-callout: none)` — iOS
WebKit alone, because mobile Safari draws no icon while Chromium and Firefox do — so
the browser gate runs an engine that never applies them.

The browser gate holds a different and narrower claim: the rendered form responds to
`dir`, none of its own layout stays pinned, and nothing overflows once mirrored. Its
wording says so, because the first version of it claimed to hold the themes and did
not — pinning a side in all four left it green, while pinning one in the application's
own stylesheet reddened it and named the three elements that stopped flipping. The four
asymmetries it measures come from the renderer and the user-agent stylesheet
([0113](docs/decisions/0113-a-theme-is-written-in-reading-order.md), and
`SAFETY-ANALYSIS.md` D4d).

**The MCP server now says what each tool will do, answers in structure, and ships the
order of operations.** Four things, three of which were wrong rather than merely absent.

**Every tool carries annotations.** They are the only thing a client has to decide
whether a call needs a person's agreement, and without them a tool defaults to
`readOnlyHint: false`, `destructiveHint: true`, `openWorldHint: true` — so this server's
local checks, which need no server and no credentials and change nothing anywhere, were
every one of them advertised as potentially destructive calls into an open world. A host
that auto-approves read-only tools and asks about the rest could not tell `validate_form`
from `publish_form`, so it either asked about everything or asked about nothing. Now:
`describe_spec`, `validate_form`, `diff_forms` and `check_scenarios` declare themselves
read-only and closed-world; `publish_form` declares that it writes, that it is **not**
destructive — a published version is immutable, so a publish adds rather than overwrites
— and that it is **not** idempotent, since publishing twice makes two versions.

**Every answer carries its structure beside the prose.** It used to be a sentence with
JSON glued to the end, so a client wanting the data had to find the blank line and parse
what came after. One envelope for all nine tools rather than a schema each — whether it
worked, a sentence to read, the part to act on — because nine schemas would be nine
places for `data` to drift from what the tool returns. Refusals are structured too: a
refusal is the answer a client most needs to act on, and one arriving as prose alone
makes that a reading-comprehension problem.

**The server reported version `0.1.0` while the package was on 0.3.0.** A wrong
statement in the one field a client uses to tell two installations apart, and exactly the
hand-written number this repository keeps finding stale. It comes from the manifest now.

**And three prompts, which is MCP's own answer to a skill pack.** `build_a_form`,
`change_a_form` and `embed_a_form`, named for what somebody is doing rather than for the
tools they use, and each giving the **order** — which is most of the value. Building
calls `describe_spec` first, because a model that writes the document first has already
invented `type: "email"`; its scenarios come last and are written from the description
rather than from the rules just written, or they agree with whatever those rules happen
to say. Changing goes `get_form` → edit → `propose_form_edit` → show the person →
publish *with the hash*, never straight to publish. Embedding answers for one framework
and not both, because a prompt that lists the alternative makes the model choose again
having just been told. They ship with the server, so they arrive with the connection
rather than being documentation somebody has to find and paste.

Twelve mutations, each watched to redden its own case. One of them caught a case passing
for the wrong reason: the test for "publish with the hash" asked whether `basedOn`
appeared anywhere in the prompt, and removing the instruction left the word in an earlier
sentence. It now looks for the two in one line
([0112](docs/decisions/0112-the-mcp-server-says-what-its-tools-do.md)).

**And a panel that says which example stopped holding.** The decision above published the runner and
said plainly what it did not do; this is that half. Both builders carry a scenario panel
now — `ScenarioPane` in React, `FormancyScenarioPane` in Angular — which reruns the
examples after every edit and **names** what broke rather than counting it. "3 of 5
fail" is a number somebody reads once; "Stopped holding: Switzerland asks for a canton"
is a sentence that gets acted on.

**The scenarios are the host's**, arriving as a prop and leaving through a callback,
exactly as the model and the uploader do. Not in the form document: that would put test
data in every published, immutable version, add a section every renderer has to ignore,
and break the reader contract for spec 1 to 3. Not on the server either, because the
check is worth most *before* a server exists — an agent checking a form it has just
written has none. A host keeping them in a `.scenarios.json` beside the form gets a CI
gate out of the same file, which is the shape the starter templates have always had.

Three rules decide what a regression is, each one a way a panel stops being read: a form
that **arrives** with failing scenarios has not regressed, a **new** scenario that fails
is not a regression, and **repairs are reported too**, because a panel that only ever
delivers bad news is one people learn to ignore. They live in `@formancy/builder-core`,
so the two builders cannot tell two people different things about one edit.

**A ninth MCP tool, `check_scenarios`.** Local, no server. An agent writes a rule from a
sentence, and an example is the one thing that catches it writing the opposite rule. It
**refuses an empty set** rather than answering that all nought scenarios hold — true,
and the single most misleading sentence it could give an agent about to publish.

**The playground shows it**, with five scenarios beside the starter, each pinning a rule
that compiles whichever way round it is written. A test drives it through the whole
application: the five hold, a field is deleted in the builder's own tree, and the panel
names the example that stopped holding.

Two things the work turned up and the records keep. **The panes needed an
`initialValue`** — a document with required fields is invalid before a scenario has set
anything, so every scenario against the real starter reported the same six `required`
errors and none was about the rule it was for; pointing the pane at a three-field form
would never have shown that. And **deleting the field a rule reads is refused**, which
reads like a limitation and is the opposite: the builder will not leave a condition
pointing at nothing, so the edit that breaks a scenario in the test is one the builder
is perfectly happy with — the honest case, since the dangerous edits are the ones
nothing else objects to.

Eleven mutations, each watched to redden its own case. A twelfth reddened nothing and
found a branch that could not change an answer, which was deleted rather than tested.
The playground's Monaco mock became writable in the process: it was read-only, so it
silently did nothing the moment a case tried to write, and the first version of the
scenario case passed against an unedited form
([0111](docs/decisions/0111-a-scenario-panel-names-what-stopped-holding.md)).

**A form can be checked against examples now, by anybody.** A condition type-checks and
is still the wrong business rule: `visible: leaveType == 'other'` and
`visible: leaveType != 'other'` are both valid CEL, both compile, both satisfy every
gate here — and one of them asks a question nobody should be asked. The difference is
not in the document; it is between the document and what somebody meant, and no amount
of checking the document can see it.

An example with its answer written down can. This repository has had those since the
starter templates shipped — `*.scenarios.json` beside each form — and **the runner
lived inside one test file**, as an interface and twenty lines of `expect`. So the
product's own answer to "your condition type-checks and is still wrong" was a private
helper: not available to a form author, not to a consumer's CI, not to an agent about to
publish.

`runScenarios` is in `@formancy/core` now. It **reports rather than asserts**, because
the caller is sometimes a test and sometimes a panel, and a panel cannot be built out of
`expect` — a failure says *"otherReason: expected to be hidden, and it is visible"*
rather than that something failed. It runs the real engine in the mode asked for, which
matters: `server` is what the publish gate and the submission endpoint run, and a
scenario that passes in one mode and fails in the other is the client/server drift this
product exists to prevent. A scenario can pin validity, error codes, visibility, values
and **absence** — four rather than two, because validity alone cannot tell a cleared
branch from one that was never filled, which is the whole of `clearOnHide`. A scenario
naming a path the form does not have **fails**, rather than quietly checking nothing,
which is how a renamed field leaves its scenarios behind.

The eighteen starter templates stopped having their own runner and go through this one,
which is both the migration and the proof: about ninety scenarios that passed before
pass after.

**`@formancy/core` is now over its byte budget — 18.7 kB against a stated 18 — and that
is reported rather than quietly raised.** A browser rendering a form never runs a
scenario, so the obvious fix was a second entry point; it was tried and reverted,
because `tsdown` code-splits a two-entry build and `dist/index.mjs` then measures 2.8 kB
of re-exports. A measurement that improves because the build changed shape is worse than
a number over budget. The fix is to measure an entry point's dependency closure rather
than one file, which is a change to the guard and not to the code.

Six mutations, each watched to redden its own case. A seventh reddened nothing and found
a defensive copy guarding against something the value store already prevents — it writes
immutably — so the copy was deleted rather than tested. And the bundle guard had to be
rewritten: it carried one regular expression per package including whether that row's
figure was in bold, so a number going over budget and gaining a `**` made it report "no
figure for @formancy/core in §9.3" — true about its own pattern, false about the
document. It reads the table row now
([0110](docs/decisions/0110-a-form-is-checked-against-examples.md)).

**What is not here**: saving a scenario in a builder, rerunning it after an edit and
showing which ones stopped holding. That is the half somebody touches, and this is the
part both builders and an MCP tool have to agree about, in the one place they can share
it.

**A model's edit is now shown before it lands, in both builders and through MCP.**
`authorForm` checks an answer as hard as anything here checks anything — parsed,
validated against the spec's own JSON Schema, compiled by the real engine, every
expression type-checked, and the model told what was wrong and asked again. Then the
React pane applied it.

**Valid is not the same as wanted.** A document passes every one of those checks with
the condition inverted that somebody asked to loosen, a field renamed whose answers are
already in a database, or an option withdrawn that submissions already carry. Undo was
the answer, and undo is the wrong shape: it puts a document back *after* the change has
been read, previewed, and — in a shared session — published by somebody else in another
tab.

So: propose, show what it does, decide. The change list is `diffSchemas`, the same
function the publish check, draft migration and the consumer CI gate read — one thing
decides what changed rather than a review screen holding a second opinion. It is also
why this follows the diff work in the same release: until that landed, the review screen
for "the model rewrote your options and three rules" would have been an empty list.

**`PromptPane` changed behaviour, and it is published.** An integrator who mounted it
gets a review step they did not ask for. The `ask` prop, the attempts and the refusal
reporting are unchanged; what is new is that nothing reaches the document until somebody
presses the button, and that a proposal written against a form which has since changed
is **refused** rather than applied over the change — a model answers with the whole
document, so applying it would silently discard whatever was edited in between. Refused
rather than merged: there is no three-way merge here and inventing one would be guessing
at which edit wins.

**Angular has a prompt pane at last.** It had none. `FormancyPromptPane` is the same
feature in Angular's idiom — signals, zoneless, `OnPush` — over the same three functions
in `@formancy/builder-core`, so the two builders cannot disagree about what counts as a
change, when a proposal has gone stale, or whether an edit costs the answers already
collected. The layering guard in `apps/docs` now pairs the two panes instead of excusing
React's as one-sided.

**A new MCP tool, and a safer publish.** `propose_form_edit` fetches the published form,
diffs the edit against it, and answers with the change list and a `basedOn` hash —
publishing nothing. `publish_form` takes that hash and refuses when the server has moved
on. This is the mistake an agent makes that nobody sees until the form is wrong: a
document is the *whole* form, so publishing an edit based on an older version discards
whatever somebody published in between, and the publish succeeds so nothing reports it.
`basedOn` is optional, because a form being created for the first time has nothing to be
based on — so the unsafe path still exists and the tool's description is what points at
the safe one.

**And the playground shows it.** Neither pane was mounted by any application, so the
React one was a feature in a package and nowhere a visitor could reach — the
documented-and-inert failure this repository has shipped once. The playground now
supplies a stand-in model exactly as it supplies a stand-in camera: the person plays the
model through a prompt, and everything after the answer is real. A test drives the whole
thing through the application — the model answers, the structure tree does not change,
the person presses apply, the tree changes.

Sixteen mutations, each watched to redden its own cases: five on the core rules, six
across the two panes, five on the MCP tools. One guard had to be rewritten rather than
updated — the layering test encoded "the prompt pane is React-only" twice, so a fact
that changed left a guard insisting the old prose stay; it now derives both directions
([0109](docs/decisions/0109-an-ai-edit-is-reviewed-before-it-lands.md)).

**Two different forms used to diff to "nothing changed".** `diffSchemas` compared a
field's identity, its type and its `required` flag — and nothing else. An option
withdrawn from a radio, a `maxLength` halved, a `pattern` added, a `visible` rule
added or rewritten, a message catalogue rewritten, a locale added, a layout
rearranged, a field relabelled, the form's own title or id changed: every one of them
produced an **empty list**.

That is worse than a wrong severity. Four readers trust this function — draft
migration, the builder's *what changed before you publish* view, export column
unioning and the consumer CI compatibility gate — and an empty answer tells all four
that nothing happened. A draft rebinds silently against a form that now rejects it; a
publish review shows an empty list and somebody approves it. The option case loses
data outright: a submission holding `"post"` against a radio that no longer offers it
carries a value outside the document's own vocabulary, and the function whose job is
to say so said nothing.

**Every area now has a comparator, and the severity answers only the second question.**
*What changed* is the length of the list; *what it costs the data* is the severity. So
`compatible` carries real weight now — a rewritten translation, a relabelled option
and a rearranged layout are changes, are reported, and cost the stored answers
nothing. The new kinds are `field.optionRemoved` (lossy — the stored value is no
longer one the document defines), `field.optionAdded`, `field.optionRelabelled`,
`field.constraintTightened` (lossy), `field.constraintRelaxed`, `field.relabelled`,
`rule.added`, `rule.removed`, `rule.changed` (all lossy — `visible` with `clearOnHide`
decides whether an answer is kept at all), `text.changed`, `layout.changed`,
`document.relabelled` and `document.identityChanged`.

**And two backstops, which are the decision rather than the tidying-up.** A field
property with no comparator is `field.changed`; a top-level section with no comparator
is `document.changed`. Both `lossy`, because a change nobody examined must not be
called harmless — `clearOnHide` is the example that settles it, since it decides
whether a hidden field's answer survives and nothing compares it by name. They are
also the part that survives the format growing: a section added to `FormSchema` and
forgotten is reported rather than ignored. A test asserts that **no** edit in the
suite's table reaches either backstop, without which one catch-all would satisfy
"never silent" while classifying nothing.

**A declared rename now carries its rules along.** `renamedFrom` promises a rename
costs the data nothing, and the builder rewrites the expressions that referenced the
old path in the same edit — so the first version of the rule comparator reported the
rewritten expression as a rule that "says something else now", and the promise held
for the fields while breaking on their logic. Caught by `builder-core`'s own test, not
by this package's. The before-side is now read as though the renames had happened, by
textual substitution on path boundaries: `@formancy/spec` is below
`@formancy/expressions` in the layering and carries no CEL parser, and what makes that
safe is the direction — a substitution that is wrong produces an expression that does
not match, so the rule is reported as changed. Only an exact match is read as "this
followed a renamed field".

**What an integrator will notice.** Nothing is newly refused: only `breaking` makes a
draft read-only, and nothing new is breaking. What changes is that a draft resumed
against a version where only a rule, an option or a bound moved now rebinds **with a
migration report** where it used to rebind in silence — because the diff used to report
no change at all for those. Same data, same rebinding, and somebody is now told. The
same applies to `staleVersionPolicy: acceptCompatible`, which sees those versions as
lossy rather than as identical.

**Thirteen mutations, each watched to redden its own cases.** A fourteenth reddened
nothing and found dead code: a branch for a constraint arriving where there was none,
already answered by the check beneath it. Deleted rather than tested, which is what a
mutation that changes nothing means. One case had to be rewritten after a mutation
left it green — a changed `pattern` must count as stricter, and written with a new
pattern that sorts *before* the old one the generic comparison reached the same answer
by accident.

`@formancy/spec`'s barrel grew 4.3 kB brotli, from 9.7 to 14.0, recorded in arc42 §9.3
with the reason and with what the `exports` map does and does not do about it.
`diff.ts` split into `diff-fields.ts`, `diff-rules.ts` and the orchestration when the
size budget refused the additions at 694 lines
([0108](docs/decisions/0108-the-diff-reports-everything-that-changed.md), and
`SAFETY-ANALYSIS.md` E3, which described this failure as a residual and now describes
it as one that happened).

**A form shown in German asked its questions under English headings.** Reported from the
templates gallery: the HR onboarding template chosen in German rendered German field
labels under **Employee** and **Work setup**. Nothing was wrong with the document — the
section carries `label: { "$t": "section.1" }` and the German catalogue carries
`"section.1": "Mitarbeitende Person"`. Both renderers handed `resolveText` the
document's `defaultLocale` instead of the engine's, at every call site belonging to the
*arrangement* rather than to a field: section headings, group labels, a tab strip's
name, a code block's label. Three such sites in `@formancy/angular`, one in
`@formancy/react`. Field labels come through the engine and were right.

Measured across the starter collection: **every template in it** has at least one translated section heading, so every one of them rendered its headings in English in both German and French.

That is what let it survive. A form entirely in one language announces itself and a
reader who cannot read it stops; a form translated everywhere **except** its headings
looks finished, so the reader proceeds — and a heading is what scopes the questions
under it. `engine.locale()` already existed for this class of mistake, with a docblock
saying so; these call sites were never moved over.

**The suite could not have found it, and now can.** `MountOptions.locale` existed on the
driver interface, documented as something a driver "may ignore" — and both drivers
ignored it, never passing it to the engine. So no fixture could run in another language
and none did: the one i18n fixture is named *"renders in the default locale"*, with an
unused German catalogue sitting in it. Mounted in the default locale, a form in which
nothing is translated looks exactly like one in which everything is. A fixture may now
name its `locale`, both drivers honour it and resolve accessible names in it, and
`translated-mounted-locale.json` runs a conditional form in German under every driver.
`validateFixture` refuses a `locale` the document has no catalogue for, because the
fallback would make such a case pass against the source language.

**The first attempt at that gate asserted nothing, and the reason is worth keeping.**
Every lookup in the suite is by accessible name and the driver resolves that name
itself, so a driver that drops the locale mounts an English form *and* looks up English
names — it agrees with itself and passes. Reverting each driver's forwarding reddened
nothing. The fixture is a gate on the *renderer*, which is the shape a third-party
renderer would have; each driver now has a case of its own that mounts in German and
reads the German string **off the document** rather than through the driver. Five
mutations in all, each watched to redden exactly its own case, plus the two renderer
tests observed failing before the fix
([0107](docs/decisions/0107-layout-text-is-read-in-the-engines-locale.md), and
`SAFETY-ANALYSIS.md` D9).

**The site is one product again, because its second page was not.** `/templates/`
shipped with a design language of its own: a `#f6f8f3` ground and `color-scheme: light`
inside a dark site, `Inter` as its first font family — **loaded nowhere in this
repository**, so it was rendering in whatever face the visitor's machine happened to
have — `Georgia` where the site loads Fraunces, a violet of its own where the site's
violet and teal *mean* the browser and the server, pixels where the site is in rem, and
its own header, brand mark, navigation and footer. Reported as "the templates page does
not fit the style at all".

The fix is one shell rather than matching numbers. `apps/site/src/shell.css` holds the
tokens, the type scale and the backdrop; `apps/site/src/chrome.tsx` holds the bar, the
footer and the mark, and both pages render them. Copying the values across would have
made the two pages agree once; a component they both render makes them unable to
disagree, which is the question CLAUDE.md asks of any duplication. The navigation is one
list, so a third page joins every page's bar by existing, and the place it could be
forgotten no longer exists. `template-gallery.css` now contains **no colours at all** —
every one is a token ([0106](docs/decisions/0106-one-shell-for-every-page-of-the-site.md)).

A product whose whole argument is that your design system owns the markup cannot ship
two design systems of its own. That is why this is a changelog entry and not a tidy-up.

**And the hero opened on the wrong theme, in a dark studio.** `paper` — cream, serif,
editorial — was the first thing a visitor saw, inside a dark page, while the examples
section further down had defaulted to `dusk` all along: two halves of one claim about
theming, disagreeing about how to open. The gallery's preview was `paper` in a dark
dialog for the same reason. Both now open in the tone of the page around them, and the
switcher beside the hero is still what makes the point.

**The running submission stopped covering the form it reports on.** It is
`position: fixed` in the corner of a full-bleed page, and measured in Chromium at
1600px it sat 232×212 pixels on top of the live form and the JSON beside it — the one
place on the page somebody is actually clicking, hidden by the panel describing what
they clicked. The footer had been given clearance for exactly this; the examples band
now takes the same `calc(var(--gutter) + 15rem)`, on the band rather than on the page,
because a gutter on the page would move the hero sideways the moment the panel appeared.

**And the preview dialog had two submit buttons.** The renderer draws its own, and the
dialog had a second one underneath it doing the same thing — two controls, one action,
stacked, which was easy to miss while one of them was grey. There is now one, named
“Check answers”, reporting through `FormancyForm`'s `onSubmit`; the `<form>` around it
stays, because it is what keeps the radio groups to themselves and stops Enter
navigating out of the dialog.

**Both pages are now compared to each other in a browser, not to a literal.** The gate
loads `/` and `/templates/` from the composed build and asserts they agree on computed
ground, ink, body family, display family and bar, plus their navigation and their mark.
No constant says what the ground is, so changing the palette stays one change. Three
details are the whole value of it:

- **`font-family` as computed, which is the family each page *asks for*** — deliberately
  not what rendered. The gallery asked for `Inter` and got the system face, so comparing
  what rendered would have reported the two pages in agreement while one was wrong.
- **The sideways check is scroll*ability*, not `scrollWidth`.** The site sets
  `overflow-x: hidden` so the backdrop's auroras and the marquee's rails can exceed the
  screen on purpose, and with that set `scrollWidth` reports 348px of "overflow" on a
  page that cannot be scrolled sideways at all — a case that fails on the decoration and
  says nothing about the content. So instead: the page cannot be slid, and every control
  on it is inside the viewport. A control parked off the side is **asked whether focusing
  brings it back**, which is the skip-link pattern, rather than recognised by its class.
- **The theme cases assert relative luminance, never a theme's name**, and a second case
  switches to a light appearance and requires the measurement to change — without it the
  first passes on a page where nothing is themed and every surface reads as the same
  transparent black. Green while asserting nothing is how a guard here has failed twice.

**Thirteen mutations, each watched to redden the case it belongs to.** Seven against the
browser gate — the gallery's own ground, its `Inter` stack, its own navigation, the hero
on `paper`, an appearance switch that changes nothing, the examples band without its
clearance, and a card grid of three fixed columns — and six against the new
`chrome.test.tsx`. Each reintroduces the actual defect rather than breaking something
arbitrary. One of them found a trap in the test: the footer's version case first matched
`/packages \d+\.\d+\.\d+/`, which a typed `0.1.0` satisfies completely, so it now
compares against the version read from `package.json`.

`site.css` lost 489 lines and `app.tsx` lost 87 to the shell, which fired the size
budget's ratchet and took `app.tsx`'s ceiling down with it — the ratchet pointing at
something real rather than a number being tidied.

**And the browser gate hung in CI for twenty minutes, which is a flaw in the gate.**
`playwright install --with-deps chromium` ran `apt-get` for Chromium's system libraries,
and the hosted Ubuntu runner already ships them — so with the browser restored from cache
in five seconds, the step then sat on apt for 19m30s until the job's timeout cancelled it.
The same step had taken 66 seconds the run before. `--with-deps` is gone and the step
carries a five-minute timeout: a gate that depends on an apt mirror depends on somebody
else's uptime, which is the trade this repository refuses elsewhere, and a missing library
now fails loudly — Chromium refuses to launch and the script prints the command to run.

Worth recording for a second reason: `gh run watch` exited **0** for a run whose `browser`
job was CANCELLED. The repository's rule is to confirm a run's conclusion in a separate
query rather than trust the watcher, and this is the second time that rule has earned its
place.

**The coverage report read, which CLAUDE.md asks for and nothing had done.** 93.5% of
lines and 81.3% of branches across 221 files, measured per file out of the lcov rather
than from the terminal reporter — which interleaves across eighteen packages and makes the
one thing the policy asks for hard to do. Now **94.3% and 81.8%**, with no file at 0% and
none below 69%. The figure moved a little; what it bought is elsewhere.

**`builder-core/src/logic.ts` went from 46% of its lines to 100%.** The weakest file in
the repository, in the core *both* builders read. `referencedMessages` was **entirely
untested** — the function that decides the order a translator meets the questions in, with
a docblock arguing that the order is load-bearing because "a translator works down a list
and meets the questions in the order somebody filling the form does". Nothing would have
noticed that order changing. Four other exported functions were uncovered too, each with a
fallback that turns a wrong name into a plausible-looking rule.

**The catalogue round trip, in both translation panes.** At 61% and 70%, and the uncovered
block in each was the download and the upload — the plumbing a translator touches, and the
plumbing that can silently do nothing: a button that builds a blob and never clicks looks
exactly like a working download. Both panes name the file, choose the accepted types and
report a bad file *independently*, so this is where the pair can diverge without anybody
finding out. Now asserted in both, including that an unreadable file is reported rather
than swallowed — the handler catches inside a promise, which is the shape that swallows an
error the moment the `catch` is dropped.

**The link-preview card was at 0%, and it exists because one went stale.** Its own docblock
records that the previous card "outlived two rewrites of the headline before anybody
noticed it still read *One engine, in the browser and on the server*". The fix was to build
it from the same renderer as the page — and then nothing checked that the words still
matched, which is the half the story was about. **The card's headline is now derived from
both sources and compared**: a rewrite of one without the other fails. Proved by rewriting
the card's and watching it name both.

Also covered: the theme editor's colour picker and download (77% → 100% of lines), the
scale controls' `touch()` lines — an untouched field shows no error, so a control that
never touches is one whose own message never appears — and the temporal controls at 67%,
including the branch that writes `null` for input it cannot parse. That branch keeps the
stored answer always empty or canonical, which is what the engine's shape check assumes,
and `earliest`/`latest` compare strings: a half-typed datetime reaching the answer would
make the bound comparison succeed or fail against something that is not a datetime.

**Two guards came out of it that are not about coverage.** The Monaco theme the Schema view
asks for is now asserted to be the one that gets defined — two places claiming one string,
and if they disagree Monaco falls back silently, with no error and the wrong colours. And
`apps/docs/src/content.config.ts` is excluded from the measurement as a framework config
with the composition-root argument, with a test that the reason is true: no branches, no
functions, under twenty lines. An exclusion nobody checks is an escape hatch.

**One finding fixed:** `editor-pane.tsx` memoised Monaco's options and then did not use
them — the extraction left an inline literal, so the memo was dead and the editor
reconfigured on every keystroke. An unused local is not a failure, which is exactly why it
survived a green suite; the coverage report is what showed it.

And the type checker corrected four assumptions in one new fixture: a form's `title` is a
plain string and is **not** translatable, there is no `hint` property, a section's text is
`label`, and a layout is addressed by `name`. An `as never` would have hidden all four and
left a test asserting an order over properties that do not exist.

**Start with a form whose examples run.** The starter collection covers HR, sales,
customer service, events, operations and healthcare administration. Each plain JSON
form carries English, Swiss High German and French text, its layout and rules,
a fictional sample and executable scenarios. They use frozen spec 2 and no external
services. The dedicated `/templates/` page offers search, area filters, translated local
previews and direct JSON downloads. Its edit links open the selected document
and language in the playground. Both read the same files, so the document an
integrator copies is the one the previews demonstrate. Schema checks alone missed a
string-to-timestamp comparison in the birth-date rule; running its sample found it.
The gallery accepts only its three supported language values and encodes editor-link
parameters. An unexpected DOM value previously crashed translation lookup; a regression
test now verifies the gallery and both editor links retain the last valid language.

**The two previews now own separate native forms.** Loading a template and choosing a
radio option revealed that the Angular and React controls shared a browser radio group:
the ids differed, but the names and form owner did not. React reported a mixed-framework
radio group and a selection could uncheck the other preview. Native form boundaries
isolate them; preview submission is prevented so Enter cannot navigate away.

**The Schema view was broken, and the cascade did it again.** Reported as "the schema view
is broken", and what was broken was the theme editor bleeding into it: `hidden` hides an
element through `display: none` in the user-agent stylesheet, and **any** author `display`
beats it. `.pane.editor > .body.theme { display: flex }` matched at the same specificity as
`.pane .body[hidden]` and came later in the file, so the theme body was rendered in every
mode — measured in Chromium: `hidden: true`, `display: flex`, **349px tall** inside a pane
with 321px of room. Scoped with `:not([hidden])`. Third cascade defect in that one file in
a week, after the pane template shadowing a media query and `touch-action` living only in a
theme, so `pnpm test:browser` now asserts that exactly one editor body is on screen per
mode — and that check was proved by reverting the fix and watching it name the overlap.

**Spec version 4 is open, with two widgets and a property.** `widget: "rating"`,
`widget: "slider"` and `step`, all on `number`.

**Widgets rather than types, and the test is the answer shape.** A rating is a number
between two bounds and so is a slider, so both are a `number` field wearing different
paint: a version 3 reader given one renders a number input, collects the same answer, and
is wrong only about how it looked. An NPS question is `rating` with `min: 0` and
`max: 10` — giving that its own construct would have been giving one spelling of one scale
a place in a frozen format. `ranking` and `matrix` are **not** here for the same reason
these two are: each stores an answer no existing type holds, so each is a type, and four
constructs at once would have been four at the quality of two
([0104](./docs/decisions/0104-spec-4-opens-with-a-widget-not-a-type.md)).

**`step` is a field property, not widget configuration**, and that is the load-bearing
choice: a slider is presentation and the server never sees one, so a stepped scale
configured in the widget would be enforced on the client and not on the submission. It is
counted from `min` when there is one, so `min: 2, step: 5` is a scale of 2, 7, 12. And the
engine compares with a tolerance rather than a remainder, because
`0.30000000000000004 % 0.1` is `0.09999999999999998` — a slider at 0.3 with a step of 0.1
would otherwise report an invalid answer that the control itself produced.

**A rating is a radio group, not a row of buttons.** Eleven buttons are eleven tab stops a
screen reader announces as unrelated controls; a radio group is one stop whose arrow keys
move along the scale. It is named with `aria-labelledby`, because a `label[for]` names a
form *control* and a `role="radiogroup"` is not one — in React the group rendered with no
accessible name at all until that was found. A scale with no `min` and `max` falls back to
the plain number input rather than inventing 1–5 or 0–100, and a slider tells the engine
nothing until it is moved, so `required` still bites while the read-out shows where the
thumb is.

**The read-out is a `<span>`, not an `<output>`** — `<output>` carries an implicit
`role="status"`, so every step of a drag would be announced on top of the value the range
input announces itself. The playground's own "every control has an accessible name" guard
found that.

**Version 4 says it is open, everywhere that matters.** Every other version's section in
`MIGRATIONS.md` says FROZEN; this one says OPEN, and `SOUP-DECLARATION.md`,
`MDR-CONTEXT.md` and `SAFETY-ANALYSIS.md` now each state that a deployment pinning version
4 is pinning a format that may still gain constructs. One of those paragraphs still said a
fix "belongs to a version 3 discussion", which stopped being true when 3 froze.

**And the themes guard had been checking 44% of the theming contract.** `emittedParts()`
read only the top level of each renderer's `src`, and every control lives in `src/fields/`
— so the scan saw **36 of 82** parts, missing `label`, `error`, `field`, and every part of
the file field, the rich text editor, the signature, the tag picker and the typeahead. The
guard that holds this project's central product claim passed because it was looking in the
wrong place. Fixing it cost almost nothing — all 46 were already styled by hand in all four
themes — and a mutation run *cannot* catch this one, because a guard that checks fewer
things cannot fail: it is held forwards instead, by naming parts that exist only in a
subdirectory.

Three files were split and the budget was right each time: `types.ts` gave up the layout
vocabulary, `validate.ts` gave up the version gate, and the playground's `app.tsx` gave up
its editor pane. The React barrel grew 1.1 kB to 21.1 kB, re-measured in §9.3 — the fifth
data point in a pattern that file now records.

**A visual theme editor, and it reads the theme rather than the other way round.** The
playground's editor pane has a third mode beside Build and Schema: every design token the
applied theme declares, with a control each, a live form beside it, and a CSS patch to take
away.

**The controls are discovered, not written down**, and finding out why took one
measurement. The four shipped themes **do not share a token vocabulary** — `blueprint` has
`--fm-ink`, `--fm-paper`, `--fm-chrome`, `--fm-rule`; `dusk` has `--fm-ground`,
`--fm-raised`, `--fm-inset`, `--fm-edge`; `pop` has `--fm-yellow`, `--fm-pink`,
`--fm-lift`. Five names are common to all four. That is deliberate: they are different
design languages rather than palette swaps, because that is what falsifies the headless
claim. So a fixed set of controls would have been wrong for three of the four, and making
them fit would have meant flattening the property that makes them worth shipping. Reading
each theme's own declarations has a better side effect: **it works on a theme you wrote**,
with no registration step ([0103](./docs/decisions/0103-a-theme-editor-edits-what-a-theme-declares.md)).

A theme-level token is one declared on the theme's own selector and nothing narrower —
the shape of the selector, not a list of names to exclude. Measured: `blueprint` declares
fourteen `--fm-*` properties and two of them are `--fm-columns` and `--fm-datagrid-count`,
set on `[data-columns='3']` so a layout can read its own column count. A control for those
would be a control that breaks the grid. Fifty-eight such declarations are rejected across
the shipped themes.

An override is a **custom property set inline on the host**, never a resolved
declaration — the lesson from the pane template. The value a control opens at comes from
`getComputedStyle` rather than from the rule, because what a rule declares and what the
browser resolved are different questions and `dusk` declares one token twice. What comes
out is only what you changed: a patch that keeps inheriting, not a fork that pins every
value.

**Three mutations survived the first run, and each produced a change rather than an
assertion.** Clearing a field snapped it back to the theme's value, so clearing and
retyping appended — `#17222e` became `#17222e#ff0000`. The baseline was readable through
an override, so resetting after a theme switch would have returned to the edited value
rather than the theme's. And a filter before setting the style was **inert**: CSSOM
discards a whitespace-only custom property and trims a padded one by itself, measured in
jsdom and in Chromium, so that call is gone rather than left looking load-bearing.

**And CI now limits its token to reading, which the new job is how we found out.**
`ci.yml` had no `permissions` block at all, so every job took the repository's default —
and CodeQL had been reporting one `actions/missing-workflow-permissions` alert per job for
three jobs. Adding a fourth turned those into a *failing* check on the pull request that
added it, which is the gate doing its job rather than a nuisance. One `contents: read` at
the top fixes all four: nothing in this workflow writes to the repository, since the
coverage upload authenticates with its own token and the caches are the runner's.

`pnpm test:browser` carries the half jsdom cannot judge — that an override reaches a
rendered control's computed colour, and that resetting gives the theme back. `app.tsx`
went over its ceiling again and the editor pane left with its Monaco palette; the budget
was pointing at something real both times, and that file's ceiling is down from 582 to
547.

**A gate that can see CSS.** Two defects shipped in one week through every gate this
repository has — an inline style that outranked a media query, costing 187px of sideways
scroll at an 820px viewport, and a `touch-action` that lived only in the shipped themes,
so signing with a finger panned the page. Neither was a coverage gap. **jsdom applies no
CSS, resolves no media queries and performs no layout**: every box measures zero and every
cascade question has no answer, so no number of additional cases in that environment could
have found either.

`pnpm test:browser` loads the site `build:web` composes — over HTTP, in Chromium, not a
dev server and not a component — at a phone, a tablet in both orientations and a laptop.
It asserts that nothing scrolls sideways, how many columns the pane row *computes*, and
the computed `touch-action` of **every** signature surface on the page with the theme
present and removed. Both renderers, because the playground renders one schema twice and
the first version of the gate used `querySelector` and checked React alone. One positive
assertion among the refusals — a pointer drag must record a stroke — because a surface
that refused every gesture would satisfy all the others.

**The evidence is not that it passes.** Both defects were reverted, rebuilt and watched
to redden it, as was the touch fallback behind the second
([0102](./docs/decisions/0102-what-jsdom-cannot-see-is-checked-in-a-browser.md)).

**Deliberately not screenshots.** The renderers ship no styling, so a pixel baseline would
be testing demo CSS — and a baseline is a file somebody updates when it goes red, which
makes it the one kind of assertion that gets quieter the more often it fails. What the two
defects actually were is a computed property, a column count and an overflow in pixels.

Its own CI job, so the name in the pull request list says what is wrong. And three
statements in the regulatory set became wrong the moment it landed, corrected in the same
change: `SAFETY-ANALYSIS.md` and `SOUP-DECLARATION.md` both said no test here can ask
where a box is, and one of them also said no application renders the Angular bindings in a
browser — which the playground had already made false. What stays true is written down
beside it: one engine rather than Safari, no pixel baselines, and four viewports of one
demo schema rather than the conformance suite.

**Two stale claims, found by a reader rather than by nineteen guards.** Somebody compared
this repository against a competitor's feature list and hit both in the places a visitor
actually reads.

The README said *"The visual editor is built in React"* — true until the Angular builder
shipped, and then false in the one-line summary near the top, three paragraphs above the
section that says both builders exist and share a core. It gave away the single thing this
project has that the obvious commercial comparison does not: an Apache-2.0 **Angular**
builder. And the roadmap listed `toggle` in a table headed *Field types that are not here
yet*, unstruck, while the widget had been in the spec since version 2 with a control and a
test file in both renderers.

Both are the shape `claims.test.ts` exists for — a sentence that was true when written, is
false now, and changed nothing in any diff — and neither was covered: the existing cases
guard the roadmap's *what comes next* list and the playground's mounts, not a table of
names or a summary paragraph. Two new guards, both derived rather than matched:

- **No document says the editor is built in one framework while two packages build it.**
  The framework list comes from `packages/builder-*`, so a Vue builder would fail the
  sentence until it was updated. With a positive half beside it — the README must name both
  builder packages — because the first case is satisfied by a document that says nothing.
- **The roadmap lists nothing as missing that the document schema defines.** The vocabulary
  is walked out of the schema, so the next reserved name to ship cannot sit there quietly.

That table's every row is now struck through, so the heading no longer claims they are
missing. The guard on the guard pins one name per spelling the walker has to handle rather
than a count — a count was the first version and let a real mutation through, because
dropping the field types still left twelve widgets and layout kinds above a `> 10`
threshold.

**The signature control could not be signed with a finger.** Reported from an iPad: the
page scrolls while you sign. A touch drag on a drawing surface is ambiguous — signature
or pan — and `touch-action` is how an element says which; the browser resolves it in the
compositor *before* the first event reaches any handler, so nothing in JavaScript can take
it back.

**It was declared only in the four shipped themes**, which is why drawing worked
everywhere the demo was looked at and nowhere else. Measured in Chromium with the theme
attribute removed from the host: `auto` on the surface, inside a pane whose own `overflow`
is `auto`, so a finger pans the pane instead of signing. Anybody using a renderer with
their own design system — which is the consumer this project is built for — had a field
that could only be completed by typing.

Both renderers now declare it on the element, and that draws a line worth stating:
**a control owns what it needs in order to work, a theme owns how it looks**
([0101](./docs/decisions/0101-a-control-is-operable-without-a-theme.md)). The test is not
whether a property is CSS but whether removing every stylesheet leaves a control a person
can still operate. The surface's height, border, background and cursor are still the
theme's; the themes gave up their `touch-action` copy, because an inline style outranks
every author rule and a dead rule that looks load-bearing is worse than none.

Each control also cancels `touchstart` and `touchmove` on the surface itself, for a
browser that did not honour the property — **the device this was reported on cannot be
driven from here**, so the primary mechanism is verified and this covers the case that is
not. Only the surface cancels: both suites assert a touch on the text input beside it is
left alone, because cancelling on an ancestor would trap the page, which is a worse bug
than the one being fixed. Recorded as hazard **D4c** in `SAFETY-ANALYSIS.md`, with the
part that stays open — nothing enumerates which properties are operability rather than
appearance, so the next control to need one can repeat this.

**The playground was broken on an iPad, and on every screen narrower than 64rem.**
Folding a pane away composed the grid template in the component and set it with an
inline `style`, which outranks every rule in the stylesheet — including the
narrow-screen override asking for a single column, which had been correct until
something started shadowing it. Measured in Chromium at an 820px viewport: the row
demanded 992px, the page scrolled sideways by **187px**, and the one visible pane was
304px wide inside an 820px screen. At 390px the overflow would be 602px.

It shipped, it passed every gate, and it was reported by somebody using an iPad. No
test could have seen it — jsdom applies no CSS and resolves no media queries, so the
cascade this depended on does not exist in the suite. The template now arrives as
`--pane-template` and the declaration that reads it stays in the stylesheet, where the
media query can still beat it; a test asserts the row sets nothing inline but custom
properties, which is the structural version of the same fact
([0100](./docs/decisions/0100-a-pane-boundary-is-dragged.md)). Recorded against hazard
D4a in `SAFETY-ANALYSIS.md` as its third instance, and the first with a gate rather
than a proxy.

**And the boundary between two panes can be dragged.** Folding is blunt — a pane is
open or it is a strip — and neither is what you want while writing a schema, where the
editor should have two thirds of the row, or while filling the form in, where it should
have a quarter. Each adjacent pair of open panes now has a `separator` between them:
drag it, nudge it with the arrow keys, Home and End for the ends of its travel,
double-click to put it back. A folded pane gets no handle, because there is nothing to
resize and a handle that cannot move is a tab stop announcing a value nobody can change.

The keyboard path is not an afterthought: a drag with no keyboard equivalent fails WCAG
2.2 SC 2.5.7. The handle is 12px wide against SC 2.5.8's 24, which is met through the
spacing exception rather than by size — it runs the full height of the row with nothing
else within 24px — and it declares `touch-action: none`, or iOS claims the gesture for
scrolling and the feature works on a trackpad and is absent on the device it was asked
for.

**Two things measurement contradicted.** A comment claimed the pane on the far side of
the row never moves; in fractions that is true, and in pixels it is not — once one of
the pair reaches its `minmax` minimum the grid redistributes what is left, and dragging
the Editor/Form handle 160px right pulled Engine from 353px to 304px. And rounding a
fraction *after* clamping it moved the stop, so a floor of 0.3125 came out as 0.312,
half a thousandth below the value being enforced. Both were found in a browser, neither
by the suite.

**The coverage report says which package moved, and gates nothing.** There was no
`codecov.yml`, so Codecov applied its defaults — a `project` and a `patch` status against
an `auto` target, which is a *failing check* when the number drops. That is a threshold
nobody chose, in a repository that has argued twice in prose against having one, and the
prose was losing. The comment on #145 read ":x: Patch coverage is `87.87879%` … Please
review": a red cross on a reported number, five decimal places of precision for a line
count, and no indication which of nineteen packages the lines were in.

Every status is now informational, precision is one decimal rounded down, and there is one
component per package that measures coverage — so the comment names the package instead of
averaging it away ([0099](./docs/decisions/0099-coverage-is-reported-per-package-and-never-gated.md)).
The file is **generated** by `scripts/codecov-config.mjs` from the manifests, because a
component list typed by hand goes stale the way the publication checks did, and the symptom
is absence rather than error: the package is not reported wrongly, it is not reported.
`codecov.test.ts` fails when the committed file is not what the generator produces, and
names the command.

Checked against Codecov's own validator before committing, because an invalid
configuration is ignored silently and falls back to exactly the defaults this replaces —
which would have left the change inert and the record describing something that never
happened.

**`packages/themes` declared `"scripts"` twice, so three of its scripts were dead.** Found
by a mutation that did nothing: a case was being proved by giving themes a `test:coverage`
script and watching a guard fail, and it did not fail. JSON keeps the last of two
duplicate keys without complaint, so `build`, `test` and `typecheck` had been silently
ignored since a comment was moved out of that block — harmless only because all three were
`echo`. No tool reports this: pnpm and turbo read the parsed object and a formatter leaves
both keys alone. The blocks are merged, and `published-packages.test.ts` now reads the
top-level keys of every manifest as written and fails on a duplicate, with a case asserting
that what it reads matches what `JSON.parse` sees — because six guards here have had their
own regular expression as the defect.

**The contributor agreement is checked on every pull request, not only stated.**
[0069](./docs/decisions/0069-contributions-under-a-cla.md) decided a CLA a week ago and
wrote down the half it had not done: "a CLA nobody checks is a document in a repository."
That half is now here. [`CLA.md`](./CLA.md) is the agreement — adapted from the Apache
individual CLA, shortened, a copyright licence broad enough to sublicense, a patent licence
mirroring Apache-2.0 section 3, and **no assignment of copyright**.
`.github/cla/signatories.json` is the record, and signing is a commit under your own git
identity carrying the hash of the text you agreed to. `.github/workflows/cla.yml` reads the
commit authors of a pull request and names any it has no signature for.

No bot account, no token, no third-party service. The alternative — CLA Assistant — needs a
personal access token with write scope used by a third-party action under
`pull_request_target`, which runs with this repository's permissions against a fork's code;
for a project whose pitch includes a strict CSP and no third-party round-trips that was the
wrong trade, and a third-party action also cannot be mutated and watched to fail
([0098](./docs/decisions/0098-the-cla-is-checked-in-the-repository.md)).

Two refusals in the check are the point rather than details. It refuses a commit range it
cannot read, because `git log base..head` answering nothing is indistinguishable from an
empty range and both happen — a wrong base SHA, a shallow clone, a rebase that moved the
range — so reporting "nobody is missing" would turn each of those into a pass. And it
reports a signature recorded against text that has since changed as *stale* rather than as
absent, because the two ask the contributor for different things.

**And the section that said this was undecided said so for a week after it was decided.**
arc42 §11.5 still listed "CLA or DCO" under *Open decisions*, and it was found by somebody
asking what was open and reading that section instead of the decision records — so the
answer given was the stale one. A section called *Open decisions* is read as an answer,
which makes a settled question listed there worse than an absent one. `claims.test.ts` now
fails if a document calls that question open, derived from 0069's own status rather than
from how any sentence is worded; the paragraph recording the mistake says "CLA or DCO" in
order to say it is gone, which is exactly why the check reads the section's bullets and not
its prose.

**What the check cannot do is refuse a merge, and nothing here claims it can.** `main`
carries no branch protection rule, so no gate in this repository is mechanically required —
not this one and not CI. What stops a red check from being merged is a maintainer reading
it. New arc42 §11.6 records that, so a reader does not infer enforcement from the existence
of the gates.

**Each pane in the playground folds away by hand.** Three panes at once is right on a wide
screen and crowded on a laptop, and the existing answer — the switcher that shows one at a
time — only appears below 64rem. Between those two widths you got all three or you resized the
window.

A disclosure button in each pane's heading: the accessible name says which pane and
`aria-expanded` says the state, so a screen reader reads *"Engine pane, button, expanded"* and
the name does not change under somebody mid-sentence. Folded, the pane becomes a narrow strip
with its title turned on its side — the shape a collapsed panel has in every editor people
already use — and the grid gives its column back to the others.

**The body is hidden rather than unmounted**, which is the choice worth pinning: making it
conditional would tear down the Angular application the preview bootstrapped on every fold,
and lose focus and scroll position with it.

Two things the tests deliberately do not claim, because measuring said otherwise. They cannot
see the hide itself — jsdom applies no CSS, so swapping the hiding rule leaves them green, and
what they pin is that the body is still *there*. And the form's answers are not what
unmounting would cost: the engine is created above the pane, so even forcing a remount keeps
every value. The obvious comment to write there was the wrong one, and it said so for a while
before the mutation caught it.

Folding pushed `app.tsx` past its size ceiling, so two more things left for the seam that entry
already names: `engine-inspector.tsx` is the engine pane's contents, and `panes.tsx` holds which
panes there are, how wide each is and how to fold one — one subject, since the narrow screen
needs their names, the wide screen needs their widths, and folding needs both.

### What 0.4.0 knowingly does not have

`RELEASING.md` asks a release entry to say this, because the absence a reader discovers
for themselves is the one that costs them a day. Everything 0.3.0 listed is still true
unless it appears below; these are the ones this release adds or changes.

- **The renderers' own words are English.** Next, Back, Remove, the upload buttons, and now
  the ranking's *Move … up*, *Take … out of the order* and *Rank …* are written in each
  binding and have no catalogue. A German form asks its questions in German around English
  buttons; arc42 §11.2 carries it as debt.
- **The condition editor cannot compare one row of a matrix or ask what was ranked first.**
  It offers *is answered* for a matrix and *includes* for a ranking; anything finer is CEL,
  which the rules overview shows as CEL.
- **A ranking or a matrix may be answered in part unless the author says otherwise.** A
  ranking needs `minItems` set to its number of options to demand a complete order; an
  optional matrix accepts some rows answered. A required matrix needs every row.
- **A ranking has no drag.** Its buttons are the control; moving the last of eight options to
  the top is seven presses.
- **CSV exports a ranking and a matrix as JSON in one column each.** A column per position or
  per row is not built.
- **A block is a copy, and nothing stores one.** Changing a block changes no form that used
  it, and neither the admin nor the server has anywhere to keep blocks; a host keeps them.
- **The Angular builder's appearance is measured in the playground and the Angular starter
  only.** The admin is React, so nothing a deployment ships exercises the Angular builder.
- **The SurveyJS comparison on formancy.ai/angular-form-builder is dated, not checked.** It
  says what SurveyJS's own pages said on 9 October 2026, and re-reading them is a person's
  job.
- **The freeze check covers field types and widgets, not properties or rule kinds.** Those are
  gated construct by construct; a new one added without its gate would be caught only by a
  test somebody wrote for it.
- **No spec version is open.** The next construct that changes what a document may say costs
  a version 5, with its migration note and an upgrade for every pinned reader.

## 0.3.0 — 2026-10-04

**The first release since `0.2.0`, and it freezes spec version 3.** A document written
against version 3 will validate against every future release that speaks it.

It is a long entry because the version was prepared on 2026-09-29 and then kept moving:
the spec-3 freeze is the oldest thing in here and sits at the end, with everything that
followed above it. Nothing was published in between — npm went straight from `0.2.0` to
this — so there is no `0.3.0` anywhere that means something narrower.

**The Angular packages were going to publish without their licence, and the release could not
be cut.** Found by running `node scripts/verify-licenses.mjs`, which is what `RELEASING.md`
asks for before a tag: it exits 1 with *"@formancy/angular: no LICENSE where it packs from"*
for both Angular packages.

The cause is turbo cache semantics. `sync-licenses.mjs` writes LICENSE and NOTICE wherever a
package packs from, and for those two that is `dist` — which is also `turbo.json`'s cached
output for `build`. So the files were written *after* the build task finished, were never part
of its cached outputs, and **any later execution or restore of that task removed them**.
Measured: two files in `packages/angular/dist` after `pnpm build`, zero after
`turbo run check:pkg --force`, because `check:pkg` depends on its own `build`.

Not academic. The release workflow runs `check:pkg` at step 89 and the licence gate at step 93,
so the gate fired and the release stopped — every time. The gate was right and the timing was
useless: Apache-2.0 §4(a) requires the licence to travel with the work, §4(d) the NOTICE, and
`npm publish` ships a tarball with neither quite happily.

The licences are now copied **as part of the build**, so they are a build output — cached with
everything else and restored with it. Verified in the three cases that matter: a forced build, a
forced `check:pkg` that re-runs build, and a pure cache restore with `dist` deleted first. The
root script still handles the fourteen packages that pack from their own directory, which turbo
never touches.

**And the check is a pull-request gate now, not only a release one.** It ran at the last
possible moment, which is how a defect that blocks every release sat there unnoticed.

The two `finalize-dist.mjs` scripts became one `scripts/finalize-angular-dist.mjs`. They were
byte-identical apart from a package name — one decision in two places, where the next change
lands in one of them and nobody finds out, because each package only ever runs its own.

**No module imports its own package name any more, and a test says so.** Found by running the
gates with turbo's cache off: `turbo run typecheck --force` failed in `builder-core` with three
`implicitly has an 'any' type` errors about a type declared in the file next door.

The cause is a one-line import. `tree.ts` took `Location` from `@formancy/builder-core` — its
own package — which resolves through the barrel to that package's own `dist`. But
`turbo.json` has `typecheck` depend on `^build`, the builds of a package's **dependencies**,
not its own, because a package's own `dist` is output rather than input. So the file's
typecheck needed a build the task graph never promised. With a warm cache the dist is already
there and everything passes; forced, it raced its own build.

CI survived it by accident — `pnpm build` and `pnpm typecheck` are separate steps there. A
gate that holds for a reason nobody chose is one line from not holding, so the import is now
relative and `published-packages.test.ts` fails on any self-import, anywhere in the workspace.
It was exactly one, repo-wide.

*That guard's own first pattern was wrong,* and the mutation is what caught it: built in a
template literal, `\s` is an unrecognised escape and quietly becomes `s`, so it matched
`fromsomething` and nothing else. Putting the self-import back left it green. It is built from
a plain string now, and the note says why — the eighth time here the defect would have been a
guard's own regular expression, and the first caught before it shipped.

**And a confusing failure got a cause attached.** `bundles.test.ts` measures built output, so a
missing or half-written `dist` makes the figure wrong and the test blames §9.3 for drifting —
sending somebody to edit the document when what they needed was `pnpm build`. Seen twice: once
in CI before the build step existed, and once under a forced parallel rebuild where a package
`apps/docs` does not depend on was still writing its dist. It now says which.

**`pnpm test:e2e:install` packs the packages and installs them into a project that knows
nothing about this repository.** Fifteen tarballs, a plain npm project, `tsc` with
`skipLibCheck` **off**, run under Node, then built with Vite. It is a new CI job beside
`container`, and it takes about twenty seconds.

**Every other gate is blind to this by construction.** `build`, `typecheck`, `test:coverage`
and `check:pkg` all run inside the workspace, where a sibling resolves a package through a
symlink to its *source* directory — so an `exports` map that is wrong for a real consumer can
be right for every test here. Not hypothetical: `@formancy/builder-angular` had no `exports`
at all for four releases, and its own ninety-five tests could not see it because they import by
relative path, while `publint` read the manifest ng-packagr generates.

Broken three ways to prove it works:

- an entry point removed from `exports` — caught in **three** places, including inside two
  other packages' published declaration files, which only `skipLibCheck: false` reveals;
- an `exports` path pointing at a file the tarball does not contain — `ERR_MODULE_NOT_FOUND`
  at runtime, which no static check would have reached;
- a runtime assertion inverted — the Node step fails, so the assertions genuinely run.

Two packages are outside it, with reasons: consuming `@formancy/angular` or
`@formancy/builder-angular` needs the Angular build toolchain rather than an import, so a
project importing them is an Angular project — and `apps/playground` is that project, building
both from the workspace on every run. `@formancy/server` and `@formancy/mcp` are applications;
the `container` job starts the server image.

**What it still does not do is talk to npm.** A release that packed differently from
`pnpm pack` would slip through, and nothing revisits a version once it is published. That is a
much smaller gap than the one this closes, and the debt table and `LIFECYCLE.md` now say which
is which rather than describing the whole thing as unbuilt.

And the first CI run of it failed where the local run passed — which is precisely the trap
`CLAUDE.md` warns about. With `skipLibCheck` off and the program globbed as `*.ts`, tsc pulled
in the consumer's own `vite.config.ts` and type-checked **Vite's** Node-flavoured declarations,
failing on `Cannot find name 'Buffer'`. Adding `@types/node` would have made it pass and made
the program less like a browser consumer's; naming the two consumer files instead leaves
nothing for npm's resolution to vary. The consumer's build config was never what was on trial.

The fixture is real files under `scripts/install-fixture/` rather than strings in the runner.
It began as a template literal and three layers of escaping — a backtick inside a template
literal inside a script edited by a script — broke it twice before it ran once. A fixture that
can be opened and type-checked in place is also one somebody can extend without reading the
runner.

**Every published package is now checked as a package, to one standard.** Counting found
three that were not: the two Angular packages ran `publint ./dist` with **no `attw` at all**,
and `@formancy/themes` ran nothing. Twelve of fifteen ran `publint && attw`; three were on a
weaker check for no reason anybody had written down.

`attw` is the tool that answers *"do this package's types resolve for a consumer"*, which is
one question away from the defect that prompted the look — `@formancy/builder-angular` shipping
with no `exports` at all.

**The Angular pair's weaker check was an omission, not a constraint.** `attw --pack .` packs
the package directory, and `publishConfig.directory: dist` means what ships is `dist`, so the
plain invocation would have checked the wrong tree — which is presumably why it was dropped.
Pointed at `./dist` it works and passes on both. `@formancy/themes` keeps `publint` alone and
says why in its manifest: five stylesheets and no types, so there is nothing for `attw` to
resolve.

The ratchet is in `published-packages.test.ts` beside the consumer check: a published package
must have a `check:pkg`, it must run `publint`, and it must run `attw` wherever it ships types
— with the one exemption asserted to be genuinely typeless, so a package that grows types
cannot keep claiming it.

*Incidentally:* a `//`-prefixed comment belongs at a manifest's top level and **not inside
`scripts`**. Turbo requires every script value to be a string, and an array in there fails the
whole workspace with `package_json_parse_error` and no file name to go on.

**Every published library now has to be imported by something, by name.**
`@formancy/builder-angular` was unimportable for four releases — no `exports`, no `types` —
and nothing noticed, because its own ninety-five tests import `./builder` by relative path
and `check:pkg` lints the `dist` manifest, which ng-packagr writes correctly. The gap sat
between those two facts and only a consumer could fall into it.

So a published package with no workspace consumer importing it by name has never been
consumed the way a user consumes it, and that is now a test. `@formancy/server` and
`@formancy/mcp` are excused with reasons — nothing imports a server — and a package that
acquires a consumer has to come off that list rather than sit on it, the same ratchet the
size budget uses.

It is the cheap half of post-publish verification and does not replace the other: a workspace
sibling reads the *source* manifest, so this proves somebody imports the package, not that
the published tarball resolves. Installing the tarballs through a local Verdaccio is still
unbuilt and still the only thing that can see bundler and SSR breakage. The debt table says
both halves.

**And the guard's first version was wrong in the way this repository keeps writing down.** It
matched `from '<name>'` and reported `@formancy/themes` as consumed by nothing — a theme is
consumed for its *effect*, `import '@formancy/themes/blueprint.css'`, which has no `from` in
it, and a stylesheet reaching one writes `@import`. Seventh instance of the guard's own
regular expression being the defect; `CLAUDE.md` now counts it, and the case that caught it is
named in the test so the pattern cannot narrow again.

**A publish can now warn.** `POST /forms` returns `warnings` on its `201` when there is
something worth telling the publisher that is not grounds to refuse, and the admin shows it
under the version it created rather than as a failure. Today there is one kind: a rule whose
condition reads a data path the model does not define.

**The gap was smaller than the roadmap said, and measuring is what established that.** The
residual paragraph claimed such a document "can be published and nothing refuses it". Not so:

| What the rule reads | At publish |
| --- | --- |
| an unknown **root** — `gone == "8000"` | **refused**, `invalid_logic` |
| an unknown member of a group — `address.nope` | published, **warned** |
| an unknown member of a row — `item.nope` | published, **warned** |

An unknown root has always been fatal, because the engine compiles each rule against
declarations for the fields that exist. What gets through is everything deeper, since a member
of a `map` is `dyn`. That paragraph was written from reasoning rather than from a run, and it
was wrong in the direction that **under-claims the software's own safety** — a manufacturer
reading it would have built a check they did not need and missed the two they did. Both tables
that now state it are parsed and driven through a real publish by
`apps/docs/src/unknown-path-table.test.ts`.

The two that get through are also the ones that matter, because a grouped path is exactly where
a rename leaves a rule behind: inside a group the data path and the field's own key differ.

**Warning rather than refusing is the decision, not a half-measure.** Tightening what a reader
accepts would make documents valid today invalid tomorrow, and published spec versions are
frozen. A form published last year would stop opening in the builder, which is the worst
possible way to deliver this news.
[0097](docs/decisions/0097-a-publish-may-warn.md) has the alternatives, including why not a new
spec version and why not at render.

**If you want a gate, the `201` is the hook** — fail your deploy when `warnings` is non-empty.
Nothing in formancy does that for you, and `SAFETY-ANALYSIS.md` B1a says so as the main
residual rather than a footnote.

Two things fall out of it. The admin's two panes stopped wording success differently — they had
drifted to *"published as v4"* and *"Published version 4."*, the same fact in two voices, which
nobody using one tab could see; `publishProblem` already existed for that force on the
refusals, and warnings made it a component. And `@formancy/core` is now **17.8 kB brotli
against an 18 kB budget**, because the check lives in the lowest layer that can see both the
spec's model and the expression walker. No browser runs it. §9.3 says so, and says the next
thing added there should either be under 0.2 kB or arrive with a decision about splitting the
barrel.

**And the React suites were on a timeout nobody chose for them.** `packages/react`'s wizard
conformance case failed at **5,618ms** against vitest's 5-second default; it measures ~630ms
locally, so that is a factor of nine on a loaded runner. This is the same defect the Angular
suites hit — the fix then moved four suites off the default and left the React side on it. Now
every suite that mounts a real tree shares one `RENDER_TIMEOUT_MS`, declared once in
`vitest.coverage.ts` with the measurements beside it, because eight copies of a number drift
until nobody can say what it was chosen for. A timeout is there to catch a hang; speed is the
performance gate's job.

**Both Angular packages are now mounted, and the Angular builder shares the React builder's
session.** The playground's Build pane has a chooser — React or Angular — over the *same*
`BuilderSession`. Make an edit in the Angular tree, switch back, and undo it: the document, the
undo stack and both rendered forms are one set of things.

That is a stronger demonstration than the renderers'. The two renderers get an engine each,
because element ids are minted per engine and two over one schema collide
([0095](docs/decisions/0095-one-schema-two-renderers.md)). The two builders share one session,
because a session *is* the document — so an edit in either appears in the other, and neither
knows the other exists. It is
[0091](docs/decisions/0091-a-second-builder-is-a-binding.md)'s claim as something to do rather
than something to read.

**Mounting it turned up why that had been easy to leave: `@formancy/builder-angular` could not
be imported from anywhere in the workspace.** Its manifest carried no `exports` and no `types`,
and `publishConfig.linkDirectory: false` means a sibling resolves the package directory rather
than `dist` — so there was nothing for TypeScript or a bundler to find. `@formancy/angular` has
carried both fields all along.

Its own ninety-five tests never noticed, because they import `./builder` and friends by relative
path, and `check:pkg` runs `publint` against `dist`, whose manifest ng-packagr generates
correctly. The gap sat between those two facts and only a consumer could fall into it. There is
now a consumer, and a guard reads the manifest.

Two smaller decisions, both forced. The session and the current tab reach the Angular
application **through the injector** rather than as `input()`s: `bootstrapApplication` runs
change detection before it returns, so a template reading an `input.required` that nothing has
set yet throws during the bootstrap. And the chooser is a labelled select rather than a third
pair of pressed buttons — the tabs pick a part of one product, this picks which product.
[0096](docs/decisions/0096-two-builders-one-session.md) has the rest, including why the two
builders are not shown side by side the way the renderers are.

The builder pane moved to `builder-pane.tsx`, which is the seam `app.tsx`'s size ceiling already
named: 693 lines to 598.

**One schema now renders in React and Angular side by side, in the playground.** The project's
founding claim is a headless engine that is genuinely framework-neutral, and it was
demonstrated nowhere: both Angular packages were complete, published, and mounted by no
application, so parity was a result in two jsdom suites that had never seen each other.

The landing page and this repository's README have both been telling people they could
*"preview your form in React and Angular"* in the playground. That was not true. It is now,
and there is a guard deriving it from what the page actually mounts so it cannot quietly stop
being true again.

**`createFormEngine` takes an optional `formId`**, because putting them on one page needed
something the engine could not express. Element ids are minted as `f:{formId}:{path}:{part}`
from `schema.id`, which is what makes them deterministic and SSR-stable — so two engines built
from one schema mint **identical** ids. Measured.

And the consequence is worse than two elements sharing an id, which was also measured: with
both engines on one form id, every control in the second renderer **loses its accessible name
altogether**, because `<label for>` resolves to the first match in the document. Not
duplicated — unreachable. Each renderer is correct about the tree it rendered, so neither can
see it.

`formId` is a rendering concern and not a document one, which is why it is an option rather
than a second `schema.id`: the document is the same document, its hash is the same hash, and a
submission still binds to the version it was rendered against. It is also validated when the
engine is **built** rather than when a field is first rendered — which was true of `schema.id`
too, and is the wrong moment, because a page that renders nothing until somebody scrolls
reported the mistake then. [0095](docs/decisions/0095-one-schema-two-renderers.md) has the
argument, including why the renderers do not share one engine.

A host has the same page for an ordinary reason — two of the same form, one per applicant — so
both getting-started guides now document it.

**The cost, measured over the built bundle:** 231.4 kB brotli before, **280.9 kB after**. About
50 kB for Angular's framework and renderer, on a page that already carries React, Monaco and
the builder. Published rather than left to be found: this is a demonstration page, and nothing
a consumer installs got bigger.

**Building it found a defect nobody could have seen.** The playground's own capabilities — the
options source, the scanner, the uploader, the rich-text editor — were local to the React
component, so the Angular half was bootstrapped without them and rendered **one control
fewer**: `deliveryPoint` is a typeahead over an `optionsSource`, and with no source to resolve
it shows a message instead of a chooser. The pane was full of fields and looked right. It was
caught by comparing the two panes by **accessible name**, which is why that test is an equality
rather than a spot check. The capabilities moved to `demo-capabilities.ts`, because they are
the *deployment* and both renderers here are one deployment.

**And the accessibility audit had been checking half the page.** It rendered the app and
returned, and Angular bootstraps asynchronously, so axe reported a clean page with one form on
it. It now waits — and that wait is what makes the audit mean anything, since duplicate ids are
exactly what axe catches and exactly what two renderers of one schema produce. Confirmed by
colliding the ids and watching all four cases fail.

Two smaller things the work forced. The engine's size budget allows no growth at all, so the
check protocol types moved to `core/src/checks.ts` to pay for the new option — the first piece
of the seam that entry already named. And `OptionsSource`, `OptionsSources` and `Scanner` turn
out to be declared independently and byte-for-byte identically in `@formancy/react` and
`@formancy/angular`; the shared capabilities typecheck structurally against both, which is the
only reason one deployment can serve two renderers. Recorded as debt rather than moved, because
a published type is two packages' public surface.

**What is still demonstrated nowhere is the Angular builder.** What is on the page is
`@formancy/angular`, the renderer. The debt table and the roadmap say which half is left.

**The Angular builder arranges the form on the form itself**, which was the last thing the
React builder had that it did not. `FormancyArrangeSurface` wraps a rendered form and makes
it a drop target; it is off unless a caller turns it on, because a preview somebody is typing
into should not be picking up drags.

**Where a drop lands moved into `@formancy/builder-core` rather than being copied.** It was
80 lines inside the React surface: which part of an element is a side zone, how wide an
element has to be before its sides are worth aiming at, the cap that stops a very wide field
being all edge, that a node already inside a row has no side zones because left and right
already mean before and after, and which axis the indicator runs along. Every one of those is
a decision about what a pointer means, and a user asks it by pointing at one place — two
implementations would be two answers, and the difference would show up as "the drag works
differently in the Angular builder".

`arrangeDrop` takes a rectangle as plain numbers rather than a `DOMRect`, because
`builder-core` compiles with no DOM library. One thing stays per framework: whether the
hovered node already sits side by side with its siblings is a fact about what the *renderer
did* — a table child that spans is wrapped in a `layout-cell` — and predicting it in the
builder would mean reimplementing the renderer.

**And the measurement is less flattering than the slogan.** What decides anything is 67 lines
of shared code with no framework in it; what each builder needs on top is about 190 lines of
event plumbing, 181 in React and 198 in Angular. A second builder is a binding rather than a
second builder, as [0091](docs/decisions/0091-a-second-builder-is-a-binding.md) said, but a
binding for this feature is roughly the same amount of code again.
[0094](docs/decisions/0094-the-second-builder-reaches-parity.md) has the bill.

A side effect worth having: a side zone is now testable without a layout engine. jsdom gives
every element a zero rectangle, so the React suite could never see one — its drag tests aim at
`box.left ± 1` and rely on the sign. The nine geometry cases pass real numbers and assert the
boundaries, the cap and the minimum directly.

**Two documentation claims were wrong and are corrected.** The README said *"the Angular
package carries the structure tree today; the arrangement tree, the property panel, the
condition editor and the translations pane are React-only"* — every clause of that shipped
over four releases and the sentence changed in none of them. It is now derived: a guard reads
both builders' barrels, pairs every pane across the two, and requires anything one-sided to be
named with a reason. And arc42's debt table still said a data path inside a rule's condition
is never rewritten, which the previous change fixed and this one noticed.

A comment also claimed `SIDE_ZONE_MINIMUM` was what kept a zero-sized element from being
treated as all edge. It is not — with a width of zero the zone is zero and neither comparison
at the edges holds — and the correction is in the code, because believing the wrong guard
protects something is how the real one gets deleted as redundant.

**What is still missing is a demonstration.** No application mounts `@formancy/builder-angular`,
or `@formancy/angular` either: both exist only inside jsdom suites. The v0.1 goal was one
schema rendering in React *and* Angular in one screenshot, and that screenshot does not exist,
so Angular parity is a claim backed by tests rather than by anything a visitor can open.
Recorded in arc42's debt table and as the roadmap's next item rather than left implied.

**A rule follows the path it reads.** Renaming a field, or unwrapping a group, now rewrites
every rule that names it — the `target`, the `cel` condition, and the `editor` metadata the
logic panel reopens from.

The roadmap said both commands *refused* a document a rule mentioned. One did. **`renameField`
did not, and that was the defect:** it succeeded, left the condition reading a path no field
had, and published. The engine types an unknown leaf as `dyn`, so the rule still compiles;
`validateSchema` checks a rule's target and not the paths inside its condition, so the
document still publishes; and `postcode == "8000"` becomes `null == "8000"`, which is `false`
for the life of that immutable version. A conditionally visible field was simply never shown
again, with nothing to say so at authoring time, publish time or run time.

`rewritePath` in `@formancy/expressions` does the work by **splicing the source spans the CEL
parser reports**. Three things follow and none of them need arguing about: `postcode_uk` is a
different node, so it is untouched; `"postcode"` inside a string literal is not a path node,
so it stays the data it is; and the author's spacing and choice between `address.city` and
`address["city"]` survive, because everything outside the matched spans is left alone — which
matters when the published document is diffed in git.

**The splice is the mechanism; the verification is the guard.** The result is parsed again and
asked what it reads, compared against what the input read with the rename applied. That is
what catches capture — renaming `postcode` to `zip` inside `items.all(zip, zip.n > postcode)`
produces a perfectly correct splice whose text is valid CEL meaning something else. A rewrite
that cannot be made safely refuses the whole command and names the rule, because half a
rename is the state the author was being protected from.

A regular expression was tried, with correct escaping and word boundaries — the shape the old
code used. It fails **4 of the 14** cases: it rewrites a field name inside a string literal,
misses `address["city"]` when renaming `address.city`, rewrites a comprehension's own
iteration variable, and cannot detect capture. The first two are silent and produce documents
that validate. [0093](docs/decisions/0093-a-rule-follows-the-path-it-reads.md) has the rest,
including why the AST is spliced rather than reprinted.

**And the old pattern was over-refusing.** `note == "address"` reads `note` and nothing else,
and it blocked an unwrap while naming a rule that had nothing to do with it.

**Building the demo for this found a second defect, in how a condition is written rather than
in the rewrite.** A rule reading into a group — `address.country == "CH"` — **errors** on an
untouched form, because the group itself is null, and a `visible` rule that errors fails
*open*: the field it was meant to hide was on screen from the start. The obvious repair,
`address.country != null && …`, errors identically, since it has to read the path to compare
it. Only `has(address.country)` answers. Same family as `needsVisa != true`, one level deeper,
and found the same way — by running the demo rather than reading it. `concepts/logic.md` now
carries the table, `SAFETY-ANALYSIS.md` A5 carries the consequence for a manufacturer, and
`apps/docs/src/empty-answer-guards.test.ts` parses that table and evaluates every row, so a
verdict that stops being true fails and a row added without one fails too.

The wizard demo gained the condition that shows it: a notice visible only for a Swiss
address, read off `address.country` — the first rule in either demo that reads **inside** a
group, which is where a path rewrite gets interesting, and asserted in all three states
against a real engine.

Two files moved, and the size ratchet is why: `session.ts` passed its ceiling, so the "a path
moved, make the document follow" family left for `builder-core/src/repath.ts` — eight
functions, one subject — and `session.ts` ended up 80 lines *smaller* than before this change
rather than 70 larger. `references.ts` and the new `rewrite.ts` now share one walk in
`chains.ts`, because what counts as a field and what is a local bound by a comprehension has
to be one answer: those two answers are the dependency graph and the text of the rule.

**What this does not cover is a document the builder did not write.** A form composed by hand
or by a script can still publish a condition reading a path nothing provides, and
`validateSchema` will not refuse it — the `dyn` typing that lets an unfinished form be edited
is what makes that indistinguishable from a rule about a field somebody is about to add.
Recorded as `SAFETY-ANALYSIS.md` B1a's residual and as the roadmap's next item, with a test
asserting the gap is still there so closing it has to be deliberate.

**Publishing a form declares the version it was based on, so two people editing one form
cannot silently overwrite each other.** form.io calls it collision control; the mechanism
was already here and pointed the other way. A *submission* declares the version it was
rendered against and a stale one is refused with **409 `FORM_VERSION_CHANGED`** carrying
the current schema. A *publish* declared nothing, so the second of two editors won and
nothing said anybody else had the form open.

Because a published version is immutable, nothing was ever destroyed — the first editor's
document is still a version, still readable, and every submission bound to it still
resolves. What was lost is that **anybody noticed**: `forms.current_version_id` moved past
it, and the first editor's next page load showed a form they did not write. That the data
survives is what made this worth fixing rather than what made it safe to leave; nothing
surfaced to prompt the question.

`POST /forms` now reads the same `x-formancy-schema-hash` the submission route reads, and
answers the same 409 with the same body, so a client that already handles one stale version
handles both. **Sending it is optional, and that is the decision.** A script, the CLI and an
agent publish a document they *composed* rather than one they *opened*; requiring the header
would make every one of them fetch the current version first to satisfy a rule about
editors. What declares is the thing that opened a version — the builder, which now does —
and declaring is how a client asks to be told it has been overtaken. No merge is attempted:
the refusal carries the other schema so a person can see what changed and decide.
[0092](docs/decisions/0092-publishing-declares-what-it-opened.md) has the argument,
including why the hash rather than the version number and why not a lock.

**And a 500 that was hiding behind it got a name.** `UNIQUE (form_id, schema_hash)` is what
makes republishing the current document a no-op rather than a version factory, and it
refuses an *older* document just as firmly — so republishing version 3 to undo a bad
version 4 raised at the insert and the route answered **500**. It is now `409
already_published`, naming the version it already is, which is also the honest answer: a
published version cannot be published twice.

The order of the two checks is load-bearing and has a test that says so. An editor whose
document already hashes to what is published has nothing to merge — somebody else wrote
exactly what they were going to write — so the idempotent case is answered **before** the
stale-base check. Otherwise a repeated deploy of an unchanged schema becomes a conflict.

**Moving the file found a regulatory claim with nothing behind it.** Reading the coverage
report for the new `publishing.ts` showed one branch no test anywhere reached: the
publish-time refusal of a document naming an `optionsSource` the deployment has never
configured. `SAFETY-ANALYSIS.md` A7 asserts that constraint in prose — *"a form cannot be
frozen with a list nobody can resolve"* — and [0077](docs/decisions/0077-options-may-come-from-a-named-source.md)'s
*Verified by* named the schema-validation and submission-time cases, not this one. It now
has three cases, two of them boundaries, each observed failing. The claim was absent rather
than wrong, which is the better of the two, and it was found by moving the code rather than
by proofreading the sentence.

Three files moved, and the size ratchet is why: `use-cases.ts` (916 → 663) and `app.ts`
(988 → 928) were where everything went, and the budget refused the next thing added to each
rather than letting the number drift. `server-core/publishing.ts` holds `publishForm` and
the audit row written inside its transaction, `server/routes/publish.ts` is the matching
Fastify plugin, and `server/headers.ts` holds the one header name both routes read — two
spellings of one header is a bug nobody sees until a client sends the other one. Both
ceilings were lowered to the new numbers.

**The Angular suites stopped being timed against a budget nobody chose for them.** Rendering
a component tree in jsdom is real work: the first `render(FormancyForm, …)` in a file
compiles the form and everything the registry pulls in — seventeen field components — and
costs **372ms** locally, against 4–30ms for a test that renders a small host. On a shared CI
runner under parallel load that same case was observed at **5,396ms**, a factor of about
fourteen, and it turned `main` red the day a fifteenth package joined the parallel build.

Two changes, and the first is the one that matters. The compile happens **once, before any
test is timed**, so it is not charged to whichever case happens to be written first: 372ms
to 196ms for that test, with the rest being the render these cases are actually about.
Charging a one-off cost to the first test is how a suite acquires a case that looks slow and
is not.

And the two Angular packages moved to `testTimeout: 20_000`, which is where `apps/playground`
and `apps/site` — the other suites that render real trees — have been all along. A timeout
is here to catch a **hang**; speed is policed by the performance gate, not by this number.

*This flake was seen once before and re-run past rather than fixed, which is how it reached
`main`.*

**The demo chooser takes a line of its own.** It is not the same kind of control as the two
beside it: language and appearance change how the form *looks*, and this changes which
document is open — the same thing the schema editor and the builder do. Sharing a row said
they were three settings of one kind, and cost the chooser its label, since *"Everything —
one form, every field type"* does not survive a third of a phone.

**And the controls stopped being a grid at all.** A grid has to be told how many columns
there are, and every answer to that is a number that goes stale: `repeat(2, …)` was the
first, and `auto-fit` was the correction — which then made *three* columns at phone width,
so the two controls sharing the second line got a third of it each and "English" arrived as
"E". A row that wraps needs no count: a basis of 100% puts the chooser alone on its line and
whatever follows shares what is left, however many of them there are.

**The header could not shrink, and that was a reflow failure.** Measured at 320×844 while
fixing the above: the bar held 348px inside a 305px viewport and the page scrolled sideways.
The header is a **grid** item, where `min-width` defaults to `auto` — its content — exactly
as a flex item does, which is the trap its own comment already described one level down.
1.4.10 asks for no horizontal scroll at 320px and there is none now.

At 390×844 the header is 133px with the chooser's full label readable; at 1280 nothing moved.
`apps/docs/src/playground-header.test.ts` fails on a fixed column count and on the header
losing its `min-width`, both observed.

**The playground's header stopped counting its own controls.** Adding the demo picker made
it a third switcher in a grid written for exactly two — `repeat(2, minmax(0, 1fr))`, with a
comment above it saying *"the two switchers side by side"*. The third landed alone on a row
of its own with an empty cell beside it.

Measured in a browser at 390×844: the header went from one row of controls to two, **95px to
133px**, 16% of the screen before anything a visitor came to see. At 360px — a very common
phone — it was 175px, and at 320px, 213px.

`repeat(auto-fit, minmax(5rem, 1fr))` instead, with the label stacked above its select below
64rem so a narrow column is usable rather than sixty pixels of ellipsis. All three fit on one
row from **320px up**, and the floor costs nothing wider because `1fr` still expands them.
Desktop is untouched: above 64rem the controls are still a flex row with the label beside the
select.

That is [the rule about counts](CLAUDE.md) in a stylesheet rather than in prose — a number in
a template goes stale exactly the way a number in a sentence does, and neither announces it.
`apps/docs/src/playground-header.test.ts` fails when a fixed repeat count comes back, and
derives from the app that there are more than two controls, so the rule stays load-bearing
rather than tidy.

**The Angular builder edits a datagrid's columns.** `FormancyColumnsEditor`, the second
shape generation cannot produce — the schema says "array of objects" and the honest generic
answer is a textarea full of JSON. A column **names** a child that exists, so the answer is
a choice and never a text box; a width is a **share** and never a length, because a length
in a document is the format choosing the consumer's design system for them; and a column
list is an **ordering**, so removing one puts its answer back at the end rather than taking
it off the form — said out loud, because an author who removes a column expects the answer
to go with it.

**One comment claimed more than the code did.** Building the column property by property
rather than by spread is described as keeping "absent" and "empty" apart — and for `width`
the session catches it anyway, because it copies through JSON and `undefined` does not
survive that. Measured by writing the naive spread and watching the width case stay green.
Only `header` is genuinely held here, where `''` **is** a value JSON keeps, so that case now
exists and the comment says which half it holds.

**Both Angular builder trees can be dragged**, which is the second route to commands that
already worked without it — the order WCAG 2.2 SC 2.5.7 asks for, and the order both trees
were built in. Where a drop lands comes from `@formancy/builder-core`, so the React and
Angular trees answer that identically; only a drop the session will accept shows an
indicator, because one over an illegal target promises a move that will not happen and a
field that snaps back has told somebody nothing; and every drop is announced through the
same live region the keyboard uses, so a drag is not a silent command for somebody using
both.

The cases dispatch **MouseEvents** rather than a drag helper, for the reason the React ones
do: jsdom has no `DragEvent` and the fallback drops `clientY`, so both edges arrive as
`undefined`, every drop lands below the target, and half of what the code decides goes
untested. Observed: with the edge decision replaced by a constant, *"the upper half of a row
means before it"* fails and nothing else does.

**The Angular builder translates.** `FormancyTranslationsPane`: extract in one step, work
down a language, add one, download the catalogue and upload it back — and a **preview that
renders the form in the language being worked on**, built on its own engine so the document
is not edited in order to look at it.

`referencedMessages` moved into `@formancy/builder-core` with the rest, so both panes ask
the same question in the same order: a translator works down a list and meets the questions
in the order somebody filling the form does, which is the only order that makes the words
next to each other mean anything.

**One of its guards passed for the wrong reason and is recorded rather than replaced.** The
preview cases asserted the English text, which an untranslated language renders *whether or
not the engine is given a locale at all* — so removing the locale entirely left them green.
The case that distinguishes them writes a translation and asserts the preview shows it, and
that one fails without the locale.

**And `@formancy/angular` was not importable from inside the workspace.** Nothing had ever
imported it here — the renderer is consumed by applications, not by other packages — so its
source manifest named no entry point, and the first package to need it could not resolve it.
It does now, with the reason beside it; `finalize-dist.mjs` strips the field from what is
published, because relative to `dist` the path resolves to nothing and `publint` says so.

**A calculated field is something an author can make.** `computed` has been in the format
since version 1, both renderers honour it, and **neither builder's kind table listed it** —
so a calculation was a thing a developer could hand-write and an author could not reach.
The same documented-but-unreachable shape `check` and `skip` shipped in, and found the same
way: by deriving the list of kinds from the spec rather than reading the table.

It is written as CEL rather than through the comparison editor, and that is not a shortcut.
A calculation produces a **value**; the comparison editor composes booleans. Offering it
there would be offering a surface that cannot express what the rule is for. So a kind now
says what it is written WITH — a condition, a check's name, or an expression — where it used
to say only whether it carried a condition.

**And the Angular builder writes rules.** `FormancyLogicPanel`, over the same table: which
kinds exist, what each is called, what it is written with, how a rule is addressed and what
it compiles to are all `@formancy/builder-core`'s now. Two copies of that table drift the
first time the format grows a kind — which it had already done, twice.

That move also made four things testable without rendering anything: the value narrowing
that turns a typed `"5"` into `5` before CEL sees it, the data-path-versus-page-key rule for
addressing, what a draft needs before it can be added, and the table itself against
`RULE_KINDS`.

**One React control per file.** `packages/react/src/form.tsx` was 2,154 lines — the largest
file in the repository — holding the form, the list that walks it, and every control. It is
466 lines now, beside ten files of 21 to 328, split by the reason to change: a control
changes because of that control.

What stayed together is the part that is genuinely one subject. A form renders a list, a
list renders a slot, a slot may render a repeater, and a repeater renders a list —
**mutual recursion is not a seam**, and splitting it would have bought a cycle rather than
a boundary. The registry stayed with it because resolving a component is what the slot does.

**It cost 0.5 kB brotli, and a guard said so on the same commit.** `@formancy/react`'s
barrel went 19.5 → 20.0 kB, caught by `apps/docs/src/bundles.test.ts`, which measures rather
than trusting §9.3's number. Measured both ways: dropping the re-export hop changed nothing,
so it is module boundaries and not indirection that could be removed. §9.3 carries the new
figure with the reason — a refactor that improves how the code reads is allowed to cost
something, and the number says how much rather than the change being waved through.

243 React tests pass unchanged, which is the point: nothing about the behaviour moved.

**A standard for the code itself, and a gate under it.** `CLAUDE.md` gains *the code reads
as though a senior wrote both halves*: idiomatic for the framework it is written in rather
than a translation of another's habits, a pattern chosen for a force the comment names, and
the reminder that the cargo-cult version of that rule is worse than its absence — no
interface with one implementation, no layer that only forwards, no abstract base for two
concrete cases.

The part that bites is the size budget. **600 lines for a source file**, enforced by
`apps/docs/src/size.test.ts`, with the fifteen files already over it on a list — each capped
at the size it was measured at, each with a note saying where its seam is, because a number
with no plan is a permission slip. It is a **ratchet**: a listed file may not grow, and when
one shrinks past its ceiling the test fails too, so the entry comes down rather than sitting
there granting room nobody needs. A new file over the budget is not added to the list.

**And the first one is worked off.** `packages/angular/src/fields.ts` was 1,909 lines
holding seventeen components — the second largest file in the repository and the place
things went. It is now a registry of 55 lines beside ten files of 56 to 321, split by the
reason to change: a control changes because of that control. The mechanical cost is visible
and worth saying — about 70 lines of import blocks and headers across the ten — and the
first attempt at the split cut a component in half, because walking backwards over blank
lines to find where a class begins lands inside a template literal. It was redone with a
scanner that understands strings, templates and comments.

**The Angular builder edits properties, for both trees.** `FormancyPropertyPanel` and
`FormancyLayoutPropertyPanel`, generated from the spec's own JSON Schema exactly as the
React ones are — hand-write twenty-five panels and they rot within two releases. Plus
`FormancyOptionsEditor`, because a list of value/label pairs has no generic rendering that
is any good and the honest generic answer is a textarea full of JSON.

**A branch neither builder could ever render is gone.** Both property panels carried a
*"this node has nothing to configure"* case, and there is no such node: every layout kind
the format defines can `span`. `packages/builder-core/src/properties.test.ts` derives that
now, so a kind added without an editable property fails there — and the branch comes back
with a case rather than sitting unexercised again.

**And one guard was written where it could not bite.** The property control keeps a draft
of its text because the document refuses invalid states and a person typing passes through
them. Written against a field's `label`, the case passed with the draft removed — every
intermediate state of a label is accepted, so there is nothing to recover from. The case
lives on a layout node's `span` instead, which is `anyOf: [integer, const "all"]`: typing
the word offers "a", then "al", then "all", the first two are refused, and a box bound
straight to the document re-renders empty so the next keystroke lands in an empty box. The
field-panel case is renamed to what it actually holds.

**The Angular builder arranges as well as structures.** `FormancyLayoutPane` — rows,
columns and sections, by keyboard: `a` to add a container, `m` to move one, `u` to unwrap
it keeping what is inside, `w` to put two items side by side, `Delete` to take a field out
of the arrangement, undo and redo. Eleven cases beside the structure tree's eighteen, by
role and accessible name only, and each observed failing against its own mutation.

Two things it says out loud, because both are the kind of thing a pane like this exists to
prevent. Taking a field out of an arrangement announces that **the form still collects
it** — anything else reads as having deleted the question. And a field no arrangement
places is listed under a heading rather than silently omitted: it is collected by the form
and invisible to everyone filling it in, which is the mistake this pane can catch.

What the two panes OFFER is still decided once. Destinations, their descriptions, and what
may be wrapped with what come from `@formancy/builder-core`, so the React and Angular
arrangement trees cannot disagree about one document.

**There is a builder for Angular.** `@formancy/builder-angular` — Angular 22, zoneless,
`OnPush`, standalone — over the same `@formancy/builder-core` the React one uses. Asked
directly: *"why is there no builder for angular?"*, and the honest answer at the time was
that nothing in the documentation said, while the README's headline read *"the open-source
visual form builder for Angular and React"*.

**The structure tree first, and complete.** Every command the React tree has — add, move,
delete, add a page, unwrap a container, undo and redo — every refusal announced through one
polite live region, one tab stop with a roving `tabindex`, and every destination described
as a sentence rather than an index. `packages/builder-angular/src/builder.test.ts` holds it
to the same behaviours as `builder.test.tsx`, by role and accessible name only, the way the
renderers hold the signature control: the conformance fixtures speak filling in and clicking
on a rendered *form* and cannot say "press `m` and choose a destination", so the parity is
by hand and says so.

**Which destinations exist is decided once.** `builderView(session)` moved into
`builder-core` alongside the seven modules that moved before it, so both builders read the
same list — including the rule that a field is never offered the position it already
occupies. Two builders offering different destinations for one document would be two
products, and nobody using only one of them could see the difference.

**An Angular effect may not read the signal it writes**, and this cost an afternoon worth
recording. Keeping focus on a field across an edit is done in React during render with a
ref guard; written as an Angular effect that read the focused position and set it, Angular
treats it as a cycle and answers by **not scheduling any further change detection** — with
no error. It looks exactly like frozen bindings: the key handler runs, the signal changes,
the DOM keeps the first render's value. Found by probing the signal and the DOM in one test
and watching them disagree; five cases fail against that shape and pass against the
correction ([0091](docs/decisions/0091-a-second-builder-is-a-binding.md)).

The arrangement tree, the property panel, the condition editor, the translations pane and
the drag surfaces are still React-only, and the package's README says so rather than
leaving it to be discovered.

**The builder's core holds what is framework-free, which is more than it did.** Seven
modules moved out of `@formancy/builder-react` and into `@formancy/builder-core`: the
compiler that turns a structured condition into CEL, the two drop models, the two tree
flatteners, the palette, and the property list read out of the spec's own JSON Schema.
915 lines, none of which ever mentioned React.

They lived in the React package because it was the only builder there was. A second one
makes that expensive rather than untidy: an Angular builder would either import from
`@formancy/builder-react` — dragging React into an Angular application's dependency
closure — or copy them, which is two compilers turning a condition into CEL and two answers
to where a drop lands. This is [0008](docs/decisions/0008-layered-packages.md)'s rule one
layer up, and it is the step that makes a second builder a binding rather than a rewrite.

**Nothing changed for a consumer.** `@formancy/builder-react` re-exports all of them, so an
existing import keeps working; they are simply also reachable without React now.

The rule is held in `apps/docs/src/builder-layering.test.ts`, against the **source** rather
than the manifest — a transitive import compiles just as well as a declared one — and
against Angular as well as React, because a rule written only against the framework that
happened to be there first is a rule that permits the second.

**The documentation has a way out of itself.** Asked for, and measured in the built page
before anything changed: the header held one link, Starlight's own title, pointing at
`/docs/` — the page you are already on. These pages are a third of formancy.ai and had no
way back to the landing page, the playground or the repository, on exactly the pages where
somebody is still deciding whether to use any of it.

The title is now the mark and the name, linking to the site root — absolute in development,
where the site and the docs are two servers and a relative path would land back inside this
app. GitHub sits beside it. The mark is the file the favicon already uses rather than a
second copy, which `apps/docs/src/chrome.test.ts` holds by comparing the shapes in both.
The repository address is derived from what the manifests publish, so a repository that
moved cannot leave the documentation pointing at where it was.

**And the sidebar still called the spec reference "(v2)"**, two frozen versions later.

**The playground has a second demo, and it is the one with steps.** Asked for directly:
*"is there a demo for all that in the playground? always add a demo"*. Measured before it
existed — the playground held **no `page` and no `group` at all**, so it never drew a
stepper, never showed a step being walked past, and gave the builder's container commands
nothing to act on. Three releases of wizard work were demonstrated nowhere.

A second document rather than a change to the starter, which is one flat form on purpose:
every field type the spec defines **minus the two that nest**, so every control is on screen
at once with nothing to press Next through. Adding a page would have taken that away to
demonstrate a page. So the obligation sits on the pair, derived from the spec's own lists
rather than from a hand-kept list: between the two demos, every field type **and every rule
kind** the format defines is on screen. `disabled`, `check` and `skip` were in neither.

**Building it found three things that were wrong, and each was silent.**

- **`!needsVisa` never fires.** An untouched checkbox is null, CEL refuses `!null`, and a
  rule that errors fails closed — so the page was never skipped in any state, and the demo
  would have shipped showing the feature not working. `needsVisa != true` is the idiom the
  engine's own tests use. The demo's guards now build a real engine and ask it, because a
  document whose rules do not fire is exactly the documented-but-inert failure a demo
  exists to prevent.
- **A `check` with no `runsOn` never runs in the browser.** The engine falls back to
  `server` for a check and `both` for a validate rule, while the JSON Schema declared one
  default for both. Written the obvious way, the check made no request and marked nothing:
  an answer accepted that nothing had checked. The engine's behaviour stands and is the
  right one — only the server can always answer a check — and the schema now states the
  check's own default **as data** on the check branch
  ([0090](docs/decisions/0090-a-check-defaults-to-the-server.md)).
- **The spec reference never read the rule's conditional block.** So everything the schema
  says per kind — which kinds carry `cel`, which carry `check`, and now this default — was
  published nowhere. `generate-spec-reference.mjs` reads it now and throws on a branch
  gated on anything but `kind`, which is what the field blocks already did after an empty
  heading shipped once.

**And switching demo left the builder on the old document.** The session is opened when the
Build pane appears and deliberately not re-opened as the text changes — the builder writes
that text on every edit. A demo switch is the one case where throwing the undo stack away is
right, because it is a different document rather than an edit to this one. Without it the
form followed the picker and the structure tree did not, which is two panes showing two
documents on the page whose whole claim is that they cannot.

**The landing page uses a wide screen.** Reported as *"the start page is still really small
on wide screens"* and measured at 2560×1440 before anything changed: every band capped at a
flat **1760px** and centred, so 392px of empty margin down each side — while the sticky bar
was full-bleed on the gutter, putting its logo and its links **312px outside** the column
everything else lined up to. That mismatch is most of the effect. A page with margins reads
as a page; a narrow card under a wide header reads as small.

Two changes, and only the second is about width. The bar keeps its full-bleed background
and puts its contents on the same measure, so the logo starts where the headline does. And
the measure stops being a constant: `--shell: clamp(110rem, 88vw, 132rem)`, declared once
and used by both bands. Below 2000px the middle term is under the floor and **nothing
moves** — the layout was tuned there — while at 2560px the band goes 1760 → 2112, the
headline column 646 → 796, and the live demo 564 → 702. The upper bound is what keeps this
from trading one complaint for the opposite one: paragraphs keep their own `--measure`, so
only the demos and the card grids take the extra room, which is what the cap existed for.

Guarded in `apps/docs/src/hero-layout.test.ts`, which cannot measure a pixel — jsdom has no
layout — and instead fails when the measure goes back to a constant, loses its bound, is
written twice as a literal, or stops being shared by the bar. All five observed failing
first.

**A signature was destroyed by moving the pointer away from it.** Reported from the
playground and reproduced there before a line was changed: one stroke on screen after the
mouse button came up, and **none** once the mouse left the box. `pointerleave` shared the
handler that ends a stroke — which is what it is for, since a pen that goes past the edge
with the button down never sends `pointerup` to the surface — and once the pen had already
lifted there was nothing in progress, so the handler fell through to committing the strokes
from before the *last* one. With one stroke drawn that is nothing at all, and the answer
went back to null.

**Both renderers had it, in the same shape.** That is what two independent implementations
of one control cost, and why the parity case is held by hand in each: the conformance
fixtures speak filling in and clicking by accessible name, and there is no way to say
"draw" in that vocabulary.

Every case that existed moved the pointer and lifted it, which is the one sequence that
cannot show this — the thing a person does next is move their hand away. The new cases do
that, twice, and keep the two behaviours the fix had to leave alone: a pen leaving
mid-stroke still ends that stroke, and a tap that never moved still counts as not having
signed. Recorded as **B6** in the safety analysis, because an answer being destroyed after
it was given is a different failure from a control that will not take one.

**Three things the roadmap said were missing are built, and it kept saying it.** Measured
rather than proofread: the drag gesture that makes a row out of two fields shipped on
26 September — aim at a field's side on the rendered form and the side decides the order —
and the draft endpoint and token shipped in 0062, with `POST /f/:path/drafts` handing back
the only key to a draft it signs itself, `PUT` and `GET` requiring that key, and a migration
notice in both renderers. One of the three was *written into the roadmap by the same
release that shipped what it called absent*.

Two of the three are now derived in `apps/docs/src/claims.test.ts` from the source of
`@formancy/server-core` and the routes `app.ts` registers, rather than from any wording
about them: the day publishing gains a stale-base refusal, the item asking for it fails.
The third — the row gesture — is fixed by removing the claim instead of guarding it: a
sentence naming what is absent goes stale silently, so the roadmap's list is now the one
place an absence is named, and the argument above it stopped ending in one.

**And what actually remains is first on that list: collision control on form editing.** The
409 pattern exists pointed the other way — a submission declares the version it rendered
and a stale one is refused with `FORM_VERSION_CHANGED` carrying the current schema —
while `publishForm` takes a path and a schema and declares nothing, so the second of two
editors overwrites the first in silence.

**A page can be taken away without taking its questions.** `addPage` shipped in 0.3.0 with
no way back: `removeField` removes a container WITH its children, so an author who made a
wizard by mistake had to delete every question and type them again. `unwrapField` is the
model tree's equivalent of `unwrapLayoutNode`, which the arrangement tree has had since
layouts existed — `u` on the structure tree, one undoable step.

**A page's questions join the neighbouring page rather than the top level**, and that is
not a detail. Hazard D8 in the safety analysis: the engine gives a top-level field that is
not inside a page to step ONE wherever it sits, so two questions authored on step two and
left beside step three are asked on step one — collected correctly, in the wrong place. So
they merge into the page before, or the page after when there is none before, which keeps
the document in the order somebody typed it either way; only the LAST page leaves the form
unpaged. The move is announced by name, because the tree looks like a flat list of questions
whichever step they are on. The obvious implementation — splice the children in where the
container stood — was built first, passed its tests, and produced exactly the shape D8 says
the builder cannot ([0089](docs/decisions/0089-a-page-is-unwrapped-into-its-neighbour.md)).

**It refuses three things**, each for a different reason. A leaf, because unwrapping is not
another word for deleting. A repeater, because its children describe one ROW and lifting
them out would keep the first row and lose every row after it — silently, since the document
that comes out is valid. And a group a rule addresses or reads inside: a group carries the
answer, so unwrapping renames every path beneath it, layouts follow because a placement is
structured data, and a rule's condition is CEL source that this will not rewrite by pattern.
The rule is named instead.

**And a page carrying a `skip` rule could not be deleted at all.** Measured while writing
the above, through `removeField`: a `skip` names a page KEY, so removing the page left a
rule aimed at nothing and the validator refused the whole edit — *"visa is not a page"*.
Conditional page routing shipped in 0.3.0, which means every page anybody routed around has
been undeletable from the builder since that release. The rule is only ever about the page,
so it now goes with it — in both commands.

**The builder writes both of spec 3's rule kinds.** They shipped as things a developer
writes by hand and 0.3.0 said so plainly — this is the other half, because a rule kind
nobody can reach from the builder is the wizard's shape all over again. A page's panel
offers “Skip this page when” with the condition editor; a field's offers “Ask the
deployment about the answer”, which takes a **check's name** rather than a condition,
since a check has no expression and offering one would be offering something the rule
throws away. A page is offered nothing else, because every other kind on a page is refused
by the validator.

**And it found that no rule could ever be written on a field inside a page.** The panel
composed a rule's target by joining the key path, so a field the tree calls
`about.needsVisa` was addressed as `about.needsVisa` — while the model calls it
`needsVisa`, because pages are transparent for data. Every rule written there was refused
with *"No field has the data path"*, in the builder, for as long as pages have existed.
`dataPathOf` was in `builder-core` doing exactly this job for renames and layout pruning,
and is exported now.

**The release that freezes spec version 3.** A document written against version 3 will
validate against every future release that speaks it. What version 3 added — `signature`,
the `tagpicker` widget, the `check` and `skip` rule kinds, and `optionsSource` on a
list-valued field — and what freezing it costs are in
[`MIGRATIONS.md`](./MIGRATIONS.md).

The direction that costs something is the other one, and it is worth saying before the
list rather than after it: **a reader pinned to `0.2.0` refuses a version 3 document**
rather than ignoring the part it cannot read. That is the whole point of the version line.
Upgrade the readers before the documents.

**A form can be translated in the product now.** `label: { $t: "name" }` has been valid
since version 1 and the engine has always resolved it — and nothing in the builder could
produce one, so translated content was a feature a developer could hand-write and an author
could not reach. The admin has a **translations** tab.

The command that matters is **extraction**: it turns the words somebody already typed into
a message reference and seeds the default locale with them, so the form reads exactly as it
did a moment before. A catalogue editor would have been the obvious surface and the one
that helps least — it presumes the document already refers to messages, and nothing could
make it. One press does every labelled field, because field by field is a chore people
abandon halfway.

**A message nothing refers to any more is listed, never collected.** Rename or delete a
field and its translations stay, with what they said. The tidy instinct is to sweep them;
the cost of keeping one is bytes and the cost of discarding one is somebody's work
([0084](./docs/decisions/0084-a-translation-is-authored-not-imported.md)).

An untranslated message is **marked** rather than shown as its fallback, because "it looked
fine in the preview" is how a language ships half-finished. The default locale cannot be
removed, and the refusal says why.

**And the language being worked on is previewed**, beside the table. An engine resolves
text in one locale fixed for its lifetime, so showing a translation used to mean changing
the document's `defaultLocale` — an edit to the form in order to read it. The pane builds a
second engine instead. An untranslated message falls back there exactly as it will for a
visitor, because a preview showing message ids would teach a translator that the fallback
is broken when the fallback is the feature.

**A catalogue goes out and comes back as a file**, for a team with a vendor and a
translation memory who work outside the product entirely. It carries the **source beside
every target**, because a list of ids and blanks tells a translator nothing —
`country.option.CH` is the schema's name for a thing rather than the thing — and a
memory matches on source text. Untranslated messages travel with an empty target rather
than being left out, since a file that omits them is a file saying the language is
finished.

Coming back, three things are refused or reported rather than done quietly: an **empty
target never erases** a translation already there, because a partial file from a vendor is
normal; an id **the form no longer has** is reported and not written, since resurrecting
one as an orphan makes the count of what is left wrong forever; and a target whose
**source has changed** since the export is written *and* named, because it was translated
from older wording and a reviewer has to see which.

Not XLIFF, deliberately: that is a format with a specification, a namespace and versions,
and shipping half of one would be worse than shipping none. This shape converts to it in a
script somebody can write in an afternoon.

**The one press reaches every text the format has**: a field's label, an option's label, a
grid column's heading and a layout node's label. `Text` appears in exactly those four
places, and the ids it mints need not be stable — a reference lives *inside* the thing it
names, so reordering options or moving a section carries it along.

*An earlier draft of this entry said the button leaves "options, placeholders and help
text" for later. The format has no `placeholder` and no help text at all, so two of those
three named nothing: the sentence was written from a memory of other form builders rather
than from this one's schema, in a changelog whose subject is this one's schema. Recorded
rather than quietly corrected, because it is the failure this repository's documentation
rules exist for, and it got past me three times in one afternoon — into the roadmap, the
changelog and a decision record.*

**`kind: "skip"` — a page a form walks past.** The last thing the roadmap deferred, and it
went into version 3 rather than becoming the only thing in a version 4: a rule kind costs a
version whenever it lands.

Its target is a page's **key**, not a data path, and that is measured rather than chosen: a
`visible` rule aimed at a page is refused with *"No field has the data path"*, because
pages are transparent for data and a page therefore has no path at all.

**The fields on a skipped page are hidden**, which is the half that matters — a required
answer on a page somebody never saw is a form that cannot be submitted and will not say
why, with the error on a page they cannot reach. A skipped page is walked past **in both
directions**, because skipping it forward and stepping into it backward is the shape
nobody can reason about.

Page indices stay absolute, so `pageOf` and `goTo` still mean what they meant;
`engine.pages()` marks an entry `skipped` rather than returning a shorter list. Both
renderers gained `canGoNext`/`canGoBack`, because `page < pageCount - 1` stopped being the
question: the last live page is not always the last page
([0087](./docs/decisions/0087-a-page-can-be-walked-past.md)).

And the wizard carries a revision now. Walking past a page changes which steps exist while
leaving the position alone — so a binding whose store snapshot was the page number saw the
same number, did not re-render, and went on naming a step the form had stopped taking.
Found by a test that asserted the stepper after an answer changed.

**`kind: "check"` — a validator the deployment answers, and the last construct version 3
was waiting for.** An asynchronous validator could never be `async: true` on a `validate`
rule: a CEL expression is pure and synchronous by construction, and every structural
property the engine has rests on that — the dependency graph is walked out of the AST,
cycles are refused at save time, evaluation is bounded by a clock. So it is a different
kind of rule, which is what [0042](./docs/decisions/0042-freeze-the-spec.md) said when the
spec was frozen the first time.

It names a check and never an address, exactly as `optionsSource` does: a URL in a document
is a deployment detail frozen into a published version, and a way to make a server inside a
private network fetch something for you. The document says which check; the deployment says
how to answer it.

**Every call carries a generation, and a verdict from an old one is dropped** — the bug
every implementation of this ships with. Somebody types an address, the check goes out,
they correct it, and the first answer lands second and marks the corrected address taken.
Debouncing narrows that window; only a token closes it. `engine.settle()` resolves when
nothing is in flight, so a host can await it before submitting rather than sending a form
whose verdict was not in, and `checking` on the snapshot becomes `aria-busy` in the
composed props — never `disabled`, which would blur whoever is typing
([0086](./docs/decisions/0086-a-check-is-named-and-answered-elsewhere.md)).

**And it found that the server has never replayed as the server.** Wiring checks meant
passing `mode`, and nothing ever had: `createFormEngine` defaults to `client`, so every
server-side replay since `runsOn` shipped ran the **client's** rules. A `runsOn: "server"`
rule — a uniqueness check, the reason the property exists — was skipped in the one place it
was meant to run, and a `runsOn: "client"` rule ran in the one place it was meant not to.
Both halves backwards, in the product. The engine had unit tests for the behaviour and the
server had tests for submissions; the seam between them was tested by neither, which is
what the two new cases now do.

**`widget: "tagpicker"` — several answers, narrowed by typing.** The half of the combobox
row that was still missing: one answer from a list the document holds is `typeahead` on a
`select`, and this is the many-answer one. A **widget and not a field type**, because the
answer is unchanged — an array of offered option values in the options' own order, which is
what a `selectboxes` stores without it. What changes is that a list too long to tick
through becomes usable. Every chip carries its own remove button named after the answer it
removes, because "Remove" three times over tells a screen reader user which nothing.

Building it found two things that were quietly wrong, both older than the feature:

- **The version gate asked whether a field had a widget, not which one.** `widget` arrived
  in version 2, so the check answered correctly for every version 2 widget and said nothing
  about any later one — a version 2 reader given a `tagpicker` would have rendered tick
  boxes, collected the same answers and looked entirely correct. That is the silent failure
  the version line exists to prevent, and it would have shipped inside the feature that
  introduced it.
- **A sourced list answer was never checked.** `sourcedAnswers` collected values with
  `typeof held !== 'string'`, and an array is not a string, so every value in a
  `selectboxes` with an `optionsSource` would have been stored with nothing having looked
  at it — hazard A7 wearing a different shape of answer. `optionsSource` widens to
  list-valued fields in version 3, and the walk widened with it, because shipping one
  without the other is a hole waiting for whoever did the second
  ([0085](./docs/decisions/0085-a-tag-picker-is-a-widget-and-a-widget-has-a-version.md)).

The control is a labelled combobox with a list of chips rather than a fieldset: a
`selectboxes` without the widget is a group of controls and a legend names it correctly,
while a tag picker is one control plus a record of what has been chosen. The first version
built it as a fieldset, which named the group and left the box somebody types into with no
accessible name — caught by the case that asks for the combobox by name.

**`signature`, and the spec version 3 that carries it.** The last of the three components
form.io and FormEngine both charge for, and the only one still unbuilt. A signature is
**points, or a name** — `{ "drawn": [[[12, 40], …]] }` or `{ "typed": "Mara Lindqvist" }`,
never both and never a picture. Points scale, diff and survive a re-render; a PNG does none
of that and puts a megabyte of base64 in a submission nobody can read. Whole numbers inside
a `box` the field declares, because a submission is bound to a canonical hash and that hash
must not depend on how a browser rounded a pointer event. `maxPoints` bounds it: it is the
one answer whose value is an unbounded nested array.

**Typing your name is the second route, not a fallback with an apology.** It is how most
people sign most things and the only route a keyboard has, so a field offering drawing
alone would be a WCAG 2.1.1 failure with a legal signature attached to it.

**Stroke timing is refused rather than omitted.** Velocity is what makes a signature
biometric, and biometric data is a category (GDPR Article 9) nothing here is equipped to
hold. Said plainly alongside it: this software cannot verify a signature. There is no
identity proof, no certificate and no timestamp authority, so a qualified electronic
signature under eIDAS needs a qualified provider
([0083](./docs/decisions/0083-a-signature-is-points-or-a-name.md)).

**Spec version 3 is open**, and `MIGRATIONS.md` says what it added and what upgrading
costs — nothing inside the document, and one thing outside it: every reader of your forms
has to speak version 3, because a reader pinned to 2 refuses a version 3 document rather
than dropping the answer it cannot render. Opening it required generalising the version
gate, which read `if (specVersion !== '1') return []` — right while there were two versions
and silently wrong the moment there was a third, since a `richtext` in a version 1 document
would then have been waved through by a function that had stopped looking.

**And the builder now steps one version at a time.** Its upgrade button was the literal
"Move it to version 2" over an `upgradeSpec()` with no argument, which would have moved a
version 1 document straight to 3 — costing it every reader pinned to 2, for a type that
only needs 2.

**A part-filled form can be saved and resumed, and now somebody can watch it happen.**
The parts were all built and none of them was demonstrated — three public routes, a token
that addresses a draft, a notice both renderers ship for a resume that lost answers — which
is this repository's own named failure: prose saying a feature exists and a build where
nobody can see it working are two different claims. The admin's **fill in** tab opens the
published form against the server and does the three things the documentation asks of a
host: it saves two seconds after the typing stops rather than per keystroke, it keeps the
token the server minted and sends it in a header rather than a URL, and it shows the resume
notice and refuses to save a draft that came back read-only. The public routes are called
the way a respondent's browser calls them, without a session
([0082](./docs/decisions/0082-the-draft-flow-is-demonstrated-in-the-admin.md)).

Not demonstrated there, and said rather than implied: the **anonymous** submission path.
The admin is signed in, so its submissions skip the proof-of-work challenge.

**A wizard is something an author can make now.** It was the one thing a developer could
write by hand and the builder could not produce: the format has `page`, the engine walks
the pages and refuses to advance past a problem, both renderers draw the stepper, and
there was no route to one. `p` in the structure tree adds a page, beside `a`, `m` and
`Delete`, and it is in the legend the tree renders.

**The first page takes the fields already at the top level**, which was decided by
measuring the engine rather than by taste. A top-level field that is not inside a page is
given to page one *wherever it sits*: in `bare1, page one, bare2, page two` the engine
reports pages 0, 0, 0, 1, so `bare2` is drawn between the two pages and renders on the
first. No builder tree can show that honestly. So "add a page" to an unpaged form means
"make this form a wizard", the form somebody already built becomes page one, and it is one
undoable step and announced — a command that rearranges every field in the document is not
one to perform quietly. `validTargets` stops offering the bare top level once a form has
pages, which is what keeps the shape from coming back on the next insertion
([0081](./docs/decisions/0081-a-page-absorbs-the-form-it-joins.md), and D8 in
`SAFETY-ANALYSIS.md`, whose residual is that the **format** still permits the shape —
refusing it there is a spec change and version 2 is frozen).

A test had to be corrected rather than the code: `commands.test.ts` asserted that a leaf
may land in any container, including the top level of a paged form. True of the validator,
false of the engine.

### What 0.3.0 knowingly does not have

`RELEASING.md` asks a release entry to say this, because the absence a reader discovers
for themselves is the one that costs them a day. Everything 0.2.0 listed is still true
unless it appears below; these are the ones this release adds or changes.

- **The builder cannot write a `check` or a `skip` rule.** Both are authored by hand or by
  an agent. The condition editor compiles conditions to CEL already, so each is a target
  picker and a kind — and until it learns them, conditional page routing is a thing a
  developer can write and an author cannot make, which is the shape the wizard was in one
  release ago.
- **A check has no declared dependency.** It re-runs when its own target changes, not when
  something else it read changes, so a check that reads a second field is stale until its
  own is edited. Deriving dependencies is what the CEL AST is for, and a check has no AST.
- **Nothing debounces a check.** It runs on every committed value, which for a text field
  is every keystroke a renderer commits. The timer belongs to whoever pays for the call,
  and nothing here warns that the obvious implementation is expensive.
- **A signature cannot be verified by this software**, and nothing claims otherwise: no
  identity proof, no certificate, no timestamp authority. A qualified electronic signature
  under eIDAS needs a qualified provider; this is a mark on a form.
- **Catalogue exchange is JSON, not XLIFF.** A vendor asking for XLIFF gets a file that
  converts to it in a script. Half an XLIFF implementation would fail inside somebody
  else's tool, where nothing here could explain it.
- **A form can still be authored with every page skipped**, and nothing refuses that
  document — whether every page is skipped depends on the answers and is not knowable at
  publish.
- **The `fill in` tab does not demonstrate the anonymous path.** The admin is signed in, so
  its submissions skip the proof-of-work challenge. The draft routes take no identity at
  all, so those are exactly the public ones.
- **Appearance is still reviewed rather than verified**, and this release leaned on that
  harder than the last: a signature surface, a chip list and a stepper that hides a step
  are all things jsdom cannot measure. The numbers quoted for them were taken in a browser
  by hand.

## 0.2.0 — 2026-09-28

**The beta, and the release that freezes spec version 2.** A document written against
version 2 will validate against every future release that speaks it; what version 2 added
and what freezing it costs are in [`MIGRATIONS.md`](./MIGRATIONS.md). The short of the
cost: an async validator and a `signature` field type are now spec 3 features.

`0.2.0` is also the first release that **reads** version 2. `0.1.0` predates spec
versioning and pins documents to `{ "const": "1" }`, so it refuses a version 2 document
rather than ignoring the property — which is the loud failure rather than the silent one,
and still a failure.

*This entry is written for somebody integrating formancy, and it is a summary. The
argument behind each decision is in [`docs/decisions/`](./docs/decisions/), each record
naming the test that fails if the decision is violated; the blow-by-blow development
record is the git history.*

### Breaking, and behaviour that changed under you

- **Drafts need a token, and there is no compatibility window.** `PUT` and
  `GET /f/:path/drafts/:draftId` were unauthenticated and the id came from the caller, so
  anybody who guessed an id could read or overwrite a part-filled form — and an overwrite
  is then submitted under the victim's name, with nothing in the submission or the audit
  log saying the content was not theirs. `POST /f/:path/drafts` now starts a draft and
  returns an id the caller did not choose plus an HMAC over it, required in
  `X-Formancy-Draft-Token` on both other routes and compared in constant time. A wrong
  token is answered exactly like a draft that is not there, so the reply cannot enumerate
  ids. A window in which the old routes kept working would be a window with the hole open
  ([0062](./docs/decisions/0062-a-draft-carries-its-own-key.md), C5 in
  [`SAFETY-ANALYSIS.md`](./docs/regulatory/SAFETY-ANALYSIS.md), and
  [`MIGRATIONS.md`](./MIGRATIONS.md)).
- **An answer is checked against the options offered.** A `select` offering CH and DE
  accepted `XX`; a `radio` offering `red` accepted `plaid`. The controls could not produce
  it, but a payload posted at the endpoint is not a control. `modelViolations` refuses it
  with the code `option`, on the value and never the label, and only when the document
  carries the options. Stored submissions are never revalidated, so nothing already
  collected changes — but **a resumed draft holding an option the author has since deleted
  now reports `option` where it used to say nothing**
  ([0076](./docs/decisions/0076-an-answer-is-one-of-the-options.md)).
- **A chooser stores a string.** A `select` or `radio` answer that is an object, an array
  or a number is refused with `type`. `{"canton": {"$gt": ""}}` used to be stored with
  nothing having looked at it.
- **A `date` answer's shape is checked.** Version 1 fixed `date` as a date-only ISO 8601
  string and nothing enforced it, so a deployment posting `19/09/2026` was accepted until
  now and will start failing with `shape`. The freeze promises a version 1 *document*
  keeps validating, not that a malformed *answer* keeps being accepted.
- **A spec 2 document is refused by a spec 1 reader**, by name, with the fix in the
  message. Going backwards is refused rather than performed: dropping what version 2 added
  is data loss wearing the word "conversion".

### The format — version 2, and what it added

Five field types: **`selectboxes`** (several answers from one list, stored in the options'
own order; nothing ticked is `[]` and never null), **`file`** (the submission stores what
each file is and where it went, never its bytes), **`richtext`** (a small closed grammar
rather than HTML — no path from an answer to `innerHTML`, no sanitiser to keep correct
forever, and a `javascript:` link renders as the text somebody typed,
[0052](./docs/decisions/0052-richtext-is-not-html.md)), and **`time`** and **`datetime`**.
One canonical form per temporal type, `earliest`/`latest` bounds rather than `min`/`max`,
and no per-field `timezone` property: a `datetime` is an instant, a `time` is a wall clock.

Three layout kinds: **`tabs`** (presentation, not pages — a field in a closed tab is still
validated and still submitted), **`table`** (a grid whose columns line up across rows; not
a `<table>`, because arranging fields in columns is not tabular data), and **`qrcode`** (a
second view of an answer a field node already places — not a field type, because it
collects nothing).

Four widgets, through a new `widget` property that says how a field should *look* without
changing what it *stores*: `toggle` on a checkbox, `datagrid` on a repeater, `typeahead`
on a select, `scanner` on a text field. A renderer that ignores a widget is still correct,
because the field renders as its type.

And: **`optionsSource`**, so a `select` can take its answers from the deployment rather
than from the document — nothing in formancy fetches anything, the host supplies the
resolver ([0077](./docs/decisions/0077-options-may-come-from-a-named-source.md));
**`span`** on a child of a `table` layout; **`columns`** on a datagrid; and condition
groups, so one rule can combine several comparisons with `all` or `any`.

A grid's rows are flat: a `datagrid` column naming a `group` is refused when the document
is saved, because both renderers flatten a group into its leaves and one heading would
then name two controls ([0078](./docs/decisions/0078-a-grid-row-is-flat.md)).

### Packages

Four reach npm for the first time: **`@formancy/builder-react`** — the embeddable builder,
and the package a prospective adopter most wants to see — along with
**`@formancy/challenge`** (the proof-of-work scheme, isomorphic), **`@formancy/mcp`**
(formancy as seven tools for a coding agent) and **`@formancy/tiptap`** (the rich-text
editor a host supplies; ProseMirror is larger than the engine, so it is never a dependency
of a renderer).

`@formancy/themes` ships four appearances — Blueprint, Dusk, Paper and Pop — beside the
builder's own. Every part the renderers emit is styled by every one of them, and the test
that says so derives the list from the renderers rather than from a list somebody
maintains.

### The server

- **File uploads.** A file is *offered* before any bytes exist, *stored* when they arrive,
  and *claimed* inside the submission's own transaction — so a submission exists if and
  only if the files it names belong to it. `accept` and the size limit are enforced at the
  offer, before a byte is sent, because a browser's filter means nothing to somebody
  posting at the endpoint. Unclaimed files are collected after a day, bytes first and the
  row second. Files come back as authenticated attachments with `nosniff`, never inline
  ([0055](./docs/decisions/0055-files-are-claimed.md)).
- **An S3-compatible object store**, verified against a real Garage instance in a
  container. Local disk stays the default and is the only store needing no external
  service; configuring both is refused rather than resolved by precedence.
- **Webhook delivery** through a transactional outbox, with a per-destination circuit
  breaker and dead deliveries you can replay from the admin — a self-hoster has no ops
  team watching a dashboard, so a failing destination has to be visible in the product.
- **Audit logging**, written in the same transaction as the mutation it records, and
  covering submission reads as well as writes.
- **A proof-of-work challenge** for anonymous submissions, with no third party in the
  request path and no cookie: `FORMANCY_CHALLENGE_SECRET`, stateless. It hashes
  synchronously because `crypto.subtle` made the defender pay about 18× what an attacker
  pays ([0059](./docs/decisions/0059-proof-of-work-not-a-captcha.md)).
- **Rate limits at four scopes**, both draft routes included. One public route is
  deliberately unlimited and now says so in the documentation.
- **A resumed draft says what changed while you were away**, and a publish is one
  transaction rather than three storage calls that could half-succeed.
- **The server image is published and signed**, at
  `ghcr.io/sharkysan/formancy-server:v0.2.0`, with a compose file for it. There is
  deliberately **no `latest`**: the SOUP declaration tells a manufacturer to pin an exact
  version, and publishing a moving tag would contradict that in the most convenient place
  to do it.

### The builder and the admin

- **Every property the format has is configurable, and a guard says so.** The property
  panel is generated from the spec's own JSON Schema, so a new property arrives with its
  control rather than two releases later.
- **Keyboard before pointer.** `w` puts two arrangement items side by side, Escape closes
  every dialog in the arrangement pane, and focus follows the field rather than the row
  number. WCAG 2.2 SC 2.5.7 requires a keyboard path for every drag, so the command was
  built first and the gesture second.
- **Drag and drop on the form preview**, with a drop indicator that is actually drawn:
  dropping beside a field puts both in a row, as one undoable command.
- **Describe a form and get one.** `PromptPane` takes a description and returns a document
  the validator has already accepted.
- **Rows can be reordered while a form is being filled in** — `engine.moveRow`, with Move
  up and Move down in both renderers. Known limitation: focus is lost on a reorder.
- The admin has a **Webhooks tab**, looks like the rest of formancy.ai, and is tested. A
  new form starts at spec version 2.

### Accessibility

The conformance run audits every mount and every DOM-mutating change with axe, and found a
real bug on its first run. The engine owns ids and `aria-describedby` composition, so
correct wiring is a property of the architecture rather than of three implementations. A
`toggle` is deliberately **not** `role="switch"`: it is a checkbox that looks like a
switch. Stated plainly — automated checking catches roughly 57% of machine-detectable
issues, no manual screen-reader audit has been done, and there is no VPAT.

### Supply chain

Every tarball carries npm provenance binding it to the workflow run, the commit and the
repository. Each release attaches a CycloneDX SBOM signed keylessly with cosign, and the
workflow refuses to continue if the CEL evaluator is missing from it. The image is signed
by digest, never by tag. Every third-party action in the release workflow is pinned to a
commit hash. There is no signing key, so there is none to leak — see
[`RELEASING.md`](./RELEASING.md) for how to verify any of it.

### Fixed

Selected, where an integrator would notice:

- **A strict CSP needs no configuration now, including `style-src`.** Angular's component
  style was a `<style>` element that `style-src 'self'` blocks, which silently undid a
  two-column table layout in that renderer
  ([0079](./docs/decisions/0079-a-host-is-undone-without-a-stylesheet.md)).
- **A two-column `table` layout never produced two columns in Angular** — the host element
  was its parent's only grid item.
- **A rule reading a list field now hides what it was told to hide.**
- **An expression that compiles and then never works is refused at publish**, not at
  render, so a form already out there keeps opening for whoever is filling it in
  ([0054](./docs/decisions/0054-expressions-that-never-work.md)).
- **The rich-text editor was invisible.** A bare `contenteditable` has no border, no
  padding and no height, and no theme knew the part's name.
- **`FORMANCY_CHALLENGE_SECRET` did nothing under docker compose**, and the container was
  broken by a missing dependency with nothing noticing.
- **The server's membership check could not run.** `createApp` never set `optionsSources`,
  so the server half of `optionsSource` was unreachable while the hazard analysis stated
  the constraint unconditionally.
- **A file that uploaded is no longer thrown away because a later one failed.**
- **Date and time fields show a calendar or a clock on iPhone**, and fit their field.
- **A checkbox and a radio answer the pointer.** Neither had a hover or a press of its
  own, and the rule every control shares outranked `:checked` — so hovering a *chosen*
  radio repainted it as unchosen
  ([0080](./docs/decisions/0080-a-choice-control-dresses-its-own-states.md), and D7 in
  `SAFETY-ANALYSIS.md`).

### Documentation

The website deploys as one static site: landing page, playground and documentation under
one origin, with a sitemap, link previews and a social card rendered from source rather
than exported by hand. The landing page and the README now say what a manufacturer can do
with this — formancy is not a medical device and claims no conformity, and it ships the
characterisation needed under IEC 62304 to treat it as software of known provenance.

Several documentation claims were wrong, and are now guarded rather than merely corrected:
a bundle-size gate that does not exist, a spec version no released package spoke, "adding
a field type is a compatible change" in four documents at once, per-package test counts
transcribed into the SOUP declaration, and the regulatory set saying the spec is frozen at
version 1. `CLAUDE.md` gained the enforcement half of the rule that produced them.

### What 0.2.0 knowingly does not have

[`RELEASING.md`](./RELEASING.md) asks a release entry to say this, because the absence a
reader discovers for themselves is the one that costs them a day.

- **No submission token bound to the form version.** This is the gap that keeps the
  public plane off a public deployment. Everything else guarding it — the origin
  allowlist, the rate limits, the proof-of-work challenge, the body cap — is in place.
- **The server writes no log at all.** Fastify is constructed with the logger off, so no
  submission content can reach one and nothing will tell an operator why a request
  failed. The audit log records mutations, including submission reads, and is all there
  is. A deployment that adds a logger owns the redaction question alone.
- **The rate limiter's store is per process**, so it is wrong behind more than one
  replica. Documented rather than fixed.
- **No virus scanning, no resumable or multipart uploads, and no presigned uploads.**
  Bytes still pass through the server, so the request body cap is the ceiling on a file.
- **`signature`, a many-answer tag picker and async validators are spec 3**, now that
  version 2 is frozen. None of them is reserved ahead of use.
- **No manual screen-reader audit and no VPAT.** The accessibility claim rests on
  automated checking, which catches roughly 57% of machine-detectable issues.
- **Appearance is reviewed, not verified.** jsdom implements no layout, and no
  application in this repository renders the Angular bindings in a browser at all.
- **Nothing verifies a release after it is published.** Every gate runs inside the
  workflow that publishes, against the tree it built from.

## [0.1.0] — 2026-09-20

The first release. **Spec version: `"1"` (frozen).**

### Read this first

The *spec* is frozen; the *packages* are not. A form document written today
keeps working, and the submissions stored against it keep their shape. The
package APIs are pre-alpha and will change before 1.0.

The packages are **on npm** under the
[`@formancy`](https://www.npmjs.com/org/formancy) scope: `@formancy/spec`, `@formancy/expressions`, `@formancy/core`,
`@formancy/react`, `@formancy/angular`, `@formancy/conformance`,
`@formancy/builder-core`, `@formancy/server-core`, `@formancy/server` and
`@formancy/themes`. Each was
published from CI with a SLSA v1 provenance attestation, so `npm audit
signatures` can say which workflow run and which commit built the tarball you
installed.

`@formancy/builder-react` is not among them. It was written after this release
was cut and lands in the next one; clone the repository to use the builder
today.

Do not deploy the server anywhere public. It has authentication, role-based
authorization, a fail-closed access gate on anonymous submission, per-IP rate
limiting and a request body cap — but no challenge, no submission tokens and no
audit logging. The route comments say so too.

### What it does

A form is a JSON document. An engine evaluates it — visibility, requiredness,
calculations, validation — and the **same compiled engine runs in the browser
and on the server**, so the two cannot disagree about whether a submission is
valid. Renderers for React and Angular bind to it natively and emit your markup,
not ours.

### The spec, version 1

Frozen on 2026-09-20. It shipped as `"0"` and unstable first, because three
things about the model turned out to be undiscoverable without a renderer and a
server actually using it. All three now have answers:

- **A hidden field's answer.** `clearOnHide`, defaulting to true, decides
  whether it is pruned — and the server applies its own reading, so a client
  cannot smuggle data into a branch the person could not see.
- **A repeating-group row's identity.** Each row carries `_id`, minted by the
  engine, in the data. Position was never an identity: removing a row renumbers
  everything after it. `_id` is reserved and no field may use it.
- **Where a validation check runs.** `runsOn: 'both' | 'client' | 'server'` on a
  validate rule. Metadata rules may not set it, because a visibility rule that
  differed between the two sides would leave the server unable to check what the
  browser did.

**Twelve field types:** `text`, `textarea`, `number`, `checkbox`, `select`,
`radio`, `date`, `hidden`, `static`, `group`, `page`, `repeater` — all twelve
rendered, and all editable in the builder. Deferred type
names are reserved, so adding `file` or `datetime` later is a compatible change.

**Five rule kinds**, all written in CEL: `visible`, `disabled`, `required`,
`computed`, `validate`.

**Validators:** `required`, `min`/`max`, `minLength`/`maxLength`, `pattern`
(anchored), and a closed format list — `email`, `url`, `uuid`.

**Layouts render.** `layouts` places fields side by side, in sections, in an
arrangement that is not model order — and both renderers do it identically. The
DOM order is the layout's declared order and the stylesheet places by source
order alone, so reading order, tab order and visual order cannot come apart
(WCAG 1.3.2, 2.4.3); a row reflows to one column with a media query rather than
a measurement (1.4.10); a row carries no semantics and a labelled section is a
real `group` (1.3.1).

**Optional sections:** `i18n` for message catalogues, so any text a person reads
can be `{ "$t": "some.id" }` instead of a literal; and `layouts`, for named
arrangements of one model. A form using neither behaves exactly as if neither
existed.

### Packages

| Package | What it is |
|---|---|
| `@formancy/spec` | Types, JSON Schema, canonical hash, `diffSchemas`, validation |
| `@formancy/expressions` | CEL, behind our own facade, with the safety policy |
| `@formancy/core` | The engine. No framework, no DOM, no Node |
| `@formancy/react` | React 19 bindings, via `useSyncExternalStore` |
| `@formancy/angular` | Angular 22 bindings, zoneless and signal-based |
| `@formancy/conformance` | The behavioural suite, published so others can self-certify |
| `@formancy/builder-core` | Headless schema editing: commands, undo/redo, legality |
| `@formancy/builder-react` | The builder UI: structure tree, field palette, property panel, logic authoring. Keyboard-first, no drag surface |
| `@formancy/server-core` | Use cases, framework-free |
| `@formancy/server` | Fastify routes, PostgreSQL, auth runtime |
| `@formancy/themes` | Two reference form themes, plus the workbench chrome for the tools. Nothing depends on them |

### Engine

- Dependencies are extracted statically from each expression's AST, so a form
  that could loop is **refused when it is saved**, with the cycle named, rather
  than discovered by somebody filling it in.
- The clock and randomness are injected and frozen per pass. The engine never
  reads an ambient `Date.now()`, which is what makes the server's replay a check
  rather than a second opinion.
- Snapshots are identity-stable, so React needs no memoisation and Angular's
  `OnPush` sees the change.
- The engine owns element ids and ARIA composition, so both renderers wire
  accessibility identically and the `useId` hydration-mismatch class of bug does
  not exist here.
- Metadata expressions fail **open**, validation expressions fail **closed**. A
  broken visibility rule shows the field; a broken check rejects the submission.
- **No `eval` and no dynamic function construction anywhere**, so formancy runs
  under a strict Content-Security-Policy with no configuration.

### Renderers

React and Angular pass the **same conformance fixtures with no
framework-specific skips**. Neither ships a CSS file. Styling attaches to
`data-formancy-part` and `data-state`.

Two reference themes — Blueprint (light, technical) and Dusk (dark, rounded) —
are deliberately different design languages rather than two palettes. The
playground switches between them to demonstrate that the renderers emit no
styling of their own. If either theme had needed a component change, the claim
would be false.

### Server

Twelve endpoints across two planes. The public plane is unauthenticated by
opt-in; the management plane requires a session or an API key and runs
`can(actor, action, resource)` on every route.

- A submission is replayed server-side against the exact version the client
  rendered. Every computed value is recomputed and **overwritten**; visibility
  and requiredness are recomputed; hidden branches are stripped. What is stored
  is the canonical result, not the request body.
- Published versions are immutable, enforced by a **database trigger** rather
  than application code, so it holds for every path into the database.
- A submission binds to its version by foreign key *and* by schema hash — one
  for joins, one for tamper evidence.
- Drafts migrate lazily on resume, driven by diff severity. Answers belonging to
  removed fields move to `data.__orphaned` and are never deleted. **Submissions
  never migrate.**
- Login is enumeration-resistant: a missing user costs the same argon2
  verification as a wrong password.
- A form is **private until opened**. `PUT /f/:path/access` turns on anonymous
  submission and optionally pins an origin allowlist, which is matched exactly
  — a missing `Origin` is refused, and an empty allowlist allows nothing rather
  than everything. Access is a property of the deployment rather than of the
  form document, so exporting a form cannot carry "anyone may submit this"
  across a boundary where it is wrong.
- The public submission route is **rate limited per IP** — 30 a minute by
  default — and counts attempts rather than successes, so a refused request
  still costs an attacker their budget. Login is limited to 10 a minute, which
  matters because enumeration resistance makes each wrong guess cost a full
  argon2 verification. Requests are capped at 256 kB before the JSON parser
  sees them.
- Every `pattern` is checked for catastrophic backtracking at publish time and
  a vulnerable one is refused — a form author's regular expression is run by
  the server against submitted text, and it cannot be timed out once started.
  The check found a polynomial case in formancy's own email format the first
  time it ran.
- CSV export unions columns across every version a form has had, and neutralises
  spreadsheet formulas — type-aware, so a numeric `-5` stays `-5`.
- **Webhooks** are queued by the same transaction that stores the submission,
  so a delivery exists if and only if the submission does. Delivery resolves
  the hostname itself, refuses if any returned address is private, and connects
  to the address it checked through a pinned agent — "validate the URL then
  fetch it" is defeated by DNS rebinding, since the two lookups are
  independent. Redirects are not followed, the response is capped at 64 kB and
  never interpreted, and the signature is Stripe's scheme so receivers can use
  code they already have.
- **The outbox is drained** by a five-second polling worker in the server
  process — no queue library, no second container. Retries are exponential with
  full jitter over eight attempts, and a delivery that runs out of them is
  marked dead rather than deleted, because the row is the evidence that
  something was supposed to be sent and never arrived. It is **not** a
  distributed queue: run exactly one replica, or a delivery goes out twice.
  Plain http and private addresses are each opt-in per deployment
  (`FORMANCY_WEBHOOK_ALLOW_HTTP`, `FORMANCY_WEBHOOK_ALLOW_PRIVATE`) for a
  receiver on a trusted network — per deployment, never per form, since a form
  author is exactly who the address guard defends against.

### The arrangement editor

- **Rows, columns and sections are authorable**, which is how two fields end up
  side by side. Renderable since the layout work landed, and until now editable
  only as JSON.
- **Two views of one document.** A separate arrangement tree beside the
  structure tree — the model says what a form collects, the arrangement says
  where it appears, and a field can be in one without the other — and the
  **rendered form itself is a drop target**. Both go through the same session
  command, so they cannot disagree.
- **Keyboard first, again.** Add, move, unwrap and remove all work with no
  pointer, and the move palette reads destinations as sentences: *"Row with
  First name and Last name, between First name and Last name"*. Dragging came
  afterwards, in all three places.
- **The renderer knows nothing about any of it.** It emits two inert
  attributes; the builder reads them from the outside. Nothing in
  `@formancy/react` imports anything from `@formancy/builder-react`.
- **Fields the arrangement leaves out are named**, because a field the only
  layout omits is collected by the form and invisible to everyone filling it in.
- **Deleting or renaming a field now keeps every layout in step.** Both were
  refused outright before — a layout node pointing at a field that does not
  exist is invalid — so a field could not be deleted or renamed at all once it
  had been arranged.

### Applications

- **Admin** — the builder in a three-pane inspector with live preview, plus a
  raw schema editor, publish, version history, submissions and CSV export. The
  left pane switches between the form's **structure** and its **arrangement**.
- **Playground** — schema *or* the builder on the left, the live form in the
  middle, the engine's actual state on the right. Under Build, *Fields* and
  *Arrangement* are two views of one document, and the form in the middle is a
  drop target for the second. A theme switcher that proves the renderers ship
  no CSS, and a language switcher over a demo form written in `$t` references
  with a deliberately partial French catalogue, so the fallback to the default
  locale is visible rather than claimed. A link to the repository, since this
  page is where most people meet the project.
- **Docs** — Astro Starlight; the spec reference is generated from the JSON
  Schema.

### Verification

- **808 automated tests** across eight packages, plus **21 integration tests**
  against a real PostgreSQL instance via Testcontainers.
- One conformance suite, executed against the engine in Node, the engine in a
  browser, both renderers, and the server.
- Conformance drivers may find elements **only by role and accessible name** —
  never a test id, never a CSS selector. A renderer whose markup a screen reader
  cannot navigate fails the suite.
- axe-core after every mount and every DOM-mutating change.
- Property-based invariants over hide/unhide, repeater identity and evaluation
  order.
- The official CEL corpus, with results pinned: **586 of 704 in-scope cases
  pass**. The 118 failures are enumerated in
  `packages/expressions/CEL-CONFORMANCE.md` rather than averaged into a
  percentage.
- Performance, measured: keystroke on a large conditional form **≈0.38 ms**
  against a 1 ms budget; cold graph compile **≈1.7 ms** against 30 ms.

### Supply chain

Releases are cut by a GitHub Actions workflow and nowhere else, because
provenance is a statement *by GitHub* about which workflow produced a tarball —
a release built on a laptop cannot carry one.

- **npm provenance** via OIDC, so every tarball is bound to the workflow run,
  commit and repository that built it. Check it with `npm audit signatures`.
  There is no private key, so there is none to leak.
- **A CycloneDX SBOM** attached to each GitHub release, describing what ships
  rather than the workbench, and **signed with cosign** keylessly.
- **Licence enforcement.** Apache-2.0 requires the licence and NOTICE to travel
  with the work. Both are copied into every package at build time and the
  release refuses to publish a tarball missing either.
- **Version agreement.** A tag that disagrees with the manifests fails the
  release rather than publishing the wrong version under the right name.

See [`RELEASING.md`](./RELEASING.md).

### Known limitations

Named rather than implied.

**Not built yet.** Conditions combining more than one comparison; file upload;
a per-action circuit breaker and dead-letter replay from the admin, so a
receiver that has been down for a day is retried on the same schedule as one
that failed once and re-queueing a dead delivery is a SQL statement; a
proof-of-work challenge on the public plane, which the rate limit and the
origin allowlist stand in for; multi-tenancy; a published container
image — one builds locally from `docker compose up`, but nothing is pushed to a
registry or signed.

**Known gaps.**

- 118 CEL specification cases fail. If your forms use expressions, read
  `CEL-CONFORMANCE.md` rather than this summary.
- A `pattern` that `recheck` cannot decide about is accepted rather than
  refused, and patterns published before the gate existed were never analysed.
- `@fastify/rate-limit`'s default store is per-process and therefore wrong
  behind more than one replica. The outbox worker has the same constraint for a
  different reason — `claimDueDeliveries` takes no row lock — so more than one
  replica delivers every webhook more than once.
- A `visible` rule that fails at runtime shows the field. That is deliberate,
  but it means a form whose visibility rules are quietly failing looks as though
  it is working.
- No manual screen-reader audit and no published VPAT. Automated checking
  catches roughly 57% of machine-detectable issues, and about 30% of WCAG 2.2
  criteria are machine-testable at all.
- Async validators do not exist. They need a new rule kind, which is a spec 2
  change; `runsOn` is already in place so that change is additive.
- The container image is neither published nor signed, because no registry has
  been chosen. It builds locally from `docker compose up`. The npm side of the
  release pipeline has run: provenance attestations and a cosign-signed
  CycloneDX SBOM went out with `0.1.0`.
- `@formancy/builder-react` missed the release. It was written after `0.1.0`
  was cut, so the builder is reachable only by cloning.

### Getting it

```bash
npm install @formancy/react @formancy/core @formancy/spec   # or @formancy/angular
npm audit signatures                                        # check the provenance
```

Or from source, which is the only way to get the builder for now:

```bash
git clone <this repository> && cd formancy.ai
pnpm install && pnpm build && pnpm test

docker compose up -d                     # PostgreSQL on :5439
pnpm --filter @formancy/server dev       # API on :4380
pnpm --filter @formancy/admin dev        # admin on :4382
pnpm --filter @formancy/playground dev   # playground on :4381
```

Requires Node 22.12 or newer, pnpm via `corepack enable pnpm`, and Docker.

### Documentation

- [Architecture](./docs/README.md#architecture) — arc42, twelve documents
- [Decision records](./docs/decisions/) — 43, each naming what fails if the
  decision is violated, or saying plainly that nothing does
- [Regulatory](./docs/regulatory/MDR-CONTEXT.md) — for anyone incorporating
  formancy into a product that answers to a regulator. formancy is not a medical
  device and claims no conformity

### Licence

Apache-2.0, every package, no dual licensing.
