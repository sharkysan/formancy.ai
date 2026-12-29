import { screen } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { createPageDriver } from '../page-driver.js'
import type { PageRenderer } from '../page-driver.js'
import { pageOf, parts } from './page.js'

/**
 * A rating and a slider: one number, two controls.
 *
 * Both are widgets on `number` and neither changes the answer, which is what
 * makes them widgets ([0104](../../../../docs/decisions/0104-spec-4-opens-with-a-widget-not-a-type.md)).
 * So the interesting cases are not "does it store a number" — the number field
 * already did that — but the two places a scale control goes wrong:
 *
 * - **The keyboard.** A row of stars built from buttons is a row of tab stops a
 *   screen reader reads as eleven unrelated controls. A radio group is one stop
 *   with arrow keys, which is what a scale is.
 * - **The bounds.** A rating with no `max` has nothing to draw, and a slider
 *   with no `step` is unusable at a range of 1. Both must say so rather than
 *   render something that looks like a control and is not one.
 */
export function describeScales(renderer: PageRenderer): void {
  const { clear, draw, enter, settle } = pageOf(renderer)

  const schemaFor = (widget: 'rating' | 'slider', over: Record<string, unknown> = {}): FormSchema => ({
    specVersion: '4',
    id: 'survey',
    title: 'How did we do',
    model: {
      fields: [
        {
          key: 'score',
          type: 'number',
          label: 'How likely are you to recommend us',
          min: 0,
          max: 10,
          widget,
          ...over,
        } as never,
      ],
    },
  })

  const mount = (schema: FormSchema): Promise<FormEngine> => draw(schema)

  describe('a rating', () => {
    test('is one radio group, not a row of buttons', async () => {
      /*
       * The accessibility decision, and the one worth pinning. Stars drawn as
       * eleven buttons are eleven tab stops, and a screen reader announces them as
       * unrelated controls with no sense that they are a scale or that one is
       * chosen. A radio group is a single tab stop whose arrow keys move along the
       * scale, which is what the control *is*.
       */
      await mount(schemaFor('rating'))

      expect(screen.getByRole('radiogroup', { name: /how likely/i })).toBeTruthy()
      expect(screen.getAllByRole('radio')).toHaveLength(11)
    })

    test('offers every value from the minimum to the maximum, named by its number', async () => {
      // 0 to 10 inclusive is eleven options — the off-by-one that makes an NPS
      // scale run 1 to 10 and quietly drop the answer somebody meant.
      await mount(schemaFor('rating'))

      for (const value of [0, 5, 10]) {
        expect(screen.getByRole('radio', { name: String(value) }), String(value)).toBeTruthy()
      }
    })

    test('stores the number, not the position', async () => {
      // A scale from 2 to 5 has four options, and picking the second one means 3.
      // Storing the index would store 1 and be wrong in a way nothing else notices.
      const engine = await mount(schemaFor('rating', { min: 2, max: 5 }))

      screen.getByRole('radio', { name: '3' }).click()

      expect(engine.value()).toEqual({ score: 3 })
    })

    test('and refuses to draw a scale it has no bounds for', async () => {
      /*
       * A rating needs both ends. Without them the honest thing is to say so: a
       * control that renders nothing is a field a person cannot answer, and one
       * that guesses a range of 1 to 5 invents a scale the author did not write.
       *
       * The spec cannot require them — `min` and `max` are optional on every
       * number field and making them conditional on a widget would mean a document
       * that stops validating when somebody changes presentation.
       */
      await mount(schemaFor('rating', { min: undefined, max: undefined }))

      expect(screen.queryByRole('radiogroup')).toBeNull()
      expect(screen.getByRole('textbox', { name: /how likely/i }), 'no fallback control').toBeTruthy()
    })
  })

  describe('a slider', () => {
    test('is a range input carrying the field’s bounds and step', async () => {
      await mount(schemaFor('slider', { step: 0.5 }))
      const slider = screen.getByRole<HTMLInputElement>('slider', { name: /how likely/i })

      expect(slider.min).toBe('0')
      expect(slider.max).toBe('10')
      expect(slider.step).toBe('0.5')
    })

    test('steps by one when the document does not say, because a range input defaults to it anyway', async () => {
      // Not invented: `<input type="range">` steps by 1 with no attribute, so
      // leaving it out and writing it are the same control. Stated here because
      // the opposite reading — that a missing step means continuous — is what a
      // reader would assume, and it is wrong.
      await mount(schemaFor('slider'))

      expect(screen.getByRole<HTMLInputElement>('slider').step).toBe('1')
    })

    test('shows the value, because a track with no number is a guess', async () => {
      // A slider with no read-out is a control somebody drags until it looks
      // right. The value is rendered beside it and is not a second control.
      await mount(schemaFor('slider', { min: 0, max: 10 }))

      expect(screen.getByText('5')).toBeTruthy()
    })

    test('starts in the middle rather than at zero when there is no answer yet', async () => {
      /*
       * A range input with no value sits at the midpoint — the browser's own
       * behaviour, and it means the thumb's position is a *lie* about the answer
       * until somebody moves it. So the engine is told nothing (the value stays
       * null and `required` still bites), and the read-out shows where the thumb
       * is rather than claiming an answer.
       */
      const engine = await mount(schemaFor('slider'))

      expect(engine.value()).toEqual({})
      expect(screen.getByRole<HTMLInputElement>('slider').value).toBe('5')
    })

    // The driver types a number as the form writes one. A track takes no comma: it went to its middle, and a fixture would have held 5 for 2.5.
    test('is given a number as it is stored by the conformance driver, in a German form too', async () => {
      const driver = createPageDriver(renderer)
      await driver.mount(schemaFor('slider', { step: 0.5 }), { locale: 'de' })
      await driver.fill('score', 2.5)
      expect(screen.getByRole<HTMLInputElement>('slider').value).toBe('2.5')
    })

    test('and records what was dragged to', async () => {
      // A track that shows where it was dragged and tells nobody is a scale answered and sent empty.
      const engine = await mount(schemaFor('slider', { step: 2 }))

      await enter(screen.getByRole('slider'), '8')

      expect(engine.value()).toEqual({ score: 8 })
    })

    test('and refuses to draw a track it has no bounds for, like the rating', async () => {
      // Same reasoning: a range from an unknown minimum to an unknown maximum is
      // 0 to 100, which is a scale nobody wrote.
      await mount(schemaFor('slider', { min: undefined, max: undefined }))

      expect(screen.queryByRole('slider')).toBeNull()
      expect(screen.getByRole('textbox', { name: /how likely/i })).toBeTruthy()
    })
  })

  describe('what a theme draws a scale by', () => {
    test('is on every part of it', async () => {
      // A part without its name is one no theme can reach, and the scale is drawn as the browser's bare radios.
      await mount(schemaFor('rating'))
      expect(['rating', 'rating-step', 'rating-label'].filter((part) => parts(part).length === 0)).toEqual([])
      clear()

      await mount(schemaFor('slider'))
      expect(['slider', 'slider-value'].filter((part) => parts(part).length === 0)).toEqual([])
    })
  })

  describe('when a scale has been left alone', () => {
    /*
     * Both controls call `field.touch()` on blur, and both of those lines were
     * uncovered. That is not a coverage detail: an untouched field shows no error,
     * so a control that never touches is a control whose own validation message
     * never appears — the person sees nothing wrong and the submit refuses.
     *
     * **Touched is the control's job; the error is the engine's.** The first
     * version of these cases blurred a radio and looked for the word `required` on
     * screen, and found nothing — because an empty required field has no error
     * until `submit`. Probed rather than guessed: `touched` was already `true` and
     * `errors` was `[]`. So each half is asserted where it lives.
     */
    const required = (widget: 'rating' | 'slider'): FormSchema => ({
      specVersion: '4',
      id: 'survey',
      title: 'How did we do',
      model: {
        fields: [
          {
            key: 'score',
            type: 'number',
            label: 'How likely are you to recommend us',
            min: 0,
            max: 10,
            required: true,
            widget,
          } as never,
        ],
      },
    })

    /*
     * The focus in and out, as a person moves it, and not an event made by hand: which of the two a
     * browser sends a renderer listens for is its own.
     */
    const tabAway = async (user: ReturnType<typeof userEvent.setup>, element: HTMLElement): Promise<void> => {
      element.focus()
      await user.tab()
    }

    test('a rating marks itself touched when focus leaves it', async () => {
      const user = userEvent.setup()
      const engine = await mount(required('rating'))

      expect(engine.getFieldSnapshot(['score']).touched).toBe(false)
      await tabAway(user, screen.getAllByRole('radio')[0]!)

      expect(engine.getFieldSnapshot(['score']).touched, 'the rating never marked itself touched').toBe(true)
    })

    test('and so does a slider', async () => {
      const user = userEvent.setup()
      const engine = await mount(required('slider'))

      expect(engine.getFieldSnapshot(['score']).touched).toBe(false)
      await tabAway(user, screen.getByRole('slider'))

      expect(engine.getFieldSnapshot(['score']).touched, 'the slider never marked itself touched').toBe(true)
    })

    test('and the two halves together put the message on screen', async () => {
      /*
       * Touched alone shows nothing and an error alone shows nothing; the shell
       * asks for both. Worth one case because it is the sentence a person reads,
       * and because it is the only thing that proves the control's `touch()` and
       * the engine's validation meet at all.
       */
      const engine = await mount(required('rating'))

      expect(screen.queryByText(/needs an answer/)).toBeNull()
      await settle(() => engine.validate())
      engine.getFieldSnapshot(['score'])
      const user = userEvent.setup()
      await tabAway(user, screen.getAllByRole('radio')[0]!)

      expect(screen.getByText(/needs an answer/)).toBeTruthy()
    })

    test('and a rating shows a step refusal it could never have produced itself', async () => {
      /*
       * The scale offers 0, 5 and 10, so picking one cannot break the step. The
       * value can still arrive from the document, from an agent or from a stale
       * draft — and then the control shows the engine's refusal rather than looking
       * correct. This is the client half of why `step` is a field property rather
       * than widget configuration.
       */
      const engine = await draw(
        {
          specVersion: '4',
          id: 'survey',
          title: 'Survey',
          model: {
            fields: [{ key: 'score', type: 'number', label: 'Score', min: 0, max: 10, step: 5, widget: 'rating' } as never],
          },
        },
        { initialValue: { score: 7 } },
      )

      await settle(() => engine.validate())
      const user = userEvent.setup()
      await tabAway(user, screen.getAllByRole('radio')[0]!)

      expect(screen.getByText(/step/)).toBeTruthy()
    })
  })
}
