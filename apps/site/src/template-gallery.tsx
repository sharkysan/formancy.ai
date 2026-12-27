import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from '@formancy/core'
import { ErrorSummary, FormancyForm, FormancyProvider } from '@formancy/react'
import type { FormWords } from '@formancy/react'
import catalog from '../../../templates/catalog.json'
import '@formancy/themes/blueprint.css'
import { PLAYGROUND, SiteBar, SiteFooter } from './chrome.js'
import { AREAS } from './template-areas.js'
import './template-gallery.css'

type Locale = 'en' | 'de' | 'fr'
type Entry = (typeof catalog.templates)[number]
// The preview and download are two readings of the exact same file. Nothing
// serialises a preview back into a new document that might omit a rule.
const forms = import.meta.glob<FormSchema>('../../../templates/**/*.form.json', { eager: true, import: 'default' })
const downloads = import.meta.glob<string>('../../../templates/**/*.form.json', { eager: true, query: '?url', import: 'default' })
const templates = catalog.templates.map((entry) => {
  const path = `../../../templates/${entry.schema}`
  const schema = forms[path]
  const download = downloads[path]
  if (schema === undefined || download === undefined) throw new Error(`Missing template: ${entry.schema}`)
  return { ...entry, schemaDocument: schema, download }
})
type Template = (typeof templates)[number]

/**
 * What a card says about its template, read from the template: how many languages it is
 * written in, and how many steps when it has them. Both were literals, and "3 languages"
 * would have stayed on a card whose template gained a fourth.
 */
function facts(entry: Template): string[] {
  const steps = entry.schemaDocument.model.fields.filter((field) => field.type === 'page').length
  return [`${String(entry.locales.length)} languages`, ...(steps > 0 ? [`${String(steps)} steps`] : []), 'Conditional questions']
}
/**
 * The preview's one button, named for what it does here — nothing is sent — in each
 * language a template is offered in. A `submitLabel` is one string in one language, and in
 * a German preview it was the only English word in the form, beside "Zurück" and "Weiter"
 * ([0171](../../../docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
 * Outside the form, the dialog is the site's, and the site is English.
 */
const PREVIEW_WORDS = {
  en: { 'form.submit': 'Check answers' },
  de: { 'form.submit': 'Antworten prüfen' },
  fr: { 'form.submit': 'Vérifier les réponses' },
} satisfies Record<Locale, FormWords>

const editUrl = (entry: Entry, locale: Locale): string => `${PLAYGROUND}?template=${encodeURIComponent(entry.id)}&locale=${encodeURIComponent(locale)}`

export function TemplateGallery() {
  const [area, setArea] = useState('all')
  const [query, setQuery] = useState('')
  const [locale, setLocale] = useState<Locale>('en')
  const [selected, setSelected] = useState<Template | null>(null)
  const search = query.trim().toLocaleLowerCase()
  const shown = templates.filter(
    (entry) =>
      (area === 'all' || area === entry.area) &&
      [entry.title[locale], entry.description[locale], entry.title.en, entry.area].some((text) => text.toLocaleLowerCase().includes(search)),
  )

  return (
    <div className="template-page">
      <a className="skip" href="#templates">
        Skip to templates
      </a>
      <SiteBar current="templates" />
      <main>
        <section className="template-hero" aria-labelledby="gallery-title">
          <div>
            <h1 id="gallery-title">
              A head start
              <br />
              for every <em>form.</em>
            </h1>
            <p className="lede">From your next event to your next new hire. Pick a template, try its rules, and make it yours.</p>
            <div className="template-badges">
              <span>React · Angular · Vue</span>
              <span>English · Deutsch · Français</span>
              <span>Apache-2.0</span>
            </div>
          </div>
          <aside className="template-hero-note" aria-label="Collection at a glance">
            <div className="template-sheet-art" aria-hidden="true">
              <span />
              <span />
              <i />
              <i />
              <b>✓</b>
            </div>
            <strong>{templates.length} ready-to-use templates</strong>
            <p>
              Real forms. Working conditions.
              <br />
              Yours to download and adapt.
            </p>
          </aside>
        </section>
        <section id="templates" className="template-browser" aria-label="Browse templates">
          <div className="template-toolbar">
            <label className="template-search">
              Search templates
              <input type="search" value={query} placeholder="Try onboarding, feedback or registration" onChange={(event) => setQuery(event.target.value)} />
            </label>
            <label className="template-language">
              Template language
              <select
                value={locale}
                onChange={(event) => {
                  // Map DOM input to known literals before indexing translations or building links.
                  if (event.target.value === 'en') setLocale('en')
                  else if (event.target.value === 'de') setLocale('de')
                  else if (event.target.value === 'fr') setLocale('fr')
                }}
              >
                <option value="en">English</option>
                <option value="de">Deutsch</option>
                <option value="fr">Français</option>
              </select>
            </label>
          </div>
          <div className="template-filters" role="group" aria-label="Filter by area">
            <button type="button" aria-pressed={area === 'all'} onClick={() => setArea('all')}>
              All templates
            </button>
            {AREAS.map((item) => (
              <button key={item.id} type="button" aria-pressed={area === item.id} onClick={() => setArea(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="template-count" role="status">
            {shown.length} {shown.length === 1 ? 'template' : 'templates'} · Preview first. Customise when you’re ready.
          </p>
          <div className="template-grid">
            {shown.map((entry) => {
              const category = AREAS.find((item) => item.id === entry.area)!
              const title = entry.title[locale]
              return (
                <article className="template-card" data-area={entry.area} key={entry.id} aria-labelledby={`title-${entry.id}`}>
                  <div className="template-card-top">{category.label}</div>
                  {/* The template's words in the template's language (WCAG 3.1.2); the card's
                      own, around them, are the site's English. */}
                  <h2 id={`title-${entry.id}`} lang={locale}>
                    {title}
                  </h2>
                  <p lang={locale}>{entry.description[locale]}</p>
                  <div className="template-card-meta">
                    {facts(entry).map((fact) => (
                      <span key={fact}>{fact}</span>
                    ))}
                  </div>
                  <div className="template-card-actions">
                    <button type="button" className="action primary" aria-label={`Preview ${title}`} onClick={() => setSelected(entry)}>
                      Preview <span aria-hidden="true">↗</span>
                    </button>
                    <a className="action" href={editUrl(entry, locale)} aria-label={`Edit ${title} in playground`}>
                      Use template <span aria-hidden="true">→</span>
                    </a>
                  </div>
                  <a className="template-download" href={entry.download} download={entry.schema.split('/').at(-1)} aria-label={`Download ${title} JSON`}>
                    Download JSON
                  </a>
                </article>
              )
            })}
          </div>
          {shown.length === 0 ? (
            <div className="template-empty">
              <h2>No templates match your search.</h2>
              <button
                type="button"
                className="action"
                onClick={() => {
                  setQuery('')
                  setArea('all')
                }}
              >
                Clear filters
              </button>
            </div>
          ) : null}
        </section>
        <section className="template-next">
          <div>
            <h2>
              A useful beginning.
              <br />
              Room for your own rules.
            </h2>
          </div>
          <p>
            Every template includes editable questions, translations and conditional logic. Start with the closest fit, then adapt it in the visual builder or
            your code.
            <br />
            <a href="/docs/start/templates/">
              Read the template guide <span aria-hidden="true">→</span>
            </a>
          </p>
        </section>
      </main>
      <SiteFooter />
      {selected === null ? null : <Preview entry={selected} locale={locale} onClose={() => setSelected(null)} />}
    </div>
  )
}

function Preview({ entry, locale, onClose }: { entry: Template; locale: Locale; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [status, setStatus] = useState('')
  const engine = useMemo(
    () =>
      createFormEngine({
        schema: entry.schemaDocument,
        locale,
        capabilities: {
          now: () => Date.now(),
          random: () => Math.random(),
          today: () => {
            const now = new Date()
            return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
          },
        },
      }),
    [entry, locale],
  )

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  // Close while the dialog is still mounted so its native focus restoration
  // runs before React removes it from the document.
  const closePreview = () => {
    dialog.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="template-preview"
      aria-labelledby="preview-title"
      onCancel={(event) => {
        event.preventDefault()
        closePreview()
      }}
    >
      <div className="template-preview-header">
        <h2 id="preview-title" lang={locale}>
          {entry.title[locale]}
        </h2>
        <button type="button" autoFocus onClick={closePreview} aria-label="Close preview">
          ✕
        </button>
      </div>
      <p className="template-preview-note">Try the questions and conditions. Answers stay in this tab.</p>
      {/* A real <form> around it for the native boundary: it keeps the radio
          groups to themselves and stops Enter navigating out of the dialog.
          Nothing here submits it — the renderer's own button is
          `type="button"` and reports through `onSubmit`. */}
      <form data-formancy-theme="blueprint" noValidate onSubmit={(event) => event.preventDefault()}>
        {/* One submit, named for what it does. The renderer draws its own
            button, and the dialog had a second one underneath it doing the same
            thing — two controls, one action, stacked. */}
        {/* The form speaks the template's language; the dialog around it, the site's English. */}
        <div lang={locale}>
          <FormancyProvider engine={engine} words={PREVIEW_WORDS}>
            <ErrorSummary />
            <FormancyForm
              layout="web"
              onSubmit={(result) =>
                setStatus(
                  result.ok
                    ? 'The answers pass this template’s validation. Nothing was sent.'
                    : 'Check the required fields and the errors shown below. Nothing was sent.',
                )
              }
            />
          </FormancyProvider>
        </div>
        <div className="template-preview-controls">
          <a href={editUrl(entry, locale)}>
            Edit in playground <span aria-hidden="true">↗</span>
          </a>
        </div>
        <p role="status">{status}</p>
      </form>
      <details className="template-adapt">
        <summary>{entry.toDo.length === 0 ? 'Good to know before you use it' : 'What to do before you use it'}</summary>
        {entry.toDo.length === 0 ? null : (
          <ul lang={locale}>
            {entry.toDo.map((task) => (
              <li key={task.en}>{task[locale]}</li>
            ))}
          </ul>
        )}
        {entry.goodToKnow.length === 0 ? null : (
          <>
            {entry.toDo.length === 0 ? null : <p>Good to know:</p>}
            <ul lang={locale}>
              {entry.goodToKnow.map((fact) => (
                <li key={fact.en}>{fact[locale]}</li>
              ))}
            </ul>
          </>
        )}
      </details>
    </dialog>
  )
}
