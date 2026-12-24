import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { extname, join, relative, sep } from 'node:path'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { entityTag } from '../header-values.js'

/**
 * The admin, served by the server it talks to
 * ([0291](../../../../docs/decisions/0291-the-server-serves-the-admin.md)).
 *
 * Its files are listed once, as the server starts, and a request is looked up in that list: what
 * is not on it is a 404 whatever its address spells, so no address is ever made into a path.
 */

/** What an admin's build holds. A kind not named here stops the server rather than being guessed. */
const TYPES = {
  // Licence texts, and the declarations Monaco ships beside its languages: to read, not to run.
  '': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
} as const
type ContentType = (typeof TYPES)[keyof typeof TYPES]

/**
 * What the page may load and reach, beyond its own files as measured for the same editor on the
 * website (0234): Monaco writes styles as it draws, carries its icon face as a `data:` address and
 * starts its workers from `blob:` ones. A form's own pictures may come from any site, and are shown
 * in the preview as they will be to whoever fills the form in.
 *
 * No inline script and no `eval`. The page holds a session that can publish forms and read every
 * answer, and shows texts and answers that other people wrote.
 */
const ITS_OWN = "default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
const MONACO_AND_PICTURES = "style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; img-src 'self' data: https:"
const POLICY = `${ITS_OWN}; ${MONACO_AND_PICTURES}` as const

/**
 * Vite names what it puts in `assets/` by its content, so such a name never means anything else.
 * The page and the rest keep their names from one release to the next.
 */
type Kept = 'public, max-age=31536000, immutable' | 'no-cache'

interface AdminFile {
  readonly path: string
  readonly type: ContentType
  /** Of its bytes, taken once: a reader's copy is good for as long as the file is what it was. */
  readonly digest: string
  readonly cache: Kept
}

export async function adminRoutes(app: FastifyInstance, { directory }: { directory: string }): Promise<void> {
  const files = listed(directory)
  const page = files.get('index.html')
  if (page === undefined) throw new Error(`There is no index.html in ${directory}, so it holds no admin to serve.`)

  // Relative, as the page's own addresses are: a proxy may serve this server under a path of its own.
  app.get('/admin', (_request, reply) => reply.code(308).header('location', 'admin/').send())

  app.get('/admin/*', async (request, reply) => {
    const { '*': name } = request.params as { '*': string }
    const file = name === '' ? page : files.get(name)
    if (file === undefined) return reply.code(404).send({ error: 'not-found' })
    return answer(reply, file, request.headers['if-none-match'])
  })
}

async function answer(reply: FastifyReply, file: AdminFile, held: string | undefined): Promise<FastifyReply> {
  // Opened before anything is said of it: a failure is then an error like any other, where it went out
  // under the headers of the file, and a browser kept it for a year as the admin's script.
  const kept = held !== undefined && holds(held, entityTag(file.digest))
  const contents = kept ? undefined : await open(file.path)
  reply
    .header('content-security-policy', POLICY)
    .header('referrer-policy', 'no-referrer')
    .header('cross-origin-opener-policy', 'same-origin')
    .header('cache-control', file.cache)
    .header('etag', entityTag(file.digest))
  if (contents === undefined) return reply.code(304).send()
  return reply.type(file.type).send(contents.createReadStream())
}

/**
 * Whether a reader's `if-none-match` names this tag, by RFC 9110's weak comparison: a proxy that
 * compresses an answer marks its tag weak, and what it holds is still this file.
 */
function holds(header: string, tag: string): boolean {
  return header.split(',').some((one) => {
    const held = one.trim()
    return held === '*' || held === tag || held === `W/${tag}`
  })
}

/** Every file under the directory, by the name a request gives it. */
function listed(directory: string): ReadonlyMap<string, AdminFile> {
  const files = new Map<string, AdminFile>()
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const name = relative(directory, path).split(sep).join('/')
    const kind = extname(entry.name)
    if (!isKnown(kind)) throw new Error(`The admin holds ${name}, and this server has no content type for it.`)
    files.set(name, {
      path,
      type: TYPES[kind],
      digest: createHash('sha256').update(readFileSync(path)).digest('base64url'),
      cache: name.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
  }
  return files
}

function isKnown(kind: string): kind is keyof typeof TYPES {
  return Object.hasOwn(TYPES, kind)
}
