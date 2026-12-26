import { useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { START } from './start-snippets.js'
import { TICKET } from './ticket.js'

/** One form in the framework somebody works in: what to install, the component, and the guide that goes on from there. */
export function StartCode(): ReactElement {
  const [at, setAt] = useState(0)
  const { framework, from, install, file, code, guide } = START[at] ?? START[0]
  return (
    <div className="start-code">
      <div className="segments" role="group" aria-label="Framework">
        {START.map((each, index) => (
          <button key={each.framework} type="button" aria-pressed={index === at} onClick={() => setAt(index)}>
            {each.framework}
          </button>
        ))}
      </div>
      <Code said={`Install for ${framework}`}>{install}</Code>
      <Code said={file}>{code}</Code>
      <details className="start-form">
        <summary>ticket.json, the form itself</summary>
        <Code said="ticket.json">{JSON.stringify(TICKET, null, 2)}</Code>
      </details>
      <p className="start-from">{`From ${from} on. ticket.json is the form of the plan above. Yours comes from the playground: copy what it shows under Schema.`}</p>
      <a className="onward" href={guide}>{`Quickstart for ${framework}`}</a>
    </div>
  )
}

/** Code to copy, under what it is, in a box that scrolls and that the keyboard reaches for it. */
export function Code({ said, children }: { said: string; children: string }): ReactElement {
  const [did, setDid] = useState<'Copy' | 'Copied' | 'Selected'>('Copy')
  const code = useRef<HTMLElement>(null)
  const say = (what: 'Copied' | 'Selected'): void => {
    setDid(what)
    setTimeout(() => setDid('Copy'), 1_600)
  }
  return (
    <div className="code-box">
      <div className="code-head">
        <span>{said}</span>
        <button
          type="button"
          aria-label={`Copy: ${said}`}
          onClick={() => {
            // Refused where the page may not write to the clipboard: then the code is chosen, for the keyboard to copy.
            void navigator.clipboard.writeText(children).then(
              () => say('Copied'),
              () => {
                if (code.current !== null) window.getSelection()?.selectAllChildren(code.current)
                say('Selected')
              },
            )
          }}
        >
          <span role="status">{did}</span>
        </button>
      </div>
      <pre tabIndex={0} role="group" aria-label={said}>
        <code ref={code}>{children}</code>
      </pre>
    </div>
  )
}
