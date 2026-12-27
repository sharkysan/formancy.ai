import { expect, test } from 'vitest'
import catalog from '../../../templates/catalog.json'
import { DEMOS, initialDemo, initialDirection, initialLocale, initialPane, initialTab } from './demos.js'

test('every downloadable template can be opened directly in the editor', () => {
  // The gallery links by id. A curated subset here would make some links silently
  // open the everything-demo instead of the form the visitor chose.
  for (const entry of catalog.templates) {
    expect(DEMOS.find((demo) => demo.id === entry.id)?.schema.id).toBe(entry.id)
    expect(initialDemo(`?template=${entry.id}`).schema.id).toBe(entry.id)
  }
})

test('unrecognised links fall back to the normal demo and locale', () => {
  // External links must not feed an undefined schema to the engine.
  expect(initialDemo('?template=missing').id).toBe('starter')
  expect(initialDemo('').id).toBe('starter')
  expect(initialLocale('?locale=de')).toBe('de')
  expect(initialLocale('?locale=fr')).toBe('fr')
  expect(initialLocale('?locale=missing')).toBe('en')
})

test('a link can open the playground right to left, and nothing else flips it', () => {
  // The one way to show a visitor the builders follow the reading order; a value
  // that is not `rtl` must not leave the document in a direction nobody asked for.
  expect(initialDirection('?dir=rtl')).toBe('rtl')
  expect(initialDirection('?dir=auto')).toBe('ltr')
  expect(initialDirection('')).toBe('ltr')
})

test('a link may open the builder on the tab it speaks of, and any other opens it on the fields', () => {
  // The start page says that a form is dragged together, and led to a list beside a form that does not move.
  expect(initialTab('?tab=arrangement')).toBe('arrangement')
  expect(initialTab('?tab=elsewhere')).toBe('fields')
  expect(initialTab('')).toBe('fields')
  // On a phone one pane is seen, and somebody sent to the arrangement saw a form with nothing in it to arrange.
  expect(initialPane('?tab=arrangement')).toBe('editor')
  expect(initialPane('?template=events-registration')).toBe('form')
  expect(initialPane('?tab=elsewhere')).toBe('form')
  expect(initialPane('?tab=')).toBe('form')
})
