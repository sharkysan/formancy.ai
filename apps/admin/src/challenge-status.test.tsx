import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { App } from './app.js'
import { fetchChallengeStatus, setToken } from './api.js'

/**
 * Whether the proof-of-work challenge is on, as the admin shows it.
 *
 * An operator who cannot see it cannot tell a public form the puzzle defends
 * from one the rate limits defend alone. A server older than the route answers
 * `/challenge` some other way; reading any 200 as "on" would say the puzzle is
 * on when it is not.
 */
vi.mock('@monaco-editor/react', () => ({
  default: ({ value }: { value?: string }) => <textarea readOnly aria-label="Schema" value={value ?? ''} />,
}))

const forms = [{ path: 'contact', title: 'Contact us', version: 2, schemaHash: 'h2' }]

function serving(enabled: boolean | 'missing'): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      const body = url.endsWith('/forms')
        ? { forms }
        : url.endsWith('/model')
          ? { provider: null, model: null }
          : url.endsWith('/challenge')
            ? enabled === 'missing'
              ? { error: 'not_found' }
              : { enabled }
            : url.includes('/versions')
              ? { versions: [] }
              : url.includes('/submissions')
                ? { submissions: [] }
                : {
                    version: 2,
                    schemaHash: 'h2',
                    schema: {
                      specVersion: '1',
                      id: 'contact',
                      title: 'Contact us',
                      model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
                    },
                  }
      const status = url.endsWith('/challenge') && enabled === 'missing' ? 404 : 200
      return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
    }),
  )
}

beforeEach(() => {
  sessionStorage.clear()
  setToken('t_abc')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the admin', () => {
  test('says the proof-of-work challenge is on when the server says it is', async () => {
    serving(true)
    render(<App />)
    expect(await screen.findByText('Proof-of-work challenge: on')).toBeTruthy()
  })

  test('says the proof-of-work challenge is off when the server says it is', async () => {
    serving(false)
    render(<App />)
    expect(await screen.findByText('Proof-of-work challenge: off')).toBeTruthy()
  })

  test('says nothing of the challenge when the server has no such route', async () => {
    // A 404 is an older server, not "off". Showing off would tell an operator
    // a defence is missing when this admin cannot know.
    serving('missing')
    render(<App />)
    await screen.findByRole('button', { name: /Contact us/ })
    await waitFor(() => expect(screen.queryByText(/Proof-of-work challenge/)).toBeNull())
  })
})

describe('fetchChallengeStatus', () => {
  test('reads enabled from the server, and nothing from another answer', async () => {
    serving(true)
    expect(await fetchChallengeStatus()).toBe(true)
    serving(false)
    expect(await fetchChallengeStatus()).toBe(false)
    serving('missing')
    expect(await fetchChallengeStatus()).toBeUndefined()
  })
})
