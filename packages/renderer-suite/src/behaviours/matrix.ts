import { fireEvent, screen, within } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * The matrix control (0139), beyond the conformance fixture: what makes it a radio group
 * per row rather than one long radio group that happens to be drawn in rows.
 */
export function describeMatrix(renderer: PageRenderer): void {
  const { settle, show } = pageOf(renderer)

  const schema = {
    specVersion: '4',
    id: 'meal',
    title: 'Meal',
    model: {
      fields: [
        {
          key: 'rating',
          type: 'matrix',
          label: 'How was it?',
          rows: [
            { value: 'taste', label: 'Taste' },
            { value: 'delivery', label: 'Delivery' },
          ],
          options: [
            { value: 'poor', label: 'Poor' },
            { value: 'great', label: 'Great' },
          ],
        },
      ],
    },
  } as unknown as FormSchema

  async function mount() {
    const engine = createFormEngine({
      schema,
      capabilities: { now: () => 0, today: () => '2026-10-09', random: () => 0.5 },
    })
    await show(engine)
    return { engine, matrix: within(screen.getByRole('group', { name: 'How was it?' })) }
  }

  describe('the matrix control', () => {
    test('is a group per row, named by the row, of radios named by the column', async () => {
      const { matrix } = await mount()

      for (const row of ['Taste', 'Delivery']) {
        const group = within(matrix.getByRole('group', { name: row }))
        expect(group.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['poor', 'great'])
        expect(group.getByRole('radio', { name: 'Great' })).toBeTruthy()
      }
    })

    test('each row is its own radio group, so choosing in one keeps the other', async () => {
      // One `name` for every radio would make the browser treat the matrix as ONE group:
      // choosing the delivery would untick the taste, and arrow keys would walk the lot.
      const { engine, matrix } = await mount()
      const taste = within(matrix.getByRole('group', { name: 'Taste' }))
      const delivery = within(matrix.getByRole('group', { name: 'Delivery' }))

      await settle(() => fireEvent.click(taste.getByRole('radio', { name: 'Great' })))
      await settle(() => fireEvent.click(delivery.getByRole('radio', { name: 'Poor' })))

      expect(engine.value()).toEqual({ rating: { taste: 'great', delivery: 'poor' } })
      expect(taste.getByRole<HTMLInputElement>('radio', { name: 'Great' }).checked).toBe(true)
      const names = new Set(matrix.getAllByRole('radio').map((radio) => radio.getAttribute('name')))
      expect(names.size).toBe(2)
    })
  })
}
