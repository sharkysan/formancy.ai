import { fireEvent, screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/** What a form draws of its model, before anything else is asked of it: a control for each question, by its name, and an answer from each. */
export function describeDrawnFields(renderer: PageRenderer): void {
  const { draw, enter, settle } = pageOf(renderer)

  const schema: FormSchema = {
    specVersion: '1',
    id: 'contact',
    title: 'Contact',
    model: {
      fields: [
        { key: 'email', type: 'text', required: true },
        { key: 'message', type: 'textarea' },
        { key: 'newsletter', type: 'checkbox' },
        { key: 'topic', type: 'text' },
      ],
    },
    logic: { rules: [{ target: 'topic', kind: 'visible', cel: 'newsletter == true' }] },
  }
  const labels = { email: 'Email', message: 'Message', newsletter: 'Newsletter', topic: 'Topic' }

  describe('a form as it is drawn', () => {
    test('has a control for every visible field, named by its label', async () => {
      // By the label's own `for`: text beside a box looks the same and names nothing.
      await draw(schema, { labels })

      expect(screen.getByLabelText('Email').tagName).toBe('INPUT')
      expect(screen.getByLabelText('Message').tagName).toBe('TEXTAREA')
      expect(screen.getByLabelText<HTMLInputElement>('Newsletter').type).toBe('checkbox')
    })

    test('has a hidden field nowhere in it, and has it once it is shown', async () => {
      // Out of the page and not merely out of sight, or a screen reader reads a question nobody is asked.
      await draw(schema, { labels })
      expect(screen.queryByLabelText('Topic')).toBeNull()

      await settle(() => fireEvent.click(screen.getByLabelText('Newsletter')))

      expect(screen.getByLabelText('Topic')).toBeTruthy()
    })

    test('names a field by its key where nobody gave it a label', async () => {
      // A box with no name at all is one nobody can find.
      await draw(schema)

      expect(screen.getByLabelText('email')).toBeTruthy()
    })

    test('hands what is typed to the engine', async () => {
      // A box that keeps its text to itself looks answered and is sent empty.
      const engine = await draw(schema, { labels })

      await enter(screen.getByLabelText('Email'), 'x@y.ch')

      expect(engine.getFieldSnapshot(['email']).value).toBe('x@y.ch')
    })

    test('answers a box ticked with true, and not with a text', async () => {
      // "on" is what a browser sends for one, and a rule that asks for `true` never meets it.
      const engine = await draw(schema, { labels })

      await settle(() => fireEvent.click(screen.getByLabelText('Newsletter')))

      expect(engine.getFieldSnapshot(['newsletter']).value).toBe(true)
    })

    test('says an error where its control points to it, once the field was sent empty', async () => {
      // An error drawn beside the control and not pointed to is one a screen reader does not say with the question.
      await draw(schema, { labels })
      expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBeNull()

      await settle(() => fireEvent.click(screen.getByRole('button', { name: 'Submit' })))

      const control = screen.getByLabelText('Email')
      const target = control.getAttribute('aria-describedby')
      expect(target).not.toBeNull()
      // Said, not coded (0191), and with nothing round it.
      expect(document.getElementById(target!)?.textContent).toBe('This question needs an answer.')
      expect(control.getAttribute('aria-invalid')).toBe('true')
    })
  })
}
