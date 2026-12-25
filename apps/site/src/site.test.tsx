import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { FIELD_TYPES } from '@formancy/spec'
import { validateSchema } from '@formancy/spec/validate'
import { createFormEngine } from '@formancy/core'
import { expressionProblems } from '@formancy/core/authoring'
import { encode } from 'uqr'
import { App } from './app.js'
import { EXAMPLES } from './examples.js'
import { PAYLOAD } from './module-examples/report.js'
import { JOURNEY, isComplete, scrollProgress, submissionFor } from './scroll.js'
import { modulesOfRuns, readQr } from './testing/read-qr.js'

/**
 * The landing page.
 *
 * Two things are worth pinning here and the rest is styling. First, the form
 * halfway down is real — if it ever becomes a screenshot, the page is arguing
 * against its own product and nothing else will say so. Second, the page is a
 * document: one heading level one, a skip link, headings in order, and every
 * control reachable by name. A form engine that ships an inaccessible page
 * about accessibility has a credibility problem, not a styling one.
 */
beforeEach(() => {
  // jsdom has no IntersectionObserver, and the page uses it to notice which
  // sections have been read. Recorded rather than stubbed away, so a test can
  // drive the journey the way scrolling would.
  observed = []
  // Not `implements IntersectionObserver`: the DOM interface grows properties
  // (`scrollMargin` most recently) that a stub has no business carrying, and
  // the repo forbids parameter properties, so the constructor is plain too.
  class FakeObserver {
    constructor(onChange: IntersectionObserverCallback) {
      callbacks.push(onChange)
    }
    observe(target: Element): void {
      observed.push(target)
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  callbacks = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  // Nor a ResizeObserver, which the running submission measures the bands under it with. jsdom
  // lays nothing out, so there is nothing to measure: the panel stays stepped aside here, and
  // `pnpm test:browser` asks where it is drawn (0282).
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  )
  // Nor `document.fonts`, whose `ready` it measures them again on. jsdom loads no faces, so they
  // never arrive.
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise(() => undefined) } })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

let observed: Element[] = []
let callbacks: IntersectionObserverCallback[] = []

/** Report sections as read, the way scrolling past them would. */
const read = (...sections: string[]): void => {
  const entries = observed
    .filter((target) => sections.includes(target.getAttribute('data-section') ?? ''))
    .map((target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry)
  // Inside `act`, because the real observer fires outside React's knowledge
  // and the state it sets has to be flushed before anything is asserted.
  act(() => {
    for (const callback of callbacks) {
      callback(entries, undefined as unknown as IntersectionObserver)
    }
  })
}

describe('the page is a document first', () => {
  test('one heading level one, and it is the argument', () => {
    render(<App />)

    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]?.textContent).toContain('Build the form. Ship your product.')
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
    // they are not free and where to ask, and links none of them, so the cards' and the
    // footer's are all the links there are, and a list brought back fails here.
    render(<App />)

    const offered = [
      // The modules' section's.
      '/products/data/',
      'https://formancy.ai/data/demo/',
      '/products/report/',
      'https://formancy.ai/report/',
      '/products/health/',
      'https://formancy.ai/health/',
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
      const item = link.closest('li')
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

describe('the demo is the product, not a picture of it', () => {
  test('it renders real labelled controls from the document', () => {
    render(<App />)

    expect(screen.getByLabelText('Full name')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Ticket' })).toBeTruthy()
  })

  test('a field appears because the document says it should', async () => {
    const user = userEvent.setup()
    render(<App />)

    // The claim the section makes, checked rather than asserted in prose.
    expect(screen.queryByRole('group', { name: 'Pick your workshops' })).toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Conference + workshops · CHF 690' }))

    expect(await screen.findByRole('group', { name: 'Pick your workshops' })).toBeTruthy()
  })

  test('a computed field is computed, not typed into', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('radio', { name: 'Conference + workshops · CHF 690' }))
    await user.type(screen.getByLabelText('Hotel nights · CHF 180 each'), '2')

    // 690 + 2 × 180. The rule is `… + nights * 180.0`, and the decimal
    // point is the difference between this and a total that stays empty.
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Total (CHF)').value).toBe('1050'))
  })

  test('the rules beside the form are read off the same engine', async () => {
    const user = userEvent.setup()
    render(<App />)

    const rules = screen.getByRole('list', { name: 'The rules, as the engine evaluates them' })
    const workshops = within(rules).getByText('workshops · visible').closest('li') as HTMLElement
    expect(workshops.textContent).toContain('hidden')

    await user.click(screen.getByRole('radio', { name: 'Conference + workshops · CHF 690' }))

    // Not the page's opinion of what the rule ought to say: the hook a
    // consumer would use, on the engine that drew the form.
    await waitFor(() => expect(workshops.textContent).toContain('shown'))
    expect(workshops.className).toContain('on')
  })

  test('the document beside the form is the document the form was drawn from', () => {
    render(<App />)

    // Derived, not hand-written: every rule the engine runs is in the source
    // shown next to it, so the two cannot drift apart.
    const source = document.querySelector('#build .code')?.textContent ?? ''
    for (const rule of EXAMPLES[0]?.schema.logic?.rules ?? []) {
      expect(source).toContain(JSON.stringify(rule.cel))
    }
  })
})

describe('the themes', () => {
  test('the live form can be shown in four themes', () => {
    render(<App />)

    const group = screen.getByRole('group', { name: 'Theme' })
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Dusk', 'Blueprint', 'Pop', 'Paper'])
    expect(document.querySelector('#build .sheet')?.getAttribute('data-formancy-theme')).toBe('dusk')
  })

  test('switching one changes an attribute, not the form — what was typed stays', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText('Full name'), 'Ada')
    const group = screen.getByRole('group', { name: 'Theme' })
    await user.click(within(group).getByRole('button', { name: 'Paper' }))

    // The headless claim, where a visitor can press a button and watch it: no
    // remount and no new engine, only another stylesheet over the same parts.
    expect(document.querySelector('#build .sheet')?.getAttribute('data-formancy-theme')).toBe('paper')
    expect(within(group).getByRole('button', { name: 'Paper' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByLabelText<HTMLInputElement>('Full name').value).toBe('Ada')
  })
})

describe('the examples', () => {
  test('every one is a document the MCP server would accept', () => {
    // The same two checks an agent's document goes through: the spec
    // validator, and the check for an expression that compiles and then never
    // does anything. A demo form that quietly computes nothing is worse than
    // no demo.
    for (const example of EXAMPLES) {
      expect(validateSchema(example.schema)).toMatchObject({ valid: true })
      expect(expressionProblems(example.schema)).toEqual([])
    }
  })

  test('every one builds an engine', () => {
    // A third check, because the first two are not the whole story: the
    // engine refuses a visibility rule that is not certain to produce a bool,
    // and a bare checkbox (`halfBoard`) is null until somebody touches it.
    // That refusal takes the whole page down, so it is pinned here.
    const capabilities = { now: () => 0, today: () => '2027-01-01', random: () => 0 }
    for (const example of EXAMPLES) {
      expect(() => createFormEngine({ schema: example.schema, capabilities })).not.toThrow()
    }
  })

  test('are a named tab strip, and arrow keys move along it', async () => {
    const user = userEvent.setup()
    render(<App />)

    const strip = screen.getByRole('tablist', { name: 'Examples' })
    const tabs = within(strip).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(EXAMPLES.map((example) => example.title))

    // Only the selected tab is in the tab order; the arrows do the rest.
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1])
    tabs[0]?.focus()
    await user.keyboard('{ArrowRight}')

    expect(within(strip).getByRole('tab', { name: 'Bug report' }).getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement?.textContent).toBe('Bug report')
  })

  test('switching away and back keeps what somebody typed', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText('Full name'), 'Ada')
    await user.click(screen.getByRole('tab', { name: 'Mountain hut' }))
    await user.click(screen.getByRole('tab', { name: 'Conference ticket' }))

    expect(screen.getByLabelText<HTMLInputElement>('Full name').value).toBe('Ada')
  })

  test('the hut prices a stay from three answers and a tick', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('tab', { name: 'Mountain hut' }))

    await user.type(screen.getByLabelText('Nights'), '2')
    await user.type(screen.getByLabelText('Guests'), '2')
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Total (CHF)').value).toBe('260'))

    await user.click(screen.getByRole('checkbox', { name: 'Half board · dinner and breakfast' }))

    // 2 nights × 2 guests × (65 + 48), and the kitchen question with it.
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Total (CHF)').value).toBe('452'))
    expect(screen.getByRole('group', { name: 'Anything the kitchen should know?' })).toBeTruthy()
  })
})

/**
 * The running submission, found by its role, and stepped aside. Role queries see through `inert`:
 * @testing-library/dom does not implement it, so a panel no reader can reach is found by role
 * all the same, and finding it says nothing about whether it can be reached. jsdom lays nothing
 * out, so the panel never learns that nothing is under it and stays aside here, which it has to
 * say with `inert`: without it, a panel faded to nothing would keep its landmark, its pointer
 * and its focus (0282).
 */
const steppedAside = (): HTMLElement => {
  const panel = screen.getByRole('complementary', { name: 'What you have told us by reading this far' })
  expect(panel.hasAttribute('inert'), 'the panel, stepped aside, is inert').toBe(true)
  return panel
}

describe('the running submission', () => {
  test('is absent until something has been read', () => {
    render(<App />)

    expect(screen.queryByRole('complementary')).toBeNull()
  })

  test('fills in as sections are read, in the journey’s order', () => {
    render(<App />)

    read('hero', 'engine')

    const panel = steppedAside()
    expect(within(panel).getByText(/"interested": true/)).toBeTruthy()
    expect(within(panel).getByText(/"runsIn"/)).toBeTruthy()
  })

  test('an answer does not un-answer itself when it scrolls out of view', () => {
    render(<App />)

    read('hero')
    read('engine')

    // The panel is a submission being filled in. Scrolling past a section is
    // not withdrawing what it said.
    const panel = steppedAside()
    expect(within(panel).getByText(/"interested": true/)).toBeTruthy()
  })

  test('says it is ready once every section has been read', () => {
    render(<App />)

    read(...JOURNEY.map((stop) => stop.section))

    expect(screen.getByText('ready to send')).toBeTruthy()
  })
})

describe('the ending', () => {
  test('stamps the receipt once the last section is actually reached', () => {
    // The beat is a timer, so the clock is the test's: waiting on the real one raced a
    // 600 ms beat against `waitFor`'s one-second budget, and a loaded CI runner lost it.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    render(<App />)
    const stamp = screen.getByText('201 Created')

    read(...JOURNEY.map((stop) => stop.section))
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(stamp.className).not.toContain('landed')

    read('finale')

    // A beat, so the receipt is read before the stamp lands on it.
    act(() => {
      vi.advanceTimersByTime(599)
    })
    expect(stamp.className).not.toContain('landed')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(stamp.className).toContain('landed')
  })

  test('is announced, not only shown', async () => {
    render(<App />)

    read(...JOURNEY.map((stop) => stop.section), 'finale')

    // Somebody who cannot see the stamp land should still be told the page did
    // the thing it spent seven sections building to.
    // Scoped: the file field keeps its own status region for upload progress,
    // so the page has more than one and an unscoped query is a trap waiting
    // for whoever opens that tab in a test.
    const finale = document.querySelector('#finale') as HTMLElement
    await waitFor(() => expect(within(finale).getByRole('status').textContent).toContain('validated by the same engine'))
  })
})

describe('submissionFor', () => {
  test('answers only what has been read', () => {
    expect(submissionFor(new Set(['hero']))).toEqual({ interested: true })
    expect(submissionFor(new Set())).toEqual({})
  })

  test('is in the journey’s order, not the order sections were seen', () => {
    // Two visitors who read the same page produce the same submission, which
    // is the property that makes the ending honest rather than a trick.
    const forwards = submissionFor(new Set(['hero', 'engine']))
    const backwards = submissionFor(new Set(['engine', 'hero']))

    expect(Object.keys(forwards)).toEqual(Object.keys(backwards))
  })

  test('is complete only when every section has been read', () => {
    expect(isComplete(new Set(['hero']))).toBe(false)
    expect(isComplete(new Set(JOURNEY.map((stop) => stop.section)))).toBe(true)
  })
})

describe('the types spec 2 added', () => {
  /** Open the bug report, and its second tab, where the new types live. */
  const openDetails = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
    await user.click(screen.getByRole('tab', { name: 'Bug report' }))
    await user.click(screen.getByRole('tab', { name: 'Details' }))
  }

  test('the bug report is arranged in tabs, and the strip is named', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('tab', { name: 'Bug report' }))

    // Named because the page has two strips, and "tab list" twice tells a
    // screen-reader user which one they are in exactly as well as nothing.
    const strip = screen.getByRole('tablist', { name: 'Bug report' })
    expect(within(strip).getAllByRole('tab')).toHaveLength(2)
  })

  test('a blocker asks how bad it is, and insists on an answer', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('tab', { name: 'Bug report' }))

    expect(screen.queryByLabelText(/Users affected/)).toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Blocker · production is down' }))

    const affected = await screen.findByLabelText(/Users affected/)
    expect(affected.getAttribute('aria-required')).toBe('true')
  })

  test('a selectboxes answer is a list, and a rule reads it', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openDetails(user)

    expect(screen.queryByLabelText('API version')).toBeNull()

    const group = screen.getByRole('group', { name: 'Where does it happen?' })
    await user.click(within(group).getByRole('checkbox', { name: 'Public API' }))

    // `'api' in platforms` — the same expression the server would replay.
    expect(await screen.findByLabelText('API version')).toBeTruthy()
  })

  test('rich text is parsed into elements, never handed to innerHTML', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openDetails(user)

    const field = screen.getByRole('textbox', { name: /Steps to reproduce/ })
    await user.click(field)
    await user.keyboard('<script>alert(1)</script>')

    // The property, asserted directly rather than through whichever surface is
    // mounted: the site now supplies the WYSIWYG editor, so there is no preview
    // to read the answer back out of. What matters either way is that angle
    // brackets stay characters -- no element was created from what was typed,
    // because nothing on this path ever reaches `innerHTML`.
    await waitFor(() => expect(field.textContent).toContain('alert(1)'))
    expect(field.querySelector('script')).toBeNull()
    expect(document.querySelector('script[src*="alert"]')).toBeNull()
  })

  test('the file field accepts a file, and the page does not pretend it went anywhere', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openDetails(user)

    const input = screen.getByLabelText<HTMLInputElement>('Screenshot or recording')
    await user.upload(input, new File(['png'], 'crash.png', { type: 'image/png' }))

    expect(await screen.findByText('crash.png')).toBeTruthy()
    // Said in the copy as well as in the storage key. A demo that looks like
    // it stored something is a demo that makes the product look like it
    // silently drops files.
    expect(screen.getByText(/stays in this tab/)).toBeTruthy()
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
      expect(link.getAttribute('href')).toBe('http://localhost:4381/')
    }
  })
})

describe('the stack', () => {
  test('is a list of packages, not a picture of one', () => {
    render(<App />)

    // The 3D is a second reading. The first one has to be the content: a
    // reader with no scroll timelines, no 3D or motion turned off still gets
    // the packages in build order, which is what the section is for.
    const list = screen.getByRole('list', { name: 'The packages, in build order' })
    expect(list.tagName).toBe('OL')
    const items = within(list).getAllByRole('listitem')
    expect(items.map((item) => item.querySelector('b')?.textContent)).toEqual([
      '@formancy/spec',
      '@formancy/expressions',
      '@formancy/core',
      '@formancy/react · @formancy/angular · @formancy/vue',
      '@formancy/themes',
      'your design system',
    ])
  })

  test('says which layers are shared and which are written twice, in words', () => {
    render(<App />)

    // 1.4.1: the edge-light on each plane carries this visually, so something
    // that is not colour has to carry it too.
    const shared = document.querySelectorAll('[data-plane="shared"]')
    const split = document.querySelectorAll('[data-plane="split"]')
    expect(shared).toHaveLength(3)
    expect(split).toHaveLength(1)
  })

  test('answers a field in the running submission, like every other section', () => {
    // The page's conceit is that every section answers one field of the submission the
    // visitor fills in by reading. A section that answered nothing would be the one place
    // the panel in the corner stood still, and the finale's receipt would leave it out.
    render(<App />)

    read('stack')

    expect(within(steppedAside()).getByText(/"layers"/)).toBeTruthy()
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
    // The order is the argument (0242): self-hosting is the engine's last chapter, and the
    // licence section that follows says what is free right after a visitor has read what
    // is not. Moved above the engine, the modules would read as the product. The licence
    // section opens with the paragraph that bridges the two and no longer repeats the cards
    // (0280), so it has to come right after them for that paragraph to read as a bridge.
    render(<App />)

    const order = [...document.querySelectorAll('main > section, main > .duo > section')].map((each) => each.id)
    expect(order.indexOf('run')).toBeGreaterThan(-1)
    expect(order.indexOf('modules'), 'the modules come right after self-hosting').toBe(order.indexOf('run') + 1)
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

  test('answers a field in the running submission, like every other section', () => {
    render(<App />)

    read('modules')

    expect(within(steppedAside()).getByText(/"paidModules": "optional"/)).toBeTruthy()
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

describe('the readings', () => {
  test('are a description list, because they are data', () => {
    render(<App />)

    // Five figures, each a term and its definition. A row of divs would look
    // the same and mean nothing to anything reading the page but a browser.
    const values = document.querySelectorAll('.reading dt')
    expect(values).toHaveLength(5)
    // Two of the five are DERIVED and are not repeated here: the field-type count
    // and the count of templates, each checked below against its own source. A
    // second literal is a second thing to forget, which is how a count of decision
    // records that stood here went stale — one branch added a record, another set
    // the number, and neither touched the other's line.
    const shown = [...values].map((value) => value.textContent)
    expect([shown[0], shown[1], shown[3]]).toEqual(['1', '0', '7'])
  })

  test('the zero is a claim something else already proves', () => {
    render(<App />)

    // "0 uses of eval" is the reading that earns its space, and it is only
    // worth printing because `packages/spec/src/csp.test.ts` fails if it ever
    // stops being true. A number on a landing page that nothing checks is an
    // adjective with extra steps.
    expect(screen.getByText(/uses of eval/)).toBeTruthy()
  })

  test('the field-type count matches the spec rather than a guess', () => {
    render(<App />)

    // The one figure that drifts on its own: the spec grows a type and the
    // page keeps saying fifteen.
    const shown = document.querySelectorAll('.reading dt')[2]?.textContent
    expect(shown).toBe(String(FIELD_TYPES.length))
  })

  test('the count of templates is the number of forms there are to download', () => {
    render(<App />)

    // The other figure that drifts on its own: a template is added and the page
    // keeps saying eighteen. The build counts the catalogue's entries; here the
    // forms themselves are counted, by the bundler, so an entry without its form,
    // or a form nobody listed, fails too.
    const forms = Object.keys(import.meta.glob('../../../templates/**/*.form.json'))
    const shown = [...document.querySelectorAll('.reading')].at(-1)
    expect(shown?.querySelector('dt')?.textContent).toBe(String(forms.length))
    expect(shown?.querySelector('dd')?.textContent).toMatch(/templates/)
  })
})

describe('scrollProgress', () => {
  /*
   * Drives the progress rail and the running submission panel. It had no test, and the
   * interesting half of it is arithmetic on numbers a browser hands over: a page shorter
   * than its own viewport makes `height - viewport` zero or negative, and `scrollY / 0`
   * is `Infinity` or `NaN` — either of which becomes a rail drawn off the end of the page
   * or one that never appears.
   */
  test('is 0 at the top and 1 at the bottom', () => {
    expect(scrollProgress(0, 3000, 1000)).toBe(0)
    expect(scrollProgress(2000, 3000, 1000)).toBe(1)
  })

  test('is the fraction of the travel in between', () => {
    // The travel is the page minus one viewport, because the last viewport's worth is
    // already on screen when the scroll ends.
    expect(scrollProgress(1000, 3000, 1000)).toBe(0.5)
  })

  test('says "finished" for a page that does not scroll at all', () => {
    // `height - viewport` is 0, and the division would be Infinity or NaN. A page with
    // nothing to scroll has been read by the time it is shown.
    expect(scrollProgress(0, 800, 800)).toBe(1)
    expect(scrollProgress(0, 600, 800)).toBe(1)
  })

  test('clamps rather than trusting the browser', () => {
    // Overscroll on iOS reports a negative scrollY and one past the end; both produce a
    // rail outside its own track.
    expect(scrollProgress(-200, 3000, 1000)).toBe(0)
    expect(scrollProgress(9999, 3000, 1000)).toBe(1)
  })
})

describe('isComplete', () => {
  test('is true only when every section has been seen', () => {
    // The ending reveals itself on this. Revealing it early is the whole page's argument
    // undercut by its own decoration.
    expect(isComplete(new Set(JOURNEY.map((stop) => stop.section)))).toBe(true)
    expect(isComplete(new Set(JOURNEY.slice(0, -1).map((stop) => stop.section)))).toBe(false)
    expect(isComplete(new Set())).toBe(false)
  })
})
