import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * An exclusive option on screen (0199): ticking it clears the rest and ticking another clears it,
 * so a control never stores the answer the engine refuses.
 */
export function describeExclusiveOption(renderer: PageRenderer): void {
  const { settle, show } = pageOf(renderer)

  const field = (widget?: 'tagpicker'): FieldDef => ({
    key: 'allergies',
    type: 'selectboxes',
    label: 'Allergies',
    ...(widget === undefined ? {} : { widget }),
    options: [
      { value: 'nuts', label: 'Nuts' },
      { value: 'milk', label: 'Milk' },
      { value: 'none', label: 'None of these', exclusive: true },
    ],
  })

  const mount = async (widget?: 'tagpicker') => {
    const schema: FormSchema = { specVersion: '5', id: 'health', title: 'Health', model: { fields: [field(widget)] } }
    const engine = createFormEngine({ schema })
    await show(engine)
    return () => engine.getFieldSnapshot(['allergies']).value
  }

  describe('an exclusive option', () => {
    test('ticked, clears the other ticks', async () => {
      const value = await mount()
      await settle(() => fireEvent.click(screen.getByRole('checkbox', { name: 'Nuts' })))
      await settle(() => fireEvent.click(screen.getByRole('checkbox', { name: 'Milk' })))
      await settle(() => fireEvent.click(screen.getByRole('checkbox', { name: 'None of these' })))
      expect(value()).toEqual(['none'])
      expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Nuts' }).checked).toBe(false)
    })

    test('is cleared when another is ticked', async () => {
      const value = await mount()
      await settle(() => fireEvent.click(screen.getByRole('checkbox', { name: 'None of these' })))
      await settle(() => fireEvent.click(screen.getByRole('checkbox', { name: 'Milk' })))
      expect(value()).toEqual(['milk'])
    })

    // The tag picker adds by choosing from its list, and is held to the same answer.
    test('chosen in a tag picker, leaves only itself', async () => {
      const value = await mount('tagpicker')
      const box = screen.getByRole('combobox', { name: 'Allergies' })
      await settle(() => fireEvent.click(box))
      await settle(() => fireEvent.click(screen.getByRole('option', { name: 'Nuts' })))
      await settle(() => fireEvent.click(box))
      await settle(() => fireEvent.click(screen.getByRole('option', { name: 'None of these' })))
      expect(value()).toEqual(['none'])
    })
  })
}
