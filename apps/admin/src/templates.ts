import { CURRENT_SPEC_VERSION } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import catalog from '../../../templates/catalog.json'

/**
 * The forms a new one can start from: the repository's `templates/`, which the website shows and the
 * playground opens. Their catalogue is in the page, and each document is fetched when a form is begun from it.
 */
export type Language = 'en' | 'de' | 'fr'

export interface Template {
  readonly id: string
  readonly area: string
  readonly title: Readonly<Record<Language, string>>
  readonly description: Readonly<Record<Language, string>>
  /** The document, by its path in `templates/`. */
  readonly schema: string
  readonly locales: readonly Language[]
  /** What somebody has to change or add before they use it. */
  readonly toDo: readonly InWords[]
  /** What it does and does not do, that somebody may want to know, and nothing has to be done about. */
  readonly goodToKnow: readonly InWords[]
}

/** One sentence in each language. */
export type InWords = Readonly<Record<Language, string>>

export const TEMPLATES = catalog.templates as readonly Template[]

/** Each in its own words, as somebody looks for theirs. */
export const LANGUAGES: Readonly<Record<Language, string>> = { en: 'English', de: 'Deutsch', fr: 'Français' }

/** The browser's language where the templates have it: it is the best guess at the one of the form somebody is about to make. */
export function browsersLanguage(): Language {
  const short = navigator.language.slice(0, 2).toLowerCase()
  return short in LANGUAGES ? (short as Language) : 'en'
}

/** The one question an empty form has. */
const EMAIL: InWords = { en: 'Email', de: 'E-Mail', fr: 'E-mail' }

const AREAS: Readonly<Record<string, string>> = {
  hr: 'People',
  sales: 'Sales',
  'customer-service': 'Customer service',
  events: 'Events',
  operations: 'Operations',
  'healthcare-administration': 'Healthcare administration',
}

/** The templates by what they are for, in the catalogue's order. */
export function byArea(): Array<{ area: string; templates: readonly Template[] }> {
  return [...new Set(TEMPLATES.map(({ area }) => area))].map((area) => ({
    area: AREAS[area] ?? area,
    templates: TEMPLATES.filter((template) => template.area === area),
  }))
}

const documents = import.meta.glob<FormSchema>('../../../templates/**/*.form.json', { import: 'default' })

/**
 * What a new form starts as.
 *
 * At the version this package speaks and not an older one, which a template is written in: a document may not
 * hold what a later version added, so the builder would refuse that by name and offer to move the document. Each version only adds, so the template's document is one of this version as well.
 */
export async function documentFor({
  template,
  language,
  path,
  title,
}: {
  template: Template | undefined
  language: Language
  path: string
  title: string
}): Promise<FormSchema> {
  const own = { specVersion: CURRENT_SPEC_VERSION, id: path, title }
  if (template === undefined) {
    // Its language is said in it as well: the button that sends it and what is said of a mistake are in that one then.
    return {
      ...own,
      model: { fields: [{ key: 'email', type: 'text', label: EMAIL[language], required: true }] },
      i18n: { defaultLocale: language, messages: { [language]: {} } },
    }
  }
  const load = documents[`../../../templates/${template.schema}`]
  if (load === undefined) throw new Error(`There is no ${template.schema}`)
  const { i18n, ...document } = await load()
  return { ...document, ...own, i18n: { messages: {}, ...i18n, defaultLocale: language } }
}
