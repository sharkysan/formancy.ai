import { provideZonelessChangeDetection } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { render, screen, within } from '@testing-library/angular'
import { afterEach, describe, expect, test } from 'vitest'
import { diffSchemas } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import { FormancyResumeNotice } from './resume-notice'

afterEach(() => {
  TestBed.resetTestingModule()
  document.body.innerHTML = ''
})

/**
 * The same assertions the React suite makes, against the same wording.
 *
 * Two renderers agreeing about what a form TELLS somebody matters as much as
 * them agreeing about what it collects — and this is the one place a difference
 * would not be caught by the conformance fixtures, which drive a form rather
 * than a resume.
 */
const LOSSY = {
  severity: 'lossy' as const,
  changes: [
    { kind: 'field.removed', path: 'nickname' },
    { kind: 'field.removed', path: 'fax' },
  ],
}

const mount = async (inputs: Record<string, unknown>) => {
  const view = await render(FormancyResumeNotice, {
    componentInputs: inputs,
    providers: [provideZonelessChangeDetection()],
  })
  await view.fixture.whenStable()
  return view
}

test('an unchanged draft renders nothing at all', async () => {
  await mount({ migration: undefined })

  // A form that opens by announcing that nothing happened teaches people to
  // dismiss the notice without reading it.
  expect(screen.queryByRole('region')).toBeNull()
})

describe('when answers were set aside', () => {
  test('it names them and says they were kept', async () => {
    await mount({ migration: LOSSY })

    const notice = screen.getByRole('region', { name: /changed/i })
    expect(within(notice).getByText(/nickname/)).toBeTruthy()
    expect(within(notice).getByText(/fax/)).toBeTruthy()
    // "Two answers were removed" reads as data loss; they are still in the
    // submission, and saying so is the difference between a warning and a
    // fright.
    expect(within(notice).getByText(/still/i)).toBeTruthy()
  })

  test('it takes focus and is not also a live region', async () => {
    await mount({ migration: LOSSY })

    const notice = screen.getByRole('region', { name: /changed/i })
    expect(document.activeElement).toBe(notice)
    // Focusing a container already announces it, so role="alert" or aria-live
    // on top would announce it twice.
    expect(notice.getAttribute('aria-live')).toBeNull()
  })

  test('a caller-supplied label is used instead of the field key', async () => {
    await mount({ migration: LOSSY, labels: { nickname: 'What we should call you' } })

    expect(screen.getByText(/What we should call you/)).toBeTruthy()
    // And one without a label still appears rather than being dropped.
    expect(screen.getByText(/fax/)).toBeTruthy()
  })
})

/** What a server really answers, as the React suite asks it: the fixture above was made up. */
describe('from what a server reports', () => {
  const form = (fields: unknown[]): FormSchema => ({ specVersion: '7', id: 'f', title: 'F', model: { fields } }) as FormSchema
  const name = { key: 'name', type: 'text', label: 'Your name' }
  const changes = diffSchemas(
    form([name, { key: 'fax', type: 'text', label: 'Fax number' }]),
    form([name, { key: 'age', type: 'number', label: 'Age', required: true }]),
  )
  const items = (): Array<string | undefined> => screen.queryAllByRole('listitem').map((item) => item.textContent?.trim())

  test('it names the questions that are gone, in their words, and none that is new', async () => {
    await mount({ migration: { severity: 'lossy', changes, setAside: [{ path: 'fax', label: 'Fax number' }] } })
    expect(items()).toEqual(['Fax number'])
    expect(screen.getByText(/One question is no longer on this form/)).toBeTruthy()
  })

  test('the host’s own words for a question come first', async () => {
    await mount({ migration: { severity: 'lossy', changes, setAside: [{ path: 'fax', label: 'Fax number' }] }, labels: { fax: 'Your fax' } })
    expect(items()).toEqual(['Your fax'])
  })

  test('and from a server that does not say which, it takes the ones removed', async () => {
    await mount({ migration: { severity: 'lossy', changes } })
    expect(items()).toEqual(['fax'])
  })

  test('where nothing answered is gone, it says that questions changed and to look them through', async () => {
    await mount({ migration: { severity: 'lossy', changes, setAside: [] } })
    expect(screen.getByText(/Some questions may be different now/)).toBeTruthy()
    expect(screen.queryByText(/no longer on this form/)).toBeNull()
    expect(items()).toEqual([])
  })
})

test('a breaking change says the draft cannot be submitted', async () => {
  await mount({ migration: { severity: 'breaking', changes: [] } })

  expect(screen.getByText(/cannot be submitted/i)).toBeTruthy()
})
