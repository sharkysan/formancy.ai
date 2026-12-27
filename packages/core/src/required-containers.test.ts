import { describe, expect, test } from 'vitest'
import type { FieldDef, FormSchema, LogicRule } from '@formancy/spec'
import { requiredContainers } from './required-containers.js'

/*
 * `required` on a group or on a page (0323). Neither is a question, so nothing was ever asked for by it, in any release, and nobody was told.
 */
const question: FieldDef = { key: 'phone', type: 'text', label: 'Phone' }
const form = (fields: FieldDef[], rules: LogicRule[] = []): FormSchema => ({ specVersion: '7', id: 'f', title: 'F', model: { fields }, logic: { rules } })
const group = (required?: boolean): FieldDef => ({
  key: 'contact',
  type: 'group',
  label: 'Contact',
  ...(required === undefined ? {} : { required }),
  fields: [question],
})

describe('required on what is no question', () => {
  test('is found on a group, a page and a group in a row, by the path a rule names it by', () => {
    const found = requiredContainers(
      form([
        { key: 'about', type: 'page', label: 'About', required: true, fields: [group(true)] },
        { key: 'people', type: 'repeater', label: 'People', required: true, fields: [group(true)] },
      ]),
    )
    expect(found.map(({ target }) => target)).toEqual(['about', 'contact', 'people[].contact'])
  })

  test('and as a rule about a group', () => {
    const rule = (target: string): LogicRule => ({ target, kind: 'required', cel: 'true' })
    const found = requiredContainers(form([group(), question], [rule('contact'), rule('contact.phone'), rule('phone')]))
    expect(found.map(({ target }) => target)).toEqual(['contact'])
  })

  test('says what is so and what to do instead', () => {
    const [flag] = requiredContainers(form([group(true)]))
    expect(flag?.message).toBe(
      '"contact" is marked as required and is a group, which is no question: nothing is asked for. Mark the questions in it that have to be answered, or put a validate rule on the group.',
    )
    const [rule] = requiredContainers(form([group()], [{ target: 'contact', kind: 'required', cel: 'true' }]))
    expect(rule?.message).toBe(
      'The required rule on "contact" is about a group, which is no question: nothing is asked for. Put it on the questions in it that have to be answered, or put a validate rule on the group.',
    )
  })

  test('is not said of a question, a list, or a container that is not required', () => {
    // A list is asked for a row, so `required` on one does what it says.
    const list: FieldDef = { key: 'people', type: 'repeater', label: 'People', required: true, fields: [question] }
    expect(requiredContainers(form([{ ...question, required: true }, list, group(), { ...group(false), key: 'other' }]))).toEqual([])
    expect(requiredContainers({ ...form([group()]), logic: undefined } as unknown as FormSchema)).toEqual([])
  })
})
