import { expect } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import { FORM_WORDS_DE, createFormText } from '@formancy/core/words'
import type { FormWordId } from '@formancy/core/words'
import type { FormSchema } from '@formancy/spec'
import { CLOCK } from './page.js'
import type { Page, Shown } from './page.js'

const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole))

export const en = (id: FormWordId, values: Record<string, string | number> = {}): string => createFormText({ locale: '' })(id, values)

/**
 * German as the shipped catalogue writes it, with its placeholders filled.
 *
 * Read off the catalogue, never only through the function a renderer calls: a renderer and a test asking the same broken
 * function would agree in English.
 */
export function de(id: FormWordId, values: Record<string, string | number> = {}): string {
  const said = createFormText({ locale: 'de' })(id, values)
  const shipped = FORM_WORDS_DE[id]
  // Held to the catalogue itself, so the expectation cannot be English by the same mistake.
  if (typeof shipped === 'string') expect(said).toBe(fill(shipped, values))
  expect(said).not.toBe(en(id, values))
  return said
}

/** A document of these fields. Its version is one that has every type the cases ask for. */
export const asking = (fields: readonly unknown[], extra: Record<string, unknown> = {}): FormSchema =>
  ({ specVersion: '5', id: 'worte', title: 'Worte', model: { fields }, ...extra }) as unknown as FormSchema

/** Draws it in German, unless a case says otherwise. */
export async function drawGerman(page: Page, schema: FormSchema, { locale = 'de', ...shown }: Shown & { locale?: string } = {}): Promise<FormEngine> {
  const engine = createFormEngine({ schema, locale, capabilities: CLOCK })
  await page.show(engine, shown)
  return engine
}

/** What a live region says, by the part it is drawn as. */
export const announced = (name: string): string => document.querySelector(`[data-formancy-part="${name}"]`)?.textContent ?? ''
