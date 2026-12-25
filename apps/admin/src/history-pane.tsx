import { useEffect, useState } from 'react'
import { fetchVersions } from './api.js'
import type { VersionEntry } from './api.js'

/** Every version of a form, as it was published. */
export function HistoryPane({ path }: { path: string }) {
  const [versions, setVersions] = useState<VersionEntry[]>([])
  useEffect(() => {
    fetchVersions(path)
      .then(setVersions)
      .catch(() => setVersions([]))
  }, [path])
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
          {versions.map((version) => (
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
      {versions.length === 0 ? <p className="wb-empty-note">Nothing published yet. The first publish is version 1.</p> : null}
    </div>
  )
}
