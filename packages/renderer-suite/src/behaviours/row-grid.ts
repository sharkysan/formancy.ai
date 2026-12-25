import { screen } from '@testing-library/dom'
import { computeAccessibleName } from 'dom-accessibility-api'
import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, parts } from './page.js'

function schema(widget?: 'datagrid'): FormSchema {
  return {
    specVersion: '2',
    id: 'order',
    title: 'Order',
    model: {
      fields: [
        {
          key: 'items',
          type: 'repeater',
          label: 'Items',
          addLabel: 'Add item',
          removeLabel: 'Remove item',
          ...(widget === undefined
            ? {}
            : {
                widget,
                columns: [
                  { field: 'name', width: 3 },
                  { field: 'qty', width: 1.5, align: 'end' },
                  { field: 'unitPrice', width: 1, align: 'end', header: 'Unit' },
                ],
              }),
          fields: [
            { key: 'name', type: 'text', label: 'Item name' },
            { key: 'qty', type: 'number', label: 'Quantity ordered' },
            { key: 'unitPrice', type: 'number', label: 'Unit price' },
            { key: 'lineTotal', type: 'number', label: 'Line total' },
          ],
        },
      ],
    },
  } as unknown as FormSchema
}

/** Every control on the page, as (tag, computed accessible name) in document order. */
const namedControls = (): Array<[string, string]> =>
  [...document.querySelectorAll('input, select, textarea, button')].map((element) => [element.tagName.toLowerCase(), computeAccessibleName(element)])

/**
 * `widget: "datagrid"` on a repeater — rows drawn as a grid instead of as blocks.
 *
 * Measured against the accessible-name implementation this repository installs,
 * not assumed: a `<th scope="col">` contributes **nothing** to the accessible
 * name of a control in its column, and `headers=` pointing at that header
 * contributes nothing either. A clipped `<label>` does.
 *
 * So a table earns no name for its cells and the per-cell `<label>` has to stay
 * whatever the container is — at which point the table is paying for
 * `td-has-header`, `th-has-data-cells` and a header echo on every cell, and
 * buying coordinates. That trade is why it loses. It is not that it is free.
 *
 * `role="grid"` is refused for the reason `toggle` is not `role="switch"`
 * ([0065](../../../docs/decisions/0065-a-widget-is-authored-not-registered.md)):
 * a role is not paint. It would also take the arrow keys, which the controls in
 * the cells already own — a `select` with `widget: "typeahead"` is legal in a
 * row and claims Up, Down, Home, End, Enter and Escape
 * ([0072](../../../docs/decisions/0072-a-typeahead-is-a-combobox-over-the-same-answer.md)).
 *
 * Measured: `@testing-library/dom` tests each label source separately, so
 * `queryAllByLabelText('Quantity')` still matches an element whose *computed*
 * name is `"Qty Quantity"`. "Every fixture still passes" is therefore **not**
 * evidence that no name changed, which is why the first case below asserts
 * `computeAccessibleName` directly against the same schema rendered without the
 * widget.
 */
export function describeRowGrid(renderer: PageRenderer): void {
  const { draw, clear, settle } = pageOf(renderer)
  // Two rows by value rather than by `minItems`, so each has its remove button: a repeater at its minimum offers
  // none (0184).
  const mount = (widget?: 'datagrid') => draw(schema(widget), { initialValue: { items: [{}, {}] } })

  describe('a repeater with the datagrid widget', () => {
    test('calls every control exactly what it called it without the widget', async () => {
      // THE case. A column heading that reached a control's accessible name would make
      // the arrangement change what the form asks -- and it would do it invisibly,
      // because the conformance driver matches each label source separately and would
      // keep passing while the computed name grew a heading in front of it.
      //
      // Compared element for element against the same schema rendered as blocks, which
      // is the only comparison that can fail for the right reason.
      await mount(undefined)
      const withoutWidget = namedControls()
      clear()

      await mount('datagrid')
      const withWidget = namedControls()

      expect(withWidget).toEqual(withoutWidget)
      // A guard on the guard: an empty list would make this pass forever.
      expect(withWidget.length).toBeGreaterThan(8)
    })

    test('draws a grid rather than blocks, and says how many columns it has', async () => {
      // The failure this prevents is the one the playground records for every widget it
      // cannot show yet: the property validates, the renderer ignores it, and a visitor
      // cannot tell the widget from its absence.
      await mount('datagrid')

      expect(parts('datagrid')).toHaveLength(1)
      expect(parts('row')).toHaveLength(0)
      expect(parts('datagrid-row')).toHaveLength(2)

      // Four field columns, and the actions track is NOT one of them: a theme sizes the
      // columns the document describes and adds its own track for the buttons.
      expect(parts('datagrid')[0]?.getAttribute('data-columns')).toBe('4')
    })

    test('has a box in every cell of a row somebody adds, and of the ones there were', async () => {
      // Every other case starts with its rows. A renderer that asked once which fields there are drew the new row with its
      // buttons and no boxes: a question with a required column could then not be answered, and the form not be sent.
      await mount('datagrid')
      await settle(() => screen.getByRole<HTMLButtonElement>('button', { name: 'Add item' }).click())

      const rows = parts('datagrid-row')
      expect(rows).toHaveLength(3)
      expect(rows.map((row) => row.querySelectorAll('input').length)).toEqual([4, 4, 4])
    })

    test('carries the authored ratios where CSS can build tracks from them', async () => {
      // A custom property rather than `grid-template-columns`, so a theme's narrow-screen
      // media query replaces its own declaration and wins. And a property rather than an
      // enumerated attribute, because `width` is a number with `exclusiveMinimum: 0`: 1.5
      // is legal and nothing bounds it from above, so no attribute could enumerate it.
      await mount('datagrid')

      // Three columns are sized and `lineTotal` is not, so it takes an even share.
      expect(parts('datagrid')[0]?.style.getPropertyValue('--fm-datagrid-columns')).toBe('3fr 1.5fr 1fr 1fr')
    })

    test('shows a column for every answer, in the order the columns ask for', async () => {
      // `columns` is an ORDERING, not a choice of which answers to keep
      // ([0066](../../../docs/decisions/0066-a-widget-may-be-configured.md)). A child no
      // column names still collects, so it still gets a column -- dropping it would be an
      // answer nobody can give, which is the failure `unreferencedPaths` exists for.
      await mount('datagrid')

      expect(parts('datagrid-heading').map((heading) => heading.textContent)).toEqual([
        'Item name',
        'Quantity ordered',
        // The author's shortening, used for the heading only.
        'Unit',
        // Named by no column, appended in declaration order.
        'Line total',
      ])
    })

    test('a heading is static text and names nothing', async () => {
      // What makes the narrow-screen reflow possible at all: a theme deletes the heading
      // strip at phone width and un-clips the labels, and because the headings never named
      // anything, what each control announces does not depend on the viewport.
      await mount('datagrid')

      for (const heading of parts('datagrid-heading')) {
        expect(heading.tagName.toLowerCase()).toBe('span')
        expect(heading.hasAttribute('id')).toBe(false)
        expect(heading.hasAttribute('aria-label')).toBe(false)
        expect(heading.getAttribute('role')).toBeNull()
      }
      // And no query by name can reach one, which is what a conformance driver would do.
      expect(screen.queryByRole('columnheader')).toBeNull()
      expect(screen.queryByLabelText('Unit')).toBeNull()
    })

    test('puts the author’s alignment on the cell, not on the control', async () => {
      // `end` means the column's values line up against the end, so the control, its error
      // and its clipped label have to move together.
      await mount('datagrid')

      const firstRow = parts('datagrid-row')[0]
      const aligns = [...(firstRow?.children ?? [])]
        .filter((child) => child.getAttribute('data-formancy-part') === 'datagrid-cell')
        .map((cell) => cell.getAttribute('data-align'))

      expect(aligns).toEqual([null, 'end', 'end', null])
    })

    test('gives every row the same number of cells, and the buttons one of their own', async () => {
      // A row whose cell count varied would put every row after it out of line with the
      // heading strip. The buttons are one cell rather than three because there are two on
      // the first and last rows and three in between.
      await mount('datagrid')

      const rows = parts('datagrid-row')
      const cellCounts = rows.map((row) => [...row.children].filter((child) => child.getAttribute('data-formancy-part') === 'datagrid-cell').length)
      expect(cellCounts).toEqual([4, 4])
      expect(parts('datagrid-actions')).toHaveLength(rows.length)
    })

    test('leaves the tab order exactly as it was', async () => {
      // The only mechanical guard on "this is not a `role="grid"`". Both drivers operate
      // controls with fireEvent and never press Tab, so a grid that swallowed Tab would
      // pass every fixture in the suite while making the form unusable by keyboard.
      const tabbables = (): number => document.querySelectorAll('input, select, textarea, button, [tabindex]:not([tabindex="-1"])').length

      await mount(undefined)
      const asBlocks = tabbables()
      clear()

      await mount('datagrid')
      expect(tabbables()).toBe(asBlocks)
      // And nothing in the new subtree claims a role that would change what the keys do.
      for (const name of ['datagrid', 'datagrid-head', 'datagrid-row', 'datagrid-cell']) {
        for (const element of parts(name)) expect(element.getAttribute('role')).toBeNull()
      }
    })

    test('heads the grid only once there is a row to head', async () => {
      // A heading strip over nothing is a set of column names for columns that hold no
      // answers, which reads as a form that failed to load.
      await mount('datagrid')
      expect(parts('datagrid-head')).toHaveLength(1)

      clear()
      await draw(schema('datagrid'))
      expect(parts('datagrid-row')).toHaveLength(0)
      expect(parts('datagrid-head')).toHaveLength(0)
    })
  })

  describe('the row buttons as marks', () => {
    test('keep the whole sentence as their accessible name', async () => {
      // What makes an icon legal here: WCAG 2.5.3 binds the accessible name to the
      // VISIBLE text, and an icon-only control has none -- so the name stays the sentence
      // 0068 put the row's position into, and 1.1.1 is satisfied by that same name.
      //
      // The theme clips the text rather than removing it, because `display: none` and
      // `visibility: hidden` both compute the name to "". This asserts the half the
      // renderer owns: the text is still THERE, in an element a theme can clip.
      await mount('datagrid')

      const remove = screen.getByRole('button', { name: 'Remove item 1 of 2' })
      expect(remove.getAttribute('data-formancy-part')).toBe('row-remove')

      // The name comes from a child a theme can clip, not from a bare text node it
      // cannot reach without also removing the name.
      const text = remove.querySelector('[data-formancy-part="row-action-text"]')
      expect(text?.textContent?.trim()).toBe('Remove item 1 of 2')

      // The first row has nowhere up to go.
      expect(screen.queryByRole('button', { name: 'Move Items 1 of 2 up' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Move Items 1 of 2 down' }).getAttribute('data-formancy-part')).toBe('row-down')
      expect(screen.getByRole('button', { name: 'Move Items 2 of 2 up' }).getAttribute('data-formancy-part')).toBe('row-up')
    })

    test('the renderer draws no mark of its own', async () => {
      // An icon is appearance, and appearance belongs to the consumer: a renderer that
      // shipped a glyph would be choosing one for every design system at once. So the
      // button holds text and a hook, and nothing else.
      await mount('datagrid')

      const remove = screen.getByRole('button', { name: 'Remove item 1 of 2' })
      expect(remove.querySelector('svg')).toBeNull()
      expect(remove.querySelector('img')).toBeNull()
      expect(remove.getAttribute('style')).toBeNull()
      // And the same button in the block rendering, which a theme leaves as a sentence.
      clear()
      await mount(undefined)
      expect(screen.getByRole('button', { name: 'Remove item 1 of 2' }).querySelector('[data-formancy-part="row-action-text"]')).not.toBeNull()
    })
  })
}
