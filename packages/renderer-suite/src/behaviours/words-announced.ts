import { fireEvent, screen, waitFor } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import { createFormText } from '@formancy/core/words'
import type { FormWordId } from '@formancy/core/words'
import type { FormSchema, RemoteOptionsAnswer, StoredFile } from '@formancy/spec'
import type { OptionsSource, OptionsSources, Scanner, Uploader } from '../host-services.js'
import type { PageRenderer } from '../page-driver.js'
import { announced, asking, de, drawGerman, en } from './german.js'
import { CLOCK, pageOf, parts } from './page.js'
import type { Shown } from './page.js'

/** What a German form tells somebody after they did something: each error, and each live region while a file is sent, a list searched or a code read (0171, 0191). */
export function describeAnnouncedWords(renderer: PageRenderer): void {
  const page = pageOf(renderer)
  const { clear, enter, settle, show } = page
  const mount = (schema: FormSchema, shown?: Shown & { locale?: string }) => drawGerman(page, schema, shown)

  describe('every error in a German form', () => {
    /**
     * Each word an error is said with, with a field that reports it and what its sentence is
     * filled with (0191). The ids are written out, so this is where a German form's every error
     * is found by its German words, as every other surface of the form is.
     */
    const stored = (name: string, size: number, contentType: string): StoredFile => ({
      id: name,
      name,
      size,
      contentType,
      storageKey: `k/${name}`,
    })
    const options = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ]
    const ERRORS: Record<string, { field: Record<string, unknown>; value?: unknown; values?: Record<string, string | number> }> = {
      'error.required': { field: { type: 'text', required: true } },
      'error.required.checkbox': { field: { type: 'checkbox', required: true }, value: false },
      'error.required.rows': { field: { type: 'repeater', required: true, fields: [{ key: 'x', type: 'text', label: 'X' }] } },
      'error.required.files': { field: { type: 'file', required: true }, value: [] },
      'error.invalid': { field: { type: 'text' }, value: 'x' },
      'error.check_unavailable': { field: { type: 'text' }, value: 'x' },
      // More than any rule is handed, and a rule that reads it.
      'error.too_much': { field: { type: 'text' }, value: 'x'.repeat(20_000) },
      'error.type': { field: { type: 'text' }, value: { x: 1 } },
      'error.type.number': { field: { type: 'number' }, value: '2.500', values: { number: '1.234,5' } },
      'error.option': { field: { type: 'select', options }, value: 'z' },
      'error.duplicate': { field: { type: 'ranking', options }, value: ['a', 'a'] },
      'error.exclusive': { field: { type: 'selectboxes', options: [...options, { value: 'n', label: 'N', exclusive: true }] }, value: ['a', 'n'] },
      'error.row': { field: { type: 'matrix', options, rows: [{ value: 'r', label: 'R' }] }, value: { q: 'a' } },
      'error.min': { field: { type: 'number', min: 1500 }, value: 3, values: { min: '1.500' } },
      'error.max': { field: { type: 'number', max: 9 }, value: 10, values: { max: '9' } },
      'error.step': { field: { type: 'number', step: 5 }, value: 3, values: { step: '5' } },
      'error.minLength': { field: { type: 'text', minLength: 5 }, value: 'ab', values: { count: 5 } },
      'error.maxLength': { field: { type: 'text', maxLength: 2 }, value: 'abc', values: { count: 2 } },
      'error.pattern': { field: { type: 'text', pattern: '[A-Z]{3}' }, value: 'ab' },
      'error.mask': { field: { type: 'text', mask: '999' }, value: 'ab' },
      'error.email': { field: { type: 'text', format: 'email' }, value: 'x' },
      'error.url': { field: { type: 'text', format: 'url' }, value: 'x' },
      'error.uuid': { field: { type: 'text', format: 'uuid' }, value: 'x' },
      'error.shape': { field: { type: 'date' }, value: '2026-1-1', values: { format: 'YYYY-MM-DD' } },
      // An instant on a field with a precision refuses 30 February as `shape` too, and says so, with
      // an answer as the person types one: given the stored form, they would type a `T` and a `Z`.
      'error.shape.day': {
        field: { type: 'datetime', precision: 3 },
        value: '2026-02-30T09:30:00.000Z',
        values: { format: '2026-10-08 09:30:00.000' },
      },
      'error.earliest': { field: { type: 'date', earliest: '2027-05-03' }, value: '2027-01-01', values: { earliest: '3. Mai 2027' } },
      'error.latest': { field: { type: 'date', latest: '2027-05-03' }, value: '2027-06-01', values: { latest: '3. Mai 2027' } },
      'error.minItems.choices': { field: { type: 'selectboxes', options, minItems: 2 }, value: ['a'], values: { count: 2 } },
      'error.maxItems.choices': { field: { type: 'selectboxes', options, maxItems: 1 }, value: ['a', 'b'], values: { count: 1 } },
      'error.minItems.files': { field: { type: 'file', minItems: 2 }, value: [stored('a.pdf', 3, 'application/pdf')], values: { count: 2 } },
      'error.maxItems.files': {
        field: { type: 'file', maxItems: 1 },
        value: [stored('b.pdf', 3, 'application/pdf'), stored('c.pdf', 3, 'application/pdf')],
        values: { count: 1 },
      },
      // Rows are topped up to `minItems` when the form opens, so fewer is a host's write.
      'error.minItems.rows': { field: { type: 'repeater', minItems: 2, fields: [{ key: 'x', type: 'text', label: 'X' }] }, values: { count: 2 } },
      'error.maxItems.rows': {
        field: { type: 'repeater', maxItems: 1, fields: [{ key: 'x', type: 'text', label: 'X' }] },
        value: [{ _id: 'r1' }, { _id: 'r2' }],
        values: { count: 1 },
      },
      'error.maxFileSize': {
        field: { type: 'file', maxFileSize: 2_000_000 },
        value: [stored('d.pdf', 3_000_000, 'application/pdf')],
        values: { maxFileSize: '2 MB' },
      },
      'error.accept': { field: { type: 'file', accept: ['.pdf'] }, value: [stored('e.png', 3, 'image/png')], values: { accept: '.pdf' } },
      'error.box': { field: { type: 'signature', box: [100, 50] }, value: { drawn: [[[200, 10]]] } },
      'error.maxPoints': {
        field: { type: 'signature', box: [100, 50], maxPoints: 1 },
        value: {
          drawn: [
            [
              [1, 1],
              [2, 2],
            ],
          ],
        },
      },
    }
    const keyOf = (id: string): string => id.replace(/[^a-zA-Z]/g, '_')

    test('is said in German, by the word for its code, with the field’s own limit in it', async () => {
      const fields = Object.entries(ERRORS).map(([id, { field }]) => ({ key: keyOf(id), label: id, ...field }))
      const engine = createFormEngine({
        schema: asking(fields, {
          logic: {
            rules: [
              { kind: 'validate', target: keyOf('error.invalid'), cel: 'false' },
              { kind: 'validate', target: keyOf('error.too_much'), cel: `${keyOf('error.too_much')} != 'y'` },
              // A check runs on the server unless it says otherwise, and this one is asked in the browser.
              { kind: 'check', target: keyOf('error.check_unavailable'), check: 'lookup', runsOn: 'both' },
            ],
          },
        }),
        locale: 'de',
        capabilities: CLOCK,
        initialValue: Object.fromEntries(Object.entries(ERRORS).flatMap(([id, { value }]) => (value === undefined ? [] : [[keyOf(id), value]]))),
      })
      await settle(() => engine.setValue([keyOf('error.minItems.rows')], []))
      // A check runs when its answer is written, and a value handed in is not a write.
      await settle(() => engine.setValue([keyOf('error.check_unavailable')], 'y'))
      const uploader: Uploader = async () => stored('x.pdf', 1, 'application/pdf')
      await show(engine, { uploader })

      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('form.submit') })))

      for (const [id, { values }] of Object.entries(ERRORS)) {
        const sentence = de(id as FormWordId, values)
        await waitFor(() => expect(screen.getAllByText(sentence, { selector: '[data-formancy-code]' }).length, id).toBeGreaterThan(0))
      }
    })
  })

  describe('every live region in a German form', () => {
    const stored = (name: string): StoredFile => ({
      id: `id-${name}`,
      name,
      size: 1,
      contentType: 'application/pdf',
      storageKey: `k-${name}`,
    })
    const pdf = (name: string): File => new File(['x'], name, { type: 'application/pdf' })

    test('says what happens to each file in German', async () => {
      // The field's polite region, and every button on a file's row: the announcement a
      // screen-reader user hears while a file is sent is the only evidence it is being.
      const settlers: Array<{ resolve: (file: StoredFile) => void; reject: (error: unknown) => void }> = []
      const uploader: Uploader = () => new Promise<StoredFile>((resolve, reject) => settlers.push({ resolve, reject }))
      await mount(asking([{ key: 'evidence', type: 'file', label: 'Belege' }]), {
        uploader,
      })

      await settle(() => fireEvent.change(screen.getByLabelText('Belege'), { target: { files: [pdf('a.pdf')] } }))
      await screen.findByRole('progressbar', { name: de('file.uploading', { name: 'a.pdf' }) })
      expect(announced('file-status')).toBe(de('file.status.uploading', { name: 'a.pdf' }))
      expect(screen.getByRole('button', { name: de('file.cancel', { name: 'a.pdf' }) })).toBeTruthy()

      await settle(async () => settlers[0]!.reject(new Error('zu gross')))
      await waitFor(() => expect(announced('file-status')).toBe(de('file.status.failed', { name: 'a.pdf', reason: 'zu gross' })))
      expect(screen.getByText(de('file.notAttached', { reason: 'zu gross' }))).toBeTruthy()
      expect(screen.getByRole('button', { name: de('file.retry', { name: 'a.pdf' }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('file.dismiss', { name: 'a.pdf' }) })).toBeTruthy()

      await settle(() => fireEvent.change(screen.getByLabelText('Belege'), { target: { files: [pdf('b.pdf')] } }))
      await waitFor(() => expect(settlers).toHaveLength(2))
      await settle(async () => settlers[1]!.reject(new Error('nein')))
      await waitFor(() =>
        expect(announced('file-status')).toBe(createFormText({ locale: 'de' })('file.status.failedSeveral', { count: 2, names: ['a.pdf', 'b.pdf'] })),
      )
      expect(announced('file-status')).toContain('a.pdf und b.pdf')
    })

    test('joins the files’ names in the language of the sentence they are put into', async () => {
      // A host's Italian with no word for the failure falls back to the English sentence,
      // and the names were joined in Italian inside it: "2 files were not attached: a.pdf e
      // b.pdf." — announced to a screen-reader user in neither language.
      const settlers: Array<(error: unknown) => void> = []
      const uploader: Uploader = () => new Promise<StoredFile>((_, reject) => settlers.push(reject))
      await mount(asking([{ key: 'evidence', type: 'file', label: 'Prove' }]), {
        locale: 'it',
        words: { it: { 'form.next': 'Avanti' } },
        uploader,
      })

      await settle(() => fireEvent.change(screen.getByLabelText('Prove'), { target: { files: [pdf('a.pdf'), pdf('b.pdf')] } }))
      await waitFor(() => expect(settlers).toHaveLength(1))
      await settle(async () => settlers[0]!(new Error('no')))
      await waitFor(() => expect(settlers).toHaveLength(2))
      await settle(async () => settlers[1]!(new Error('no')))

      await waitFor(() => expect(announced('file-status')).toBe('2 files were not attached: a.pdf and b.pdf.'))
    })

    test('says a file waits its turn in German', async () => {
      // The visible word on a file queued behind another: the one row state no other case
      // reached, so a literal written back there went unnoticed by every case but the guard.
      const uploader: Uploader = () => new Promise<StoredFile>(() => undefined)
      await mount(asking([{ key: 'evidence', type: 'file', label: 'Belege' }]), {
        uploader,
      })

      await settle(() => fireEvent.change(screen.getByLabelText('Belege'), { target: { files: [pdf('a.pdf'), pdf('b.pdf')] } }))

      const waiting = await screen.findByText(de('file.waiting'))
      expect(waiting.closest('[data-formancy-part="file-item"]')?.textContent).toContain('b.pdf')
      expect(screen.queryByText(en('file.waiting'))).toBeNull()
    })

    test('names a stored file’s buttons in German, and the way back from removing one', async () => {
      const files = [stored('a.pdf'), stored('b.pdf')]
      const engine = createFormEngine({
        schema: asking([{ key: 'evidence', type: 'file', label: 'Belege' }]),
        locale: 'de',
        capabilities: CLOCK,
        initialValue: { evidence: files },
      })
      await show(engine, { uploader: () => new Promise(() => undefined) })

      expect(screen.getByRole('button', { name: de('file.down', { name: 'a.pdf', position: 1, count: 2 }) })).toBeTruthy()
      expect(screen.getByRole('button', { name: de('file.up', { name: 'b.pdf', position: 2, count: 2 }) })).toBeTruthy()
      await settle(() => fireEvent.click(screen.getByRole('button', { name: de('file.remove', { name: 'a.pdf' }) })))
      expect(screen.getByRole('button', { name: de('file.undo', { name: 'a.pdf' }) })).toBeTruthy()
    })

    test('says a file field has nowhere to put a file, in German', async () => {
      await mount(asking([{ key: 'evidence', type: 'file', label: 'Belege' }]))

      expect(screen.getByText(de('file.unavailable'))).toBeTruthy()
    })

    test('says what a search is doing in German: too short, searching, capped, held, withheld, more, failed', async () => {
      let answer: (rows: RemoteOptionsAnswer) => void = () => undefined
      let fail: (error: unknown) => void = () => undefined
      const sources: OptionsSources = {
        orte: {
          debounceMs: 0,
          minQueryLength: 2,
          maxRows: 1,
          resolve: () =>
            new Promise((resolve, reject) => {
              answer = resolve
              fail = reject
            }),
        },
      }
      await mount(asking([{ key: 'ort', type: 'select', widget: 'typeahead', label: 'Ort', optionsSource: 'orte' }]), {
        optionsSources: sources,
      })
      const box = screen.getByRole('combobox', { name: 'Ort' })

      await enter(box, 'Z')
      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.tooShort', { count: 2 })))
      // Collapsed while there is nothing to offer, and named all the same — read off the
      // attribute, because a hidden element's computed name is empty by definition.
      expect(screen.getByRole('listbox', { hidden: true }).getAttribute('aria-label')).toBe(de('options.suggestions', { label: 'Ort' }))

      await enter(box, 'Zü')
      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.searching')))
      await settle(async () =>
        answer([
          { value: 'ZH', label: 'Zürich' },
          { value: 'ZG', label: 'Zug' },
        ]),
      )
      const capped = de('options.capped', { shown: 1, total: 2 })
      await waitFor(() => expect(announced('typeahead-status')).toBe(capped))

      // Held through the next search, in German too: the rows on screen are still the last
      // answer's, and `aria-busy` is what says a search is running.
      await enter(box, 'Zür')
      await waitFor(() => expect(box.getAttribute('aria-busy')).toBe('true'))
      expect(announced('typeahead-status')).toBe(capped)
      await settle(async () => answer({ options: [{ value: 'ZH', label: 'Zürich' }], more: false, withheld: 1 }))
      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.withheld', { count: 1 })))

      await enter(box, 'Zü')
      await waitFor(() => expect(box.getAttribute('aria-busy')).toBe('true'))
      await settle(async () => answer({ options: [{ value: 'ZH', label: 'Zürich' }], more: true }))
      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.more', { count: 1 })))

      await enter(box, 'Zug')
      await waitFor(() => expect(box.getAttribute('aria-busy')).toBe('true'))
      await settle(async () => fail(new Error('down')))
      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.failed')))
      // Every theme styles a failure by this. It was decided by whether the sentence began
      // "The options could not", so in German a failure was drawn as a hint.
      expect(parts('typeahead-status')[0]?.getAttribute('data-state')).toBe('failed')
    })

    test('says nothing matched in German', async () => {
      await mount(asking([{ key: 'ort', type: 'select', widget: 'typeahead', label: 'Ort', options: [{ value: 'ZH', label: 'Zürich' }] }]))

      await enter(screen.getByRole('combobox', { name: 'Ort' }), 'Bern')

      await waitFor(() => expect(announced('typeahead-status')).toBe(de('options.noMatch')))
    })

    test('says a list from nowhere has no source, in German, and a plain select’s region too', async () => {
      await mount(asking([{ key: 'ort', type: 'select', label: 'Ort', optionsSource: 'orte' }]))
      expect(screen.getByText(de('options.unavailable', { source: 'orte' }))).toBeTruthy()
      clear()

      const sources: OptionsSources = { orte: { debounceMs: 0, resolve: () => Promise.reject(new Error('down')) } }
      await mount(asking([{ key: 'ort', type: 'select', label: 'Ort', optionsSource: 'orte' }]), {
        optionsSources: sources,
      })
      // A select's own failure, which does not ask anybody to type into it.
      await waitFor(() => expect(announced('select-status')).toBe(de('options.failedListed')))
    })

    // A list of ticks' failure says only that, and its button asks again (0215).
    test('says a list of ticks’ failed source and its way to ask again, in German', async () => {
      const sources: OptionsSources = { orte: { debounceMs: 0, resolve: () => Promise.reject(new Error('down')) } }
      await mount(asking([{ key: 'orte', type: 'selectboxes', label: 'Orte', optionsSource: 'orte' }]), {
        optionsSources: sources,
      })
      await waitFor(() => expect(announced('checkbox-status')).toBe(de('options.failedTicks')))
      expect(screen.getByRole('button', { name: de('options.retry') })).toBeTruthy()
      expect(screen.queryByRole('button', { name: en('options.retry') })).toBeNull()
    })

    test('says what a plain select’s list leaves out in German: capped, more, search only', async () => {
      // A select's own sentences, each the one a German reader of a list nobody types into
      // meets: the English literal back in any of them is a half-translated form.
      const ORT = [{ key: 'ort', type: 'select', label: 'Ort', optionsSource: 'orte' }]
      const rows = [
        { value: 'ZH', label: 'Zürich' },
        { value: 'ZG', label: 'Zug' },
      ]
      const withSource = (source: OptionsSource) => ({
        optionsSources: { orte: source },
      })

      await mount(asking(ORT), withSource({ debounceMs: 0, maxRows: 1, resolve: () => Promise.resolve(rows) }))
      await waitFor(() => expect(announced('select-status')).toBe(de('options.cappedListed', { count: 1, total: 2 })))
      clear()

      await mount(asking(ORT), withSource({ debounceMs: 0, maxRows: 1, resolve: () => Promise.resolve({ options: rows.slice(0, 1), more: true }) }))
      await waitFor(() => expect(announced('select-status')).toBe(de('options.moreListed', { count: 1 })))
      clear()

      await mount(asking(ORT), withSource({ debounceMs: 0, minQueryLength: 2, resolve: () => Promise.resolve(rows) }))
      await waitFor(() => expect(announced('select-status')).toBe(de('options.searchOnly')))
    })

    test('says a scan is running, and why it did not work, in German', async () => {
      let finish: (text: unknown) => void = () => undefined
      let refuse: (error: unknown) => void = () => undefined
      // A host written in plain JavaScript can resolve with anything, a number included.
      const scan: Scanner = () =>
        new Promise<string | null>((resolve, reject) => {
          finish = resolve as (text: unknown) => void
          refuse = reject
        })
      await mount(asking([{ key: 'code', type: 'text', widget: 'scanner', label: 'Code' }]), {
        scanner: scan,
      })
      const button = screen.getByRole('button', { name: `${de('scanner.scan')} Code` })

      await settle(() => fireEvent.click(button))
      await waitFor(() => expect(announced('scanner-status')).toBe(de('scanner.scanning')))
      await settle(async () => finish(42))
      await waitFor(() => expect(announced('scanner-status')).toBe(de('scanner.noText')))

      await settle(() => fireEvent.click(button))
      await settle(async () => refuse(new Error('Kamera verweigert')))
      await waitFor(() => expect(announced('scanner-status')).toBe(de('scanner.failed', { reason: 'Kamera verweigert' })))
    })
  })
}
