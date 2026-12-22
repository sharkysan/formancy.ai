import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { App } from './app.js'
import { defineNightTheme } from './editor-pane.js'

/**
 * The Schema mode, which no test reached.
 *
 * **Monaco is mocked in every suite in this package**, so the wiring between the
 * editor and the document was covered by nothing — and that is how the Schema
 * view shipped broken: the theme editor's `display: flex` beat `[hidden]` and
 * rendered over it, and the only thing that noticed was somebody opening the
 * page ([0100](../../../docs/decisions/0100-a-pane-boundary-is-dragged.md) is the
 * same cascade class). The layout half is now held in Chromium by
 * `pnpm test:browser`; these are the halves a mock can still answer for.
 */
const schemaTextarea = vi.hoisted(() => ({ onChange: undefined as ((value?: string) => void) | undefined }))

/*
 * A mock that actually calls `onChange`.
 *
 * The other suites' mock renders a read-only textarea, which is enough to assert
 * that the schema is *shown* and asserts nothing about editing it. This one wires
 * the textarea to the prop, so typing reaches the real handler — the one thing a
 * mocked editor can still prove about the pane that owns it.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: { value?: string; onChange?: (value?: string) => void }) => {
    schemaTextarea.onChange = onChange
    return <textarea aria-label="Schema" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} />
  },
  useMonaco: () => null,
}))

afterEach(cleanup)

describe('the Monaco theme the Schema view asks for', () => {
  test('is the one that gets defined, which is two places claiming one string', () => {
    /*
     * `theme="formancy-night"` on the editor and `defineTheme('formancy-night')`
     * in the function beside it. If those ever disagree Monaco **silently falls
     * back** to its default — no error, no warning, just the wrong colours and a
     * reader who assumes the theme is what the project ships.
     *
     * The question this repository asks of any pair: if these two disagreed,
     * would anybody find out? Until now, no.
     */
    const defined: string[] = []
    defineNightTheme({ editor: { defineTheme: (name: string) => defined.push(name) } })

    const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'editor-pane.tsx'), 'utf8')
    const asked = /theme="([^"]+)"/.exec(source)?.[1]

    expect(asked, 'the editor asks for no theme at all').toBeDefined()
    expect(defined, 'the editor asks for a theme nothing defines').toContain(asked)
  })

  test('and it is a dark theme that inherits, so unlisted tokens still have colours', () => {
    /*
     * `inherit: false` would leave every token this palette does not name
     * unstyled — a JSON document is mostly punctuation, and the parts nobody
     * thought to list are the parts that would vanish.
     */
    let captured: { base?: string; inherit?: boolean; rules?: unknown[] } | undefined
    defineNightTheme({
      editor: { defineTheme: (_name: string, theme: typeof captured) => void (captured = theme) },
    })

    expect(captured?.base).toBe('vs-dark')
    expect(captured?.inherit).toBe(true)
    expect((captured?.rules ?? []).length, 'the palette names no tokens').toBeGreaterThan(0)
  })

  test('and its line numbers can be read, and are still quieter than the code beside them', () => {
    /*
     * They were #3a445a on #0b0f18, 1.97:1, measured in Chromium on the deployed page: a gutter
     * somebody finding line 140 of an error could not read. 1.4.3 asks 4.5:1 of text. They are
     * also the quietest thing in the editor on purpose, so each is held below the line the
     * cursor is on and below every colour the palette gives code.
     */
    let captured: { rules?: Array<{ foreground?: string }>; colors?: Record<string, string> } | undefined
    defineNightTheme({
      editor: { defineTheme: (_name: string, theme: typeof captured) => void (captured = theme) },
    })
    const colors = captured?.colors ?? {}
    const ground = colors['editor.background']!
    const number = contrast(colors['editorLineNumber.foreground']!, ground)

    expect(number, 'a line number cannot be read on the editor’s ground').toBeGreaterThanOrEqual(4.5)
    expect(number, 'a line number is as loud as the line the cursor is on').toBeLessThan(contrast(colors['editorLineNumber.activeForeground']!, ground))
    for (const { foreground } of captured?.rules ?? []) {
      expect(number, `a line number is as loud as code in #${String(foreground)}`).toBeLessThan(contrast(`#${String(foreground)}`, ground))
    }
  })
})

/** WCAG 2's contrast ratio of two `#rrggbb` colours. */
function contrast(one: string, other: string): number {
  const luminance = (hex: string): number => {
    const [r, g, b] = [1, 3, 5]
      .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return (light! + 0.05) / (dark! + 0.05)
}

describe('editing the schema by hand', () => {
  test('reaches the document, which is what the Build pane then reads', async () => {
    /*
     * The pane's whole purpose, and it was uncovered: `onChange` is the line that
     * carries a typed character from the editor into the engine. A pane that
     * rendered the text and dropped the edits would look entirely correct until
     * somebody typed.
     */
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Schema' }))

    const before = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' }).value
    expect(before, 'the schema editor opened empty').toContain('specVersion')

    const edited = before.replace('"title"', '"title2"')
    fireEvent.change(screen.getByRole('textbox', { name: 'Schema' }), { target: { value: edited } })

    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Schema' }).value).toBe(edited)
  })

  test('and an editor that reports no text at all leaves the document alone', () => {
    /*
     * Monaco's `onChange` gives `string | undefined`, and the pane answers
     * `next ?? ''`. That branch is reachable only from Monaco itself — it fires
     * with `undefined` when a model is disposed — so a mock is the only way to
     * ask about it. Without the fallback the document would become `undefined`
     * and the engine would be rebuilt from nothing.
     */
    render(<App />)
    expect(schemaTextarea.onChange, 'the editor was never given an onChange').toBeTypeOf('function')

    schemaTextarea.onChange?.(undefined)

    expect(() => screen.getByRole('button', { name: 'Schema' })).not.toThrow()
  })
})

describe('a document that asks who is viewing', () => {
  const reviewed = JSON.stringify({
    specVersion: '7',
    id: 'review',
    title: 'Review',
    model: { fields: [{ key: 'verdict', type: 'text', label: 'Verdict' }] },
    logic: { rules: [{ target: 'verdict', kind: 'disabled', cel: '!hasRole("reviewer")' }] },
  })

  // The page passed no roles, so the engine refused every document calling hasRole and a visitor
  // read a sentence meant for a host where the form should have been; and the rules tab, judging
  // with no roles either, said the field was enabled because the rule could not be decided, beside
  // a form that showed it locked. A visitor is nobody in particular, who holds no role (0261).
  test('opens for a visitor holding no role, and the rules tab says what the form shows', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Schema' }))

    fireEvent.change(screen.getByRole('textbox', { name: 'Schema' }), { target: { value: reviewed } })

    const react = screen.getByRole('region', { name: 'React' })
    expect(within(react).getByRole('textbox', { name: 'Verdict' })).toHaveProperty('disabled', true)
    await user.click(screen.getByRole('button', { name: 'Build' }))
    await user.click(screen.getByRole('button', { name: 'Rules' }))
    const overview = screen.getByRole('region', { name: 'Every rule in this form' })
    expect(within(overview).getByText('Disabled now.')).toBeTruthy()
  })
})
