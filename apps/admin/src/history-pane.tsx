import { useCallback } from 'react'
import { fetchVersions } from './api.js'
import { NotThere, useAsked } from './asked.js'

/** Every version of a form, as it was published. */
export function HistoryPane({ path }: { path: string }) {
  const [versions, again] = useAsked(useCallback(() => fetchVersions(path), [path]))
  if (versions.state !== 'there') {
    return (
      <div className="wb-page">
        <NotThere state={versions.state} what="The versions" onAgain={again} />
      </div>
    )
  }
  if (versions.value.length === 0) {
    return (
      <div className="wb-page">
        <p className="wb-empty-note">Nothing published yet. The first publish is version 1.</p>
      </div>
    )
  }
  return (
    <div className="wb-page">
      <table className="wb-table">
        <thead>
          <tr>
            <th>Version</th>
            <th>Title</th>
            <th>Schema hash</th>
          </tr>
        </thead>
        <tbody>
          {versions.value.map((version) => (
            <tr key={version.version}>
              <td>
                <span className="wb-version">v{version.version}</span>
              </td>
              <td>{version.title}</td>
              <td>
                <code>{version.schemaHash.slice(0, 16)}…</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
