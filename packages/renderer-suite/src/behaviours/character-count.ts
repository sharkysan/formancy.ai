import { screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, passing, said } from './page.js'

/**
 * A character count under a field with a limit (0203): the limit, then what is left, shown as the
 * person types and read with the control; and said in a polite live region once they pause, so
 * a screen reader is told without being told at every keystroke.
 */
export function describeCharacterCount(renderer: PageRenderer): void {
  const { enter, settle, show } = pageOf(renderer)

  const mount = async (field: FieldDef) => {
    const schema: FormSchema = { specVersion: '5', id: 'f', title: 'F', model: { fields: [field] } }
    await show(createFormEngine({ schema }))
  }

  const note: FieldDef = { key: 'note', type: 'textarea', label: 'Note', maxLength: 10 }

  describe('a character count', () => {
    test('says the limit under an empty box, and describes the box', async () => {
      await mount(note)
      const count = screen.getByText('You can enter up to 10 characters.')
      expect(screen.getByRole('textbox', { name: 'Note' }).getAttribute('aria-describedby')).toBe(count.id)
    })

    test('says what is left as soon as somebody types, and how many too many past the limit', async () => {
      await mount({ ...note, type: 'text' })
      const box = screen.getByRole('textbox', { name: 'Note' })
      await enter(box, 'Hello')
      expect(screen.getByText('You have 5 characters remaining.')).toBeTruthy()
      await enter(box, 'Hello world')
      expect(screen.getByText('You have 1 character too many.')).toBeTruthy()
    })

    // Announced once the person pauses, never at each keystroke and never on load: a page whose
    // every counted field spoke its limit when it opened would be talking over the person.
    test('is spoken once typing pauses, and not before', async () => {
      await mount(note)
      const status = screen.getByRole('status')
      await settle(() => passing(1_200))
      expect(said(status)).toBe('')

      await enter(screen.getByRole('textbox', { name: 'Note' }), 'Hi')
      expect(said(status)).toBe('')
      await settle(() => passing(1_200))
      expect(said(status)).toBe('You have 8 characters remaining.')
    })

    test('is not there for a box with no limit', async () => {
      await mount({ key: 'plain', type: 'textarea', label: 'Plain' })
      expect(screen.queryByRole('status')).toBeNull()
      expect(screen.getByRole('textbox', { name: 'Plain' }).getAttribute('aria-describedby')).toBeNull()
    })
  })
}
