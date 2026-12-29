import { fireEvent, screen } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FieldDef, FormSchema, NumberSeparators } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { CLOCK, pageOf } from './page.js'

/**
 * A number field that says how it is shown (spec 7, 0254): grouped and with places while
 * blurred, as typed while focused, and the number stored whatever is shown. What the text means
 * is `@formancy/spec`'s and tested there; these cases are the binding.
 */
export function describeNumberField(renderer: PageRenderer): void {
  const { arrive, clear, enter, leave, settle, show } = pageOf(renderer)

  const SWISS: NumberSeparators = { group: "'", decimal: '.' }

  async function mount(
    field: Partial<FieldDef>,
    { value, cel, locale, separators = SWISS }: { value?: number; cel?: string; locale?: string; separators?: NumberSeparators | null } = {},
  ): Promise<FormEngine> {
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
    await show(engine, { ...(separators === null ? {} : { numberSeparators: separators }) })
    return engine
  }

  const box = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' })
  const stored = (engine: FormEngine): unknown => engine.getFieldSnapshot(['amount']).value

  describe('a number field with grouping', () => {
    // Plain while blurred, the property would be inert; grouped while focused, the separators
    // would be in the way of every edit.
    test('shows the grouped value blurred, the plain one focused, and is a text box for decimals', async () => {
      await mount({ grouping: true }, { value: 1234.5 })
      expect(box().value).toBe("1'234.5")
      expect(box().type).toBe('text')
      await arrive(box())
      expect(box().value).toBe('1234.5')
      await leave(box())
      expect(box().value).toBe("1'234.5")
    })

    // The answer is the number, not the text it is shown as: "1'234.5" stored would fail the
    // server's type check.
    test("typing 1'234.5 stores 1234.5", async () => {
      const engine = await mount({ grouping: true })
      await userEvent.type(box(), "1'234.5")
      expect(stored(engine)).toBe(1234.5)
    })

    // With "." the decimal separator, "12,5" must become neither 125 nor 12.5. The text goes to
    // the engine as typed, which reports it as no number, and the box keeps showing it.
    test('typing 12,5 stores no number, keeps the text, and says so once the form is checked', async () => {
      const engine = await mount({ grouping: true })
      await userEvent.type(box(), '12,5')
      expect(stored(engine)).toBe('12,5')
      await leave(box())
      expect(box().value).toBe('12,5')
      await settle(() => void engine.validate())
      expect(box().getAttribute('aria-invalid')).toBe('true')
    })

    // Shaping the box while somebody types would turn "1." into "1" and "1.0" into "1.00", and
    // 1.05 could not be typed at all.
    test('keeps what is typed while it has focus, so 1.05 can be typed', async () => {
      const engine = await mount({ decimals: 2 })
      const typed: string[] = []
      box().focus()
      for (const key of ['1', '.', '0', '5']) {
        await userEvent.keyboard(key)
        typed.push(box().value)
      }
      expect(typed).toEqual(['1', '1.', '1.0', '1.05'])
      expect(stored(engine)).toBe(1.05)
      await leave(box())
      expect(box().value).toBe('1.05')
    })

    // "-" is no number and "-0" is zero: a box rewritten from what is stored would show "" and "0",
    // and -0.5 could not be typed.
    test('keeps a minus typed before a zero, so -0.5 is stored as -0.5', async () => {
      const engine = await mount({ decimals: 1 })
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
      const engine = await mount({ grouping: true })
      const typed: string[] = []
      box().focus()
      for (const key of "1'234'567") {
        await userEvent.keyboard(key)
        typed.push(box().value)
      }
      expect(typed).toEqual(['1', "1'", "1'2", "1'23", "1'234", "1'234'", "1'234'5", "1'234'56", "1'234'567"])
      expect(stored(engine)).toBe(1234567)
    })

    // A rule, a reset or a host writes the answer while the person is in the box; a draft that
    // always won would go on showing what was typed before.
    test('shows a value written into the focused field, and typing goes on from it', async () => {
      const engine = await mount({ decimals: 1 })
      await userEvent.type(box(), '5')
      await settle(() => engine.setValue(['amount'], 7))
      expect(box().value).toBe('7')
      await userEvent.keyboard('3')
      expect(box().value).toBe('73')
      expect(stored(engine)).toBe(73)
    })

    // An emptied box is no answer, not zero.
    test('emptied, stores no answer', async () => {
      const engine = await mount({ grouping: true }, { value: 5 })
      await userEvent.clear(box())
      expect(stored(engine) ?? null).toBeNull()
    })

    // `grouping: false` asks for nothing, so the number is shown as a field that says nothing shows it.
    test('turned off alone, shows the digits as they are', async () => {
      await mount({ grouping: false }, { value: 1234.5 })
      expect(box().value).toBe('1234.5')
    })
  })

  describe('a number field with places', () => {
    // The answer stays 1.5: padding is how it is shown, never what is kept.
    test('shows them blurred, plain focused, and leaves the number stored alone', async () => {
      const engine = await mount({ decimals: 2 }, { value: 1.5 })
      expect(box().value).toBe('1.50')
      await arrive(box())
      expect(box().value).toBe('1.5')
      expect(stored(engine)).toBe(1.5)
    })

    // A person's answer with more places than shown is never shown cut: 12.345 read as 12.35
    // would be a number other than the one stored and sent.
    test("shows a person's answer with every place it has", async () => {
      await mount({ decimals: 2 }, { value: 12.345 })
      expect(box().value).toBe('12.345')
    })

    // Focus and blur alone must not write the text shown back as the answer.
    test('focused and blurred, stores nothing', async () => {
      const engine = await mount({ decimals: 1 }, { value: 1.25 })
      const before = engine.submission()
      await arrive(box())
      await leave(box())
      expect(engine.submission()).toEqual(before)
      expect(stored(engine)).toBe(1.25)
    })

    // A computed value is rounded where it is shown, and only there: the engine keeps, sends and
    // computes with every digit. Read-only, so it is read and never typed (0181).
    test('rounds a computed value where it is shown, focused too, and keeps every digit', async () => {
      const engine = await mount({ decimals: 2 }, { cel: '1000.0 / 3.0' })
      expect(box().value).toBe('333.33')
      expect(box().readOnly).toBe(true)
      await arrive(box())
      expect(box().value).toBe('333.33')
      expect(stored(engine)).toBe(1000 / 3)
    })
  })

  describe('what a number field reads as a number', () => {
    // A whole part that begins with a zero has no groups. In German "0.125" is an eighth typed with
    // the other kind of point; read as a group it was stored as 125, with no error, and shown as
    // 125 on blur — a number a thousand times the one meant.
    test('in German, 0.125 is no number rather than 125', async () => {
      const engine = await mount({ grouping: true, decimals: 2 }, { locale: 'de', separators: null })
      await userEvent.type(box(), '0.125')
      expect(stored(engine)).toBe('0.125')
      await leave(box())
      expect(box().value).toBe('0.125')
    })

    // A field that does not group takes no group separator: "2.500" in a German box showing two
    // places was stored as 2500.
    test('in German, 2.500 where the field shows places but no groups is no number rather than 2500', async () => {
      const engine = await mount({ decimals: 2 }, { locale: 'de', separators: null })
      await userEvent.type(box(), '2.500')
      expect(stored(engine)).toBe('2.500')
    })

    // The first key of a negative number is no answer yet. Stored as the text "-", a rule reading
    // the field errored on it and failed open (0022), so a field it hides flashed into view; the
    // browser's number input wrote no answer for it either.
    test('a minus alone is no answer yet, and the box keeps it', async () => {
      const engine = await mount({ decimals: 1 })
      box().focus()
      await userEvent.keyboard('-')
      expect(box().value).toBe('-')
      expect(stored(engine) ?? null).toBeNull()
    })
  })

  describe('where the selection is once a number field has focus', () => {
    // Focus rewrites "1'234.50" to "1234.5", and a rewritten value takes the browser's selection to
    // its end: the select-all of a keyboard's focus was lost, and a 9 typed to replace the price was
    // appended to it, 1234.59. Everything selected stays everything.
    test('everything selected before the box takes focus stays selected, so typing replaces it', async () => {
      const engine = await mount({ grouping: true, decimals: 2 }, { value: 1234.5 })
      box().setSelectionRange(0, box().value.length)
      await settle(() => box().focus())
      expect(box().value).toBe('1234.5')
      expect([box().selectionStart, box().selectionEnd]).toEqual([0, 6])
      await userEvent.keyboard('9')
      expect(stored(engine)).toBe(9)
    })

    // A press places the caret in the text shown, so the box is rewritten when the press ends, not
    // when it takes focus, and the caret stays between the same digits: after "1'23" is after "123".
    test('a caret a press placed stays between the same digits', async () => {
      await mount({ grouping: true, decimals: 2 }, { value: 1234.5 })
      await settle(() => fireEvent.mouseDown(box()))
      await settle(() => box().focus())
      expect(box().value).toBe("1'234.50")
      box().setSelectionRange(4, 4)
      await settle(() => fireEvent.mouseUp(box()))
      expect(box().value).toBe('1234.5')
      expect([box().selectionStart, box().selectionEnd]).toEqual([3, 3])
    })
  })

  describe('the keypad a number field asks for', () => {
    // The decimal keypad is reported to have no minus on iOS (MDN): asked for only where the field
    // cannot be negative, and otherwise the full keyboard, which has one.
    test('is the decimal one where min rules a negative out, and none otherwise', async () => {
      await mount({ grouping: true, min: 0 })
      expect(box().inputMode).toBe('decimal')
      clear()
      await mount({ grouping: true, min: -10 })
      expect(box().getAttribute('inputmode')).toBeNull()
      clear()
      await mount({ decimals: 2 })
      expect(box().getAttribute('inputmode')).toBeNull()
    })
  })

  describe('the separators a number field uses', () => {
    // A host that gives none gets the engine's locale's: a German reader types 1.234,5, and the
    // box and the error under it write numbers alike.
    test("are the form's locale's when the host gives none, in the box and in its error", async () => {
      const engine = await mount({ grouping: true, decimals: 2, min: 2000 }, { locale: 'de', separators: null })
      await userEvent.type(box(), '1.234,5')
      expect(stored(engine)).toBe(1234.5)
      await leave(box())
      expect(box().value).toBe('1.234,50')
      await settle(() => void engine.validate())
      expect(screen.getByText(/2\.000,00/).textContent).toContain('2.000,00')
    })
  })

  describe('a number field with neither', () => {
    // The browser's number box drops what it does not take and says nothing: the comma of "500,50" in an English Chrome, which left 50050 to
    // be stored. A box of text keeps every key, so what is wrong can be said (0325).
    test('is a box of text that keeps every key', async () => {
      const engine = await mount({}, { value: 1234.5 })
      expect(box().type).toBe('text')
      expect(box().value).toBe('1234.5')
      await userEvent.clear(box())
      await userEvent.type(box(), '500,50')
      expect(box().value).toBe('500,50')
      expect(stored(engine)).toBe(500.5)
    })

    // What was read stands in the box once the person leaves it, for them to see.
    test('shows the number it read once it is left, with the form’s decimal separator', async () => {
      const engine = await mount({}, { locale: 'de', separators: null })
      await userEvent.type(box(), '500.50')
      await leave(box())
      expect(box().value).toBe('500,5')
      expect(stored(engine)).toBe(500.5)
    })

    // A host that holds an amount to a limit writes over what is typed before the box is drawn: Angular saw the answer it had drawn
    // last and left the box, which said 1000 while 100 was stored.
    test('shows what a host makes of it at once', async () => {
      const engine = await mount({}, { value: 100 })
      engine.subscribe(() => {
        if (Number(stored(engine)) > 100) engine.setValue(['amount'], 100)
      })
      await enter(box(), '1000')
      expect(stored(engine)).toBe(100)
      expect(box().value).toBe('100')
    })

    // "1,234" is a thousand and more to one reader and one and a bit to the next. Firefox said of it that the question needs an answer,
    // to somebody looking at the answer they had given.
    test('refuses what can be two numbers, and says what a number looks like', async () => {
      const engine = await mount({ required: true })
      await userEvent.type(box(), '1,234')
      expect(stored(engine)).toBe('1,234')
      await leave(box())
      await settle(() => void engine.validate())
      expect(box().value).toBe('1,234')
      expect(document.querySelector('[data-formancy-part="error"]')?.textContent).toBe('Enter a number, such as 1234.5.')
    })
  })

  /**
   * A number with no display of its own. Every keystroke is an answer, and a renderer that writes the answer back into the box
   * writes over what is being typed: at the pace of a person, not of a test that types a whole number at once.
   */
  describe('a plain number, a key at a time', () => {
    const type = async (...texts: string[]): Promise<string[]> => {
      const shown: string[] = []
      for (const text of texts) {
        await enter(box(), text)
        shown.push(box().value)
      }
      return shown
    }

    // "-0" is minus nought to the engine, which is written "0". The sign was gone, and 0.5 was stored for -0.5.
    test('keeps the sign of a negative decimal', async () => {
      const engine = await mount({})
      expect(await type('-0', '-0.0', '-0.05')).toEqual(['-0', '-0.0', '-0.05'])
      expect(stored(engine)).toBe(-0.05)
    })

    // Each is a number written shorter elsewhere: a box rewritten to that loses the nought 1.005 needs.
    test('and noughts at either end, and an exponent', async () => {
      const engine = await mount({})
      expect(await type('1.0', '1.00', '1.005')).toEqual(['1.0', '1.00', '1.005'])
      expect(await type('007')).toEqual(['007'])
      expect(await type('1e5')).toEqual(['1e5'])
      expect(stored(engine)).toBe(100000)
    })

    // A box that kept what was typed whatever came would show an answer the form no longer holds.
    test('and still shows an answer that comes from elsewhere', async () => {
      const engine = await mount({}, { value: 5 })
      expect(box().value).toBe('5')
      await settle(() => engine.setValue(['amount'], 7))
      expect(box().value).toBe('7')
      await settle(() => engine.setValue(['amount'], null))
      expect(box().value).toBe('')
    })
  })
}
