# 0306 — Publishing says first what it comes to

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0301](0301-the-admin-says-what-came-of-something-where-it-was-done-and-asks-before-work-is-lost.md), whose line under
  the bar this stands in, and [0092](0092-publishing-declares-what-it-opened.md), whose refusal had no way on in the admin
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/server-core/src/previewing.test.ts`, on what is worked out, for how long, and that nothing is written;
  `packages/server/src/preview-route.test.ts`, that the route refuses what the publish refuses, in its words, and leaves the reading
  of responses in the audit log; `apps/admin/src/publish-preview.test.tsx`, on the way from the button to the version, against a small
  server that behaves as the real one; `apps/admin/src/change-words.test.ts`, which reads the kinds of change out of the comparison's
  source and fails for one that has no sentence.

## Context

A published version is there for good, and the next person to open the form gets it. The admin published at one press. What the
version did was found out afterwards, by whoever filled it in.

The server knew two of the three things worth knowing before. `diffSchemas` says what is different, to programs and to people who
know the format: *model.fields.phone: Now required*. The examples a deployment keeps say which of them stop holding (0166). Nobody
said how the people who have answered so far would fare: a question made required looks the same whether everybody answers it
anyway or every third person leaves it out.

And where somebody else had published meanwhile, the refusal of 0092 said to compare the two before publishing again. There was
nothing to compare them with, and each further press was refused the same way. The way on was to load the page again and lose
what one had written.

## Decision

**Pressing Publish on a form that is out shows what the next version would change, and a second press publishes it.** In the line
under the bar, where what the publish came to is said afterwards. The form stays in sight and can be gone on with, and the next
change to it puts this away, since it was about another form. The second press may be on the same button, once somebody has had a second to
read. A form's first version, and a form that has not been changed, are published at one press as before.

**Each change is said in a sentence, by the name of its question**: *“Telephone” has to be answered.* What may matter to the
responses comes first and is always in sight; of the rest, what is beyond six is folded away. A word that is changed in the translations
is said by the word, since a form made from a template keeps all of its words there. Another order and another page are said as well,
though `diffSchemas` reports neither (0015): they cost no answer, and to somebody who has just moved a question they are what they did.
A kind of change without a sentence is said in the comparison's own words, and where the two documents differ and nothing is said, that is.

**The newest 200 responses are sent to the new version in thought**, and how many it would refuse is said, with the questions that
refuse them and why. Each is asked of the version it was sent to as well, today, and what both refuse it for is not counted: a day that
has gone by would be blamed on the change. Compared question by question, since a booking for last month may be without a telephone number
too. An answer that does not fit what its question has become is refused, as the next person's would be. Each response follows a renamed
question as a draft does. Every `check` is taken as passed, since a preview has no business asking another system about hundreds of
people, and a list from a source is not asked either.

**It stops trying after a second**, and says how many it has tried. The clock is asked after each response, so the one it is at is finished,
and what the storage takes comes on top. Between two responses whoever else the server has waiting gets their turn.

**`POST /forms/preview` answers it, and is asked with what the publish is sent.** It is judged by the publish's own two
functions, so a preview cannot say yes to what the publish then refuses. It writes no version. That the responses were read for it
goes into the audit log as their summary does, with how many were read, which may be more than were tried. What refuses a response is named by a code of the format's or of the
document's, never by a sentence a rule has made of the answers.

**The look is a help and no condition.** Where the server cannot be asked, being older, at fault or out of reach, the admin compares the two
documents itself, says that it does not know how the responses would fare, and publishes at the second press.

**Where somebody else has published meanwhile, both are shown**: what they changed, and what publishing one's own would change
against theirs. Then somebody publishes theirs over, goes on with the other's, or does neither. No button is the filled one there: to
undo a colleague's work is a choice and not the next step.

**What one had is set aside and not lost.** It is named by what it changed, and brought back it changes places with what is there then, so
nothing written since is lost either. It counts as not published: leaving the page or signing out asks first.

## Consequences

**Publishing takes a second press.** Somebody who corrects a letter presses twice, and reads one line in between.

**200 and one second are chosen and not measured.** Over responses to a form of 41 questions and no long list it took about 0.2 seconds, on
the machine this was written on. The engine takes longer the more rows a list has: with fifty in each response a second is over long
before two hundred. An older response that would be refused is not found, and the sentence says *the newest 60*.

**It says who would be stopped, not whether that is right.** And it is no promise: somebody who sends their response while the page is
being read is in no count, and what a `check` or a source would say is not in it either.

**The sentences are English**, as the rest of the admin is.

## Alternatives considered

**A dialog.** It would cover the form that the sentences are about, and somebody who reads *“Telephone” has to be answered* wants to
look.

**A button beside Publish, for whoever wants to know.** Whoever needs it is the one who does not know that they do.

**Teaching `diffSchemas` that an order has changed.** It is read by what moves drafts and by a consumer's gate, where 0015 has it that
an order costs nothing. The admin has both documents and can say it.

**Refusing a version that would refuse responses.** Making a question required is an ordinary thing to do. 0097 has the reasoning for
a warning, and this is one that comes in time.

**Merging the two versions where somebody else was first.** Which of two wordings is right is a person's to say, and the format has no
common base to merge from but the version both opened.
