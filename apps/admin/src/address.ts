/** What the server takes in an address, and what a name is cut to where it would be longer than anybody types. */
export const LONGEST_ADDRESS = 100
const LONGEST_SUGGESTION = 60

/** Letters that are no other letter with a sign on it, so that taking the sign away leaves them as they are. */
const SPELLED: Readonly<Record<string, string>> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  å: 'a',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
}

/** A name, or what somebody wrote for an address, as one: small letters, digits and hyphens. */
export function addressOf(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\0-\x7f]/g, (letter) => SPELLED[letter] ?? letter)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, LONGEST_ADDRESS)
    .replace(/-$/, '')
}

/** The address a name suggests, which ends with a word. */
export function suggestedAddress(name: string): string {
  const whole = addressOf(name)
  if (whole.length <= LONGEST_SUGGESTION) return whole
  const cut = whole.slice(0, LONGEST_SUGGESTION + 1)
  return cut.includes('-') ? cut.slice(0, cut.lastIndexOf('-')) : cut.slice(0, LONGEST_SUGGESTION)
}
