import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createFormEngine } from '@formancy/core'
import { DrawnForm } from './drawn-form.js'
import type { Renderer } from './renderers.js'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const engineOf = () => createFormEngine({ schema: { specVersion: '1', id: 'f', title: 'F', model: { fields: [] } } })
const engine = engineOf()
const drawn = (drawnBy: Renderer, over = engine) => (
  <DrawnForm engine={over} opening="one" drawnBy={drawnBy} theme="blueprint" density={undefined} overrides={{}} onSheet={() => undefined} />
)
const sheet = () => document.querySelector<HTMLFormElement>('.sheet')!

test('says that a renderer is being fetched for as long as it is, and nothing once its form is there', async () => {
  // A white strip and no word: on a slow line that is a form that failed.
  let arrive = (): void => undefined
  render(drawn({ name: 'Vue', mount: () => new Promise((resolve) => (arrive = () => resolve(() => undefined))) }))
  expect(screen.getByText('Loading Vue…').closest('[role="status"]')).not.toBeNull()
  arrive()
  await waitFor(() => expect(screen.queryByText('Loading Vue…')).toBeNull())
})

test('is as high as the form it takes the place of until it is drawn, and then as high as it is', async () => {
  // An empty pane scrolls to its top, and whoever changed the renderer in the middle of the form had to look for their place. So it did
  // where the page opened the form again: in another language, or with each letter in the builder.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(3_700)
  const arrivals: Array<() => void> = []
  const Slow: Renderer = { name: 'Vue', mount: () => new Promise((resolve) => arrivals.push(() => resolve(() => undefined))) }
  const { rerender } = render(drawn({ name: 'React' }))
  rerender(drawn(Slow))
  expect(sheet().style.minHeight).toBe('3700px')
  arrivals[0]!()
  await waitFor(() => expect(sheet().style.minHeight).toBe(''))

  rerender(drawn(Slow, engineOf()))
  expect(sheet().style.minHeight).toBe('3700px')
  arrivals[1]!()
  await waitFor(() => expect(sheet().style.minHeight).toBe(''))
})

test('offers another try where one did not arrive', async () => {
  // Pressing Vue again was the one thing to do, and did nothing, since Vue was chosen already.
  let tries = 0
  render(
    drawn({
      name: 'Vue',
      mount: () => {
        tries += 1
        return tries === 1 ? Promise.reject(new Error('Failed to fetch')) : Promise.resolve(() => undefined)
      },
    }),
  )
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('Vue’s form could not be drawn.')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(tries).toBe(2)
})

test('takes down a form that arrives after somebody has gone on to another', async () => {
  // Fetched slowly, it would draw itself into a page that shows React's by then, and go on listening to the engine.
  let arrive = (): void => undefined
  let down = 0
  const { rerender } = render(drawn({ name: 'Vue', mount: () => new Promise((resolve) => (arrive = () => resolve(() => (down += 1)))) }))
  rerender(drawn({ name: 'React' }))
  arrive()
  await waitFor(() => expect(down).toBe(1))
  expect(document.querySelectorAll('.sheet')).toHaveLength(1)
})

test('takes down a form that was there, for another renderer and for another engine', async () => {
  // React takes the element away with what is in it, so the page looked right, and the application went on listening to the engine.
  let up = 0
  let down = 0
  const Counted: Renderer = {
    name: 'Angular',
    mount: () => {
      up += 1
      return Promise.resolve(() => void (down += 1))
    },
  }
  const { rerender } = render(drawn(Counted))
  await waitFor(() => expect(screen.queryByText('Loading Angular…')).toBeNull())
  rerender(drawn(Counted, engineOf()))
  await waitFor(() => expect([up, down]).toEqual([2, 1]))
  await waitFor(() => expect(screen.queryByText('Loading Angular…')).toBeNull())
  rerender(drawn({ name: 'React' }))
  expect([up, down]).toEqual([2, 2])
})
