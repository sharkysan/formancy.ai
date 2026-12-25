import { describe, expect, test } from 'vitest'
import { LONGEST_ADDRESS, addressOf, suggestedAddress } from './address.js'

describe('an address', () => {
  // Taken for signs on another letter, some of these became hyphens, and a word fell apart: "sm-rrebr-d".
  test.each([
    ['Über uns & Größe', 'ueber-uns-groesse'],
    ['Ärzte'.normalize('NFD'), 'aerzte'],
    ['Smørrebrød Ærø', 'smorrebrod-aero'],
    ['Łódź', 'lodz'],
    ['Déclaration d’accident', 'declaration-d-accident'],
    ['  --Contact-- ', 'contact'],
    ['お問い合わせ', ''],
    ['!!!', ''],
  ])('is spelled in small letters, digits and hyphens: %s', (written, address) => {
    expect(addressOf(written)).toBe(address)
  })

  // The server's router takes a hundred characters, and answered 414 to a form that was then in the list and
  // could be neither opened nor renamed.
  test('is never longer than the server takes', () => {
    expect(addressOf('a'.repeat(300)).length).toBe(LONGEST_ADDRESS)
  })

  test('and a name suggests one that ends with a word', () => {
    const name = 'Antrag auf Bewilligung einer entgeltlichen Nebenbeschäftigung für Mitarbeitende der Abteilung Hochbau'
    expect(suggestedAddress(name)).toBe('antrag-auf-bewilligung-einer-entgeltlichen')
    expect(suggestedAddress('Leave request')).toBe('leave-request')
    expect(suggestedAddress('x'.repeat(80)).length).toBe(60)
  })
})
