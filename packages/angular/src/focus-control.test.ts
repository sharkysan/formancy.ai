import { afterEach, describe, expect, test } from 'vitest'
import { focusControl, focusPage } from './focus-control.js'

/**
 * Where an error summary's link puts focus (0132).
 *
 * The engine's control id names the element to focus. A design system's control may put
 * that id on its host and the input inside — Material's checkbox does — and focusing a
 * host that cannot take focus does nothing at all: the link scrolls and the keyboard stays
 * where it was. The same function in both renderers, so a custom control behaves the same
 * under either.
 */
afterEach(() => {
  document.body.innerHTML = ''
})

describe('focusControl', () => {
  test('focuses the control the id names', () => {
    document.body.innerHTML = '<input id="f:c:email:control" />'
    const input = document.getElementById('f:c:email:control')

    focusControl(input)

    expect(document.activeElement).toBe(input)
  })

  test('and when the id names a host that cannot take focus, the control inside it', () => {
    document.body.innerHTML = '<mat-checkbox id="f:c:terms:control"><label for="inner">Terms</label><input id="inner" type="checkbox" /></mat-checkbox>'

    focusControl(document.getElementById('f:c:terms:control'))

    expect(document.activeElement).toBe(document.getElementById('inner'))
  })

  test('and nothing at all for an id nothing has', () => {
    expect(() => focusControl(null)).not.toThrow()
  })
})

describe('the first question of a page', () => {
  // A host may put two of our forms in one `<form>`: the box of the other one is not the page that was turned.
  test('is looked for between the steps and the buttons of its own form', () => {
    const form = (name: string) =>
      `<nav id="${name}-steps"></nav><div data-formancy-field-path="${name}"><input id="${name}"></div><div id="${name}-buttons"><button type="submit">Next</button></div>`
    document.body.innerHTML = `<form>${form('upper')}${form('lower')}</form>`
    const at = (id: string) => document.getElementById(id)!
    focusPage(at('lower-steps'), at('lower-buttons'))
    expect(document.activeElement).toBe(at('lower'))
    at('lower').remove()
    focusPage(at('lower-steps'), at('lower-buttons'))
    expect(document.activeElement).toBe(at('lower-buttons').firstElementChild)
  })
})
