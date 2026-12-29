import { describe, expect, test } from 'vitest'
import { focusPage } from './focus-control.js'

describe('the first question of a page', () => {
  // A host may put two of our forms in one `<form>`: the box of the other one is not the page that was turned.
  test('is looked for between the steps and the buttons of its own form', async () => {
    const form = (name: string) =>
      `<nav id="${name}-steps"></nav><div data-formancy-field-path="${name}"><input id="${name}"></div><div id="${name}-buttons"><button type="submit">Next</button></div>`
    document.body.innerHTML = `<form>${form('upper')}${form('lower')}</form>`
    const at = (id: string) => document.getElementById(id)!
    await focusPage(at('lower-steps'), at('lower-buttons'))
    expect(document.activeElement).toBe(at('lower'))
    at('lower').remove()
    await focusPage(at('lower-steps'), at('lower-buttons'))
    expect(document.activeElement).toBe(at('lower-buttons').firstElementChild)
  })
})
