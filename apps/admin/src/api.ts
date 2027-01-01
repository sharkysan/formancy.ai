import { declinedAnswer, modelRequestKind } from '@formancy/builder-core'
import type { AskModel } from '@formancy/builder-core'
import type { Scenario } from '@formancy/core/authoring'
import type { QuestionSummary } from '@formancy/core/summary'
import type { Change, FormSchema } from '@formancy/spec'
import type { StoredFile, UploadOptions } from '@formancy/react'
import { refusalOf } from './refusals.js'

/**
 * The admin's view of the API of the server it is served by.
 * Thin on purpose: the generated OpenAPI client replaces this file once
 * @fastify/swagger lands with the auth work.
 */
export interface FormListEntry {
  path: string
  title: string
  version: number
  schemaHash: string
}

export interface VersionEntry {
  version: number
  schemaHash: string
  title: string
}

export interface SubmissionEntry {
  id: string
  version: number
  submittedAt: string
  data: unknown
}

/**
 * Where the server is, from this page (0291). Built, the page is served by the server at `/admin/`,
 * so it is one step up, said relatively because a proxy may serve both under a path of its own. In
 * development it is behind the proxy `vite.config.ts` sets up.
 */
export const BASE = import.meta.env.DEV ? '/api' : '..'

/**
 * The session token, kept in sessionStorage.
 *
 * Not localStorage: this dies with the tab, so a shared machine does not leave
 * an admin session behind. Still readable by script on this origin, which is
 * the standing trade-off for a token in a browser — the mitigation is that the
 * admin renders no untrusted HTML, and the real answer is an httpOnly cookie
 * when the server grows one.
 */
const TOKEN_KEY = 'formancy.admin.token'

export function currentToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY)
  } catch {
    // Private mode, or storage disabled. A session that does not persist is
    // better than an admin that will not load.
    return null
  }
}

export function setToken(token: string | null): void {
  try {
    if (token === null) sessionStorage.removeItem(TOKEN_KEY)
    else sessionStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* as above */
  }
}

/**
 * Whose the session is, as the token says it: the server's name for the account, and nothing the page takes for
 * proven. Nobody, where there is no session or none that can be read.
 */
export function sessionHolder(): string | undefined {
  try {
    const claims = (currentToken() ?? '').split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
    const { sub } = JSON.parse(atob(claims)) as { sub?: unknown }
    return typeof sub === 'string' ? sub : undefined
  } catch {
    return undefined
  }
}

export class Unauthorized extends Error {
  constructor() {
    super('Not signed in')
    this.name = 'Unauthorized'
  }
}

let sessionEnded: (() => void) | undefined

/**
 * Tells one listener when the server no longer knows the session, whichever call found out. Each caller had to
 * see to it, and only the list of forms did. Returns how to stop listening.
 */
export function onSessionEnded(listener: () => void): () => void {
  sessionEnded = listener
  return () => {
    if (sessionEnded === listener) sessionEnded = undefined
  }
}

/** An answer may be to a session that has been followed by another, which it says nothing of. */
function end(token: string | null): void {
  if (currentToken() !== token) return
  setToken(null)
  sessionEnded?.()
}

/** Every management call goes through here, so none can forget the header. */
export async function authed(input: string, init?: RequestInit): Promise<Response> {
  const token = currentToken()
  const response = await fetch(input, {
    ...init,
    headers: {
      ...init?.headers,
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
  })
  if (response.status === 401) {
    end(token)
    throw new Unauthorized()
  }
  return response
}

/**
 * Signs in, and says which of three things happened. `refused` is the server's 401: the email
 * and password did not match. `unavailable` is everything else — the login limit spent (429),
 * or the attempt not counted and so not taken (503, 0170) — where the password was never looked
 * at, and calling it wrong would send somebody to retype one that may be right.
 */
export async function login(email: string, password: string): Promise<'signed-in' | 'refused' | 'unavailable'> {
  const response = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (response.status === 401) return 'refused'
  if (!response.ok) return 'unavailable'
  setToken(((await response.json()) as { token: string }).token)
  return 'signed-in'
}

export async function fetchForms(): Promise<FormListEntry[]> {
  const response = await authed(`${BASE}/forms`)
  if (!response.ok) throw new Error(`GET /forms failed: ${response.status}`)
  return ((await response.json()) as { forms: FormListEntry[] }).forms
}

/**
 * The form as it is published, or nothing where the server says it has none by that path. Anything else is a
 * failure, and thrown: a proxy answers 404 as well, for a server that is starting again or for a wrong address.
 */
export async function fetchForm(path: string): Promise<{ version: number; schemaHash: string; schema: FormSchema } | undefined> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}`)
  const body = (await response.json().catch(() => undefined)) as { error?: unknown; version?: number; schemaHash?: string; schema?: FormSchema } | undefined
  if (response.status === 404 && body?.error === 'unknown_form') return undefined
  if (!response.ok) throw new Error(`The server answered ${String(response.status)}.`)
  if (body?.version === undefined || body.schemaHash === undefined || body.schema === undefined) throw new Error('What answered is not a formancy server.')
  return { version: body.version, schemaHash: body.schemaHash, schema: body.schema }
}

export type PublishResult =
  | {
      ok: true
      version: number
      schemaHash: string
      /**
       * Things the server thought worth saying about a publish that worked.
       *
       * Always an array, empty when the server said nothing or is older than
       * this field, so a pane renders a list rather than branching on three
       * states.
       */
      warnings: readonly string[]
    }
  /** Somebody else published while this editor was editing. */
  | { ok: false; conflict: { version: number; schemaHash: string; schema: FormSchema } }
  | {
      ok: false
      message: string
      /** What is wrong, one sentence each. */
      problems?: readonly string[]
      /** Another form has come to the address of one that was being begun. */
      addressTaken?: true
    }

/**
 * Publish, declaring which version this edit started from.
 *
 * `basedOn` is what the server compares: it is the hash this editor OPENED, not
 * the hash of what it is sending. Sending it is how an editor asks to be told it
 * has been overtaken rather than quietly overwriting somebody — and it is
 * optional on the route precisely so that a script or an agent, which composed a
 * document rather than opening one, has nothing to declare.
 *
 * With none, the form is being begun, and that is declared as well: another may have come to its
 * address since, and this one would have become its next version without a word (0298).
 */
export async function publish(path: string, schema: unknown, basedOn?: string): Promise<PublishResult> {
  const response = await sendDocument('/forms', path, schema, basedOn)
  const body = (await response.json()) as Record<string, unknown>
  if (response.ok) {
    return {
      ok: true,
      version: body['version'] as number,
      schemaHash: body['schemaHash'] as string,
      warnings: Array.isArray(body['warnings']) ? (body['warnings'] as string[]) : [],
    }
  }
  return refusedPublish(body)
}

const sendDocument = (route: string, path: string, schema: unknown, basedOn: string | undefined): Promise<Response> =>
  authed(`${BASE}${route}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-formancy-schema-hash': basedOn ?? 'none',
    },
    body: JSON.stringify({ path, schema }),
  })

/** A document the server did not take, in a publish or in the preview of one. */
function refusedPublish(body: Record<string, unknown>): Exclude<PublishResult, { ok: true }> {
  if (body['error'] === 'FORM_VERSION_CHANGED' && body['current'] !== undefined) {
    return { ok: false, conflict: body['current'] as { version: number; schemaHash: string; schema: FormSchema } }
  }
  return { ok: false, ...refusalOf(body) }
}

/** What became of the newest responses, sent to a document in thought (0306). */
export interface ResponsesTried {
  readonly tried: number
  readonly more: boolean
  readonly refused: number
  /** Those that the version they were sent to would refuse today as well, and for the same. */
  readonly refusedEitherWay: number
  readonly because: ReadonlyArray<{ readonly path: string; readonly code: string; readonly responses: number }>
}

/** What a publish would come to. */
export interface PublishPreview {
  readonly ok: true
  readonly version: number
  readonly schemaHash: string
  /** The form is the version that is out, whoever put it there. */
  readonly alreadyOut?: true
  readonly warnings: readonly string[]
  readonly changes: readonly Change[]
  readonly answers?: ResponsesTried
}

/**
 * What publishing would come to, asked before it is done.
 *
 * Nothing where it cannot be had: a server older than the question, a fault of its own, a proxy that waited no longer. A form can be
 * published without it, so none of these may stand in the way of that.
 */
export async function previewPublish(
  path: string,
  schema: unknown,
  basedOn: string,
): Promise<PublishPreview | Exclude<PublishResult, { ok: true }> | undefined> {
  const response = await sendDocument('/forms/preview', path, schema, basedOn)
  if (response.status === 404 || response.status >= 500) return undefined
  const body = (await response.json().catch(() => undefined)) as Record<string, unknown> | undefined
  if (body === undefined) return undefined
  if (!response.ok) return refusedPublish(body)
  return Array.isArray(body['changes']) ? { ...(body as unknown as Omit<PublishPreview, 'ok'>), ok: true } : undefined
}

export async function fetchVersions(path: string): Promise<VersionEntry[]> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/versions`)
  if (!response.ok) throw new Error(`versions failed: ${response.status}`)
  return ((await response.json()) as { versions: VersionEntry[] }).versions
}

/** One published version's document, which the history leaves out (0207). */
export async function fetchVersion(path: string, version: number): Promise<{ version: number; schemaHash: string; schema: FormSchema }> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/versions/${String(version)}`)
  if (!response.ok) throw new Error(`version failed: ${response.status}`)
  return (await response.json()) as { version: number; schemaHash: string; schema: FormSchema }
}

/** One version's responses, summarised by question on the server (0223). */
export interface VersionSummary {
  version: number
  responses: number
  questions: QuestionSummary[]
}

/** What a form's responses say together, one summary per version that has any, newest first. */
export async function fetchSummary(path: string): Promise<VersionSummary[]> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/summary`)
  if (!response.ok) throw new Error(`summary failed: ${response.status}`)
  return ((await response.json()) as { versions: VersionSummary[] }).versions
}

/** How many submissions the pane asks for at a time. */
export const SUBMISSIONS_PER_PAGE = 50

/**
 * A page of a form's submissions, newest first, from where `after` says the last one ended, or
 * from the start (0222). `next` asks for the page after this one, and is `null` on the last.
 */
export async function fetchSubmissionPage(path: string, after?: string): Promise<{ submissions: SubmissionEntry[]; next: string | null }> {
  const query = `limit=${String(SUBMISSIONS_PER_PAGE)}${after === undefined ? '' : `&after=${encodeURIComponent(after)}`}`
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/submissions?${query}`)
  if (!response.ok) throw new Error(`submissions failed: ${response.status}`)
  return (await response.json()) as { submissions: SubmissionEntry[]; next: string | null }
}

/**
 * A form's examples, and the fictional sample every one starts from, as the server keeps them
 * beside the form (0166). The pair a scenario pane takes as `scenarios` and `initialValue`.
 */
export interface FormExamples {
  readonly scenarios: readonly Scenario[]
  readonly sample?: Readonly<Record<string, unknown>>
  /**
   * What the server keeps and could not read as examples, one sentence each — left out of the
   * above by the server, and never sent back, so the next save drops it there too.
   */
  readonly unreadable?: readonly string[]
}

/**
 * The examples the server keeps for the form at `path`.
 *
 * `undefined` when it will not show them — a viewer is refused, and a form the server does not
 * have has none — so the pane is not drawn over a list that could not be saved.
 */
export async function fetchExamples(path: string): Promise<FormExamples | undefined> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/examples`)
  if (!response.ok) return undefined
  const body = (await response.json().catch(() => ({}))) as Partial<FormExamples>
  if (!Array.isArray(body.scenarios)) return undefined
  return {
    scenarios: body.scenarios,
    ...(body.sample === undefined ? {} : { sample: body.sample }),
    ...(Array.isArray(body.unreadable) && body.unreadable.length > 0 ? { unreadable: body.unreadable } : {}),
  }
}

/**
 * Replace the form's examples and sample on the server. Rejects with the server's sentences
 * when it refuses them, so the person reads why rather than a status.
 */
export async function saveExamples(path: string, examples: FormExamples): Promise<void> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/examples`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(examples),
  })
  if (response.ok) return
  const body = (await response.json().catch(() => ({}))) as { problems?: unknown; error?: unknown }
  throw new Error(
    Array.isArray(body.problems)
      ? body.problems.join(' ')
      : typeof body.error === 'string'
        ? body.error
        : `The server refused them (${String(response.status)}).`,
  )
}

/**
 * A webhook's health, as the server reports it.
 *
 * No secret and no url beyond the destination: this is shown on a screen, and
 * a signing secret is not a health indicator.
 */
export interface WebhookHealthEntry {
  id: string
  url: string
  state: 'closed' | 'half-open' | 'open'
  consecutiveFailures: number
  failingSince: string | null
}

export interface DeadDeliveryEntry {
  id: string
  webhookId: string
  submissionId: string
  eventId: string
  attempt: number
  lastError: string | null
}

export async function fetchWebhookHealth(): Promise<WebhookHealthEntry[]> {
  const response = await authed(`${BASE}/webhooks`)
  if (!response.ok) throw new Error(`webhooks failed: ${response.status}`)
  return ((await response.json()) as { webhooks: WebhookHealthEntry[] }).webhooks
}

export async function fetchDeadDeliveries(): Promise<DeadDeliveryEntry[]> {
  const response = await authed(`${BASE}/deliveries/dead`)
  if (!response.ok) throw new Error(`dead deliveries failed: ${response.status}`)
  return ((await response.json()) as { deliveries: DeadDeliveryEntry[] }).deliveries
}

/**
 * Send a dead delivery again.
 *
 * The refusal is a real answer rather than an error: a 409 means somebody
 * already replayed it, or it went through on its own — and both are worth
 * telling the operator plainly instead of showing a stack trace.
 */
export async function replayDelivery(id: string): Promise<{ ok: boolean; message?: string }> {
  const response = await authed(`${BASE}/deliveries/${encodeURIComponent(id)}/replay`, {
    method: 'POST',
  })
  if (response.ok) return { ok: true }

  const body = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
  return {
    ok: false,
    message: body.message ?? body.error ?? `The server refused the replay (${String(response.status)}).`,
  }
}

/** The model this deployment asks for the builders, as the server names it. */
export interface ServerModel {
  /** `anthropic`, `openai` or `xai`. */
  provider: string
  model: string
}

/**
 * Whether the server has a model, and which (0165).
 *
 * `undefined` for none: the server's `{ provider: null, model: null }` (0183), and any other
 * answer that does not name one — a `404` from a server before 0183, a viewer's `403`, or a
 * server older than the route answering `/model` some other way. Reading any 200 as a model
 * would draw a prompt pane whose every turn fails.
 */
export async function fetchModel(): Promise<ServerModel | undefined> {
  const response = await authed(`${BASE}/model`)
  if (!response.ok) return undefined
  const body = (await response.json().catch(() => ({}))) as Partial<ServerModel>
  return typeof body.provider === 'string' && typeof body.model === 'string' ? { provider: body.provider, model: body.model } : undefined
}

/**
 * Whether the proof-of-work challenge is on.
 *
 * `undefined` when this admin cannot know: a `404` from a server before the
 * route, a viewer's `403`, or any answer that does not say `enabled` as a
 * boolean. Reading any 200 as "on" would tell an operator the puzzle is on
 * when it is not.
 */
export async function fetchChallengeStatus(): Promise<boolean | undefined> {
  const response = await authed(`${BASE}/challenge`)
  if (!response.ok) return undefined
  const body = (await response.json().catch(() => ({}))) as { enabled?: unknown }
  return typeof body.enabled === 'boolean' ? body.enabled : undefined
}

/**
 * The builders' model, asked through this server, which holds the key (0165).
 *
 * One `AskModel` for every pane. The kind of request is read from the briefing the run
 * handed it, and only the kind and the user part are sent: the server writes the briefing
 * itself, so a system part formancy did not write is refused here, before anything leaves.
 * A refusal by the provider comes back as a decline, so the run ends on that turn (0158);
 * any other failure rejects with the server's sentence, which the pane shows as the reason
 * the model could not be reached. A stop aborts the request, and the server, seeing it go,
 * abandons the call to the provider.
 */
export const askServerModel: AskModel = async (prompt, turn) => {
  const kind = modelRequestKind(prompt.system)
  if (kind === undefined) {
    throw new Error('This request is not one formancy makes, so this server will not ask its model.')
  }
  const controller = new AbortController()
  turn.onCancel(() => controller.abort())

  const response = await authed(`${BASE}/model/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind, user: prompt.user }),
    signal: controller.signal,
  })
  const body = (await response.json().catch(() => ({}))) as { text?: unknown; declined?: unknown; message?: unknown }
  if (response.ok && typeof body.declined === 'string') return declinedAnswer(body.declined)
  if (response.ok && typeof body.text === 'string') return body.text
  throw new Error(typeof body.message === 'string' ? body.message : `The server could not ask its model (${String(response.status)}).`)
}

export async function fetchExport(path: string): Promise<Blob> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/submissions/export.csv`)
  if (!response.ok) throw new Error(`GET /f/${path}/submissions/export.csv failed: ${response.status}`)
  return response.blob()
}

/**
 * Uploading a file for a form, in the two steps the server asks for.
 *
 * Offer first, bytes second. The offer is where the size and the type are
 * checked, so a file the form does not accept is refused before a byte is
 * sent rather than after it has arrived.
 *
 * Shaped as the renderers' `Uploader`, so the preview uses the same control a
 * consumer's form does — including the part where a failure is said out loud
 * instead of leaving somebody believing they attached something.
 */
export async function uploadFile(path: string, file: File, { field, signal, onProgress }: UploadOptions): Promise<StoredFile> {
  const token = currentToken()
  const offered = await authed(`${BASE}/f/${encodeURIComponent(path)}/files`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({
      field,
      name: file.name,
      size: file.size,
      contentType: file.type === '' ? 'application/octet-stream' : file.type,
    }),
  })

  if (!offered.ok) {
    const body = (await offered.json().catch(() => ({}))) as { error?: string; message?: string }
    throw new Error(body.message ?? body.error ?? `The server refused the upload (${String(offered.status)}).`)
  }

  const stored = (await offered.json()) as StoredFile & { uploadUrl: string }

  const sent = await putBytes(`${BASE}${stored.uploadUrl}`, file, stored.contentType, signal, onProgress)
  if (sent.status === 401) {
    end(token)
    throw new Unauthorized()
  }
  if (sent.status < 200 || sent.status >= 300) {
    // The server's words when it gave some: a scanner's refusal is decided after the
    // bytes land, and "failed (422)" would leave somebody guessing whether to retry.
    const said = (() => {
      try {
        return (JSON.parse(sent.body) as { message?: unknown }).message
      } catch {
        return undefined
      }
    })()
    throw new Error(typeof said === 'string' ? said : `The upload failed (${String(sent.status)}).`)
  }

  // Without uploadUrl: it is how to send the bytes, not part of the answer,
  // and storing it would put a route into somebody's submission data.
  const { uploadUrl: _sent, ...answer } = stored
  return answer
}

/**
 * The bytes, reporting how far they have got, with the session `authed` would send.
 *
 * XHR rather than fetch, because fetch cannot report an upload's progress — the one thing
 * the field's bar needs (0130). Resolves with the status and what the server said, so the
 * caller answers a 401 the way every other management call does.
 */
function putBytes(
  url: string,
  file: File,
  contentType: string,
  signal: AbortSignal,
  onProgress: (sent: number, total: number) => void,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', url)
    request.setRequestHeader('content-type', contentType)
    const token = currentToken()
    if (token !== null) request.setRequestHeader('authorization', `Bearer ${token}`)
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded, event.total)
    }
    request.onload = () => resolve({ status: request.status, body: request.responseText })
    request.onerror = () => reject(new Error('The upload failed: the connection was lost.'))
    request.onabort = () => reject(new Error('Cancelled.'))
    signal.addEventListener('abort', () => request.abort(), { once: true })
    request.send(file)
  })
}
