import { cleanup, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

import { FormancyForm, FormancyProvider, OptionsSourcesProvider } from './index.js'
import type { OptionsSources } from './index.js'

afterEach(cleanup)

const CLOCK = { now: () => 0, today: () => '2026-09-27', random: () => 0.5 }

/**
 * A source asked for a name under React's StrictMode, which runs every effect, takes it back and runs it again. What a sourced
 * control does in any renderer is in `packages/renderer-suite/src/behaviours/options-source.ts`.
 */
const schema: FormSchema = {
  specVersion: '2',
  id: 'sourced',
  title: 'Sourced',
  model: { fields: [{ key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' }] },
}

describe('asking for a name while what it names changes', () => {
  // The storm the guard above is written against, by another road. A value whose request is aborted
  // before it answers is asked again — StrictMode's rehearsal aborts the first — and a source need not
  // honour the abort: its late answer named nothing, still set a new map of names, and the new map ran
  // the naming again, whose own request it found unanswered, aborted and asked again. With the value
  // changed while the first request was out, that turned for as long as the form was open: 38 requests
  // in two seconds, still climbing, measured on a list of ticks in review. Real timers, and a source
  // that answers late, ignores its signal and names nothing, under StrictMode and without it.
  //
  // Rendered as a browser renders, by React's own scheduler: inside `act`, every update waits for the
  // scope to end, and the turn, a round trip at a time, never shows within it.
  const reactAct = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined }
  let wasAct: boolean | undefined
  beforeEach(() => {
    wasAct = reactAct.IS_REACT_ACT_ENVIRONMENT
    reactAct.IS_REACT_ACT_ENVIRONMENT = false
  })
  afterEach(() => {
    reactAct.IS_REACT_ACT_ENVIRONMENT = wasAct
  })
  const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

  for (const strict of [false, true]) {
    test(`asks a bounded number of times ${strict ? 'under' : 'outside'} StrictMode`, async () => {
      const labels: string[][] = []
      const sources: OptionsSources = {
        cantons: {
          debounceMs: 0,
          resolve: (request) => {
            if (request.kind === 'labels') labels.push([...request.values])
            return new Promise((resolve) => setTimeout(() => resolve([]), 100))
          },
        },
      }
      const engine = createFormEngine({ schema, capabilities: CLOCK, initialValue: { canton: 'XX' } })
      const tree = (
        <FormancyProvider engine={engine}>
          <OptionsSourcesProvider value={sources}>
            <FormancyForm onSubmit={() => undefined} />
          </OptionsSourcesProvider>
        </FormancyProvider>
      )
      render(strict ? <StrictMode>{tree}</StrictMode> : tree)
      await pause(50)
      engine.setValue(['canton'], 'YY')
      // Ten of the source's round trips, time for the turn to show if it were going to.
      await pause(1_000)

      // Each value once, and under StrictMode the first once more, after the rehearsal aborted it.
      expect(labels).toEqual(strict ? [['XX'], ['XX'], ['YY']] : [['XX'], ['YY']])
    })
  }

  // The request StrictMode's rehearsal took back still answers, from a source that ignores its
  // signal, and here after the one asked in its place: read, its older name replaced the newer one.
  test('says the name its own request gave, not one a request it took back gives later', async () => {
    const names = ['Zurich, as it was', 'Zürich']
    const latencies = [150, 20]
    let count = 0
    const sources: OptionsSources = {
      cantons: {
        debounceMs: 0,
        resolve: (request) => {
          if (request.kind !== 'labels') return Promise.resolve([])
          const index = count++
          return new Promise((resolve) => setTimeout(() => resolve([{ value: 'ZH', label: names[index] ?? 'Zürich' }]), latencies[index] ?? 20))
        },
      },
    }
    const engine = createFormEngine({ schema, capabilities: CLOCK, initialValue: { canton: 'ZH' }, readOnly: true })
    render(
      <StrictMode>
        <FormancyProvider engine={engine}>
          <OptionsSourcesProvider value={sources}>
            <FormancyForm onSubmit={() => undefined} />
          </OptionsSourcesProvider>
        </FormancyProvider>
      </StrictMode>,
    )
    await pause(400)

    expect(count).toBe(2)
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Canton' }).value).toBe('Zürich')
  })
})
