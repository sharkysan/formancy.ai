import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { encode } from 'uqr'
import { App } from './app.js'
import { PAYLOAD } from './module-examples/report.js'
import { modulesOfRuns, readQr } from './testing/read-qr.js'

/**
 * The start page as a document: one heading level one, a skip link, headings in order, every link to a paid module beside its terms, and
 * what the licence and the regulatory paragraph have to say. What it demonstrates is in `start-page.test.tsx`.
 */
afterEach(cleanup)

describe('the page is a document first', () => {
  test('one heading level one, and it is what formancy is for', () => {
    render(<App />)

    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]?.textContent).toBe('Forms, data, documents.')
  })

  test('a skip link, for a page this long', () => {
    render(<App />)

    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe('#start')
  })

  test('every section heading is a level two, so the outline does not skip', () => {
    render(<App />)

    // A landing page that jumps h1 to h3 for visual weight is a landing page
    // somebody navigating by heading cannot use.
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(4)
  })

  test('the source is reachable from the top and the bottom', () => {
    render(<App />)

    const links = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
      .filter((href) => href === 'https://github.com/sharkysan/formancy.ai')

    expect(links.length).toBeGreaterThan(1)
    expect(links[0]).toBe('https://github.com/sharkysan/formancy.ai')
  })

  test('the regulatory claim is on the page, with its disclaimer and its documents', () => {
    // On the page rather than in the source. `claims.test.ts` reads app.tsx and can
    // only say the words are in the file; a paragraph inside a branch nobody renders
    // would satisfy it and reach no visitor. This renders the page and reads what is
    // actually in it.
    //
    // Both halves, because the half worth guarding is the disclaimer: "ships the
    // characterisation a manufacturer needs under IEC 62304" reads on its own as
    // precisely the conformity claim the sentence after it refuses.
    render(<App />)

    const claim = screen.getByText(/Built to be incorporated/i).closest('p')
    expect(claim).not.toBeNull()
    expect(claim?.textContent).toMatch(/not a medical device/i)
    expect(claim?.textContent).toMatch(/claims no conformity/i)
    expect(claim?.textContent).toMatch(/IEC 62304/)
    expect(claim?.textContent).toMatch(/not a substitute for it/i)

    // And it offers the material rather than only naming it.
    const offered = within(claim as HTMLElement)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
    expect(offered.some((href) => href.includes('SOUP-DECLARATION.md'))).toBe(true)
    expect(offered.some((href) => href.includes('SAFETY-ANALYSIS.md'))).toBe(true)
    expect(offered.some((href) => href.includes('LIFECYCLE.md'))).toBe(true)
    expect(offered.some((href) => href.includes('docs/decisions'))).toBe(true)
  })

  test('a link to a paid module says beside it that the module is not free', () => {
    // The section it sits in says "Apache-2.0. The whole thing." A link to a module
    // under another licence, without its terms beside it, reads as part of the whole
    // thing — and the visitor finds out it is paid on the way to production. So every
    // link to one, wherever on the page and however it is spelled, has to sit in the
    // item that names that module's terms; text elsewhere on the page cannot pass for
    // it. Every module is named here rather than read from the page's own list, so
    // dropping one from the page fails too. The footer links each module as well, from
    // every page (0241), so its three links are on this page and held the same way.
    // And the modules' own section links each module's product page on this site and
    // its demonstration (0242), so a link to `/products/<module>/` is a link to a module
    // too, however it is spelled, and is held beside its terms like the rest. The licence
    // section no longer lists the three again under the cards (0280): its paragraph says
    // they are not free and where to ask, and links none of them, so the opening's, the
    // cards' and the footer's are all the links there are, and a list brought back fails here.
    render(<App />)

    const offered = [
      // The opening's, each over what the module is for (0324).
      '/products/data/',
      '/products/report/',
      // The demonstration of the two together, under the opening's three cards.
      'https://formancy.ai/report/demo/en/',
      // The modules' section's.
      '/products/data/',
      'https://formancy.ai/data/demo/?lang=en',
      '/products/report/',
      'https://formancy.ai/report/?lang=en',
      '/products/health/',
      'https://formancy.ai/health/?lang=en',
      // The footer's, each to its product page.
      '/products/data/',
      '/products/report/',
      '/products/health/',
    ]
    const paid = screen
      .getAllByRole('link')
      .filter((link) =>
        /formancy\.ai-(data|report|health)|formancy\.ai\/(data|report|health)\/|\/products\/(data|report|health)\//.test(link.getAttribute('href') ?? ''),
      )
    expect(paid.map((link) => link.getAttribute('href')).sort()).toEqual([...offered].sort())

    for (const link of paid) {
      const item = link.closest('li, .one-demo')
      expect(item, `${link.getAttribute('href') ?? ''} is not in a module's item`).not.toBeNull()
      expect(item?.textContent, `${link.getAttribute('href') ?? ''} has no terms beside it`).toMatch(/not free/i)
      expect(item?.textContent).toMatch(/paid in production/i)
    }
  })

  test("a page that uses HL7's marks says whose they are", () => {
    // Formancy Health is described by the standard it implements, so the page says
    // HL7 and FHIR — and HL7 asks every use of its marks that is not its own to say
    // they are its and that their use is no endorsement. Read from the rendered page,
    // not from the module list: a mark that reaches the page by any other sentence
    // owes the same line, and a sentence nobody renders would satisfy a source check.
    render(<App />)

    const page = document.body.textContent ?? ''
    expect(page).toMatch(/\b(HL7|FHIR)\b/)
    expect(page).toContain(
      'HL7, FHIR and the FHIR [FLAME DESIGN] are the registered trademarks of Health Level ' +
        'Seven International and their use does not constitute endorsement by HL7.',
    )
  })
})

describe('the way out to the playground', () => {
  test('is in the bar and at the end', () => {
    render(<App />)

    const links = screen.getAllByRole('link', { name: /playground/i })
    expect(links.length).toBeGreaterThan(1)
  })

  test('is absolute in development, because the two apps are two servers then', () => {
    render(<App />)

    // A relative path would land on whichever app is being worked on. Broken
    // for everybody developing the site is broken nobody notices in
    // production either.
    for (const link of screen.getAllByRole('link', { name: /playground/i })) {
      expect(link.getAttribute('href')).toMatch(/^http:\/\/localhost:4381\//)
    }
  })
})

describe('the paid modules’ section', () => {
  /** The section, as rendered: the one the bar's "Paid modules" link goes to. */
  const section = (): HTMLElement => {
    const found = document.querySelector<HTMLElement>('#modules')
    if (found === null) throw new Error('no #modules section on the page')
    return found
  }

  test('comes after the engine’s story and just before the licence draws the free and paid line', () => {
    // The order is the argument (0242): what formancy does is told first, and the
    // licence section that follows says what is free right after a visitor has read what
    // is not. Moved above the engine, the modules would read as the product. The licence
    // section opens with the paragraph that bridges the two and no longer repeats the cards
    // (0280), so it has to come right after them for that paragraph to read as a bridge.
    render(<App />)

    const order = [...document.querySelectorAll('main > section')].map((each) => each.id)
    expect(order.indexOf('run')).toBeGreaterThan(-1)
    expect(order.indexOf('modules'), 'the modules come after self-hosting').toBeGreaterThan(order.indexOf('run'))
    expect(order.indexOf('licence'), 'and the licence right after them').toBe(order.indexOf('modules') + 1)
  })

  test('names each module in its own card, under one heading, its name before its sketch', () => {
    /*
     * Somebody moving by headings lands on a module's name and reads on into that module's
     * card. With the sketch first in the document, Report's invoice was read under "Formancy
     * Data" and Health's referral under "Formancy Report", and a screen reader read a long
     * caption before the name it belongs to. The stylesheet draws the sketch on top; the
     * document has the name first.
     */
    render(<App />)

    const cards = within(section()).getByRole('list', { name: 'The paid modules' })
    const names = within(cards)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent)
    expect(names).toEqual(['Formancy Data', 'Formancy Report', 'Formancy Health'])
    expect(within(section()).getAllByRole('heading', { level: 2 })).toHaveLength(1)

    for (const card of [...cards.children]) {
      const name = card.querySelector('h3')
      const sketch = card.querySelector('figure')
      expect(name, 'a card without a name').not.toBeNull()
      expect(sketch, 'a card without a sketch').not.toBeNull()
      if (name === null || sketch === null) continue
      expect(name.compareDocumentPosition(sketch) & Node.DOCUMENT_POSITION_FOLLOWING, `${String(name.textContent)}'s sketch comes before its name`).not.toBe(0)
    }
  })

  test('draws each module’s example in words and boxes, a figure nothing in can be operated', () => {
    // Drawn by the site in HTML and CSS: no picture of text, and nothing fetched from the
    // modules' sites (0154). The one drawing is Report's Swiss QR Code, an SVG of the site's
    // own that points at nothing, hidden from assistive technology because the slip prints
    // what it says (0244). And an example is a drawing, so a keyboard must not stop on a
    // field in it that does nothing: every field is a term and its value, never a control.
    render(<App />)

    const figures = [...section().querySelectorAll('figure')]
    expect(figures).toHaveLength(3)
    for (const figure of figures) {
      const caption = figure.querySelector('figcaption')?.textContent ?? ''
      expect(caption, 'a figure says what it shows and that it is drawn for the page').toMatch(/Drawn for this page after/)
      expect(figure.querySelectorAll('img, canvas, picture, iframe, image, use, foreignObject'), caption).toHaveLength(0)
      expect(
        [...figure.querySelectorAll('svg')].map((svg) => `${String(svg.getAttribute('class'))}, aria-hidden ${String(svg.getAttribute('aria-hidden'))}`),
        caption,
      ).toEqual(figure.classList.contains('mx-report') ? ['mx-qr, aria-hidden true'] : [])
      expect(figure.querySelectorAll('a, button, input, select, textarea, [tabindex]'), caption).toHaveLength(0)
    }
  })

  /** The card's one Swiss QR Code: its modules as its path draws them, and its drawing. */
  const reportCode = (): { svg: SVGSVGElement; modules: boolean[][] } => {
    const codes = section().querySelectorAll<SVGSVGElement>('figure.mx-report svg.mx-qr')
    expect(codes, 'one code on the card').toHaveLength(1)
    const [svg] = codes
    if (svg === undefined) throw new Error('no Swiss QR Code on Report’s card')
    const across = Number(svg.getAttribute('viewBox')?.split(' ')[2])
    return { svg, modules: modulesOfRuns(svg.querySelector('path.mx-qr-modules')?.getAttribute('d') ?? '', across) }
  }
  const bits = (modules: readonly (readonly boolean[])[]): string[] => modules.map((row) => row.map(Number).join(''))
  /** The modules a picture of a code shows, row by row: `1` dark, `0` light, and `-` for each module SIX's cross's white square covers. */
  const visible = (modules: readonly (readonly boolean[])[]): string => {
    const across = modules.length
    const reach = (7 * across) / 46 / 2
    const under = (at: number): boolean => at + 1 > across / 2 - reach && at < across / 2 + reach
    return modules.map((row, y) => row.map((dark, x) => (under(x) && under(y) ? '-' : dark ? '1' : '0')).join('')).join('\n')
  }
  /** A text's FNV-1a, its 32 bits in hex: a fingerprint, where nothing needs more. */
  const fnv1a = (text: string): string => {
    let hash = 0x811c9dc5
    for (const character of text) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0
    return hash.toString(16).padStart(8, '0')
  }

  test('draws the QR-bill’s code as Report’s encoder encodes the sample’s payment data', () => {
    /*
     * The code on the card is the one Report's sample carries (0244): the payload Report's
     * runtime writes for `invoice-en`, encoded as SIX requires and as Report's renderer does,
     * at level M (IG 6.1) in the smallest version that holds it, never past version 25 (6.2)
     * and never at a level raised to fill it. The expectation is uqr's encoding of the
     * payload, made here with SIX's options written out, against the modules the drawing's
     * path holds: a drawing encoded at another level, with another mask or of another text
     * fails, where a test comparing the drawing with itself would pass.
     */
    render(<App />)

    const expected = encode(PAYLOAD, { ecc: 'M', border: 0, boostEcc: false, maxVersion: 25 }).data
    const { svg, modules } = reportCode()
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${String(expected.length)} ${String(expected.length)}`)
    expect(bits(modules)).toEqual(bits(expected))
    // In SIX's black on white, as Report writes them: a grey module is one a reader may take
    // for either.
    expect(svg.querySelector('path.mx-qr-modules')?.getAttribute('fill'), 'the modules are black').toBe('#000')

    const caption = section().querySelector('figure.mx-report figcaption')?.textContent ?? ''
    expect(caption, 'the caption says whose code it is').toMatch(/the Swiss QR Code the sample carries/)
    expect(caption, 'and that nobody is paid by it').toMatch(/SIX’s example QR-IBAN, which no bank books/)
  })

  test('draws a code a reader reads back as the payment data, at level M', () => {
    // Read by `testing/read-qr.ts`, a reader that shares no code with the encoder, so a fault
    // in the encoding that the encoder would repeat in the test is found as well: the format
    // information, the mask, the blocks or the bytes. It reads the path's modules, those under
    // the Swiss cross among them, which a reader of the picture recovers by error correction;
    // that the picture is read with the cross over it is ZXing's reading of Chromium's
    // screenshots on 2026-11-26, not this test (0244).
    render(<App />)

    expect(readQr(reportCode().modules)).toMatchObject({ level: 'M', text: PAYLOAD })
  })

  test('draws the modules Report’s published sample shows, whatever uqr the pin is moved to', () => {
    /*
     * The first test above takes what it expects from uqr, and the reader reads any mask and
     * any version up to 25, so a later uqr that chose another mask, another version or other
     * segments for the same text would pass both, and the drawing would no longer be the code
     * Report's sample carries. This one holds it to Report's picture instead: on 2026-11-26
     * ZXing (zxing-wasm 3.1.5) sampled the code in Report's published
     * `docs/images/invoice-en.png`, at `main` 81405cb, as version 11 at level M with mask 2,
     * and its 3,600 modules outside the cross's square, written as `visible` writes them, have
     * the FNV-1a below.
     */
    render(<App />)

    const { modules } = reportCode()
    const { version, level, mask } = readQr(modules)
    expect({ version, level, mask }).toEqual({ version: 11, level: 'M', mask: 2 })
    expect(visible(modules).match(/[01]/g), 'the modules a picture shows').toHaveLength(3600)
    expect(fnv1a(visible(modules)), 'the modules of Report’s picture').toBe('e833c655')
  })

  test('puts SIX’s cross over the code’s centre, 7 mm of its 46', () => {
    // IG 6.4.2: a white square of 7 mm, a black one of 6 on it and a white cross of 35/9 mm on
    // that, at the centre of the 46 mm code, as Report draws it. A cross anywhere else, or
    // larger, covers modules a reader then has to correct, and one left out is not a Swiss
    // QR Code.
    render(<App />)

    const { svg, modules } = reportCode()
    const across = modules.length
    const mm = across / 46
    const squares = [...svg.querySelectorAll('rect')].map((rect) => ({
      centre: Number(rect.getAttribute('x') ?? 0) + Number(rect.getAttribute('width')) / 2,
      middle: Number(rect.getAttribute('y') ?? 0) + Number(rect.getAttribute('height')) / 2,
      side: Number(rect.getAttribute('width')),
      fill: rect.getAttribute('fill'),
    }))
    const near = (value: number): number => Math.round(value * 1e6) / 1e6
    expect(squares.map((square) => ({ ...square, centre: near(square.centre), middle: near(square.middle), side: near(square.side) }))).toEqual([
      { centre: near(across / 2), middle: near(across / 2), side: across, fill: '#fff' },
      { centre: near(across / 2), middle: near(across / 2), side: near(7 * mm), fill: '#fff' },
      { centre: near(across / 2), middle: near(across / 2), side: near(6 * mm), fill: '#000' },
    ])
    const corners = [...(svg.querySelector('path.mx-qr-cross')?.getAttribute('d') ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
      ([, x, y]) => [Number(x), Number(y)] as const,
    )
    expect(corners, 'the cross has twelve corners').toHaveLength(12)
    expect(svg.querySelector('path.mx-qr-cross')?.getAttribute('fill'), 'and is white').toBe('#fff')
    const xs = corners.map(([x]) => x)
    const ys = corners.map(([, y]) => y)
    expect([near(Math.min(...xs)), near(Math.max(...xs)), near(Math.min(...ys)), near(Math.max(...ys))]).toEqual(
      [-1, 1, -1, 1].map((side) => near(across / 2 + (side * 35 * mm) / 18)),
    )
  })
})

describe('the mark', () => {
  test('is decoration beside a wordmark that already says the name', () => {
    render(<App />)

    const mark = document.querySelector('.mark')
    // Announced, it would read the name twice. It is the favicon, drawn
    // inline so it takes the page's accents rather than repeating them.
    expect(mark?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getAllByText('formancy.ai').length).toBeGreaterThan(0)
  })
})
