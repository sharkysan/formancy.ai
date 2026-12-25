import { useCallback } from 'react'
import { fetchVersions } from './api.js'
import { WhenThere, useAsked } from './asked.js'

/** Every version of a form, as it was published. */
export function HistoryPane({ path }: { path: string }) {
  const [versions, again] = useAsked(useCallback(() => fetchVersions(path), [path]))
  return (
    <div className="wb-page">
      <WhenThere asked={versions} failed="The versions could not be loaded." onAgain={again}>
        {(listed) => (
          <table className="wb-table">
            <thead>
              <tr>
                <th>Version</th>
                <th>Title</th>
                <th>Schema hash</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((version) => (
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
        )}
      </WhenThere>
    </div>
  )
}
