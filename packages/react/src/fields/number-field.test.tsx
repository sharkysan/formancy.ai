import { afterEach, describe, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FieldDef, FormSchema, NumberSeparators } from '@formancy/spec'
import { FormancyForm } from '../form.js'
import { FormancyProvider } from '../context.js'

/**
 * A number field that says how it is shown (spec 7, 0254): grouped and with places while
 * blurred, as typed while focused, and the number stored whatever is shown. What the text means
 * is `@formancy/spec`'s and tested there; these cases are the binding.
 */
afterEach(cleanup)

const CLOCK = { now: () => 0, today: () => '2026-12-13', random: () => 0.5 }
const SWISS: NumberSeparators = { group: "'", decimal: '.' }

function mount(
  field: Partial<FieldDef>,
  { value, cel, locale, separators = SWISS }: { value?: number; cel?: string; locale?: string; separators?: NumberSeparators | null } = {},
): FormEngine {
  const schema: FormSchema = {
    specVersion: '7',
    id: 'n',
    title: 'N',
    model: { fields: [{ key: 'amount', type: 'number', label: 'Amount', ...field }] },
    ...(cel === undefined ? {} : { logic: { rules: [{ target: 'amount', kind: 'computed', cel }] } }),
  }
  const engine = createFormEngine({
    schema,
    capabilities: CLOCK,
    ...(value === undefined ? {} : { initialValue: { amount: value } }),
    ...(locale === undefined ? {} : { locale }),
  })
  render(
    <FormancyProvider engine={engine} {...(separators === null ? {} : { numberSeparators: separators })}>
      <FormancyForm onSubmit={() => undefined} />
    </FormancyProvider>,
  )
  return engine
}

const box = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' })
const stored = (engine: FormEngine): unknown => engine.getFieldSnapshot(['amount']).value

describe('a number field with grouping', () => {
  // Plain while blurred, the property would be inert; grouped while focused, the separators
  // would be in the way of every edit.
  test('shows the grouped value blurred, the plain one focused, and is a text box for decimals', () => {
    mount({ grouping: true }, { value: 1234.5 })
    expect(box().value).toBe("1'234.5")
    expect(box().type).toBe('text')
    expect(box().inputMode).toBe('decimal')
    fireEvent.focus(box())
    expect(box().value).toBe('1234.5')
    fireEvent.blur(box())
    expect(box().value).toBe("1'234.5")
  })

  // The answer is the number, not the text it is shown as: "1'234.5" stored would fail the
  // server's type check.
  test("typing 1'234.5 stores 1234.5", async () => {
    const engine = mount({ grouping: true })
    await userEvent.type(box(), "1'234.5")
    expect(stored(engine)).toBe(1234.5)
  })

  // With "." the decimal separator, "12,5" must become neither 125 nor 12.5. The text goes to
  // the engine as typed, which reports it as no number, and the box keeps showing it.
  test('typing 12,5 stores no number, keeps the text, and says so once the form is checked', async () => {
    const engine = mount({ grouping: true })
    await userEvent.type(box(), '12,5')
    expect(stored(engine)).toBe('12,5')
    fireEvent.blur(box())
    expect(box().value).toBe('12,5')
    act(() => void engine.validate())
    expect(box().getAttribute('aria-invalid')).toBe('true')
  })

  // Shaping the box while somebody types would turn "1." into "1" and "1.0" into "1.00", and
  // 1.05 could not be typed at all.
  test('keeps what is typed while it has focus, so 1.05 can be typed', async () => {
    const engine = mount({ decimals: 2 })
    const typed: string[] = []
    box().focus()
    for (const key of ['1', '.', '0', '5']) {
      await userEvent.keyboard(key)
      typed.push(box().value)
    }
    expect(typed).toEqual(['1', '1.', '1.0', '1.05'])
    expect(stored(engine)).toBe(1.05)
    fireEvent.blur(box())
    expect(box().value).toBe('1.05')
  })

  // "-" is no number and "-0" is zero: a box rewritten from what is stored would show "" and "0",
  // and -0.5 could not be typed.
  test('keeps a minus typed before a zero, so -0.5 is stored as -0.5', async () => {
    const engine = mount({ decimals: 1 })
    const typed: string[] = []
    box().focus()
    for (const key of ['-', '0', '.', '5']) {
      await userEvent.keyboard(key)
      typed.push(box().value)
    }
    expect(typed).toEqual(['-', '-0', '-0.', '-0.5'])
    expect(stored(engine)).toBe(-0.5)
  })

  // "1'234" is a number, and a box rewritten to "1234" would leave "1234'567", which the strict
  // entry refuses: two groups could only be pasted, never typed.
  test("keeps the separators typed, so 1'234'567 can be typed a character at a time", async () => {
    const engine = mount({ grouping: true })
    await userEvent.type(box(), "1'234'567")
    expect(box().value).toBe("1'234'567")
    expect(stored(engine)).toBe(1234567)
  })

  // A rule, a reset or a host writes the answer while the person is in the box; a draft that
  // always won would go on showing what was typed before.
  test('shows a value written into the focused field, and typing goes on from it', async () => {
    const engine = mount({ decimals: 1 })
    await userEvent.type(box(), '5')
    act(() => engine.setValue(['amount'], 7))
    expect(box().value).toBe('7')
    await userEvent.keyboard('3')
    expect(box().value).toBe('73')
    expect(stored(engine)).toBe(73)
  })

  // An emptied box is no answer, not zero.
  test('emptied, stores no answer', async () => {
    const engine = mount({ grouping: true }, { value: 5 })
    await userEvent.clear(box())
    expect(stored(engine) ?? null).toBeNull()
  })

  // `grouping: false` asks for nothing, so the field stays the browser's number input.
  test('turned off alone, leaves the browser’s number input', () => {
    mount({ grouping: false }, { value: 5 })
    expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Amount' }).type).toBe('number')
  })
})

describe('a number field with places', () => {
  // The answer stays 1.5: padding is how it is shown, never what is kept.
  test('shows them blurred, plain focused, and leaves the number stored alone', () => {
    const engine = mount({ decimals: 2 }, { value: 1.5 })
    expect(box().value).toBe('1.50')
    fireEvent.focus(box())
    expect(box().value).toBe('1.5')
    expect(stored(engine)).toBe(1.5)
  })

  // A person's answer with more places than shown is never shown cut: 12.345 read as 12.35
  // would be a number other than the one stored and sent.
  test("shows a person's answer with every place it has", () => {
    mount({ decimals: 2 }, { value: 12.345 })
    expect(box().value).toBe('12.345')
  })

  // Focus and blur alone must not write the text shown back as the answer.
  test('focused and blurred, stores nothing', () => {
    const engine = mount({ decimals: 1 }, { value: 1.25 })
    const before = engine.submission()
    fireEvent.focus(box())
    fireEvent.blur(box())
    expect(engine.submission()).toEqual(before)
    expect(stored(engine)).toBe(1.25)
  })

  // A computed value is rounded where it is shown, and only there: the engine keeps, sends and
  // computes with every digit. Read-only, so it is read and never typed (0181).
  test('rounds a computed value where it is shown, focused too, and keeps every digit', () => {
    const engine = mount({ decimals: 2 }, { cel: '1000.0 / 3.0' })
    expect(box().value).toBe('333.33')
    expect(box().readOnly).toBe(true)
    fireEvent.focus(box())
    expect(box().value).toBe('333.33')
    expect(stored(engine)).toBe(1000 / 3)
  })
})

describe('the separators a number field uses', () => {
  // A host that gives none gets the engine's locale's: a German reader types 1.234,5, and the
  // box and the error under it write numbers alike.
  test("are the form's locale's when the host gives none, in the box and in its error", async () => {
    const engine = mount({ grouping: true, decimals: 2, min: 2000 }, { locale: 'de', separators: null })
    await userEvent.type(box(), '1.234,5')
    expect(stored(engine)).toBe(1234.5)
    fireEvent.blur(box())
    expect(box().value).toBe('1.234,50')
    act(() => void engine.validate())
    expect(screen.getByText(/2\.000,00/).textContent).toContain('2.000,00')
  })
})

describe('a number field with neither', () => {
  // The control every existing form has does not change under it.
  test('is the browser’s number input, as it was', () => {
    mount({}, { value: 1234.5 })
    const input = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Amount' })
    expect(input.type).toBe('number')
    expect(input.value).toBe('1234.5')
  })
})
