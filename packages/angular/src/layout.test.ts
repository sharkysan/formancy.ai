import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, provideFormancy } from './index'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * The element Angular gives every component, which stands between a container and what it holds. What an arrangement draws in
 * any renderer is in `packages/renderer-suite/src/behaviours/layout.ts`.
 */
const spanning = {
  specVersion: '2',
  id: 'address',
  title: 'Address',
  model: {
    fields: [
      { key: 'postcode', type: 'text', label: 'Postcode' },
      { key: 'city', type: 'text', label: 'City' },
      { key: 'notes', type: 'textarea', label: 'Notes' },
    ],
  },
  layouts: [
    {
      name: 'web',
      nodes: [
        {
          kind: 'table',
          columns: 3,
          children: [
            { kind: 'field', path: 'postcode', span: 2 },
            { kind: 'field', path: 'city' },
            { kind: 'field', path: 'notes', span: 'all' },
          ],
        },
      ],
    },
  ],
} as unknown as FormSchema

async function mount(): Promise<void> {
  await render(FormancyForm, {
    inputs: { layout: 'web' },
    providers: [provideZonelessChangeDetection(), provideFormancy(createFormEngine({ schema: spanning }))],
  })
}

describe('the recursion\u2019s own host element', () => {
  test('takes no part in layout, so a container sees the children React puts there', async () => {
    // The bug this prevents, and it had shipped: Angular gives every component a host
    // element, this one recurses, so a container's children arrive wrapped in a
    // `<formancy-layout>` that React does not emit. A wrapper that participates in
    // layout is then the only grid item its parent has.
    //
    // Measured in a browser against blueprint.css, with both renderers' exact markup on
    // one page: React put two fields at the same top, 442px apart; Angular stacked them,
    // 86px apart at the same left edge. A two-column table has therefore never produced
    // two columns in Angular -- and nothing failed, because jsdom has no layout and no
    // application in this repository renders the Angular bindings.
    //
    // jsdom cannot see the columns, but it CAN see this, which is the one declaration
    // the columns depend on. Argued in
    // [0073](../../../docs/decisions/0073-a-host-element-is-not-a-layout.md).
    await mount()

    const hosts = [...document.querySelectorAll('formancy-layout')]
    expect(hosts.length).toBeGreaterThan(0)
    for (const host of hosts) {
      expect(getComputedStyle(host).display).toBe('contents')
    }
  })

  test('and it needs no stylesheet to do it, so a strict style-src needs no nonce', async () => {
    /*
     * The declaration above arrived as a component style — `styles: ':host { display:
     * contents }'` — and Angular emits a component style as a `<style>` element injected
     * into the document at runtime. Under `style-src 'self'` with no nonce, that element
     * is **blocked**, the host keeps its default `display: block`, and the layout bug
     * 0073 exists to fix comes back with nothing failing anywhere.
     *
     * Which makes the product's own headline — "runs under a strict CSP with no
     * configuration" — false for this renderer, in exactly the directive 0073 argued
     * about while choosing a stylesheet over an inline style. It compared a *parsed*
     * style attribute with a stylesheet and never considered the third option: CSSOM.
     * CSP does not govern CSSOM, so setting the property on the element needs no
     * directive and no nonce.
     *
     * Asserted as the absence of the element rather than as a property of the source,
     * because what a strict CSP blocks is the element.
     */
    await mount()

    const injected = [...document.querySelectorAll('style')].map((element) => element.textContent ?? '')
    expect(injected.filter((text) => text.includes('display') || text.includes('contents'))).toEqual([])
    // And the fact above still holds without one, which is the whole point.
    for (const host of document.querySelectorAll('formancy-layout')) {
      expect(getComputedStyle(host).display).toBe('contents')
    }
  })

  test('and the cells really are the container\u2019s own children', async () => {
    // The structural half: with the host out of the way the grid items are the cells
    // and the fields, which is what a theme's `grid-template-columns` acts on. Asserted
    // as ancestry rather than as a box, because a box is the thing jsdom cannot give.
    await mount()

    const table = document.querySelector('[data-formancy-part="layout-table"]')
    const cell = screen.getByRole('textbox', { name: 'Notes' }).closest('[data-formancy-part="layout-cell"]')
    expect(cell).not.toBeNull()
    // Every element between the cell and the table takes no part in layout.
    let walk = cell?.parentElement ?? null
    const between: string[] = []
    while (walk !== null && walk !== table) {
      between.push(`${walk.tagName.toLowerCase()}:${getComputedStyle(walk).display}`)
      walk = walk.parentElement
    }
    expect(walk).toBe(table)
    expect(between.filter((entry) => !entry.endsWith(':contents'))).toEqual([])
  })
})
