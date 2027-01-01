import type { AuditEntry } from '../audit.js'
import type {
  DeliveryRecord,
  WebhookRecord,
  ApiKeyRecord,
  DraftRecord,
  ExamplesRecord,
  FileRecord,
  FormRecord,
  FormVersionRecord,
  Storage,
  SubmissionRecord,
  UserRecord,
} from '../ports.js'

/**
 * The in-memory Storage — the second implementation that keeps the port
 * honest, and the one unit tests run against. Deliberately dumb: Maps and
 * scans, no cleverness to accidentally diverge from SQL semantics.
 */
export function createMemoryStorage(): Storage {
  const forms = new Map<string, FormRecord>()
  const webhooks = new Map<string, WebhookRecord>()
  const deliveries = new Map<string, DeliveryRecord>()
  const versions = new Map<string, FormVersionRecord>()
  const submissions: SubmissionRecord[] = []
  const audits: AuditEntry[] = []
  const spentChallenges = new Map<string, string>()
  const drafts = new Map<string, DraftRecord>()
  const users = new Map<string, UserRecord>()
  const apiKeys = new Map<string, ApiKeyRecord>()
  const files = new Map<string, FileRecord>()
  const examples = new Map<string, ExamplesRecord>()
  // What the real `draft_files` and `files.last_held_at` hold: the files each draft holds, by the
  // draft's form and id, and when a draft last took hold of each file or let go of it (0271).
  const holds = new Map<string, Set<string>>()
  const lastHeld = new Map<string, string>()
  const heldByAnyDraft = (id: string): boolean => [...holds.values()].some((held) => held.has(id))
  /** Stamped only while `stored`, as the real UPDATE's condition is: a claimed file has no day to count. */
  const stamp = (id: string, atIso: string): void => {
    if (files.get(id)?.state === 'stored') lastHeld.set(id, atIso)
  }

  return {
    // A copy, as a row read from a table is: handed the record it keeps, a publish's read of the
    // current version moved whenever another publish did, and a write made only while the form is
    // still as read compared the storage with itself (0266).
    getFormByPath: async (path) => {
      const found = [...forms.values()].find((form) => form.path === path)
      return found === undefined ? undefined : { ...found }
    },

    listForms: async () => [...forms.values()].map((form) => ({ ...form })),

    updateFormAccess: async (formId, access, audit) => {
      // One step, like the transaction it stands in for: the read, the row and the write with no
      // await between, so nothing else changes the form in the middle. The row is built before the
      // form is touched, so a builder that throws leaves it as it was; pushing the row cannot fail,
      // so that is the one refusal this storage has to stand in for an insert PostgreSQL refuses.
      const form = forms.get(formId)
      if (form === undefined) return null
      const before = { accessSubmit: form.accessSubmit, allowedOrigins: form.allowedOrigins }
      const entry = audit?.(before)
      forms.set(formId, { ...form, ...access })
      if (entry !== undefined) audits.push({ ...entry })
      return before
    },

    createForm: async (record) => {
      forms.set(record.id, { ...record })
    },

    setCurrentVersion: async (formId, versionId) => {
      const form = forms.get(formId)
      if (form === undefined) throw new Error(`No form "${formId}"`)
      form.currentVersionId = versionId
    },

    insertVersion: async (record) => {
      versions.set(record.id, { ...record })
    },

    publishVersion: async (publication) => {
      // One step, like the transaction it stands in for, and its conditions checked before
      // anything is written, with no await between: nothing else runs in the middle. A form whose
      // pointer was never set resolves to nothing, so all of this lands or none does.
      const { form, version, audit } = publication
      if (form === undefined) {
        // The conditional UPDATE: moved only from the version the publisher read. A form that is
        // gone is not as read either, and an UPDATE matching no row writes nothing.
        const target = forms.get(version.formId)
        if (target === undefined || target.currentVersionId !== publication.replacing) return false
        forms.set(target.id, { ...target, currentVersionId: version.id })
      } else {
        // The unique path the real table has: two first publishes of one path both found none.
        if ([...forms.values()].some((other) => other.path === form.path)) return false
        forms.set(form.id, { ...form, currentVersionId: version.id })
      }
      versions.set(version.id, { ...version })
      if (audit !== undefined) audits.push({ ...audit })
      return true
    },

    getVersionById: async (id) => versions.get(id),

    getExamples: async (formId) => {
      const found = examples.get(formId)
      return found === undefined ? undefined : { ...found }
    },

    keepExamples: async (record, audit) => {
      // The foreign key the real table has: examples are kept beside a form, so a record
      // for a form that is not here is refused rather than kept for whatever comes next.
      if (!forms.has(record.formId)) throw new Error(`No form "${record.formId}"`)
      examples.set(record.formId, { ...record })
      if (audit !== undefined) audits.push({ ...audit })
    },

    findVersionByHash: async (formId, hash) => [...versions.values()].find((version) => version.formId === formId && version.schemaHash === hash),

    latestVersionNumber: async (formId) =>
      Math.max(0, ...[...versions.values()].filter((version) => version.formId === formId).map((version) => version.version)),

    webhooksForForm: async (formId) => [...webhooks.values()].filter((hook) => hook.formId === formId).map((hook) => ({ ...hook })),

    insertWebhook: async (record) => {
      webhooks.set(record.id, { ...record })
    },

    updateWebhook: async (record) => {
      webhooks.set(record.id, { ...record })
    },

    listWebhooks: async () => [...webhooks.values()].map((w) => ({ ...w })),

    deadDeliveries: async (limit) =>
      [...deliveries.values()]
        .filter((delivery) => delivery.state === 'dead')
        .slice(0, limit)
        .map((delivery) => ({ ...delivery })),

    getDelivery: async (id) => {
      const found = deliveries.get(id)
      return found === undefined ? undefined : { ...found }
    },

    claimDueDeliveries: async (nowIso, limit) =>
      [...deliveries.values()]
        .filter((entry) => entry.state === 'pending' && entry.nextAttemptAt <= nowIso)
        .sort((a, b) => a.nextAttemptAt.localeCompare(b.nextAttemptAt))
        .slice(0, limit)
        .map((entry) => ({ ...entry })),

    updateDelivery: async (record) => {
      deliveries.set(record.id, { ...record })
    },

    insertFile: async (record) => {
      files.set(record.id, { ...record })
    },

    getFile: async (id) => {
      const found = files.get(id)
      return found === undefined ? undefined : { ...found }
    },

    // The three below are each one read and one write with no await between them, which
    // is what stands in for the conditional UPDATE: nothing else runs in the middle.
    leaseFile: async (id, nowIso, untilIso) => {
      const file = files.get(id)
      if (file === undefined || file.state !== 'offered') return false
      if (file.receivingUntil !== null && file.receivingUntil > nowIso) return false
      files.set(id, { ...file, receivingUntil: untilIso })
      return true
    },

    settleFile: async (id, untilIso) => {
      const file = files.get(id)
      if (file === undefined || file.state !== 'offered' || file.receivingUntil !== untilIso) {
        return false
      }
      files.set(id, { ...file, state: 'stored', receivingUntil: null })
      return true
    },

    releaseFile: async (id, untilIso) => {
      const file = files.get(id)
      if (file === undefined || file.receivingUntil !== untilIso) return false
      files.set(id, { ...file, receivingUntil: null })
      return true
    },

    // One step with no await, standing in for the conditional UPDATE: what is chosen is what is
    // taken, and with no other transaction open there is no row to skip rather than wait for. A claimed file belongs to a submission and is never rubbish, however old; one already
    // taken is taken again whatever its age, since a pass took it and did not finish (0270).
    takeAbandonedFiles: async (beforeIso) => {
      const taken: FileRecord[] = []
      for (const file of files.values()) {
        if (file.state === 'claimed') continue
        if (file.state !== 'collecting') {
          // A day from the later of its offer and its last stamp, and never while a draft holds it
          // (0271).
          const since = lastHeld.get(file.id)
          if (file.createdAt >= beforeIso || (since !== undefined && since >= beforeIso) || heldByAnyDraft(file.id)) continue
        }
        const marked = { ...file, state: 'collecting' as const }
        files.set(file.id, marked)
        taken.push({ ...marked })
      }
      return taken
    },

    deleteFiles: async (ids) => {
      for (const id of ids) {
        if (files.get(id)?.state !== 'collecting') continue
        files.delete(id)
        // What the real table's foreign key cascades.
        lastHeld.delete(id)
        for (const held of holds.values()) held.delete(id)
      }
    },

    insertSubmission: async (record, queued, claimFileIds, audit) => {
      // The primary key the real table has: a response sent twice is stored once, and the
      // second writes nothing at all.
      if (submissions.some((stored) => stored.id === record.id)) return { stored: false, reason: 'id_taken' }
      // The claim's condition, which the real transaction rolls back on: only a file still
      // `stored` is claimed, and a submission that cannot claim every file it names stores
      // nothing. Checked before anything is written, so nothing is to undo (0270).
      const named = [...new Set(claimFileIds ?? [])]
      const taken = named.filter((id) => files.get(id)?.state !== 'stored')
      if (taken.length > 0) return { stored: false, reason: 'files_taken', files: taken }
      // One step, like the real transaction it stands in for: all of it lands or
      // none does.
      submissions.push({ ...record })
      for (const delivery of queued ?? []) deliveries.set(delivery.id, { ...delivery })
      for (const id of named) {
        const file = files.get(id)
        // Same call, same commit: a submission exists if and only if the
        // files it names belong to it.
        if (file !== undefined) files.set(id, { ...file, state: 'claimed', submissionId: record.id })
      }
      // Same commit again: a submission that rolled back must leave no trace
      // saying it happened.
      if (audit !== undefined) audits.push({ ...audit })
      // And the draft it was sent from lets go of its files, unstamped: what the response left out is
      // rubbish from its last stamp, the save that took hold of it (0271).
      holds.delete(record.formId + ':' + record.id)
      return { stored: true }
    },

    hasSubmission: async (id) => submissions.some((stored) => stored.id === id),

    spendChallenge: async (challenge, expiresAtIso) => {
      // One map operation, standing in for the unique constraint the real
      // storage relies on: both callers cannot win.
      if (spentChallenges.has(challenge)) return false
      spentChallenges.set(challenge, expiresAtIso)
      return true
    },

    forgetExpiredChallenges: async (beforeIso) => {
      let dropped = 0
      for (const [challenge, expires] of [...spentChallenges]) {
        if (expires < beforeIso) {
          spentChallenges.delete(challenge)
          dropped += 1
        }
      }
      return dropped
    },

    recordAudit: async (entry) => {
      audits.push({ ...entry })
    },

    listAudit: async (limit) => [...audits].reverse().slice(0, limit),

    listSubmissions: async () => [...submissions],

    listSubmissionsByForm: async (formId) => submissions.filter((record) => record.formId === formId).reverse(),

    // Compared as PostgreSQL compares the columns, a time and then an id, so the two storages page
    // one list the same way.
    pageSubmissionsByForm: async (formId, limit, before) => {
      const placed = ({ submittedAt, id }: { submittedAt: string; id: string }): [number, string] => [Date.parse(submittedAt), id]
      const newer = (a: [number, string], b: [number, string]): boolean => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])
      return submissions
        .filter((record) => record.formId === formId && (before === undefined || newer(placed(before), placed(record))))
        .sort((a, b) => (newer(placed(a), placed(b)) ? -1 : 1))
        .slice(0, limit)
    },

    listVersionsByForm: async (formId) => [...versions.values()].filter((version) => version.formId === formId).sort((a, b) => b.version - a.version),

    keepDraft: async (record, named) => {
      // One step, as the real transaction is: the draft, the files it holds now, and those it let go.
      // Stamped: a file it takes hold of anew, and one it lets go of; one it held and still does is not
      // stamped again, as the real save does not write its row. Nothing comes between reading that file
      // and holding it here, which is what the real save's lock on it is for.
      const key = record.formId + ':' + record.id
      drafts.set(key, { ...record })
      const before = holds.get(key) ?? new Set<string>()
      const held = [...new Set(named)].filter((id) => {
        const file = files.get(id)
        return file !== undefined && file.formId === record.formId && file.state === 'stored'
      })
      for (const id of before) if (!held.includes(id)) stamp(id, record.updatedAt)
      for (const id of held) if (!before.has(id)) stamp(id, record.updatedAt)
      if (held.length === 0) holds.delete(key)
      else holds.set(key, new Set(held))
      return { held }
    },

    deleteExpiredDrafts: async (nowIso) => {
      let gone = 0
      for (const [key, draft] of drafts) {
        if (Date.parse(draft.expiresAt) > Date.parse(nowIso)) continue
        drafts.delete(key)
        gone += 1
        for (const id of holds.get(key) ?? []) stamp(id, nowIso)
        holds.delete(key)
      }
      return gone
    },

    getDraft: async (formId, draftId) => drafts.get(formId + ':' + draftId),

    insertUser: async (record) => {
      users.set(record.id, { ...record })
    },

    getUserByEmail: async (email) => [...users.values()].find((user) => user.email === email),

    getUserById: async (id) => {
      const user = users.get(id)
      return user === undefined ? undefined : { ...user }
    },

    listUsers: async () => [...users.values()].map((user) => ({ ...user })),

    setUserDisabled: async (id, disabledAt) => {
      const user = users.get(id)
      if (user === undefined) return false
      // A disable ends every session the account holds, including one that
      // would otherwise work again after a later enable. Every timestamp write
      // bumps, as PostgreSQL and MIGRATIONS.md do; enable only clears the flag.
      if (disabledAt !== null) user.credentialsVersion += 1
      user.disabledAt = disabledAt
      return true
    },

    setUserPassword: async (id, passwordHash) => {
      const user = users.get(id)
      if (user === undefined) return false
      user.passwordHash = passwordHash
      user.credentialsVersion += 1
      return true
    },

    insertApiKey: async (record) => {
      apiKeys.set(record.id, { ...record })
    },

    listApiKeys: async () => [...apiKeys.values()].map((key) => ({ ...key })),

    getApiKey: async (id) => {
      const key = apiKeys.get(id)
      return key === undefined ? undefined : { ...key }
    },

    findApiKeysByPrefix: async (prefix) => [...apiKeys.values()].filter((key) => key.prefix === prefix),

    revokeApiKey: async (id, atIso) => {
      const key = apiKeys.get(id)
      if (key !== undefined) key.revokedAt = atIso
    },
  }
}
