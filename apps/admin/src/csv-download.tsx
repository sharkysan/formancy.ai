import { useState } from 'react'
import type { ReactElement } from 'react'
import { fetchExport } from './api.js'

/**
 * A form's answers as a file.
 *
 * It was a link to the server's export, and a link cannot carry the session: the token is a header
 * the page adds, not a cookie the browser does. So since the server asks who is reading, every
 * press of it was a 401 on a page of its own. Fetched like everything else here, and handed to the
 * browser as a download.
 */
export function CsvDownload({ path }: { path: string }): ReactElement {
  const [state, setState] = useState<'ready' | 'fetching' | 'failed'>('ready')

  const download = async (): Promise<void> => {
    setState('fetching')
    try {
      const address = URL.createObjectURL(await fetchExport(path))
      const link = document.createElement('a')
      link.href = address
      link.download = `${path}-submissions.csv`
      link.click()
      // After the click has been handled: taken back at once, some browsers save nothing.
      setTimeout(() => URL.revokeObjectURL(address))
      setState('ready')
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <button type="button" className="wb-button" disabled={state === 'fetching'} onClick={() => void download()}>
        Download CSV (columns unioned across versions)
      </button>
      <span role="status">
        {state === 'failed' ? ' The file could not be fetched. Your role may not include exporting, or the server did not answer.' : ''}
      </span>
    </>
  )
}
