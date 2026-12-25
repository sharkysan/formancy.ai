import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { CLOCK, pageOf } from './page.js'

/**
 * A rule's own message on screen (0198): said under the field and in the error summary in the
 * form's language, where the code used to be shown as itself.
 */
export function describeRuleMessage(renderer: PageRenderer): void {
  const { settle, show } = pageOf(renderer)

  const form: FormSchema = {
    specVersion: '5',
    id: 'trip',
    title: 'Trip',
    i18n: {
      defaultLocale: 'en',
      messages: {
        en: { 'age.adult': 'Travellers must be 18 or older.' },
        de: { 'age.adult': 'Reisende müssen mindestens 18 sein.' },
      },
    },
    model: { fields: [{ key: 'age', type: 'number', label: 'Age' }] },
    logic: { rules: [{ target: 'age', kind: 'validate', cel: 'age >= 18', code: 'adult', message: { $t: 'age.adult' } }] },
  }

  const mount = async (locale?: string) => {
    const engine = createFormEngine({ schema: form, capabilities: CLOCK, initialValue: { age: 12 }, ...(locale === undefined ? {} : { locale }) })
    await show(engine, { summary: true })
    return engine
  }

  describe('a rule’s message', () => {
    test('is said under the field and in the summary, never the code', async () => {
      await mount()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: /^(Submit|Absenden)$/ })))
      expect(screen.getAllByText(/Travellers must be 18 or older\./)).toHaveLength(2)
      expect(screen.queryByText(/\badult\b/)).toBeNull()
    })

    test('is said in the form’s language', async () => {
      await mount('de')
      await settle(() => fireEvent.click(screen.getByRole('button', { name: /^(Submit|Absenden)$/ })))
      expect(screen.getAllByText(/Reisende müssen mindestens 18 sein\./)).toHaveLength(2)
    })
  })
}
