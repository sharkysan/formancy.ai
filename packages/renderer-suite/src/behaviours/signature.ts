import { fireEvent, screen } from '@testing-library/dom'
import { userEvent } from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

const schema: FormSchema = {
  specVersion: '3',
  id: 'consent',
  title: 'Consent',
  model: {
    fields: [{ key: 'mark', type: 'signature', label: 'Sign here', box: [600, 200] }],
  },
}

const surface = (): HTMLElement => screen.getByRole('img', { name: /sign here/i })
const answer = (engine: FormEngine): Record<string, unknown> => (engine.value() as Record<string, Record<string, unknown>>)['mark'] ?? {}

/**
 * The signature control.
 *
 * Two routes to one answer, and the second is not a consolation prize: typing
 * your name is how most people sign most things, and it is the only route
 * available from a keyboard. A field that offered drawing alone would be a WCAG
 * 2.1.1 failure with a legal signature attached to it
 * ([0083](../../../docs/decisions/0083-a-signature-is-points-or-a-name.md)).
 *
 * jsdom has no layout, so every element measures zero. That decides what these
 * cases can ask: they hold what is *recorded* — a stroke happened, its points
 * are whole numbers, clearing empties it — and not where on the surface a point
 * landed, which no test here can see.
 */
export function describeSignature(renderer: PageRenderer): void {
  const { draw, settle } = pageOf(renderer)

  describe('signing by drawing', () => {
    test('a stroke is one stroke however many times the pointer moves', async () => {
      /*
       * Several moves, because one move hid a real bug: each move appended a new
       * stroke instead of extending the one in progress, so a signature drawn in
       * the playground came out as forty strokes of one point each. Two of these
       * cases passed the whole time — a stroke made of a single move is the one
       * shape the defect could not show up in.
       */
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 10, clientY: 10 }))
      for (let step = 0; step < 12; step += 1) {
        await settle(() => fireEvent.pointerMove(surface(), { clientX: 10 + step * 4, clientY: 15 + step }))
      }
      await settle(() => fireEvent.pointerUp(surface()))

      expect(answer(engine).drawn).toHaveLength(1)
      expect((answer(engine).drawn as number[][][])[0]).toHaveLength(13)
    })

    test('a stroke is recorded as points, not as a picture', async () => {
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 10, clientY: 10 }))
      let drawn: number[][][] = []
      await settle(() => {
        fireEvent.pointerMove(surface(), { clientX: 20, clientY: 15 })
        // Read before anything is waited for: a mark stored a moment later is not in the form of somebody who signs and
        // presses Submit at once.
        drawn = answer(engine).drawn as number[][][]
      })
      await settle(() => fireEvent.pointerUp(surface()))

      expect(drawn).toHaveLength(1)
      expect(drawn[0]?.length).toBeGreaterThan(1)
      // Whole numbers: a submission is bound to a canonical hash, and that hash
      // must not depend on how a browser rounded a pointer event.
      for (const [x, y] of drawn[0] ?? []) {
        expect(Number.isInteger(x)).toBe(true)
        expect(Number.isInteger(y)).toBe(true)
      }
    })

    test('moving with no button down draws nothing', async () => {
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerMove(surface(), { clientX: 30, clientY: 30 }))

      expect(answer(engine).drawn).toBeUndefined()
    })

    test('two strokes are two strokes, so a lifted pen is a gap', async () => {
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 2, clientY: 2 }))
      await settle(() => fireEvent.pointerUp(surface()))
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 8, clientY: 8 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 9, clientY: 9 }))
      await settle(() => fireEvent.pointerUp(surface()))

      expect(answer(engine).drawn).toHaveLength(2)
    })

    test('clearing it empties the answer rather than leaving an empty mark', async () => {
      const engine = await draw(schema)
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 2, clientY: 2 }))
      await settle(() => fireEvent.pointerUp(surface()))

      await settle(() => fireEvent.click(screen.getByRole('button', { name: /clear/i })))

      // `null`, not `{ drawn: [] }`: an empty mark presented as an answer is what
      // makes a required signature satisfiable by signing nothing.
      expect((engine.value() as Record<string, unknown>).mark ?? null).toBeNull()
    })
  })

  describe('signing by typing, which is the keyboard route', () => {
    test('the name is the answer, and it replaces the mark', async () => {
      const user = userEvent.setup()
      const engine = await draw(schema)
      // A mark first, since there is nothing to replace without one: an answer with both is refused when it is sent, and
      // the person has no way to see why.
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 2, clientY: 2 }))
      await settle(() => fireEvent.pointerUp(surface()))
      expect(answer(engine).drawn).toBeDefined()

      await user.type(screen.getByRole('textbox', { name: /type your name/i }), 'Mara')

      expect(answer(engine)).toEqual({ typed: 'Mara' })
    })

    test('drawing after typing replaces the name, so the two never both exist', async () => {
      const engine = await draw(schema)
      await userEvent.type(screen.getByRole('textbox', { name: /type your name/i }), 'Mara')

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 2, clientY: 2 }))
      await settle(() => fireEvent.pointerUp(surface()))

      // A reader choosing which of the two to show is a signed document that
      // renders differently depending on the choice.
      expect(answer(engine).typed).toBeUndefined()
      expect(answer(engine).drawn).toBeDefined()
    })

    test('is reachable with the keyboard alone, which drawing can never be', async () => {
      const user = userEvent.setup()
      await draw(schema)

      // Every control in the field, in tab order, without touching a pointer.
      await user.tab()
      const reached: string[] = []
      for (let step = 0; step < 4; step += 1) {
        const active = document.activeElement
        if (active !== null && active !== document.body) reached.push(active.tagName.toLowerCase())
        await user.tab()
      }

      expect(reached).toContain('input')
    })
  })

  describe('what the field says it is', () => {
    test('the surface is named, and is not a control that claims to take text', async () => {
      await draw(schema)

      // An unlabelled drawing area is an unlabelled control. `img` with a name is
      // what a non-interactive graphic is, and the interactive parts beside it —
      // the box and the button — are the things that take input.
      expect(surface()).toBeTruthy()
      expect(surface().tagName.toLowerCase()).toBe('svg')
    })

    test('every part a theme has to dress carries its name', async () => {
      await draw(schema)

      const parts = [...document.querySelectorAll('[data-formancy-part]')].map((element) => element.getAttribute('data-formancy-part'))
      expect(parts).toContain('signature')
      expect(parts).toContain('signature-surface')
      expect(parts).toContain('signature-typed')
      expect(parts).toContain('signature-clear')
    })
  })

  describe('what happens after the pen lifts', () => {
    /*
     * Reported from the built playground: *"the signature in the playground is
     * cleared after signing"*. Measured there before a line was changed — one
     * stroke on screen after the mouse button came up, and NONE after the pointer
     * moved off the box.
     *
     * `pointerleave` was wired to the same handler as `pointerup`, which is right
     * for a pen that leaves the surface mid-stroke and wrong for one that has
     * already lifted: with nothing in progress the handler fell through to
     * `commit(before)`, and `before` is the strokes from before the LAST one. With
     * one stroke drawn that is nothing at all, so the answer went back to null.
     *
     * Every case already here moved the pointer and lifted it, which is the one
     * sequence that cannot show this. What a person does next is move their hand
     * away.
     */
    const drawOneStroke = async (): Promise<void> => {
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 10, clientY: 10 }))
      for (let step = 0; step < 12; step += 1) {
        await settle(() => fireEvent.pointerMove(surface(), { clientX: 10 + step * 4, clientY: 15 + step }))
      }
      await settle(() => fireEvent.pointerUp(surface()))
    }

    test('the mark survives the pointer leaving the surface afterwards', async () => {
      const engine = await draw(schema)

      await drawOneStroke()
      // The hand moves away. Nothing is in progress, so nothing should change.
      await settle(() => fireEvent.pointerLeave(surface()))

      expect(answer(engine).drawn).toHaveLength(1)
    })

    test('and survives it happening twice, because a mouse can re-enter and leave', async () => {
      const engine = await draw(schema)

      await drawOneStroke()
      await settle(() => fireEvent.pointerLeave(surface()))
      await settle(() => fireEvent.pointerEnter(surface()))
      await settle(() => fireEvent.pointerLeave(surface()))

      expect(answer(engine).drawn).toHaveLength(1)
    })

    test('while a pen that leaves mid-stroke still ends the stroke it was drawing', async () => {
      // The reason `pointerleave` is wired up at all, and it must keep working: a
      // pointer that goes past the edge with the button down never sends
      // `pointerup` to this element, and without this the next press would append
      // to a stroke from a minute ago.
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 30, clientY: 30 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 60, clientY: 60 }))
      await settle(() => fireEvent.pointerLeave(surface()))

      // Then a second stroke, which must be a second stroke rather than a
      // continuation of the first.
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 90, clientY: 10 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 120, clientY: 20 }))
      await settle(() => fireEvent.pointerUp(surface()))

      expect(answer(engine).drawn).toHaveLength(2)
    })

    test('and a tap that leaves without moving still counts as nothing', async () => {
      // One point is a tap, not a stroke. The guard added for the bug above must
      // not have taken this with it: a tap on the way past is not signing.
      const engine = await draw(schema)

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 5, clientY: 5 }))
      await settle(() => fireEvent.pointerLeave(surface()))

      expect(answer(engine).drawn).toBeUndefined()
    })
  })

  describe('signing with a finger, which is how most people will', () => {
    /*
     * Reported from an iPad: the control is unusable because the page scrolls
     * while you sign.
     *
     * A touch drag on a drawing surface is ambiguous — it could be a signature or
     * it could be a pan — and `touch-action` is how an element says which. Without
     * it the browser resolves the ambiguity in favour of scrolling, and it resolves
     * it in the compositor BEFORE the first event reaches this code, so no handler
     * can take it back.
     *
     * **It was only in the themes, and that is the bug.** All four set
     * `touch-action: none` on the surface, so drawing worked everywhere the demo
     * was looked at and nowhere else. Measured in Chromium with the attribute
     * removed from the host: `auto` on the surface, inside a pane whose overflow
     * is `auto` — a finger pans the pane instead of signing. The renderers ship no
     * CSS by design, so anything the control needs in order to *work* has to come
     * from the control.
     */
    test('declares that a drag on the surface is a signature, not a scroll', async () => {
      await draw(schema)
      const surface = screen.getByRole('img', { name: 'Sign here' })

      expect(surface.style.touchAction, 'the surface lets the browser treat a touch drag as a pan').toBe('none')
    })

    test('and declares it through the CSSOM, which a page with no inline styles still lets through', async () => {
      /*
       * A `style` written as an attribute is refused by a content security policy whose `style-src` has no
       * 'unsafe-inline': the surface is `auto` again, on exactly the pages the safety analysis says need no
       * configuration (C4). Seen in Chromium on 5 November 2026 in the Angular renderer, the playground served under
       * such a policy. Both read back the same through `style`, so the case above cannot tell them apart.
       */
      const setAttribute = vi.spyOn(Element.prototype, 'setAttribute')
      await draw(schema)

      expect(
        setAttribute.mock.calls.filter(([name]) => name.toLowerCase() === 'style'),
        'a style written as an attribute',
      ).toEqual([])
    })

    test('and prevents the pan itself, for a browser that did not honour that', async () => {
      /*
       * The belt behind the braces, and the reason for it is honest: the device
       * this was reported on cannot be driven from here, and `touch-action` was
       * already doing its job in the one browser that can be. If it is honoured,
       * these events are not cancelable and this costs nothing; if it is not,
       * this is the only thing left that stops the scroll.
       *
       * Registered by hand rather than with `onTouchMove`, because React attaches
       * `touchstart` and `touchmove` at the root as **passive** listeners, where
       * `preventDefault` is ignored and logs a warning. A passive handler here
       * would look exactly like a fix and do nothing.
       */
      await draw(schema)
      const surface = screen.getByRole('img', { name: 'Sign here' })

      const move = new Event('touchmove', { bubbles: true, cancelable: true })
      surface.dispatchEvent(move)

      expect(move.defaultPrevented, 'a touchmove on the surface was left to scroll the page').toBe(true)
    })

    test('and leaves a touch outside the surface alone, so the form can still be scrolled', async () => {
      // The whole form must stay scrollable with a finger. Cancelling touches
      // anywhere but the surface would trap the page, which is a worse bug than
      // the one being fixed and the obvious way to overshoot it.
      await draw(schema)

      const move = new Event('touchmove', { bubbles: true, cancelable: true })
      screen.getByRole('textbox', { name: 'Sign here: type your name' }).dispatchEvent(move)

      expect(move.defaultPrevented, 'touches away from the surface are being cancelled too').toBe(false)
    })
  })

  /**
   * A rule's `disabled` keeps the answer, and nothing but the control holds it: the engine takes
   * a value set on a disabled field. The box and Clear are form controls and are disabled with
   * the field; the surface is not one, so its own handlers refuse. Before, all three took input
   * under the rule — a stroke stored `{ drawn: … }` over a typed name, and Clear erased it — in
   * both renderers (B6a, 0210).
   */
  describe('a signature a rule disables', () => {
    const lockable: FormSchema = {
      ...schema,
      model: { fields: [...schema.model.fields, { key: 'locked', type: 'checkbox', label: 'Locked' }] },
      logic: { rules: [{ target: 'mark', kind: 'disabled', cel: 'locked == true' }] },
    }

    const mountLockable = (initialValue: Record<string, unknown>): Promise<FormEngine> => draw(lockable, { initialValue })

    test('takes no stroke, no typing and no Clear, and keeps the name it was signed with', async () => {
      const engine = await mountLockable({ mark: { typed: 'Ann' }, locked: true })

      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 20, clientY: 20 }))
      await settle(() => fireEvent.pointerUp(surface()))
      // As a person presses it. An event sent to a button that is disabled is a thing no browser does.
      await userEvent.click(screen.getByRole('button', { name: /clear/i }))

      expect(answer(engine)).toEqual({ typed: 'Ann' })
      expect(surface().getAttribute('aria-disabled')).toBe('true')
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: /type your name/i }).disabled).toBe(true)
      expect(screen.getByRole<HTMLButtonElement>('button', { name: /clear/i }).disabled).toBe(true)
    })

    test('disabled mid-stroke, takes no more of the stroke than it had', async () => {
      // A rule can land while the pen is down — another answer computed, a host setting one. What
      // was drawn before it landed is the answer the rule keeps; the rest of the stroke is not.
      const engine = await mountLockable({ locked: false })
      await settle(() => fireEvent.pointerDown(surface(), { clientX: 1, clientY: 1 }))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 5, clientY: 5 }))
      const kept = answer(engine)
      expect(kept).toEqual({
        drawn: [
          [
            [1, 1],
            [5, 5],
          ],
        ],
      })

      await settle(() => engine.setValue(['locked'], true))
      await settle(() => fireEvent.pointerMove(surface(), { clientX: 30, clientY: 30 }))
      await settle(() => fireEvent.pointerUp(surface()))

      expect(answer(engine)).toEqual(kept)
    })
  })

  /**
   * The box a name is typed into is the signature's control: it carries the field's control id, and
   * the label points at it (0186). It carried nothing else of the field's, so the field's error was
   * not read with it, a required signature did not say so on it, and its name was *Type your name*
   * under a visible label *Sign here* that the name did not contain — WCAG 2.5.3, Label in Name,
   * which no axe rule reports (hazard D4, 0212).
   */
  describe('the box a name is typed into', () => {
    test('is named after the field, the visible label first', async () => {
      await draw(schema)

      expect(screen.getByRole('textbox', { name: 'Sign here: type your name' })).toBeTruthy()
    })

    test('required and sent empty, says it is required and invalid, and is described by the error', async () => {
      const engine = await draw({ ...schema, model: { fields: [{ ...schema.model.fields[0]!, required: true }] } })
      await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
      const box = screen.getByRole('textbox', { name: /type your name/i })
      const error = document.getElementById(engine.getFieldSnapshot(['mark']).props.error.id)

      expect(box.getAttribute('aria-required')).toBe('true')
      expect(box.getAttribute('aria-invalid')).toBe('true')
      expect(error?.textContent).toBeTruthy()
      expect((box.getAttribute('aria-describedby') ?? '').split(/\s+/)).toContain(error?.id)
    })
  })
}
