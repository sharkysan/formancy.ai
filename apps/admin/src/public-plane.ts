import type { FormSchema } from '@formancy/spec'
import { BASE, authed } from './api.js'

/*
 * The public plane: the routes a respondent's browser calls, which the fill-in pane calls the same
 * way on purpose, since a demonstration that quietly used the management plane would be
 * demonstrating something else. Reading the form, starting and resuming a draft and sending the
 * response are signed in, as the admin is: sending skips the challenge, a server naming its senders'
 * roles names the same person for the form, its draft and its response, so the form drawn is the form
 * judged (0263), and a form that only takes responses from somebody signed in lets nobody else begin a
 * draft. Saving one takes its key and no session, so that it goes on when the session has run out.
 *
 * Apart from `api.ts`, the management plane's client, because these change with what a respondent
 * does and those with what an operator does. They left when `api.ts` had no line for paging.
 */

/**
 * The published form, as a respondent gets it — with the token its response is sent with,
 * a new one each time it is read (0169), and the roles the server holds its reader to, when it
 * names its senders' roles (0263).
 */
export interface PublicForm {
  version: number
  schemaHash: string
  schema: FormSchema
  submissionToken: string
  /** Absent from a server that names nobody's roles; `[]` is somebody holding none. */
  roles?: readonly string[]
}

export async function fetchPublicForm(path: string): Promise<PublicForm> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}`)
  if (!response.ok) throw new Error(`This form could not be loaded (${String(response.status)}).`)
  return (await response.json()) as PublicForm
}

/**
 * Start a draft. The server picks the id and signs it; the key comes once. So does the token
 * the response is then sent with, which names the draft and is what a resume hands back.
 */
export async function startDraft(path: string): Promise<{ id: string; token: string; submissionToken: string } | undefined> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/drafts`, { method: 'POST' })
  if (!response.ok) return undefined
  const body = (await response.json()) as { draftId: string; token: string; submissionToken: string }
  return { id: body.draftId, token: body.token, submissionToken: body.submissionToken }
}

export async function saveDraft(path: string, id: string, token: string, data: unknown): Promise<boolean> {
  const response = await fetch(`${BASE}/f/${encodeURIComponent(path)}/drafts/${encodeURIComponent(id)}`, {
    method: 'PUT',
    // In the header, never the URL: a token in a URL lands in logs, in a
    // Referer and in somebody's browser history.
    headers: { 'content-type': 'application/json', 'x-formancy-draft-token': token },
    body: JSON.stringify(data),
  })
  return response.ok
}

export interface ResumedDraft {
  outcome: 'resumed' | 'readOnly'
  version: number
  schema: FormSchema
  schemaHash: string
  data: Record<string, unknown>
  migration?: { severity: 'lossy' | 'breaking'; changes: Array<{ kind: string; path?: string }> }
  /** On `resumed`: the token the response is sent with, the same on every resume. */
  submissionToken?: string
  /** The roles the server holds whoever resumes it to, as `PublicForm.roles`. */
  roles?: readonly string[]
}

/** `undefined` for a draft that is gone OR a token that does not match: the server answers those
 *  identically, a 404, so a reply cannot enumerate ids. Any other refusal throws, as a server that
 *  cannot be reached does: the draft is still there, and the key to it is not to be forgotten. */
export async function resumeDraft(path: string, id: string, token: string): Promise<ResumedDraft | undefined> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/drafts/${encodeURIComponent(id)}`, {
    headers: { 'x-formancy-draft-token': token },
  }).catch((error: unknown) => {
    throw new Error('The draft could not be reopened: the server was not reached. It is kept: try again.', { cause: error })
  })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`The draft could not be reopened (${String(response.status)}). It is kept: try again.`)
  return (await response.json()) as ResumedDraft
}

/** The hash is the version the browser actually rendered, and the server
 *  decides what to do about a stale one. The token is the one this response was handed, so
 *  the same response sent twice is stored once (0169) — in a header, never the URL. A refusal
 *  carries the server's `error` code beside its sentence, because one of them,
 *  `submission_token_spent`, means the response IS stored, and the page has to tell that apart
 *  from the ones that mean it is not. A 422 carries the replay's verdict on each field it refused,
 *  which the page shows on the fields themselves. */
export async function submitForm(
  path: string,
  schemaHash: string,
  submissionToken: string,
  data: unknown,
): Promise<{ ok: true } | { ok: false; message: string; error?: string; errors?: Record<string, string[]> }> {
  const response = await authed(`${BASE}/f/${encodeURIComponent(path)}/submissions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-formancy-schema-hash': schemaHash,
      'x-formancy-submission-token': submissionToken,
    },
    body: JSON.stringify(data),
  })
  if (response.ok) return { ok: true }
  const body = (await response.json().catch(() => ({}))) as { message?: string; error?: string; errors?: Record<string, string[]> }
  return {
    ok: false,
    message: body.message ?? body.error ?? `The server refused it (${String(response.status)}).`,
    ...(body.error === undefined ? {} : { error: body.error }),
    ...(response.status === 422 && body.errors !== undefined ? { errors: body.errors } : {}),
  }
}
