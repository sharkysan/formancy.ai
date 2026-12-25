import { screen } from '@testing-library/dom'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import { createFormText } from '@formancy/core/words'
import type { FormSchema } from '@formancy/spec'
import type { OptionsRequest, OptionsSource, OptionsSources } from '../host-services.js'
import { CLOCK } from './page.js'
import type { Page } from './page.js'

/**
 * Longer than testing-library's default second.
 *
 * A sourced control is asynchronous by design — a debounce, a round trip and the renderer's own time — and on a loaded CI
 * runner a second is tight. A timeout there reads as a broken control when the machine was simply busy, which is the most
 * expensive kind of flake: it makes a real failure indistinguishable from noise.
 */
export const WAITING = { timeout: 5_000 }

export interface SourcedField {
  readonly widget?: 'typeahead'
  readonly sources?: OptionsSources
  readonly initialValue?: Record<string, unknown>
  /** Fields ahead of the sourced one, such as a checkbox a rule reads. */
  readonly before?: readonly unknown[]
  readonly logic?: unknown
  readonly locale?: string
}

/** One question, whose answers come from the deployment under a name: a canton. */
function sourcedForm({ widget, before = [], logic }: SourcedField): FormSchema {
  return {
    specVersion: '2',
    id: 'sourced',
    title: 'Sourced',
    model: {
      fields: [
        ...before,
        {
          key: 'canton',
          type: 'select',
          label: 'Canton',
          optionsSource: 'cantons',
          ...(widget === undefined ? {} : { widget }),
        },
      ],
    },
    ...(logic === undefined ? {} : { logic }),
  } as unknown as FormSchema
}

/** Draws it, over the sources a case gives. */
export async function drawSourced(page: Page, field: SourcedField = {}): Promise<FormEngine> {
  const { sources, initialValue, locale } = field
  const engine = createFormEngine({
    schema: sourcedForm(field),
    capabilities: CLOCK,
    ...(initialValue === undefined ? {} : { initialValue }),
    ...(locale === undefined ? {} : { locale }),
  })
  await page.show(engine, { ...(sources === undefined ? {} : { optionsSources: sources }) })
  return engine
}

export const CANTONS = [
  { value: 'ZH', label: 'Zürich' },
  { value: 'BE', label: 'Bern' },
  { value: 'VD', label: 'Vaud' },
]

/** More rows than any cap these cases set. */
export const MANY = Array.from({ length: 12 }, (_, index) => ({
  value: `v${String(index)}`,
  label: `Row ${String(index)}`,
}))

/** A source, and what it was asked. */
export interface Answering {
  readonly sources: OptionsSources
  readonly asked: OptionsRequest[]
}

/** A source whose every answer comes from `answer`, whatever its shape. */
export function by(answer: (request: OptionsRequest) => unknown, extra: Partial<OptionsSource> = {}): Answering {
  const asked: OptionsRequest[] = []
  return {
    asked,
    sources: {
      cantons: {
        debounceMs: 0,
        ...extra,
        resolve: (request) => {
          asked.push(request)
          return Promise.resolve(answer(request) as never)
        },
      },
    },
  }
}

/** A source that knows its rows by name and hands every search all of them. */
export const answering = (rows = CANTONS, extra: Partial<OptionsSource> = {}): Answering =>
  by((request) => (request.kind === 'labels' ? rows.filter((row) => request.values.includes(row.value)) : rows), extra)

/**
 * A source the way a database answers: `limit + 1` rows read, one page handed over, and
 * whether there were more said without counting them.
 */
export const paging = (rows = MANY): Answering =>
  by(
    (request) => {
      if (request.kind === 'labels') return rows.filter((row) => request.values.includes(row.value))
      const read = rows.slice(0, request.limit + 1)
      return { options: read.slice(0, request.limit), more: read.length > request.limit }
    },
    { maxRows: 5 },
  )

/** `answering`, cut by the control at five of the twelve rows it hands over. */
export const cappedAtFive = (): Answering => answering(MANY, { maxRows: 5 })

/** A source that is down. */
export const down: OptionsSources = { cantons: { debounceMs: 0, resolve: () => Promise.reject(new Error('down')) } }

/** The control itself, which is a list or a box typed into: each is a combobox. */
export const canton = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('combobox', { name: 'Canton' })

/** The live region a sourced control speaks through: one per form in these cases. */
export const region = (): HTMLElement => screen.getByRole('status')

/** The shipped English, read through the catalogue: these cases hold which sentence is said and when, and `words-announced.ts` holds the German. */
export const say = createFormText({ locale: '' })
