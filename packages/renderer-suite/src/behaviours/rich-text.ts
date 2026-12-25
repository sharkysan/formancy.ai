import { screen, waitFor, within } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { RichTextEditorFactory, RichTextEditorHandle, RichTextEditorMount, RichTextEditorState } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, parts } from './page.js'
import type { Given } from './page.js'

const SCHEMA: FormSchema = {
  specVersion: '2',
  id: 'notes',
  title: 'Notes',
  model: {
    fields: [{ key: 'notes', type: 'richtext', label: 'Notes', required: true }],
  },
}

interface Spy {
  readonly mounts: RichTextEditorMount[]
  readonly setValues: string[]
  readonly commands: Array<{ command: string; href?: string }>
  readonly destroys: { count: number }
  /** What the editor was told after it was made, each time. */
  readonly told: RichTextEditorState[]
  current: string
}

function spyFactory(spy: Spy): RichTextEditorFactory {
  return (mount): RichTextEditorHandle => {
    spy.mounts.push(mount)
    spy.current = mount.value
    return {
      value: () => spy.current,
      setValue: (value) => {
        spy.current = value
        spy.setValues.push(value)
      },
      run: (command, href) => {
        spy.commands.push(href === undefined ? { command } : { command, href })
      },
      isActive: () => false,
      update: (state) => {
        spy.told.push(state)
      },
      destroy: () => {
        spy.destroys.count += 1
      },
    }
  }
}

const fresh = (): Spy => ({
  mounts: [],
  setValues: [],
  commands: [],
  destroys: { count: 0 },
  told: [],
  current: '',
})

/**
 * What a real editor does when somebody types.
 *
 * Its own document changes FIRST, then it tells the host. A spy that reported a
 * change without holding it made the "not reset by its own change" guard vacuous
 * — the Angular binding caught that, because signals re-ran the effect where
 * React's test had simply never re-rendered.
 */
function typeInto(spy: Spy, mount: RichTextEditorMount, text: string): void {
  spy.current = text
  mount.onChange(text)
}

const PLAIN: FormSchema = { ...SCHEMA, model: { fields: [{ key: 'notes', type: 'richtext', label: 'Notes' }] } }

/**
 * The `richtext` field with and without a host-supplied editor.
 *
 * Two things are pinned. **Without a factory the field still works** — a
 * deployment that does not want ProseMirror gets the textarea and a toolbar, not
 * a broken field, which is why the absence of an editor is a supported state
 * rather than a misconfiguration. And **with one, the engine keeps owning the
 * accessibility wiring**: the ids and the `aria-describedby` composition are
 * computed centrally so React and Angular are byte-identical, and an editor
 * package that labelled its own surface would be a third implementation of that
 * and the one nobody tests
 * ([0061](../../../docs/decisions/0061-tiptap-over-the-closed-grammar.md)).
 *
 * A fake factory rather than the real TipTap: what is under test is the
 * renderer's half of the contract — what it passes in, when it pushes a value,
 * and that it mounts once. `@formancy/tiptap` tests the editor against a real
 * ProseMirror separately, which is the division that keeps both honest.
 */
export function describeRichText(renderer: PageRenderer): void {
  const { draw, settle, clear } = pageOf(renderer)
  const mountForm = (richTextEditor?: RichTextEditorFactory, given: Given = {}): Promise<FormEngine> =>
    draw(SCHEMA, richTextEditor === undefined ? given : { ...given, richTextEditor })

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
      await mountForm()

      // The absence of an editor is a supported state. A form with no rich-text
      // field needs no ProseMirror, and one that has a rich-text field and no
      // editor still collects the answer.
      expect(screen.getByRole('textbox', { name: /Notes/ })).toBeTruthy()
      expect(screen.getByRole('toolbar', { name: /Notes/ })).toBeTruthy()
    })
  })

  describe('with a host editor', () => {
    test('it is mounted, and the toolbar stays', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy))

      expect(spy.mounts.length).toBe(1)
      expect(document.querySelector('[data-formancy-part="richtext-editor"]')).toBeTruthy()

      // The toolbar is NOT dropped. An editor library brings keyboard shortcuts
      // and no toolbar UI, so leaving ours out left Bold reachable by Ctrl+B and
      // by no visible control — worse than the textarea it replaced, and the
      // first version of this shipped exactly that.
      expect(screen.getByRole('toolbar', { name: /Notes/ })).toBeTruthy()

      // The preview does go, though: the surface IS the preview, which is the
      // whole reason somebody asked for it.
      expect(document.querySelector('[data-formancy-part="richtext-preview"]')).toBeNull()
    })

    test('the toolbar drives the editor rather than editing the text itself', async () => {
      const user = userEvent.setup()
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))

      await user.click(screen.getByRole('button', { name: 'Bold' }))

      // Against the editor, not against the value: with a WYSIWYG surface mounted
      // the markers are not what somebody typed, so inserting them would put
      // literal asterisks into their answer.
      expect(spy.commands).toEqual([{ command: 'strong' }])
      expect(engine.getFieldSnapshot(['notes']).value).toBe(undefined)
    })

    test('the engine’s ids and describedby reach the editing surface', async () => {
      const spy = fresh()
      const described: FormSchema = {
        ...SCHEMA,
        model: { fields: [{ key: 'notes', type: 'richtext', label: 'Notes', description: 'What the next shift has to know.' }] },
      }
      const engine = await draw(described, { richTextEditor: spyFactory(spy) })
      const snapshot = engine.getFieldSnapshot(['notes'])
      const mount = spy.mounts[0]!

      // Passed in rather than invented: this is the same object the textarea
      // would have spread, so the two paths cannot drift in what they announce.
      expect(mount.attributes['id']).toBe(snapshot.props.control.id)
      expect(mount.attributes['aria-labelledby']).toBe(snapshot.props.label.id)
      // `aria-labelledby` and not a `<label for>`: the surface is a div, and
      // `for` does not reach one.
      expect(mount.attributes['aria-labelledby']).toBeTruthy()
      // And what describes the field, or its help and its error are read out for every control but this one.
      expect(snapshot.props.control['aria-describedby']).toBeTruthy()
      expect(mount.attributes['aria-describedby']).toBe(snapshot.props.control['aria-describedby'])
    })

    test('names the editing surface so a theme can style it', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy))

      // The renderers ship no CSS, so this attribute is the whole contract with a
      // theme. Without it the editor library's own class name is the only hook,
      // which couples every theme to TipTap -- and when no theme knows the name at
      // all, the field renders as an invisible box. That happened.
      expect(spy.mounts[0]!.attributes['data-formancy-part']).toBe('richtext-surface')
    })

    test('a required field says so on the surface', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy))

      expect(spy.mounts[0]!.attributes['aria-required']).toBe('true')
    })

    test('opens with the stored answer, in the grammar', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy), { initialValue: { notes: '**already** written' } })

      // The grammar, not HTML. What crosses this boundary is the whole reason an
      // editor is admissible at all.
      expect(spy.mounts[0]!.value).toBe('**already** written')
      expect(spy.mounts[0]!.value).not.toContain('<')
    })

    test('what the editor reports becomes the field value', async () => {
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))

      let stored: unknown
      await settle(() => {
        typeInto(spy, spy.mounts[0]!, '*edited*')
        // Read before anything is waited for: what is stored a moment later is not in the form of somebody who presses
        // Submit at once.
        stored = engine.getFieldSnapshot(['notes']).value
      })

      expect(stored).toBe('*edited*')
    })

    test('a value changed elsewhere is pushed in', async () => {
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))

      // A calculation, a resumed draft, a reset — not a keystroke. Waited for,
      // since a push that has not come yet looks like one that never does.
      await settle(() => engine.setValue(['notes'], 'from somewhere else'))

      expect(spy.setValues).toEqual(['from somewhere else'])
    })

    test('but the editor is not reset by the change it just reported', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy))

      // Waited for, so that the form is drawn again. Without that this passed for
      // the wrong reason: nothing could have pushed a value back either way.
      await settle(() => {
        typeInto(spy, spy.mounts[0]!, 'typed')
      })

      // Pushing this back in would move the caret to the end after every
      // keystroke, which is the difference between an editor and a box that
      // fights you. Comparing before setting is what prevents it.
      expect(spy.setValues).toEqual([])
    })
    test('a value arriving while somebody is typing is not pushed in', async () => {
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))
      const mount = spy.mounts[0]!

      // The editor holds focus, so it is the surface being used.
      mount.element.setAttribute('tabindex', '-1')
      ;(mount.element as HTMLElement).focus()

      await settle(() => engine.setValue(['notes'], 'from somewhere else'))

      // Not pushed, and this is what stops the editor reverting its OWN change: a
      // toolbar command updates the document and reports the new answer, and for
      // one render the form still holds the old one. That render would push the
      // old answer back, un-bolding the word and then reporting THAT. Observed in
      // the playground before this guard, in a browser rather than in jsdom: the
      // stored value went to `**hello**` and back to `hello` on its own.
      //
      // The trade-off is deliberate and narrow. A value arriving from elsewhere
      // while somebody is typing waits for them to leave; losing what they just
      // did is not recoverable, a late sync is.
      expect(spy.setValues).toEqual([])
    })

    test('is mounted once, not rebuilt when the value changes', async () => {
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))

      await settle(() => engine.setValue(['notes'], 'one'))
      await settle(() => engine.setValue(['notes'], 'two'))

      // A contenteditable rebuilt on every change loses the caret, the selection
      // and the undo stack.
      expect(spy.mounts.length).toBe(1)
      expect(spy.destroys.count).toBe(0)
    })

    test('is destroyed when the form goes away', async () => {
      const spy = fresh()
      await mountForm(spyFactory(spy))

      clear()

      // ProseMirror holds DOM listeners and a plugin state. Leaving one per
      // mounted form is a leak that only shows up in a long-lived admin app.
      expect(spy.destroys.count).toBe(1)
    })

    test('a disabled field is not editable', async () => {
      const spy = fresh()
      const schema: FormSchema = {
        ...SCHEMA,
        logic: { rules: [{ target: 'notes', kind: 'disabled', cel: 'true' }] },
      }
      await draw(schema, { richTextEditor: spyFactory(spy) })

      // An editable surface on a disabled field takes an answer that the rule
      // says is not asked for.
      expect(spy.mounts[0]!.editable).toBe(false)
      // A surface is no form control, so no `disabled` says it for it.
      expect(spy.mounts[0]!.attributes['aria-disabled']).toBe('true')
    })

    /** The notes, and a box to tick that a rule reads. */
    const RULED: FormSchema = {
      ...SCHEMA,
      model: {
        fields: [
          { key: 'locked', type: 'checkbox', label: 'Locked' },
          { key: 'notes', type: 'richtext', label: 'Notes', required: true },
        ],
      },
      logic: { rules: [{ target: 'notes', kind: 'disabled', cel: 'locked == true' }] },
    }

    test('is locked by a rule that comes to disable the field, and opened by one that no longer does', async () => {
      // It was told once, when it was made. A field that was locked then was never opened again, so its question could not
      // be answered at all, and one locked later went on taking what somebody typed.
      const spy = fresh()
      const engine = await draw(RULED, { richTextEditor: spyFactory(spy), initialValue: { locked: true } })
      expect(spy.mounts[0]!.editable).toBe(false)

      await settle(() => engine.setValue(['locked'], false))
      expect(spy.told.at(-1)?.editable).toBe(true)
      expect(spy.told.at(-1)?.attributes['aria-disabled']).toBeUndefined()

      await settle(() => engine.setValue(['locked'], true))
      expect(spy.told.at(-1)?.editable).toBe(false)
      expect(spy.told.at(-1)?.attributes['aria-disabled']).toBe('true')
      expect(spy.mounts).toHaveLength(1)
    })

    test('hears that its answer was refused, and what describes it then, as any control does', async () => {
      // The error stood beside the editor and the editor said nothing of it: somebody who hears the page came to a box
      // that was as good as any other.
      const spy = fresh()
      const engine = await mountForm(spyFactory(spy))
      expect(spy.mounts[0]!.attributes['aria-invalid']).toBeUndefined()

      await settle(() => engine.submit())
      const { control, label } = engine.getFieldSnapshot(['notes']).props
      expect(control['aria-describedby']).toBeTruthy()
      expect(spy.told.at(-1)?.attributes).toEqual({
        id: control.id,
        'aria-labelledby': label.id,
        'aria-describedby': control['aria-describedby'],
        'aria-invalid': 'true',
        'aria-required': 'true',
        'data-formancy-part': 'richtext-surface',
      })

      // And that it no longer is.
      await settle(() => engine.setValue(['notes'], 'Ada'))
      expect(spy.told.at(-1)?.attributes['aria-invalid']).toBeUndefined()
    })

    /** The notes with a check of them that never comes back. */
    const checked = (): FormEngine =>
      createFormEngine({
        schema: { ...SCHEMA, specVersion: '3', logic: { rules: [{ target: 'notes', kind: 'check', check: 'known', code: 'unknown', runsOn: 'both' }] } },
        checks: { known: () => new Promise<undefined>(() => undefined) },
      })

    test('hears that its answer is being checked', async () => {
      const spy = fresh()
      const engine = checked()
      await renderer.draw({ engine, layout: undefined, onSubmit: () => undefined, richTextEditor: spyFactory(spy) })

      await settle(() => engine.setValue(['notes'], 'Ada'))
      expect(spy.told.at(-1)?.attributes['aria-busy']).toBe('true')
    })

    test('hears what became of the field while it was being made', async () => {
      // An editor that puts the answer in order as it opens reports it before it is handed over. What came of that was
      // taken for what the editor had been made with, and it never heard of it.
      const spy = fresh()
      await renderer.draw({
        engine: checked(),
        layout: undefined,
        onSubmit: () => undefined,
        richTextEditor: (mount) => {
          const handle = spyFactory(spy)(mount)
          typeInto(spy, mount, 'put in order')
          return handle
        },
      })
      await settle(() => undefined)

      expect(spy.mounts[0]!.attributes['aria-busy']).toBeUndefined()
      expect(spy.told.at(-1)?.attributes['aria-busy']).toBe('true')
    })

    test('is told only what is new, and nothing for a key that changes none of it', async () => {
      // An editor that is told something works through its own document for it, in the middle of a word that is being
      // written or put together from several keys.
      const spy = fresh()
      await draw(PLAIN, { richTextEditor: spyFactory(spy) })

      for (const text of ['A', 'Ad', 'Ada']) await settle(() => typeInto(spy, spy.mounts[0]!, text))

      expect(spy.told).toEqual([])
    })

    test('that has no way to be told is drawn and fed all the same', async () => {
      // Editors were written before there was one.
      const spy = fresh()
      const engine = await draw(RULED, {
        richTextEditor: (mount) => {
          const { update: _none, ...handle } = spyFactory(spy)(mount)
          return handle
        },
      })

      await settle(() => engine.setValue(['locked'], true))
      await settle(() => engine.setValue(['notes'], 'Ada'))
      expect(spy.current).toBe('Ada')
    })

    test('left by somebody, leaves the field touched', async () => {
      // What a check found is shown once somebody has been in the field, and nobody ever had been in this one.
      const spy = fresh()
      const engine = await mountForm((mount) => {
        // The editing surface is a child of the place it is put in, as a real editor's is.
        const surface = document.createElement('div')
        surface.setAttribute('tabindex', '0')
        surface.setAttribute('role', 'textbox')
        mount.element.append(surface)
        return spyFactory(spy)(mount)
      })

      await settle(() => screen.getByRole('textbox').focus())
      expect(engine.getFieldSnapshot(['notes']).touched).toBe(false)
      await settle(() => screen.getByRole('textbox').blur())
      expect(engine.getFieldSnapshot(['notes']).touched).toBe(true)
    })
  })
}
