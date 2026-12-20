import { describe, expect, test } from 'vitest'
import readme from '../../../README.md?raw'
import { CARDS } from './modules.js'
import PAID_MODULES from './paid-modules.json'
import { HL7_MARK, TERMS } from './products/product.js'

/**
 * The repository's README names the paid modules right after its pitch, and its only way on
 * for a buyer is each module's product page (0275).
 *
 * The README is read on GitHub, which renders it from the repository rather than from any build
 * here, so the site's tests, which hold every module link on formancy.ai beside its terms (0179,
 * 0241), never see it. Its section is written by hand, from the words this site already says: the
 * landing page's cards for the promise, `TERMS` for the terms, HL7's sentence for the module
 * that names HL7. So it is held to those, here where they live, and a module renamed, added or
 * re-promised on the site fails until the README says so too.
 *
 * What the README does not say is held too. The product pages give an address to ask for a
 * production licence; the README deliberately does not, and names no price and no demo to book,
 * so a buyer reading it is sent to the page that says the terms in full and dates what it says.
 */
const HEADING = '## Paid modules, built on formancy'

/** The README's section on the modules, from its heading to the next. */
function section(): string {
  const start = readme.indexOf(HEADING)
  if (start === -1) throw new Error(`README.md has no "${HEADING}"`)
  const end = readme.indexOf('\n## ', start + HEADING.length)
  return readme.slice(start, end === -1 ? undefined : end)
}

/** A table cell's words as GitHub shows them: tags dropped, entities read, spaces collapsed. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const cells = [...section().matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]!)

describe("the README's paid modules", () => {
  // The two lists are one list: a module on the site with no card, or a card for no module,
  // would leave the README matched against half of what is sold.
  test('are the modules the site lists, one cell each', () => {
    expect(CARDS.map((card) => card.name)).toEqual(PAID_MODULES.map((module) => module.name))
    expect(cells).toHaveLength(PAID_MODULES.length)
  })

  // A module's promise retyped in the README goes stale the day the landing page's card is
  // rewritten, and its terms, left out of the cell, leave a link to a paid module that reads
  // as one more free package (0179).
  test.each(PAID_MODULES)('$name links its product page, with its promise and its terms beside it', (module) => {
    const href = `https://formancy.ai${module.product}`
    const cell = cells.find((html) => html.includes(`href="${href}"`))
    expect(cell, `no cell links ${href}`).toBeDefined()
    const card = CARDS.find((each) => each.name === module.name)!
    const words = text(cell!)
    expect(words).toContain(card.name)
    expect(words).toContain(card.promise)
    expect(words).toContain(TERMS)
    // The picture beside it is the module's own share card, not another module's.
    expect(cell).toContain(`src="./apps/site/public${module.product}og.png"`)
    if ('mark' in card) expect(words).toContain(card.mark)
  })

  // HL7's sentence is owed wherever its marks are named, and Health's promise names them.
  test("Formancy Health's cell carries HL7's sentence", () => {
    const health = cells.find((html) => html.includes('href="https://formancy.ai/products/health/"'))
    expect(text(health ?? '')).toContain(HL7_MARK)
  })

  // Every way on from the section is a product page: no repository, no demo, no address. The
  // page is where the terms are said in full and dated; a demo link alone skips them.
  test('link only to the product pages', () => {
    const links = [...section().matchAll(/\]\(([^)\s]+)|\shref="([^"]+)"/g)].map((match) => match[1] ?? match[2])
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) expect(link).toMatch(/^https:\/\/formancy\.ai\/products\/[a-z]+\/$/)
  })
})

describe('the README', () => {
  // The product pages give an address to ask; the README sends a buyer to them instead (0275),
  // so an address or a price here is a second place the terms are said and can go stale.
  test('gives no address and no price', () => {
    const forbidden = {
      'a link to write to': /mailto:[^\s"'<>)]*/gi,
      'an address at formancy.ai': /[\w.+-]+@formancy\.ai\b/gi,
      'a price': /(?:CHF|EUR|USD|GBP|[€$£])\s?\d[\d'’,.]*|\d[\d'’,.]*\s?(?:CHF|EUR|USD|GBP|[€£])|\bper (?:month|year|seat|user|developer)\b/gi,
    }
    const found = Object.entries(forbidden).flatMap(([what, pattern]) => [...readme.matchAll(pattern)].map((match) => `${what}: ${match[0]}`))
    expect(found).toEqual([])
  })
})
