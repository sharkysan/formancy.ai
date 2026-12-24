import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createMemoryStorage } from '@formancy/server-core'
import { adminDirectoryFrom } from './admin-settings.js'
import { createApp } from './app.js'

/**
 * The admin, served by the server it talks to (0291).
 *
 * It holds a session that can publish forms and read every answer, on the origin anybody may send
 * a form to, so what is asked here is mostly what it must not do.
 */
let directory = ''

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'formancy-admin-'))
  mkdirSync(join(directory, 'assets'))
  mkdirSync(join(directory, 'monaco', 'vs'), { recursive: true })
  writeFileSync(join(directory, 'index.html'), '<!doctype html><title>admin</title>')
  writeFileSync(join(directory, 'favicon.svg'), '<svg/>')
  writeFileSync(join(directory, 'assets', 'index-abc123.js'), 'export {}')
  writeFileSync(join(directory, 'monaco', 'vs', 'loader.js'), '/* loader */')
  writeFileSync(join(directory, 'monaco', 'vs', 'codicon.ttf'), 'face')
})

afterEach(() => {
  rmSync(directory, { recursive: true })
})

const serving = (adminDirectory: string | undefined = directory) =>
  createApp(createMemoryStorage(), { authSecret: 'x'.repeat(32), ...(adminDirectory === undefined ? {} : { adminDirectory }) })

describe('the admin on the server', () => {
  test('answers at /admin/, and each of its files by its own type', async () => {
    const app = await serving()
    const typeOf = async (url: string): Promise<[number, unknown]> => {
      const answer = await app.inject({ url })
      return [answer.statusCode, answer.headers['content-type']]
    }

    expect(await typeOf('/admin/')).toEqual([200, 'text/html; charset=utf-8'])
    expect(await typeOf('/admin/assets/index-abc123.js')).toEqual([200, 'text/javascript; charset=utf-8'])
    expect(await typeOf('/admin/favicon.svg')).toEqual([200, 'image/svg+xml'])
    expect(await typeOf('/admin/monaco/vs/codicon.ttf')).toEqual([200, 'font/ttf'])
  })

  // Somebody types the address without its slash, and the page's relative addresses need it. Said
  // relatively too: a proxy may serve this server under a path it does not know.
  test('sends /admin on to /admin/, wherever a proxy put it', async () => {
    const answer = await (await serving()).inject({ url: '/admin' })
    expect([answer.statusCode, answer.headers['location']]).toEqual([308, 'admin/'])
  })

  test('serves its own files and nothing beside them', async () => {
    writeFileSync(join(directory, '..', 'formancy-secret.txt'), 'secret')
    const app = await serving()

    for (const url of [
      '/admin/nothing.js',
      '/admin/../package.json',
      '/admin/..%2fformancy-secret.txt',
      '/admin/%2e%2e/formancy-secret.txt',
      '/admin/assets/..%5c..%5cformancy-secret.txt',
      '/admin/assets',
      '/admin/constructor',
    ]) {
      expect((await app.inject({ url })).statusCode, url).toBe(404)
    }
    rmSync(join(directory, '..', 'formancy-secret.txt'))
  })

  /*
   * The whole of it, so that a source added to any line is a change somebody reads here. No inline
   * script and no `eval`: what a form says can be markup, and never runs on this page. The styles, the
   * `data:` face and the `blob:` workers are Monaco's, and a form's own pictures may be on any site.
   */
  test('may run its own scripts and talk to its own server, and cannot be framed', async () => {
    const answer = await (await serving()).inject({ url: '/admin/' })
    expect(String(answer.headers['content-security-policy']).split('; ').sort()).toEqual([
      "base-uri 'none'",
      "connect-src 'self'",
      "default-src 'none'",
      "font-src 'self' data:",
      "form-action 'none'",
      "frame-ancestors 'none'",
      "img-src 'self' data: https:",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "worker-src 'self' blob:",
    ])
    expect(answer.headers['x-content-type-options']).toBe('nosniff')
    expect(answer.headers['referrer-policy']).toBe('no-referrer')
    expect(answer.headers['cross-origin-opener-policy']).toBe('same-origin')
  })

  // `script-src 'self'` is the whole of this server and not the admin's files alone, so nothing else it
  // answers may be taken for a script by a browser that looks at what is in it.
  test('and no other answer of this server is guessed at', async () => {
    const app = await serving()
    for (const url of ['/health', '/forms', '/f/nothing', '/nowhere']) {
      expect((await app.inject({ url })).headers['x-content-type-options'], url).toBe('nosniff')
    }
  })

  // An update replaces the container behind an open tab. The page has to be asked for again, or it
  // names scripts that are gone; what a build names by its content never changes.
  test('is asked for again after an update, and its hashed files are kept', async () => {
    const app = await serving()
    const page = await app.inject({ url: '/admin/' })
    const script = await app.inject({ url: '/admin/assets/index-abc123.js' })

    expect(page.headers['cache-control']).toBe('no-cache')
    expect(script.headers['cache-control']).toBe('public, max-age=31536000, immutable')

    const again = await app.inject({ url: '/admin/', headers: { 'if-none-match': String(page.headers['etag']) } })
    expect([again.statusCode, again.body]).toEqual([304, ''])
  })

  // A proxy that compresses the page marks its tag weak, and one in front of several may send a list.
  // Compared letter for letter, everything was sent again on every visit through one.
  test('is not sent again to a reader whose tag a proxy has marked weak, or who holds several', async () => {
    const app = await serving()
    const tag = String((await app.inject({ url: '/admin/' })).headers['etag'])
    for (const held of [`W/${tag}`, `"another", ${tag}`, `"another",W/${tag}`, '*']) {
      expect((await app.inject({ url: '/admin/', headers: { 'if-none-match': held } })).statusCode, held).toBe(304)
    }
    for (const held of ['"another"', tag.slice(0, -2), `${tag.slice(0, -1)}x"`]) {
      expect((await app.inject({ url: '/admin/', headers: { 'if-none-match': held } })).statusCode, held).toBe(200)
    }
  })

  // The headers were on the reply before the file was open. One read that failed was then kept for a
  // year as the script, and that browser drew an empty page from then on, reloaded or not.
  test('a file that cannot be read is an error nobody keeps', async () => {
    const app = await serving()
    rmSync(join(directory, 'assets', 'index-abc123.js'))
    const answer = await app.inject({ url: '/admin/assets/index-abc123.js' })
    expect(answer.statusCode).toBe(500)
    expect(answer.headers['cache-control']).toBeUndefined()
    expect(answer.headers['etag']).toBeUndefined()
  })

  test('is not there where nobody asked for it, and the rest of the server is as it was', async () => {
    const app = await createApp(createMemoryStorage(), { authSecret: 'x'.repeat(32) })
    expect((await app.inject({ url: '/admin/' })).statusCode).toBe(404)
    expect((await app.inject({ url: '/forms' })).statusCode).toBe(401)
  })

  test('a directory without the admin in it stops the server, rather than answering 404 for good', async () => {
    rmSync(join(directory, 'index.html'))
    await expect(serving()).rejects.toThrow(/index\.html/)
  })
})

describe('FORMANCY_ADMIN', () => {
  const beside = () => directory

  test('unset, serves the admin that came with the server, and none where none came', () => {
    expect(adminDirectoryFrom({}, beside())).toBe(directory)
    expect(adminDirectoryFrom({ FORMANCY_ADMIN: '' }, beside())).toBe(directory)
    expect(adminDirectoryFrom({}, join(directory, 'nowhere'))).toBeUndefined()
  })

  test('on, does the same, and stops a server that has none to serve', () => {
    expect(adminDirectoryFrom({ FORMANCY_ADMIN: 'on' }, beside())).toBe(directory)
    expect(() => adminDirectoryFrom({ FORMANCY_ADMIN: 'on' }, join(directory, 'nowhere'))).toThrow(/no admin/)
  })

  test('off, serves none', () => {
    expect(adminDirectoryFrom({ FORMANCY_ADMIN: 'off' }, beside())).toBeUndefined()
  })

  // "false" and "no" read as off to whoever wrote them, and would have left it on.
  test('anything else stops the server', () => {
    for (const value of ['false', 'no', '0', 'OFF']) expect(() => adminDirectoryFrom({ FORMANCY_ADMIN: value }, beside()), value).toThrow(/FORMANCY_ADMIN/)
  })
})
