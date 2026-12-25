import { h, nextTick, shallowRef } from 'vue'
import { screen } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import { ResumeNotice } from './index.js'
import type { ResumeMigration } from './index.js'
import { draw } from './test-setup.js'

/** What somebody is told who comes back to a draft of a form that has changed: which of their answers it no longer asks for, and that they were kept (0293). */
const LOSSY: ResumeMigration = { severity: 'lossy', changes: [], setAside: [{ path: 'fax', label: 'Fax number' }] }

describe('a draft that came back', () => {
  // A notice that opens by saying nothing happened teaches people to put it away unread.
  test('unchanged says nothing', async () => {
    const { host } = await draw({ render: () => h(ResumeNotice) })
    expect(host.textContent).toBe('')
  })

  test('changed names the questions that are gone, and takes the focus', async () => {
    await draw({ render: () => h(ResumeNotice, { migration: LOSSY }) })
    const notice = screen.getByRole('region', { name: /changed while you were away/i })
    expect(screen.getByRole('listitem').textContent).toBe('Fax number')
    // Focused, which reads it out, and so no live region as well.
    expect(document.activeElement).toBe(notice)
    expect(notice.closest('[role="status"], [role="alert"], [aria-live]')).toBeNull()
  })

  test('says it in the host’s words where it has some', async () => {
    await draw({ render: () => h(ResumeNotice, { migration: LOSSY, labels: { fax: 'Your fax' } }) })
    expect(screen.getByRole('listitem').textContent).toBe('Your fax')
  })

  // It is asked for from a server, so the notice is on the page before there is anything to say.
  test('takes the focus once there is something to say, where it stood empty before', async () => {
    const migration = shallowRef<ResumeMigration | undefined>(undefined)
    await draw({ render: () => h(ResumeNotice, { migration: migration.value }) })
    migration.value = LOSSY
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(screen.getByRole('region'))
  })

  test('that cannot be sent any more says so', async () => {
    await draw({ render: () => h(ResumeNotice, { migration: { severity: 'breaking', changes: [] } }) })
    expect(screen.getByRole('region').textContent).toMatch(/cannot be submitted/i)
    expect(screen.queryByRole('list')).toBeNull()
  })
})
