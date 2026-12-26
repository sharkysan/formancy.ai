import { describe, expect, test } from 'vitest'
import { validateSchema } from '@formancy/spec/validate'
import { TICKET, TRIPS, lineOf } from './ticket.js'
import type { Trip } from './ticket.js'

/**
 * What the plan at the top of the start page draws, asked of the engines behind it.
 *
 * The page says that two engines come to the same answer. A plan with its stops written into it would say so whatever they did.
 */
const trip = (id: string): Trip => {
  const found = TRIPS.find((each) => each.id === id)
  if (found === undefined) throw new Error(`nobody is sent through as "${id}"`)
  return found
}
const at = (id: string, end: 'browser' | 'server') =>
  lineOf(trip(id), end).stops.map(({ key, state, value }) => [key, state, ...(value === undefined ? [] : [value])])

test('the form is one the server would publish', () => {
  expect(validateSchema(TICKET)).toMatchObject({ valid: true })
})

describe('both ends', () => {
  test('call at every stop with the workshops booked, and come to one total', () => {
    const stops = [
      ['name', 'called'],
      ['email', 'called'],
      ['pass', 'called'],
      ['workshop', 'called'],
      ['total', 'called', '790'],
    ]
    expect(at('full', 'browser')).toEqual(stops)
    expect(at('full', 'server')).toEqual(stops)
    expect(lineOf(trip('full'), 'server').arrives).toBe(true)
  })

  test('pass the workshop for somebody who books none, though an answer to it was left behind', () => {
    for (const end of ['browser', 'server'] as const) {
      expect(at('day', end)[3], end).toEqual(['workshop', 'passed'])
      expect(at('day', end)[4], end).toEqual(['total', 'called', '490'])
    }
  })

  test('end at an address that is none, and nothing arrives', () => {
    for (const end of ['browser', 'server'] as const) {
      expect(
        at('email', end).map(([, state]) => state),
        end,
      ).toEqual(['called', 'ends', 'after', 'after', 'after'])
      expect(lineOf(trip('email'), end).arrives, end).toBe(false)
    }
  })
})

test('the server works a total out again that somebody has changed on the way', () => {
  // The sentence under the plan is about this and is written by hand, so its two figures are held to the engine's.
  expect(at('cheat', 'browser')[4]).toEqual(['total', 'called', '1'])
  expect(at('cheat', 'server')[4]).toEqual(['total', 'called', '790'])
  expect(lineOf(trip('cheat'), 'server').arrives).toBe(true)
  expect(trip('cheat').said).toBe('The browser was made to say CHF 1. Your server stores CHF 790.')
})
