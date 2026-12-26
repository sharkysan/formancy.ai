import { useEffect, useId, useRef, useState } from 'react'
import { LONGEST_ADDRESS, addressOf } from './address.js'
import { fetchForm } from './api.js'
import { focusOnArrival } from './focus.js'
import type { BegunForm } from './new-form.js'

/**
 * What stands over a form until it is published: what its template leaves to do, what is good to know of it, and the two things that can
 * be done with a form only as long as nobody but its author has it.
 */
export function BegunNote({
  form,
  moving = false,
  titleAt,
  onMove,
  onDiscard,
}: {
  form: BegunForm
  /** Whether somebody comes here to give it another address, and finds the box open. */
  moving?: boolean
  titleAt: (path: string) => string | undefined
  onMove: (path: string) => void
  onDiscard: () => void
}) {
  const ids = useId()
  const [doing, setDoing] = useState<'moving' | 'discarding' | undefined>(moving ? 'moving' : undefined)
  // What was called off last, whose button is drawn anew and takes the focus back.
  const [left, setLeft] = useState<'moving' | 'discarding' | undefined>(undefined)
  const [written, setWritten] = useState(form.path)
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const address = addressOf(written)
  // The server takes its time to answer, and by then the form has been written in, or thrown away, or its
  // author has signed out. So it moves as it is then, and only if that is still what is wanted.
  const moveNow = useRef(onMove)
  useEffect(() => {
    moveNow.current = onMove
  })
  const asked = useRef(0)
  useEffect(
    () => () => {
      asked.current += 1
    },
    [],
  )
  const callOff = (): void => {
    asked.current += 1
    setLeft(doing)
    setDoing(undefined)
  }

  const move = async (): Promise<void> => {
    const taken = `There is a form at /f/${address} already.`
    if (titleAt(address) !== undefined) {
      setProblem(taken)
      return
    }
    asked.current += 1
    const question = asked.current
    let answer: string | undefined
    try {
      answer = (await fetchForm(address)) === undefined ? undefined : taken
    } catch {
      answer = 'The server could not be asked about this address. Try again.'
    }
    if (asked.current !== question) return
    if (answer === undefined) moveNow.current(address)
    else setProblem(answer)
  }

  return (
    <aside className="wb-adapt" aria-label={form.toDo.length === 0 ? 'Not published yet' : 'Before you publish'}>
      {form.toDo.length === 0 ? null : (
        <>
          <strong>Before you publish</strong>
          <ul aria-label="Still to do">
            {form.toDo.map((task) => (
              <li key={task} lang={form.language}>
                {task}
              </li>
            ))}
          </ul>
        </>
      )}
      {form.goodToKnow.length === 0 ? null : (
        <details>
          <summary>Good to know</summary>
          <ul aria-label="Good to know">
            {form.goodToKnow.map((fact) => (
              <li key={fact} lang={form.language}>
                {fact}
              </li>
            ))}
          </ul>
        </details>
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
            ref={focusOnArrival}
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
          <button type="button" className="wb-button" onClick={callOff}>
            Leave it
          </button>
          {problem === undefined ? null : (
            <p role="alert" className="wb-problem">
              {problem}
            </p>
          )}
        </form>
      ) : doing === 'discarding' ? (
        <div
          className="wb-adapt-do"
          role="group"
          aria-label="Discard this form"
          onKeyDown={(event) => {
            if (event.key === 'Escape') callOff()
          }}
        >
          <span>{`“${form.title}” and everything written in it will be gone.`}</span>
          {/* First, and with the focus: Enter pressed twice threw the form away. */}
          <button ref={focusOnArrival} type="button" className="wb-button" onClick={callOff}>
            Keep it
          </button>
          <button type="button" className="wb-button" onClick={onDiscard}>
            Discard it
          </button>
        </div>
      ) : (
        <div className="wb-adapt-do">
          <button ref={left === 'moving' ? focusOnArrival : undefined} type="button" className="wb-button" onClick={() => setDoing('moving')}>
            Change its address
          </button>
          <button ref={left === 'discarding' ? focusOnArrival : undefined} type="button" className="wb-button" onClick={() => setDoing('discarding')}>
            Discard this form
          </button>
        </div>
      )}
    </aside>
  )
}
