import { useCallback, useState, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import type { FormEngine } from '@formancy/core'
import type { SubmitOutcome } from '@formancy/react'

/** What a form last handed its host, until an answer changes: of the answers as they were sent. */
export function useSentAnswers(engine: FormEngine | undefined): { readonly sent: unknown; readonly onSubmit: (outcome: SubmitOutcome) => void } {
  const [last, setLast] = useState<{ readonly engine: FormEngine; readonly value: unknown; readonly data: unknown } | undefined>(undefined)
  const value = useSyncExternalStore(
    useCallback((onChange: () => void) => engine?.subscribe(onChange) ?? (() => undefined), [engine]),
    () => engine?.value(),
  )
  const onSubmit = useCallback(
    (outcome: SubmitOutcome) => {
      if (outcome.ok && engine !== undefined) setLast({ engine, value: engine.value(), data: outcome.data })
    },
    [engine],
  )
  return { sent: last !== undefined && last.engine === engine && last.value === value ? last.data : undefined, onSubmit }
}

/** Under a form, what pressing Submit gave. There is no server here, and a button that does nothing one can see looks broken. */
export function SentAnswers({ answers }: { answers: unknown }): ReactElement {
  return (
    // There from the start and empty, or what comes into it is not read out.
    <div className="sent" role="status">
      {answers === undefined ? null : (
        <>
          <p>Submitted. A server would be handed this:</p>
          <pre>{JSON.stringify(answers, null, 2)}</pre>
        </>
      )}
    </div>
  )
}
