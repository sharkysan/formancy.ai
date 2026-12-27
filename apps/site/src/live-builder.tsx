import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { createBuilderSession, flattenLayout } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import { FormancyArrangeSurface, FormancyLayoutPane, useBuilder } from '@formancy/builder-react'
import { FormancyForm, FormancyProvider } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'
import '@formancy/themes/workbench.css'
import { ARRANGED, engineOf } from './ticket.js'

/** The two questions somebody is asked to put side by side, and what the form calls them. */
const PAIR = new Map([
  ['name', 'Name'],
  ['email', 'Email'],
])

/** The pair in the order it stands in, once the two are alone in a row; undefined until then. */
function sideBySide(document: FormSchema, session: BuilderSession): readonly string[] | undefined {
  for (const { node } of flattenLayout(document, 'web', session.text)) {
    if (node.kind !== 'row') continue
    const names = node.children.flatMap((child) => (child.kind === 'field' ? [PAIR.get(child.path) ?? ''] : ['']))
    if (names.length === PAIR.size && names.every((name) => name !== '')) return names
  }
  return undefined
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
  const [session] = useState(() => createBuilderSession(ARRANGED))
  const { document, canUndo } = useBuilder(session)
  // With the workshops booked, or two of the five questions of the list would not be on the form.
  const engine = useMemo(() => engineOf(document, 'ticket-built', { pass: 'full' }), [document])
  const pair = sideBySide(document, session)
  return (
    <div className="bench">
      <div className="bench-task">
        <p>{pair === undefined ? 'Drag Email to the right-hand edge of Name.' : `${pair.join(' and ')} share a row. Drag on: this is the builder itself.`}</p>
        {/* Said to be unavailable and not disabled, which would drop the focus of whoever just took back the first change. */}
        <button type="button" aria-disabled={!canUndo} onClick={() => session.undo()}>
          Undo
        </button>
      </div>
      <div className="bench-form" data-formancy-theme="blueprint">
        <FormancyArrangeSurface session={session} layout="web" enabled>
          <FormancyProvider engine={engine}>
            <FormancyForm layout="web" hideSubmit />
          </FormancyProvider>
        </FormancyArrangeSurface>
      </div>
      <div className="bench-list">
        <FormancyLayoutPane session={session} layout="web" label={String(ARRANGED.title)} />
      </div>
    </div>
  )
}
