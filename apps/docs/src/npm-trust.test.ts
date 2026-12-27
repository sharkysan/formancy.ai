import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { publishable, repo } from '../../../scripts/pack.mjs'
import { type Ask, refusals } from '../../../scripts/trust.mjs'

/**
 * Whether npm takes a release's own identity is asked for every package, beside the gates
 * ([0318](../../../docs/decisions/0318-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
 *
 * Only a tag's run can ask GitHub and npm. Held here on answers made up in this file: what is asked, of whom, and what is said of each
 * answer. npm answered a yes as here at formancy.ai-health's 0.3.0, published this way on 26 December 2026.
 */
const ENV = { ACTIONS_ID_TOKEN_REQUEST_URL: 'https://identity.invalid/token?api-version=2', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-credential' }

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status })

interface Asked {
  readonly url: string
  readonly method: string
  readonly authorization: string | undefined
}

/** GitHub and npm as one function: `npm(name)` answers an exchange, and `asked` keeps every request. */
function services(
  npm: (name: string) => Response,
  github = (nth: number): Response => json(200, { value: `identity-${String(nth)}` }),
): { ask: Ask; asked: Asked[] } {
  const asked: Asked[] = []
  const ask: Ask = async (url, { method, headers }) => {
    asked.push({ url: String(url), method, authorization: headers['authorization'] })
    const exchange = /^https:\/\/registry\.npmjs\.org\/-\/npm\/v1\/oidc\/token\/exchange\/package\/(.+)$/.exec(String(url))
    return Promise.resolve(exchange === null ? github(asked.filter((each) => each.url.startsWith('https://identity.invalid/')).length) : npm(exchange[1]!))
  }
  return { ask, asked }
}

describe('what npm is asked before a release', () => {
  test('is what a publish asks: an identity addressed to npm, and to take it, once for each package', async () => {
    // Asked otherwise it would answer for a publish that never happens. A new identity each time, in case npm takes one once.
    const { ask, asked } = services(() => json(201, { token: 'short-lived' }))
    expect(await refusals(['@formancy/core', '@formancy/react'], ENV, ask)).toEqual([])
    const identity = {
      url: 'https://identity.invalid/token?api-version=2&audience=npm%3Aregistry.npmjs.org',
      method: 'GET',
      authorization: 'Bearer request-credential',
    }
    const exchange = 'https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/'
    expect(asked).toEqual([
      identity,
      { url: `${exchange}@formancy%2fcore`, method: 'POST', authorization: 'Bearer identity-1' },
      identity,
      { url: `${exchange}@formancy%2freact`, method: 'POST', authorization: 'Bearer identity-2' },
    ])
  })

  test('names every package it refuses, and what it said', async () => {
    // A release publishes one after another. The one left out is found by its own publish, with those before it out for good.
    const { ask } = services((name) => (name.endsWith('core') ? json(201, { token: 'short-lived' }) : json(404, { message: 'package\nnot found' })))
    expect(await refusals(['@formancy/react', '@formancy/core', '@formancy/vue'], ENV, ask)).toEqual([
      '@formancy/react: npm answered 404, package not found',
      '@formancy/vue: npm answered 404, package not found',
    ])
  })

  test('is a yes only where a credential comes back', async () => {
    const answers: (() => Response)[] = [
      () => new Response('<html>', { status: 200 }),
      () => json(201, {}),
      () => json(403, { token: 'short-lived' }),
      () => {
        throw new Error('socket hang up')
      },
    ]
    for (const answer of answers) expect(await refusals(['@formancy/core'], ENV, services(answer).ask)).toHaveLength(1)
  })

  test('is not asked where GitHub gives the job no identity, and that is what is said', async () => {
    const { ask, asked } = services(() => json(201, { token: 'short-lived' }))
    expect(await refusals(['@formancy/core'], {}, ask)).toEqual(['@formancy/core: this job may ask GitHub for no identity, which takes id-token: write'])
    expect(asked).toEqual([])
    const refusing = services(
      () => json(201, { token: 'short-lived' }),
      () => json(403, {}),
    )
    expect(await refusals(['@formancy/core'], ENV, refusing.ask)).toEqual(['@formancy/core: GitHub gave this job no identity, answering 403'])
    expect(refusing.asked).toHaveLength(1)
  })

  test('leaves no credential in what is said, whatever comes back', async () => {
    // The log of a public repository is public, and what npm hands back can publish for as long as it lasts.
    const { ask } = services((name) => (name.endsWith('core') ? json(201, { token: 'short-lived' }) : json(400, { token: 'short-lived' })))
    expect((await refusals(['@formancy/core', '@formancy/react'], ENV, ask)).join('\n')).not.toMatch(/short-lived|identity-\d|request-credential/)
    // Node quotes a header it will not send, the credential in it.
    const quoting = services(() => {
      throw new TypeError('Headers.append: "Bearer identity-1" is an invalid header value.')
    })
    expect(await refusals(['@formancy/core'], ENV, quoting.ask)).toEqual(['@formancy/core: no answer, TypeError'])
  })
})

describe('scripts/trust.mjs, run', () => {
  const run = (...args: string[]): { status: number | null; stdout: string } => {
    const { ACTIONS_ID_TOKEN_REQUEST_URL: _address, ACTIONS_ID_TOKEN_REQUEST_TOKEN: _credential, ...env } = process.env
    return spawnSync(process.execPath, [join(repo, 'scripts', 'trust.mjs'), ...args], { encoding: 'utf8', env })
  }

  test('warns of a no while a token stands in, and fails without one', () => {
    const names = publishable().map(({ name }) => name)
    expect(names).toContain('@formancy/vue')
    const standing = run('--token-stands-in')
    expect(standing.status).toBe(0)
    expect([...standing.stdout.matchAll(/^::warning::(\S+): /gm)].map((match) => match[1])).toEqual(names)
    const alone = run()
    expect(alone.status).toBe(1)
    expect([...alone.stdout.matchAll(/^::error::(\S+): /gm)].map((match) => match[1])).toEqual(names)
  })
})

describe('the command in RELEASING.md that has npm trust the workflow', () => {
  test('names every package a release publishes, and the workflow and the environment that publish', () => {
    // npm checks none of it when it is set. One left out is refused by the release that comes.
    const blocks = [...readFileSync(join(repo, 'RELEASING.md'), 'utf8').matchAll(/^```bash\n([\s\S]*?)^```$/gm)]
      .map((match) => match[1]!)
      .filter((code) => code.includes('npm trust github'))
    expect(blocks).toHaveLength(1)
    const listed = /for name in ([\s\S]+?); do$/m.exec(blocks[0]!)?.[1]?.split(/[\s\\]+/)
    expect(listed?.map((name) => `@formancy/${name}`).sort()).toEqual(
      publishable()
        .map(({ name }) => name)
        .sort(),
    )
    // The job that publishes names this environment, in this file: npm-token-environment.test and workflow-actions.test.
    expect(blocks[0]).toContain('npm trust github "@formancy/${name}" --file release.yml --repo sharkysan/formancy.ai --env npm --allow-publish')
  })
})
