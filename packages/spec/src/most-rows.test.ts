import { expect, test } from 'vitest'
import schema from '../formancy.schema.json' with { type: 'json' }
import { MOST_ROWS } from './index.js'

test('the rows a list holds that says nothing of them are the most one can say', () => {
  // Two numbers for one bound: raised in the schema alone, an author could write a `maxItems` the server refuses every list for.
  type Kind = { if?: { properties?: { type?: { const?: string } } }; then?: { properties?: { maxItems?: { maximum?: number; description?: string } } } }
  const kinds: Kind[] = []
  const visit = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return
    if ((node as Kind).if?.properties?.type?.const === 'repeater') kinds.push(node as Kind)
    Object.values(node).forEach(visit)
  }
  visit(schema)
  const said = kinds.flatMap(({ then }) => then?.properties?.maxItems ?? [])
  expect(said).toHaveLength(1)
  expect(said[0]?.maximum).toBe(MOST_ROWS)
  expect(said[0]?.description).toContain(`holds ${String(MOST_ROWS)}`)
})
