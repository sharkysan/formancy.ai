import { describe, expect, test } from 'vitest'
import readme from '../../../README.md?raw'
import { CARDS } from './module-cards.js'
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
 * Each check below reads every way the README can carry a link, because the first version of
 * this file read only `[..](..)` and `href="…"` and passed a bare address, a reference and a
 * single-quoted attribute, each a demo link in a module's cell.
 */
const HEADING = '## Paid modules, built on formancy'

/**
 * `text` with every match of `pattern` removed, again until nothing more is: one pass over
 * `<!-<!-- -->- x -->` leaves a comment behind (CodeQL's js/incomplete-multi-character-sanitization).
 */
function stripped(text: string, pattern: RegExp): string {
  let previous: string
  do {
    previous = text
    text = text.replace(pattern, '')
  } while (text !== previous)
  return text
}

/**
 * The README as GitHub links it. A fenced block, inline code and a comment hold text, not links:
 * a `curl` to `http://localhost:3000` in a sample sends nobody anywhere, and `@formancy/mcp@0.15.0`
 * is a package, not an address to write to.
 */
function asLinked(markdown: string): string {
  const lines: string[] = []
  let fence: string | undefined
  for (const line of markdown.split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence === undefined && marker !== undefined) fence = marker
    else if (fence !== undefined && marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length) fence = undefined
    else if (fence === undefined) lines.push(line)
  }
  return stripped(lines.join('\n'), /<!--[\s\S]*?-->/g).replace(/(`+)[^`\n]+?\1/g, '')
}

const linked = asLinked(readme)

/** The README's section on the modules, from its heading to the next. */
function section(): string {
  const start = linked.indexOf(HEADING)
  if (start === -1) throw new Error(`README.md has no "${HEADING}"`)
  const end = linked.indexOf('\n## ', start + HEADING.length)
  return linked.slice(start, end === -1 ? undefined : end)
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

/** Each reference's definition, by its label as Markdown matches it: case and spacing ignored. */
const label = (words: string): string => words.trim().replace(/\s+/g, ' ').toLowerCase()
const definitions = new Map([...linked.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?/gm)].map((match) => [label(match[1]!), match[2]!] as const))

/**
 * Every address a stretch of the README links to: an address written out, which GitHub links by
 * itself, with its scheme or starting `www.`; a Markdown link's; an HTML `href`, quoted either way
 * or not at all; and the definition of every reference the stretch uses, wherever in the file it
 * is defined. A link to a picture file is the picture, not a way on.
 */
function addresses(markdown: string): string[] {
  const written = [
    ...[...markdown.matchAll(/https?:\/\/[^\s"'<>)\]`]+/g)].map((match) => match[0]),
    ...[...markdown.matchAll(/(?<![\w/.])www\.[^\s"'<>)\]`]+/g)].map((match) => `https://${match[0]}`),
  ].map((address) => address.replace(/[.,;:!?]+$/, ''))
  const inline = [...markdown.matchAll(/\]\(\s*<?([^\s)>]+)/g)].map((match) => match[1]!)
  const href = [...markdown.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)].map((match) => match[1] ?? match[2] ?? match[3]!)
  const referenced = [...markdown.matchAll(/\[([^\]]+)\](?!\()/g)].flatMap((match) => {
    const address = definitions.get(label(match[1]!))
    return address === undefined ? [] : [address]
  })
  return [...new Set([...written, ...inline, ...href, ...referenced].map((address) => address.replace(/&amp;/g, '&')))].filter(
    (address) => !/\.(?:png|jpe?g|gif|svg|webp)$/i.test(address),
  )
}

const productPages = PAID_MODULES.map((module) => `https://formancy.ai${module.product}`)

/**
 * Where a web address leads, as its host and its path ending in `/`, so that `http://` and a
 * missing trailing slash reach the same page they would in a browser. Not a web address: none.
 */
function place(address: string): string | undefined {
  if (!/^https?:\/\//i.test(address)) return undefined
  const url = new URL(address)
  return `${url.hostname}${url.pathname.replace(/\/?$/, '/')}`
}

/** Whether a web address is `page` or below it. */
const within = (address: string, page: string): boolean => place(address)?.startsWith(place(page)!) ?? false

/**
 * A module's own pages, its demonstrations among them, from the list the footer and the sitemaps
 * read: those it names, and the directory each of its sitemaps lies in.
 */
const ownPages = (module: (typeof PAID_MODULES)[number]): string[] => [
  ...module.pages,
  ...module.sitemaps.map((sitemap: string) => new URL('./', sitemap).href),
]
const modulePages = PAID_MODULES.flatMap(ownPages)

/** Whether an address is one of a paid module's: its repository, its product page, or one of its own pages. */
const namesAModule = (address: string): boolean =>
  PAID_MODULES.some(
    (module) =>
      address.includes(`/${module.repository}`) ||
      address.includes(module.product) ||
      [`https://formancy.ai${module.product}`, ...ownPages(module)].some((page) => within(address, page)),
  )

/**
 * The stretches of the README a link is read beside, as GitHub draws them: each table cell, each
 * list item and each paragraph on its own. A reference's definition is not part of the stretch
 * it stands in; the stretch that uses the reference is where the link is.
 */
const stretches = linked
  .split(/\n[ \t]*\n/)
  .map((block) => block.replace(/^ {0,3}\[[^\]]+\]:.*$/gm, ''))
  .flatMap((block) =>
    /<td\b/.test(block) ? [...block.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]!) : block.split(/\n(?= {0,3}(?:[-*+]|\d+[.)])\s)/),
  )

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

  // Every way out of the section is a product page: no repository, no demo, no address. The
  // page is where the terms are said in full and dated; a demo link alone skips them. A link
  // within this repository, to a decision record, stays here and is not a way on.
  test('link outside this repository only to the product pages', () => {
    const found = addresses(section()).filter((address) => /^[a-z][a-z\d+.-]*:/i.test(address))
    expect(found.length).toBeGreaterThan(0)
    expect(found.filter((address) => !productPages.some((page) => place(address) === place(page)))).toEqual([])
  })
})

describe('the README', () => {
  // As on the site (0179, 0241): a link to a module is often reached alone, by tab or from a
  // list of links, and one without the module's terms beside it reads as one more free package.
  // The licence section's links to the modules' repositories are the case this exists for.
  test('says the terms beside every link to a paid module', () => {
    const linked = stretches.filter((stretch) => addresses(stretch).some(namesAModule))
    // A guard on the guard: the cells and the licence section each link the modules.
    expect(linked.length).toBeGreaterThan(PAID_MODULES.length)
    const bare = linked.filter((stretch) => !text(stretch).toLowerCase().includes(TERMS.toLowerCase()))
    expect(bare.map((stretch) => text(stretch).slice(0, 120))).toEqual([])
  })

  // A module's own pages, its demonstrations among them, are reached from its product page,
  // which says the terms first; from the README they would skip them.
  test("links none of a module's own pages", () => {
    expect(modulePages.length).toBeGreaterThan(0)
    expect(addresses(linked).filter((address) => modulePages.some((page) => within(address, page)))).toEqual([])
  })

  // Every site the README sends a reader to is one of these: the project's own, where its code
  // and packages live, and the two that draw its badges. A booking page, a form elsewhere or a
  // shop would each be another, and fails here until somebody adds it — which is the moment to
  // read 0275 again.
  test('links only formancy.ai, GitHub, npm and its badges', () => {
    const hosts = new Set(['formancy.ai', 'github.com', 'www.npmjs.com', 'img.shields.io', 'codecov.io'])
    const elsewhere = addresses(linked).filter((address) => /^https?:/i.test(address) && !hosts.has(new URL(address).hostname))
    expect(elsewhere, 'a new site: read 0275, then add its host here').toEqual([])
  })

  // The product pages give an address to ask; the README sends a buyer to them instead (0275),
  // so an address or a price here is a second place the terms are said and can go stale. A
  // telephone number is looked for as a buyer would be given one, with its country code after a
  // `+` or `00`: written without it, a number cannot be told from a date or a version. A word a
  // price is paid by is a price only after an amount, since "kept for a month" is not one —
  // except a seat or a developer, which nothing here is counted by but a licence.
  test('gives no address, no telephone number and no price', () => {
    const forbidden = {
      'a link to write or call to': /\b(?:mailto|tel):[^\s"'<>)]*/gi,
      'an address to write to': /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi,
      'a telephone number': /(?<![\w+])(?:\+|00(?=[1-9]))\d[\d\s().\-/]{5,}\d/g,
      'a price': new RegExp(
        [
          // an amount after its currency: CHF 1200, Fr. 1'200, € 90, $99
          String.raw`(?:\b(?:CHF|EUR|USD|GBP|Fr\.?|francs?|euros?|dollars?|pounds?)|[€$£])\s?\d`,
          // an amount before its currency: 1200 CHF, 1,200 euros, 90 €, 99$
          String.raw`\d[\d'’,.]*\s?(?:(?:CHF|EUR|USD|GBP|Fr\.|francs?|euros?|dollars?|pounds?)\b|[€$£])`,
          // an amount and what it is paid by: 1200 a year, 99$/month, 1200 per year
          String.raw`\d[\d'’,.]*\s?(?:[€$£]\s?)?(?:\/\s?|\bper\s|\ban?\s)(?:month|mo|year|yr|seat|user|developer)\b`,
          // what only a licence is counted by
          String.raw`\bper\s(?:seat|developer)\b`,
        ].join('|'),
        'gi',
      ),
    }
    const found = Object.entries(forbidden).flatMap(([what, pattern]) =>
      [...linked.matchAll(pattern)]
        .filter((match) => what !== 'a telephone number' || match[0].replace(/\D/g, '').length >= 7)
        .map((match) => `${what}: ${match[0]}`),
    )
    expect(found).toEqual([])
  })
})
