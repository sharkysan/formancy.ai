import { fireEvent, screen, within } from '@testing-library/dom'
import { describe, expect, test, vi } from 'vitest'
import { FORM_WORDS, createFormText } from '@formancy/core/words'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { asking, de, drawGerman, en } from './german.js'
import { pageOf, said } from './page.js'
import type { Shown } from './page.js'

/**
 * The renderer's own words, in the form's language.
 *
 * They were English literals in the binding, so a form whose reader chose German asked its
 * questions in German around English buttons — Next, Back, Submit, a row's buttons, the
 * error summary's heading, and every announcement a live region makes while a file is sent
 * or a list is searched. Each case mounts a form in German and finds the control by its
 * German name, and requires the English one gone, so a renderer still drawing the literal
 * fails both ways ([0171](../../../../docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
 *
 * Its errors and its live regions are in `words-announced.ts`.
 */
export function describeWords(renderer: PageRenderer): void {
  const page = pageOf(renderer)
  const { clear, enter, settle } = page
  const mount = (schema: FormSchema, shown?: Shown & { locale?: string }) => drawGerman(page, schema, shown)

  const PAGED = asking([
    { key: 'one', type: 'page', label: 'Eins', fields: [{ key: 'name', type: 'text', label: 'Name' }] },
    { key: 'two', type: 'page', label: 'Zwei', fields: [{ key: 'city', type: 'text', label: 'Ort' }] },
  ])

  describe('a German form', () => {
    test('says Next, Back and Submit in German, and names its steps', async () => {
      // The three words every paged form has, and the ones the defect was reported by.
      await mount(PAGED)

      expect(screen.getByRole('navigation', { name: de('form.progress') })).toBeTruthy()
      expect(screen.queryByRole('button', { name: en('form.next') })).toBeNull()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('form.next') })))

      expect(screen.getByRole('button', { name: de('form.back') })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('form.submit') })).toBeTruthy()
      expect(screen.queryByRole('button', { name: en('form.submit') })).toBeNull()
    })

    test('names a repeater’s buttons and its rows’ in German when the document does not', async () => {
      // The document's `addLabel` is a plain string; with none, the renderer's word is the
      // only name the button has, and the row's position is said in the reader's language.
      await mount(
        asking([
          {
            key: 'contacts',
            type: 'repeater',
            label: 'Kontakt',
            fields: [{ key: 'email', type: 'text', label: 'E-Mail' }],
          },
        ]),
      )

      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('repeater.add', { label: 'Kontakt' }) })))
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('repeater.add', { label: 'Kontakt' }) })))

      const remove = de('repeater.remove', { label: 'Kontakt' })
      expect(screen.getByRole('button', { name: de('repeater.removeRow', { remove, position: 1, count: 2 }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('repeater.moveDown', { label: 'Kontakt', position: 1, count: 2 }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('repeater.moveUp', { label: 'Kontakt', position: 2, count: 2 }) })).toBeTruthy()
    })

    // Said where the add button was once the repeater holds its maximum (0220): the renderer's word,
    // since the document has none for it.
    test('says a full repeater is full in German', async () => {
      await mount(
        asking([
          {
            key: 'contacts',
            type: 'repeater',
            label: 'Kontakt',
            maxItems: 1,
            fields: [{ key: 'email', type: 'text', label: 'E-Mail' }],
          },
        ]),
      )

      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('repeater.add', { label: 'Kontakt' }) })))

      expect(said(screen.getByRole('status'))).toBe(de('repeater.full', { max: 1 }))
    })

    test('says a group is required in German', async () => {
      await mount(
        asking([
          {
            key: 'contactBy',
            type: 'radio',
            label: 'Kontaktweg',
            required: true,
            options: [{ value: 'post', label: 'Post' }],
          },
        ]),
      )

      const group = screen.getByRole('group', { name: 'Kontaktweg' })
      expect(within(group).getByText(de('form.required'))).toBeTruthy()
      expect(within(group).queryByText(en('form.required'))).toBeNull()
    })

    test('names a tab with no heading in German', async () => {
      await mount(
        asking([{ key: 'name', type: 'text', label: 'Name' }], {
          layouts: [
            {
              name: 'web',
              nodes: [{ kind: 'tabs', children: [{ kind: 'section', children: [{ kind: 'field', path: 'name' }] }] }],
            },
          ],
        }),
        { layout: 'web' },
      )

      expect(screen.getByRole('tab', { name: de('tabs.unnamed', { position: 1 }) })).toBeTruthy()
    })

    test('names a ranking’s buttons and lists in German', async () => {
      await mount(
        asking([
          {
            key: 'drinks',
            type: 'ranking',
            label: 'Getränke',
            options: [
              { value: 'tea', label: 'Tee' },
              { value: 'water', label: 'Wasser' },
            ],
          },
        ]),
      )

      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('ranking.rank', { option: 'Tee' }) })))

      expect(screen.getByRole('list', { name: de('ranking.order', { label: 'Getränke' }) })).toBeTruthy()
      expect(screen.getByRole('list', { name: de('ranking.pool', { label: 'Getränke' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('ranking.up', { option: 'Tee' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('ranking.down', { option: 'Tee' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('ranking.remove', { option: 'Tee' }) })).toBeTruthy()
    })

    test('names a tag picker’s chosen list and its remove buttons in German', async () => {
      await mount(
        asking([
          {
            key: 'tags',
            type: 'selectboxes',
            widget: 'tagpicker',
            label: 'Themen',
            options: [{ value: 'a', label: 'Alpha' }],
          },
        ]),
      )

      await enter(screen.getByRole('combobox', { name: 'Themen' }), 'Al')
      expect(screen.getByRole('listbox', { name: de('options.suggestions', { label: 'Themen' }) })).toBeTruthy()
      await settle(() => fireEvent.click(screen.getByRole('option', { name: 'Alpha' })))

      expect(screen.getByRole('list', { name: de('tagpicker.chosen', { label: 'Themen' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('tagpicker.remove', { option: 'Alpha' }) })).toBeTruthy()
    })

    test('names the formatting toolbar and its buttons in German', async () => {
      await mount(asking([{ key: 'notes', type: 'richtext', label: 'Notizen' }]))

      const toolbar = screen.getByRole('toolbar', { name: de('richtext.toolbar', { label: 'Notizen' }) })
      for (const id of ['richtext.strong', 'richtext.emphasis', 'richtext.bulletList', 'richtext.orderedList'] as const) {
        expect(within(toolbar).getByRole('button', { name: de(id) })).toBeTruthy()
      }
    })

    test('asks for a link’s address in German', async () => {
      // The browser's own prompt is the renderer's sentence too.
      const asked = vi.fn(() => null)
      vi.stubGlobal('prompt', asked)
      await mount(asking([{ key: 'notes', type: 'richtext', label: 'Notizen' }]))

      // Link is said the same in both languages, so it is found by where it stands.
      await settle(() => fireEvent.click(within(screen.getByRole('toolbar')).getAllByRole('button')[2]!))

      expect(asked).toHaveBeenCalledWith(de('richtext.linkAddress'))
    })

    test('names a signature’s typed box and its clear button in German', async () => {
      await mount(asking([{ key: 'sign', type: 'signature', label: 'Unterschrift' }]))

      expect(screen.getByRole('textbox', { name: de('signature.typed', { label: 'Unterschrift' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('signature.clear') })).toBeTruthy()
    })
  })

  describe('the error summary in a German form', () => {
    test('counts the problems in German, one and several', async () => {
      // A heading counted in English above German field names was the summary's half of
      // the defect, and a count is where a translation goes wrong by `=== 1`.
      const fields = [
        { key: 'name', type: 'text', label: 'Name', required: true },
        { key: 'city', type: 'text', label: 'Ort', required: true },
      ]
      await mount(asking(fields), { summary: true })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('form.submit') })))

      expect(screen.getByRole('heading', { name: de('errors.heading', { count: 2 }) })).toBeTruthy()
      // The error said in German too, not left as the engine's code (0191).
      const entry = createFormText({ locale: 'de' })
      const problems = entry('error.required')
      expect(problems).toBe('Diese Frage braucht eine Antwort.')
      expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
        entry('errors.entry', { label: 'Name', problems }),
        entry('errors.entry', { label: 'Ort', problems }),
      ])
      clear()

      await mount(asking(fields.slice(0, 1)), { summary: true })
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('form.submit') })))
      expect(screen.getByRole('heading', { name: de('errors.heading', { count: 1 }) })).toBeTruthy()
    })
  })

  describe('checking the answers in a German form (0204)', () => {
    // The button, the heading and "Change", each found by its German words; a question left
    // unanswered (0214); and the empty review, which a form asking nothing shows.
    test('is said in German, and never in English', async () => {
      await mount(asking([{ key: 'name', type: 'text', label: 'Name' }]), { review: true })
      expect(screen.queryByRole('button', { name: en('review.open') })).toBeNull()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('review.open') })))
      expect(screen.getByRole('heading', { name: de('review.heading') })).toBeTruthy()
      expect(screen.getByText(de('answer.none'))).toBeTruthy()
      expect(screen.queryByText(en('answer.none'))).toBeNull()
      clear()

      await mount(asking([{ key: 'ref', type: 'hidden' }]), { review: true })
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('review.open') })))
      expect(screen.getByText(de('review.empty'))).toBeTruthy()
      clear()

      await mount(asking([{ key: 'name', type: 'text', label: 'Name' }]), { review: true })
      await enter(screen.getByRole('textbox', { name: 'Name' }), 'Ada')
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('review.open') })))
      expect(screen.getByRole('button', { name: `${de('review.change')} Name` })).toBeTruthy()
    })
  })

  describe('a character count in a German form (0203)', () => {
    // The limit, what is left and how many too many, each found by its German words.
    test('is said in German, and never in English', async () => {
      await mount(asking([{ key: 'notiz', type: 'textarea', label: 'Notiz', maxLength: 10 }]))
      expect(screen.getByText(de('count.limit', { count: 10 }))).toBeTruthy()
      expect(screen.queryByText(en('count.limit', { count: 10 }))).toBeNull()
      const box = screen.getByRole('textbox', { name: 'Notiz' })
      await enter(box, 'Hallo')
      expect(screen.getByText(de('count.left', { count: 5 }))).toBeTruthy()
      expect(screen.queryByText(en('count.left', { count: 5 }))).toBeNull()
      await enter(box, 'Hallo Welt!')
      expect(screen.getByText(de('count.over', { count: 1 }))).toBeTruthy()
      expect(screen.queryByText(en('count.over', { count: 1 }))).toBeNull()
    })
  })

  describe('a draft that came back changed, told in German', () => {
    test('inside the form’s provider, in the form’s language', async () => {
      await mount(PAGED, { notice: { severity: 'lossy', changes: [{ kind: 'field.removed', path: 'model.fields.fax' }] } })

      expect(screen.getByRole('region', { name: de('resume.heading') })).toBeTruthy()
      expect(screen.getByText(createFormText({ locale: 'de' })('resume.setAside', { count: 1 }))).toBeTruthy()
      clear()

      await mount(PAGED, { notice: { severity: 'lossy', changes: [], setAside: [] } })
      expect(screen.getByText(de('resume.changed'))).toBeTruthy()
      clear()

      await mount(PAGED, { notice: { severity: 'breaking', changes: [] } })
      // All three sentences, not only the emphasised one: a paragraph whose middle is German
      // and whose ends are English is the half-translated form at its most visible.
      const paragraph = screen.getByText(de('resume.breaking.cannotSubmit')).parentElement!
      expect(paragraph.textContent).toBe([de('resume.breaking.kept'), de('resume.breaking.cannotSubmit'), de('resume.breaking.restart')].join(' '))
    })
  })

  describe('whose words win', () => {
    test('the author’s: a submit label and a repeater’s own button words', async () => {
      // The host and the document wrote these on purpose; a catalogue does not overrule them.
      await mount(asking([{ key: 'items', type: 'repeater', label: 'Posten', addLabel: 'Noch einer', fields: [{ key: 'x', type: 'text', label: 'X' }] }]), {
        submitLabel: 'Bestellen',
      })

      expect(screen.getByRole('button', { name: 'Bestellen' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Noch einer' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: de('form.submit') })).toBeNull()
    })

    test('a host’s, for a language it adds and a word it changes', async () => {
      // Italian is not shipped: what the host gives is said, and the rest is English.
      const words = { it: { 'form.next': 'Avanti' }, de: { 'form.submit': 'Senden' } }
      await mount(PAGED, { locale: 'it', words })
      expect(screen.getByRole('button', { name: 'Avanti' })).toBeTruthy()
      expect(screen.getByRole('navigation', { name: FORM_WORDS['form.progress'] })).toBeTruthy()
      clear()

      await mount(asking([{ key: 'name', type: 'text', label: 'Name' }]), { locale: 'de', words })
      expect(screen.getByRole('button', { name: 'Senden' })).toBeTruthy()
    })

    test('never the browser’s: the engine’s locale is the form’s language', async () => {
      // A reader who chose English on a German browser reads English buttons.
      vi.stubGlobal('navigator', { language: 'de-DE', languages: ['de-DE'] })
      await mount(asking([{ key: 'name', type: 'text', label: 'Name' }]), { locale: '' })

      expect(screen.getByRole('button', { name: en('form.submit') })).toBeTruthy()
    })

    test('a host’s English, on a form with no catalogue and on one in a language nobody wrote', async () => {
      // A document with no `i18n` section gives the engine the empty locale, and the host's
      // words were never read for it: `{ en: … }` was ignored on the commonest kind of form.
      const words = { en: { 'form.submit': 'Send', 'form.next': 'Continue' } }
      await mount(asking([{ key: 'name', type: 'text', label: 'Name' }]), { locale: '', words })
      expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy()
      clear()

      // Nor was it read as the last word before the shipped English, for a language the host
      // did not translate.
      await mount(PAGED, { locale: 'it', words })
      expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy()
    })
  })

  describe('the words follow the language the questions are read in', () => {
    // English and German, and nothing else. A locale the document has no catalogue for is
    // read in its default, English.
    const BILINGUAL = asking([{ key: 'name', type: 'text', label: { $t: 'name' } }], {
      i18n: { defaultLocale: 'en', messages: { en: { name: 'Your name' }, de: { name: 'Ihr Name' } } },
    })

    test.each(['fr', 'de-CH'])('a reader asking for %s, which the document lacks, reads English around English questions', async (locale) => {
      // The words were chosen by the engine's locale and the questions by the catalogue it
      // resolves in: English questions with "Envoyer" under them, and for a Swiss reader of
      // a German catalogue, "Absenden" — a form in two languages, the defect turned round.
      await mount(BILINGUAL, { locale })

      expect(screen.getByRole('textbox', { name: 'Your name' })).toBeTruthy()
      expect(screen.getByRole('button', { name: en('form.submit') })).toBeTruthy()
    })

    test('a reader asking for a language the document has reads both in it', async () => {
      // The same choice made the other way: a catalogue the document has is the words' too.
      await mount(BILINGUAL, { locale: 'de' })

      expect(screen.getByRole('textbox', { name: 'Ihr Name' })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('form.submit') })).toBeTruthy()
    })
  })
}
