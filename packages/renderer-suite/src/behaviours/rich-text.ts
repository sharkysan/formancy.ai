import { screen, waitFor, within } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, parts } from './page.js'

const SCHEMA: FormSchema = {
  specVersion: '2',
  id: 'notes',
  title: 'Notes',
  model: {
    fields: [{ key: 'notes', type: 'richtext', label: 'Notes', required: true }],
  },
}
const PLAIN: FormSchema = { ...SCHEMA, model: { fields: [{ key: 'notes', type: 'richtext', label: 'Notes' }] } }

/**
 * The `richtext` field where no host supplies an editor: a textarea and a toolbar, which is a working field and not a broken one. A
 * deployment that does not want ProseMirror gets this, so the absence of an editor is a supported state rather than a misconfiguration
 * ([0061](../../../docs/decisions/0061-tiptap-over-the-closed-grammar.md)).
 */
export function describeRichText(renderer: PageRenderer): void {
  const { draw } = pageOf(renderer)

  describe('formatted text in a plain box', () => {
    test('has a toolbar, and it is one tab stop rather than five', async () => {
      await draw(PLAIN)

      const toolbar = screen.getByRole('toolbar', { name: 'Formatting for Notes' })
      const buttons = within(toolbar).getAllByRole('button')

      expect(buttons.map((button) => button.textContent)).toEqual(['BBold', 'IItalic', '↗Link', '•Bulleted list', '1.Numbered list'])
      // A roving tabindex: five stops between a keyboard user and the box they
      // came to type in is five too many.
      expect(buttons.filter((button) => button.getAttribute('tabindex') === '0')).toHaveLength(1)
    })

    test('Bold wraps the selection in the grammar, not in HTML', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'hello there')
      box.setSelectionRange(0, 5)
      await user.click(screen.getByRole('button', { name: 'Bold' }))

      // What is stored is the grammar. There is no path from an answer to
      // innerHTML, so there is nothing here for a sanitiser to get wrong.
      expect(box.value).toBe('**hello** there')
    })

    test('pressing Bold again takes it off', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'hello')
      box.setSelectionRange(0, 5)
      await user.click(screen.getByRole('button', { name: 'Bold' }))
      box.setSelectionRange(2, 7)
      await user.click(screen.getByRole('button', { name: 'Bold' }))

      expect(box.value).toBe('hello')
    })

    test('Ctrl+B does the same thing as the button', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'hello')
      box.setSelectionRange(0, 5)
      box.focus()
      await user.keyboard('{Control>}b{/Control}')

      expect(box.value).toBe('**hello**')
    })

    test('the arrow keys move along the toolbar', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const bold = screen.getByRole('button', { name: 'Bold' })
      bold.focus()
      await user.keyboard('{ArrowRight}')

      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Italic' }))
    })

    test('a list button marks every line the selection touches', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'one{Enter}two')
      box.setSelectionRange(0, 7)
      await user.click(screen.getByRole('button', { name: 'Bulleted list' }))

      expect(box.value).toBe('- one\n- two')
    })

    test('the preview has nothing in it while nothing is written, so that a theme can leave it out', async () => {
      // An element round nothing was something to every theme, and an empty box stood under an empty question.
      const user = userEvent.setup()
      await draw(PLAIN)
      const inPreview = () => document.querySelector('[data-formancy-part="richtext-preview"]')?.childElementCount
      expect(inPreview()).toBe(0)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'hello')
      await waitFor(() => expect(inPreview()).toBe(1))
      await user.clear(box)
      await user.type(box, ' ')
      await waitFor(() => expect(inPreview()).toBe(0))
    })

    test('the preview shows what the toolbar produced', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Notes' })
      await user.type(box, 'hello')
      box.setSelectionRange(0, 5)
      await user.click(screen.getByRole('button', { name: 'Bold' }))

      // A `strong` element built from the parsed tree — the same parser the
      // form that displays this answer will use.
      await waitFor(() => {
        const preview = document.querySelector('[data-formancy-part="richtext"]')
        expect(preview?.querySelector('strong')?.textContent).toBe('hello')
      })
    })

    test('is a textarea, which every assistive technology already knows', async () => {
      await draw(PLAIN)

      expect(screen.getByRole('textbox', { name: 'Notes' }).tagName).toBe('TEXTAREA')
    })

    /**
     * Pasted, not typed. userEvent reads `[` and `{` in a typed string as the
     * start of a key descriptor, which is exactly the punctuation this grammar
     * uses — so typing a link would send keystrokes nobody meant.
     */
    const write = async (user: ReturnType<typeof userEvent.setup>, markup: string): Promise<void> => {
      await user.click(screen.getByRole('textbox', { name: 'Notes' }))
      await user.paste(markup)
    }

    test('shows what the answer will look like, parsed rather than interpreted', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      await write(user, '**urgent**')

      expect(await screen.findByText('urgent')).toBeTruthy()
      // Bold and nothing more: emphasis besides, which nobody asked for, is read out and printed as well.
      expect(Array.from(document.querySelectorAll('strong, em'), ({ tagName }) => tagName)).toEqual(['STRONG'])
      expect(document.querySelector('strong')?.textContent).toBe('urgent')
    })

    test('a script tag somebody types is text, and stays text', async () => {
      const user = userEvent.setup()
      const engine = await draw(PLAIN)

      const typed = '<img src=x onerror=alert(1)>'
      await write(user, typed)

      await waitFor(() => expect(engine.value()).toEqual({ notes: typed }))
      // The whole reason the grammar exists: nothing downstream is ever handed a
      // string to interpret, so there is no element here to find.
      expect(document.querySelector('img')).toBeNull()
      // Two matches are correct — the textarea holds it and the preview shows it
      // — so this asks the preview specifically.
      const preview = document.querySelector('[data-formancy-part="richtext"]')
      expect(preview?.textContent).toBe(typed)
    })

    // In one of them every run of text stood between two spaces nobody had written: what is bold in the middle of a word
    // tore it apart, and "1**0** mg" read "1 0 mg".
    test('is shown with the spaces that were written, and no others', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)
      await write(user, 'Give 1**0** mg, *not*\n\n- [mo](https://example.ch)re')
      await screen.findByRole('link', { name: 'mo' })
      const [shown] = parts('richtext')
      expect([...shown!.querySelectorAll('p, li')].map((block) => block.textContent)).toEqual(['Give 10 mg, not', 'more'])
    })

    test('a javascript: link renders as the text somebody typed', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      await write(user, '[click](javascript:alert(1))')

      await waitFor(() => expect(screen.getAllByText(/click/).length).toBeGreaterThan(0))
      expect(screen.queryByRole('link')).toBeNull()
    })

    test('an http link is a link, and carries rel for the page that shows it', async () => {
      const user = userEvent.setup()
      await draw(PLAIN)

      await write(user, '[docs](https://example.ch)')

      const link = await screen.findByRole('link', { name: 'docs' })
      expect(link.getAttribute('href')).toBe('https://example.ch')
      expect(link.getAttribute('rel')).toContain('noopener')
    })
  })

  describe('without a host editor', () => {
    test('the field is a textarea with a toolbar, not a broken field', async () => {
      await draw(SCHEMA)

      // The absence of an editor is a supported state. A form with no rich-text
      // field needs no ProseMirror, and one that has a rich-text field and no
      // editor still collects the answer.
      expect(screen.getByRole('textbox', { name: /Notes/ })).toBeTruthy()
      expect(screen.getByRole('toolbar', { name: /Notes/ })).toBeTruthy()
    })
  })
}
