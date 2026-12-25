import { afterEach, expect, test } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createFormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider } from '@formancy/react'
import { SentAnswers, useSentAnswers } from './sent-answers.js'

afterEach(cleanup)

const engineOf = () =>
  createFormEngine({ schema: { specVersion: '1', id: 'f', title: 'F', model: { fields: [{ key: 'name', type: 'text', label: 'Name', required: true }] } } })

function Pane({ engine }: { engine: ReturnType<typeof engineOf> }) {
  const { sent, onSubmit } = useSentAnswers(engine)
  return (
    <FormancyProvider engine={engine}>
      <FormancyForm onSubmit={onSubmit} />
      <SentAnswers answers={sent} />
    </FormancyProvider>
  )
}

test('what was submitted stands under the form until an answer changes', async () => {
  // There is no server on this page, so Submit did nothing one could see. And what is shown is what was sent, not what is typed since.
  const engine = engineOf()
  render(<Pane engine={engine} />)
  const said = screen.getByRole('status')

  await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(said.textContent).toBe('')

  await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Ada')
  await userEvent.click(screen.getByRole('button', { name: 'Submit' }))
  expect(said.textContent).toContain('"name": "Ada"')

  act(() => engine.setValue(['name'], 'Eve'))
  expect(said.textContent).toBe('')
})
