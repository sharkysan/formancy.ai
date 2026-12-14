import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { createFormEngine } from './engine.js'
import { answersInWords } from './answers-in-words.js'
import { answersToReview } from './review.js'
import { createFormText } from './words.js'

/**
 * What a person checks before sending (0204): every answer in words, under its question, with
 * where to go to change it — the page it is on and the control to focus — so both renderers
 * draw the same list and take a "Change" to the same place.
 */
const trip: FormSchema = {
  specVersion: '5',
  id: 'trip',
  title: 'Trip',
  model: {
    fields: [
      {
        key: 'about',
        type: 'page',
        label: 'About you',
        fields: [
          { key: 'name', type: 'text', label: 'Name' },
          { key: 'country', type: 'select', label: 'Country', options: [{ value: 'CH', label: 'Switzerland' }] },
        ],
      },
      { key: 'stay', type: 'page', label: 'Your stay', fields: [{ key: 'nights', type: 'number', label: 'Nights' }] },
    ],
  },
}

describe('answers to review', () => {
  test('are every answer in words, in document order, with the page and the control to change it', () => {
    const engine = createFormEngine({ schema: trip, initialValue: { name: 'Ada', country: 'CH', nights: 3 } })
    const rows = answersToReview(engine, createFormText({ locale: 'en' }))
    expect(rows.map(({ label, said, page }) => ({ label, said, page }))).toEqual([
      { label: 'Name', said: 'Ada', page: 0 },
      { label: 'Country', said: 'Switzerland', page: 0 },
      { label: 'Nights', said: '3', page: 1 },
    ])
    expect(rows[1]?.controlId).toBe(engine.getFieldSnapshot(['country']).ids.control)
  })

  // An optional question skipped by mistake is pointed out where the person checks, in its
  // place, rather than missing from a list that reads as complete (0214).
  test('name a question the person was asked and left unanswered, in its place', () => {
    const engine = createFormEngine({ schema: trip, initialValue: { name: 'Ada' } })
    const rows = answersToReview(engine, createFormText({ locale: 'en' }))
    expect(rows.map(({ label, said, answered, page }) => ({ label, said, answered, page }))).toEqual([
      { label: 'Name', said: 'Ada', answered: true, page: 0 },
      { label: 'Country', said: 'Not answered', answered: false, page: 0 },
      { label: 'Nights', said: 'Not answered', answered: false, page: 1 },
    ])
    expect(rows[2]?.controlId).toBe(engine.getFieldSnapshot(['nights']).ids.control)
  })

  // A line the person cannot act on is noise, and a Change to a control that is not drawn or
  // takes no answer goes nowhere: only a question the person is being asked has one.
  test('name no question a rule hides, a skipped page holds, a rule disables or computes, or a hidden field', () => {
    const schema: FormSchema = {
      specVersion: '5',
      id: 'asked',
      title: 'Asked',
      model: {
        fields: [
          {
            key: 'first',
            type: 'page',
            label: 'First',
            fields: [
              { key: 'shown', type: 'text', label: 'Shown' },
              { key: 'hidden', type: 'text', label: 'Hidden by a rule' },
              { key: 'boxed', type: 'group', label: 'Boxed', fields: [{ key: 'inside', type: 'text', label: 'Inside' }] },
              { key: 'locked', type: 'text', label: 'Locked' },
              { key: 'total', type: 'number', label: 'Total' },
              { key: 'ref', type: 'hidden' },
            ],
          },
          { key: 'second', type: 'page', label: 'Second', fields: [{ key: 'later', type: 'text', label: 'Later' }] },
        ],
      },
      logic: {
        rules: [
          { kind: 'visible', target: 'hidden', cel: 'false' },
          { kind: 'visible', target: 'boxed', cel: 'false' },
          { kind: 'disabled', target: 'locked', cel: 'true' },
          { kind: 'computed', target: 'total', cel: 'null' },
          { kind: 'skip', target: 'second', cel: 'true' },
        ],
      },
    }
    const engine = createFormEngine({ schema, capabilities: { now: () => 0, today: () => '2026-10-29', random: () => 0.5 } })
    expect(answersToReview(engine, createFormText({ locale: 'en' })).map((row) => row.path)).toEqual(['shown'])
  })

  // A repeater a rule writes is the rule's row by row (0218), so a question in its rows is not the
  // person's to answer, as a computed field's is not: what the rule wrote is listed, as it will be
  // sent, and a question it left empty is not said to be *Not answered*.
  test('name no question left unanswered in the rows of a repeater a rule computes', () => {
    const schema: FormSchema = {
      specVersion: '5',
      id: 'doses',
      title: 'Doses',
      model: {
        fields: [
          { key: 'weight', type: 'number', label: 'Weight' },
          {
            key: 'doses',
            type: 'repeater',
            label: 'Dose',
            fields: [
              { key: 'drug', type: 'text', label: 'Drug' },
              { key: 'note', type: 'text', label: 'Note' },
            ],
          },
        ],
      },
      logic: { rules: [{ kind: 'computed', target: 'doses', cel: "[{'drug': 'A'}]" }] },
    }
    const engine = createFormEngine({ schema, capabilities: { now: () => 0, today: () => '2026-10-29', random: () => 0.5 } })
    expect(answersToReview(engine, createFormText({ locale: 'en' })).map((row) => row.field)).toEqual(['weight', 'doses[0].drug'])
  })

  // A row's questions are asked once per row, so each row's unanswered one has its line; a
  // repeater with no rows asked nothing, and a matrix asks each of its rows.
  test('name an unanswered question in each row, and each unanswered row of a matrix', () => {
    const schema: FormSchema = {
      specVersion: '5',
      id: 'rows',
      title: 'Rows',
      model: {
        fields: [
          { key: 'guests', type: 'repeater', label: 'Guest', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
          { key: 'pets', type: 'repeater', label: 'Pet', fields: [{ key: 'kind', type: 'text', label: 'Kind' }] },
          {
            key: 'rate',
            type: 'matrix',
            label: 'Rate',
            rows: [
              { value: 'food', label: 'Food' },
              { value: 'room', label: 'Room' },
            ],
            options: [{ value: 'good', label: 'Good' }],
          },
        ],
      },
    }
    const engine = createFormEngine({
      schema,
      initialValue: { guests: [{ name: 'Ada' }, {}], pets: [], rate: { food: 'good' } },
    })
    const rows = answersToReview(engine, createFormText({ locale: 'en' }))
    expect(rows.map(({ label, said, field }) => ({ label, said, field }))).toEqual([
      { label: 'Guest 1 › Name', said: 'Ada', field: 'guests[0].name' },
      { label: 'Guest 2 › Name', said: 'Not answered', field: 'guests[1].name' },
      { label: 'Rate › Food', said: 'Good', field: 'rate' },
      { label: 'Rate › Room', said: 'Not answered', field: 'rate' },
    ])
  })
})

describe('a page the answers walk past', () => {
  test('is not in the review, though the answers keep what was typed there (0246)', () => {
    // The review is what will be sent, and a skipped page's answers are not stored: listing
    // the passport number typed before the person said they need no visa after all shows them
    // an answer they will not be sending, with a Change that takes them to a page they skip.
    const visa = {
      specVersion: '3',
      id: 'visa',
      title: 'Visa',
      model: {
        fields: [
          { key: 'p1', type: 'page', label: 'About you', fields: [{ key: 'needsVisa', type: 'checkbox', label: 'Do you need a visa?' }] },
          { key: 'p2', type: 'page', label: 'Visa details', fields: [{ key: 'passport', type: 'text', label: 'Passport number' }] },
        ],
      },
      logic: { rules: [{ target: 'p2', kind: 'skip', cel: 'needsVisa != true' }] },
    } as FormSchema
    const engine = createFormEngine({
      schema: visa,
      initialValue: { needsVisa: false, passport: 'X123' },
      capabilities: { now: () => 0, today: () => '2026-09-29', random: () => 0.5 },
    })

    const labels = answersToReview(engine, createFormText({ locale: 'en' })).map(({ label }) => label)

    expect(labels).not.toContain('Passport number')
    expect(engine.value()).toHaveProperty('passport', 'X123')
  })
})

/**
 * The review says a number as its box shows it (0254): a computed answer rounded to its field's
 * places, from the engine's own `computed`, and a person's never cut. The read-back works out which
 * answers a rule computes from the document, so the two are held to one answer here: a reviewer and
 * an admin reading the same submission must read the same number.
 */
describe('a number to review', () => {
  const order: FormSchema = {
    specVersion: '7',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        { key: 'price', type: 'number', label: 'Price', grouping: true, decimals: 2 },
        { key: 'share', type: 'number', label: 'Share', decimals: 2 },
        {
          key: 'lines',
          type: 'repeater',
          label: 'Lines',
          fields: [
            { key: 'net', type: 'number', label: 'Net', decimals: 2 },
            { key: 'gross', type: 'number', label: 'Gross', decimals: 2 },
          ],
        },
        { key: 'totals', type: 'group', label: 'Totals', fields: [{ key: 'tax', type: 'number', label: 'Tax', decimals: 2 }] },
      ],
    },
    logic: {
      rules: [
        { target: 'share', kind: 'computed', cel: 'price / 3.0' },
        { target: 'lines[].gross', kind: 'computed', cel: 'item.net * 1.081' },
        { target: 'totals', kind: 'computed', cel: "{'tax': price * 0.081}" },
      ],
    },
  }

  test('is said as its box shows it, and as a submission read back says it', () => {
    const engine = createFormEngine({
      schema: order,
      initialValue: { price: 1000.125, lines: [{ net: 1.005 }, { net: 12.5 }] },
      capabilities: { now: () => 0, today: () => '2026-12-13', random: () => 0.5 },
    })
    const text = createFormText({ locale: 'en' })
    const reviewed = Object.fromEntries(answersToReview(engine, text).map(({ path, said }) => [path, said]))
    expect(reviewed).toEqual({
      price: '1,000.125',
      share: '333.38',
      'lines[0].net': '1.005',
      'lines[0].gross': '1.09',
      'lines[1].net': '12.50',
      'lines[1].gross': '13.51',
      'totals.tax': '81.01',
    })
    // The engine keeps every digit: only the words are rounded.
    expect(engine.getFieldSnapshot(['share']).value).toBe(1000.125 / 3)
    const readBack = Object.fromEntries(answersInWords(order, engine.submission(), text).map(({ path, said }) => [path, said]))
    expect(readBack).toEqual(reviewed)
  })

  // In a form opened read-only every field is read-only, and the review took read-only for
  // computed: a person's 1000.125 was said 1,000.13, a digit dropped from what they gave (0258).
  // Which answers a rule computes is the snapshot's `computed`, opened either way. The record is
  // what an engine wrote, computed values among it, since a form opened read-only computes none.
  test('of a form opened read-only, rounds only what a rule computes', () => {
    const capabilities = { now: () => 0, today: () => '2026-12-13', random: () => 0.5 }
    const stored = createFormEngine({ schema: order, initialValue: { price: 1000.125, lines: [{ net: 1.005 }, { net: 12.5 }] }, capabilities }).value()
    const engine = createFormEngine({ schema: order, initialValue: stored, readOnly: true, capabilities })
    const text = createFormText({ locale: 'en' })
    const reviewed = Object.fromEntries(answersToReview(engine, text).map(({ path, said }) => [path, said]))
    expect(reviewed).toEqual({
      price: '1,000.125',
      share: '333.38',
      'lines[0].net': '1.005',
      'lines[0].gross': '1.09',
      'lines[1].net': '12.50',
      'lines[1].gross': '13.51',
      'totals.tax': '81.01',
    })
  })

  // Which answers a computed rule writes is the engine's `computed` in a review and is worked out
  // from the document for a submission read back, by the one test of a path against a target. A
  // rule may write a whole list or a whole group, and every number inside is then the rule's: a
  // read-back that knew only a field's own path would say these with every digit while the
  // review rounded them, and the reviewer and the operator would read two numbers.
  test('written whole into a list or a group, is rounded alike in the review and read back', () => {
    const shares: FormSchema = {
      specVersion: '7',
      id: 'shares',
      title: 'Shares',
      model: {
        fields: [
          { key: 'price', type: 'number', label: 'Price' },
          { key: 'parts', type: 'repeater', label: 'Parts', fields: [{ key: 'amount', type: 'number', label: 'Amount', decimals: 2 }] },
          {
            key: 'split',
            type: 'group',
            label: 'Split',
            fields: [{ key: 'inner', type: 'group', label: 'Inner', fields: [{ key: 'half', type: 'number', label: 'Half', decimals: 1 }] }],
          },
        ],
      },
      logic: {
        rules: [
          { target: 'parts', kind: 'computed', cel: "[{'amount': price / 3.0}, {'amount': price / 7.0}]" },
          { target: 'split', kind: 'computed', cel: "{'inner': {'half': price / 2.0}}" },
        ],
      },
    }
    const engine = createFormEngine({
      schema: shares,
      initialValue: { price: 1000.125 },
      capabilities: { now: () => 0, today: () => '2026-12-13', random: () => 0.5 },
    })
    const text = createFormText({ locale: 'en' })
    const reviewed = Object.fromEntries(answersToReview(engine, text).map(({ path, said }) => [path, said]))
    expect(reviewed).toEqual({ price: '1,000.125', 'parts[0].amount': '333.38', 'parts[1].amount': '142.88', 'split.inner.half': '500.1' })
    const readBack = Object.fromEntries(answersInWords(shares, engine.submission(), text).map(({ path, said }) => [path, said]))
    expect(readBack).toEqual(reviewed)
  })
})
