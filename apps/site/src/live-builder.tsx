import { useState } from 'react'
import type { ReactElement } from 'react'
import { createBuilderSession, flattenLayout } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import { FormancyArrangeSurface, FormancyLayoutPane, useBuilder } from '@formancy/builder-react'
import { FormancyForm, FormancyProvider } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'
import '@formancy/themes/workbench.css'
import { ARRANGED, engineOf } from './ticket.js'

/** What somebody is asked to do first. */
const TASK = 'Drag Email to the right-hand edge of Name.'

/** The two questions that is about, and what the form calls them. */
const PAIR = new Map([
  ['name', 'Name'],
  ['email', 'Email'],
])

/** What to say of the form as it is: what to do, that it was done, or that it is another form now, on which that may not be to be done any more. */
function said(document: FormSchema, session: BuilderSession): string {
  if (!session.canUndo()) return TASK
  for (const { node } of flattenLayout(document, 'web', session.text)) {
    if (node.kind !== 'row') continue
    const names = node.children.flatMap((child) => (child.kind === 'field' ? (PAIR.get(child.path) ?? []) : []))
    if (names.length === PAIR.size) return `${names.join(' and ')} share a row. Try another.`
  }
  return 'That changed the form. Try another.'
}

/** A session, and the engine of the form as it stands. Each change makes the form anew, and it goes on with the answers of the one before. */
function atWork() {
  const session = createBuilderSession(ARRANGED)
  // With the workshops booked, or two of the five questions of the list would not be on the form.
  let engine = engineOf(ARRANGED, 'ticket-built', { pass: 'full' })
  session.subscribe(() => {
    engine = engineOf(session.document(), 'ticket-built', engine.value() as Readonly<Record<string, unknown>>)
  })
  return { session, engine: () => engine }
}

/**
 * Two parts of the builder over one session, as a host puts them together: the form itself, and its arrangement as a list.
 *
 * The form stands first, under the sentence that says what to try: only there does a question have a side to be dropped at, and with the list in
 * that place somebody took hold of Email in it.
 *
 * Nothing of them is drawn for this page. Both change the one document, and the form is drawn from it anew after each change, so what somebody
 * sees after a drop is what the builder would hand them.
 */
export function LiveBuilder(): ReactElement {
  const [{ session, engine }] = useState(atWork)
  const { document, canUndo } = useBuilder(session)
  return (
    <div className="bench">
      <div className="bench-task">
        {/* Read out as it changes: the button takes a change back and says nothing itself. */}
        <p role="status">{said(document, session)}</p>
        {/* Said to be unavailable and not disabled, which would drop the focus of whoever just took back the first change. */}
        <button type="button" aria-disabled={!canUndo} onClick={() => session.undo()}>
          Undo
        </button>
      </div>
      <div className="bench-form" data-formancy-theme="blueprint">
        <FormancyArrangeSurface session={session} layout="web" enabled>
          <FormancyProvider engine={engine()}>
            <FormancyForm layout="web" hideSubmit />
          </FormancyProvider>
        </FormancyArrangeSurface>
      </div>
      <p className="bench-note">This is the builder itself: two parts of it, at work on the ticket from the top of the page. What you do here stays here.</p>
      <div className="bench-list">
        <FormancyLayoutPane session={session} layout="web" label={String(ARRANGED.title)} />
      </div>
    </div>
  )
}
