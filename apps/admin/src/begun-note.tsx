import { useId, useState } from 'react'
import { LONGEST_ADDRESS, addressOf } from './address.js'
import { fetchForm } from './api.js'
import type { BegunForm } from './new-form.js'

/**
 * What stands over a form until it is published: what its template says to adapt, and the two things that can
 * be done with a form only as long as nobody but its author has it.
 */
export function BegunNote({
  form,
  titleAt,
  onMove,
  onDiscard,
}: {
  form: BegunForm
  titleAt: (path: string) => string | undefined
  onMove: (path: string) => void
  onDiscard: () => void
}) {
  const ids = useId()
  const [doing, setDoing] = useState<'moving' | 'discarding' | undefined>(undefined)
  const [written, setWritten] = useState(form.path)
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const address = addressOf(written)

  const move = async (): Promise<void> => {
    const taken = `There is a form at /f/${address} already.`
    if (titleAt(address) !== undefined) {
      setProblem(taken)
      return
    }
    try {
      if ((await fetchForm(address)) === undefined) onMove(address)
      else setProblem(taken)
    } catch {
      setProblem('The server could not be asked about this address. Try again.')
    }
  }

  return (
    <aside className="wb-adapt" aria-label="Before you publish">
      <strong>Before you publish</strong>
      {form.adapt.length === 0 ? null : (
        <ul>
          {form.adapt.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      )}
      {doing === 'moving' ? (
        <form
          className="wb-adapt-do"
          onSubmit={(event) => {
            event.preventDefault()
            if (address !== '' && address !== form.path) void move()
          }}
        >
          <label htmlFor={`${ids}address`}>Its address</label>
          <input
            id={`${ids}address`}
            value={written}
            maxLength={LONGEST_ADDRESS}
            onChange={(event) => {
              setWritten(event.target.value)
              setProblem(undefined)
            }}
            onBlur={() => setWritten(address)}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
          />
          <button className="wb-button" disabled={address === '' || address === form.path}>
            Move it there
          </button>
          <button type="button" className="wb-button" onClick={() => setDoing(undefined)}>
            Leave it
          </button>
          {problem === undefined ? null : (
            <p role="alert" className="wb-problem">
              {problem}
            </p>
          )}
        </form>
      ) : doing === 'discarding' ? (
        <div className="wb-adapt-do" role="group" aria-label="Discard this form">
          <span>{`“${form.title}” and everything written in it will be gone.`}</span>
          <button type="button" className="wb-button" onClick={onDiscard}>
            Discard it
          </button>
          <button type="button" className="wb-button" onClick={() => setDoing(undefined)}>
            Keep it
          </button>
        </div>
      ) : (
        <div className="wb-adapt-do">
          <button type="button" className="wb-button" onClick={() => setDoing('moving')}>
            Change its address
          </button>
          <button type="button" className="wb-button" onClick={() => setDoing('discarding')}>
            Discard this form
          </button>
        </div>
      )}
    </aside>
  )
}
