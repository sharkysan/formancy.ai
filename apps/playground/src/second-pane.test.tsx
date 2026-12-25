import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createFormEngine } from '@formancy/core'
import { SecondPane } from './second-pane.js'
import type { SecondRenderer } from './second-renderers.js'

afterEach(cleanup)

const engine = createFormEngine({ schema: { specVersion: '1', id: 'f', title: 'F', model: { fields: [] } } })
const show = (drawnBy: SecondRenderer) =>
  render(
    <SecondPane
      engine={engine}
      theme="blueprint"
      density={undefined}
      drawnBy={drawnBy}
      onDrawnBy={() => undefined}
      heading={null}
      onUsed={() => undefined}
      onDrawn={() => undefined}
    />,
  )

test('says that a renderer is being fetched for as long as it is, and nothing once its form is there', async () => {
  // A white strip and no word: on a slow line that is a form that failed.
  let arrive = (): void => undefined
  show({ name: 'Vue', mount: () => new Promise((resolve) => (arrive = () => resolve(() => undefined))) })
  expect(screen.getByText('Loading Vue…').getAttribute('role')).toBe('status')
  arrive()
  await waitFor(() => expect(screen.queryByText('Loading Vue…')).toBeNull())
})

test('offers another try where one did not arrive', async () => {
  // Pressing Vue again was the one thing to do, and did nothing, since Vue was chosen already.
  let tries = 0
  show({
    name: 'Vue',
    mount: () => {
      tries += 1
      return tries === 1 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve(() => undefined)
    },
  })
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('Vue’s form could not be drawn.')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(tries).toBe(2)
})
