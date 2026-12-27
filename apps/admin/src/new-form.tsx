import { useEffect, useId, useRef, useState } from 'react'
import { LONGEST_ADDRESS, addressOf, suggestedAddress } from './address.js'
import { Unauthorized, fetchForm } from './api.js'
import { LANGUAGES, browsersLanguage, byArea, documentFor } from './templates.js'
import type { Language, Template } from './templates.js'

/** A form that was begun here and that the server has not heard of. */
export interface BegunForm {
  readonly path: string
  readonly title: string
  /** Its document, as it is written. */
  readonly source: string
  /** The language it is in, and what follows is. */
  readonly language: Language
  /** What its template says is still to do before it is used, and what is good to know of it. */
  readonly toDo: readonly string[]
  readonly goodToKnow: readonly string[]
}

/** The same form at another address, as it has been written since. Its id was the address, unless somebody changed it. */
export function movedTo(form: BegunForm, path: string, source: string): BegunForm {
  try {
    const document = JSON.parse(source) as { id?: unknown }
    if (document.id === form.path) return { ...form, path, source: JSON.stringify({ ...document, id: path }, null, 2) }
  } catch {
    // In the middle of a word it is no document, and moves as it stands.
  }
  return { ...form, path, source }
}

/**
 * Beginning a form: what it is called, where it will be, and what it starts from.
 *
 * It was one box for a path, which is the server's word for it, and the form it made had one question.
 */
export function NewForm({
  shown,
  titleAt,
  onCreate,
  onOpen,
}: {
  /** Not shown, it keeps what somebody has written in it, as a form does. */
  shown: boolean
  /** What the form at an address is called, of those the admin knows of. */
  titleAt: (path: string) => string | undefined
  onCreate: (form: BegunForm) => void
  onOpen: (path: string) => void
}) {
  const ids = useId()
  const [template, setTemplate] = useState<Template | undefined>(undefined)
  const [language, setLanguage] = useState<Language>(browsersLanguage)
  // What somebody wrote. Until they do, the name is the template's and the address follows the name.
  const [written, setWritten] = useState<{ title?: string | undefined; path?: string | undefined }>({})
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  // One the server has and the list has not: somebody published it since.
  const [found, setFound] = useState<{ path: string; title: string } | undefined>(undefined)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (shown) heading.current?.focus()
  }, [shown])
  // Whoever has signed out has not begun a form, whenever its template comes.
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])

  const title = written.title ?? template?.title[language] ?? ''
  const path = written.path ?? suggestedAddress(title)
  const address = addressOf(path)
  const there = titleAt(address) ?? (found?.path === address ? found.title : undefined)
  const ready = title.trim() !== '' && address !== '' && there === undefined && !busy

  const create = async (): Promise<void> => {
    setBusy(true)
    setProblem(undefined)
    let failed = 'The server could not be asked about this address.'
    try {
      const other = await fetchForm(address)
      if (other !== undefined) {
        setFound({ path: address, title: other.schema.title })
        return
      }
      failed = 'The template could not be fetched.'
      const document = await documentFor({ template, language, path: address, title: title.trim() })
      if (here.current) {
        onCreate({
          path: address,
          title: title.trim(),
          source: JSON.stringify(document, null, 2),
          language,
          toDo: (template?.toDo ?? []).map((task) => task[language]),
          goodToKnow: (template?.goodToKnow ?? []).map((fact) => fact[language]),
        })
      }
    } catch (error) {
      if (here.current && !(error instanceof Unauthorized)) setProblem(`${failed} Try again, and if it goes on, load this page again.`)
    } finally {
      if (here.current) setBusy(false)
    }
  }

  const choice = (chosen: Template | undefined, label: string, about: string, lang?: Language) => (
    <label key={chosen?.id ?? 'empty'} className="wb-start">
      <input
        type="radio"
        name={`${ids}start`}
        checked={template === chosen}
        onChange={() => {
          setTemplate(chosen)
          setProblem(undefined)
          if (chosen !== undefined && !chosen.locales.includes(language)) setLanguage(chosen.locales[0] ?? 'en')
          // A name that was taken away again is none somebody wrote.
          setWritten((was) => (was.title?.trim() === '' ? { ...was, title: undefined } : was))
        }}
      />
      <span lang={lang}>
        <strong>{label}</strong>
        <small>{about}</small>
      </span>
    </label>
  )

  return (
    <form
      className="wb-main"
      aria-label="New form"
      hidden={!shown}
      onSubmit={(event) => {
        event.preventDefault()
        if (ready) void create()
      }}
    >
      <div className="wb-titlebar">
        <h2 ref={heading} tabIndex={-1}>
          New form
        </h2>
      </div>
      <div className="wb-new">
        <div className="wb-new-form">
          {/* First, since what follows is in it: the templates to choose from, the name each brings and what it asks. */}
          <label>
            In which language?
            <select value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
              {(template?.locales ?? (Object.keys(LANGUAGES) as Language[])).map((locale) => (
                <option key={locale} value={locale}>
                  {LANGUAGES[locale]}
                </option>
              ))}
            </select>
          </label>
          <label>
            What is it called?
            {/* As long as a title may be. */}
            <input
              value={title}
              maxLength={200}
              // The template's name is in the form's language; what somebody writes is in one they know.
              lang={written.title === undefined && template !== undefined ? language : undefined}
              onChange={(event) => setWritten((was) => ({ ...was, title: event.target.value }))}
              autoComplete="off"
            />
          </label>
          <label>
            Its address
            <input
              value={path}
              maxLength={LONGEST_ADDRESS}
              onChange={(event) => setWritten((was) => ({ ...was, path: event.target.value }))}
              // Put in order once it is written and not under the hand, which moved the cursor to its end. Left
              // empty, it follows the name again.
              onBlur={() => setWritten((was) => (was.path === undefined ? was : { ...was, path: addressOf(was.path) || undefined }))}
              aria-describedby={`${ids}address`}
              autoComplete="off"
              spellCheck={false}
              dir="ltr"
            />
          </label>
          <p className="wb-hint" id={`${ids}address`}>
            {address !== ''
              ? `On this server the form will be at /f/${address}. Once it is published it stays there.`
              : title.trim() === ''
                ? 'Where the form will be on this server. It follows the name.'
                : 'The name has no letters an address can have. Write one: small letters, digits and hyphens.'}
          </p>
        </div>
        <div className="wb-new-starts" role="radiogroup" aria-labelledby={`${ids}starts`}>
          <h3 id={`${ids}starts`}>What does it start with?</h3>
          {choice(undefined, 'An empty form', 'One question, to begin with.')}
          {byArea().map(({ area, templates }) => (
            <section key={area} aria-label={area}>
              <h4>{area}</h4>
              {templates.map((entry) => choice(entry, entry.title[language], entry.description[language], language))}
            </section>
          ))}
        </div>
        {/* What keeps it from being created stands at the button, which on a phone stays in sight. */}
        <div className="wb-new-do">
          {there === undefined ? null : (
            <div role="alert" className="wb-problem">
              There is a form at this address.{' '}
              <button type="button" className="wb-button" onClick={() => onOpen(address)}>
                {`Open “${there}”`}
              </button>
            </div>
          )}
          {problem === undefined ? null : (
            <p role="alert" className="wb-problem">
              {problem}
            </p>
          )}
          <button className="wb-primary" disabled={!ready}>
            {busy ? 'Creating…' : 'Create'}
          </button>
        </div>
      </div>
    </form>
  )
}
