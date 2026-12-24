/** What resuming a draft reports. Structural, so a host need not import a server's type. */
export interface ResumeMigration {
  readonly severity: 'lossy' | 'breaking'
  readonly changes: ReadonlyArray<{ readonly kind: string; readonly path?: string }>
  /** The questions the person had answered that are no longer on the form, in their words. Absent from a server of 0.16 or earlier. */
  readonly setAside?: ReadonlyArray<{ readonly path: string; readonly label: string }>
}

/**
 * What a resumed draft's notice names, for both renderers.
 *
 * The server says which. From one that sends the changes alone, only what was removed: each renderer
 * listed every change by its path, so a question that was new was told to a respondent as one that had
 * gone, with their answer to it kept.
 *
 * `labels` is the host's own words by path, which come first.
 */
export function questionsToName(migration: ResumeMigration, labels: Readonly<Record<string, string>> = {}): Array<{ path: string; label: string }> {
  const questions =
    migration.setAside ??
    migration.changes.flatMap(({ kind, path }) => {
      if (kind !== 'field.removed' || path === undefined) return []
      const asked = path.replace(/^model\.fields\./, '')
      return [{ path: asked, label: asked }]
    })
  return questions.map(({ path, label }) => ({ path, label: Object.hasOwn(labels, path) ? labels[path]! : label }))
}
