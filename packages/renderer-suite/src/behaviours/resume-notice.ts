import { screen, within } from '@testing-library/dom'
import { describe, expect, test } from 'vitest'
import type { ResumeMigration } from '@formancy/core'
import { diffSchemas } from '@formancy/spec'
import type { FormSchema } from '@formancy/spec'
import type { PageRenderer } from '../page-driver.js'
import { pageOf } from './page.js'

/**
 * Telling somebody their draft came back changed.
 *
 * The server already does the careful half: a republished form migrates a draft
 * lazily, and answers whose field is gone move to `data.__orphaned` rather than
 * being deleted ([0027](../../../../docs/decisions/0027-lazy-draft-migration.md)).
 * It reports what happened as a migration severity and a list of changes.
 *
 * **Nothing showed that to the person.** They resumed a draft, some answers were
 * no longer on the form, and they submitted believing everything they had typed
 * was in it. The answers are not lost from storage; they are lost from the
 * submission, and nobody is told. `SAFETY-ANALYSIS.md` B2 recorded the retention
 * question this raises and not this one.
 *
 * It follows the error summary, which solved the same shape of problem
 * already: the container takes focus through `tabindex="-1"`, and it is
 * deliberately NOT `role="alert"` — focusing it already makes a screen reader
 * announce it, and doing both announces it twice.
 *
 * What it says in another language is in `words.ts`.
 */
export function describeResumeNotice(renderer: PageRenderer): void {
  const { draw } = pageOf(renderer)

  const NOW: FormSchema = {
    specVersion: '7',
    id: 'f',
    title: 'F',
    model: { fields: [{ key: 'name', type: 'text', label: 'Your name' }] },
  }

  const LOSSY: ResumeMigration = {
    severity: 'lossy',
    changes: [
      { kind: 'field.removed', path: 'nickname' },
      { kind: 'field.removed', path: 'fax' },
    ],
  }

  const mount = async (notice: ResumeMigration | undefined, labels?: Record<string, string>): Promise<void> => {
    await draw(NOW, { ...(notice === undefined ? {} : { notice }), ...(labels === undefined ? {} : { labels }) })
  }

  const region = (): HTMLElement => screen.getByRole('region', { name: /changed/i })
  const named = (): Array<string | null> => screen.queryAllByRole('listitem').map((item) => item.textContent)

  describe('when a draft came back unchanged', () => {
    test('nothing is said, because there is nothing to say', async () => {
      await mount(undefined)

      // A form that opens by announcing that nothing happened teaches people to
      // dismiss the notice without reading it, which is how the one that matters
      // gets missed.
      expect(document.querySelector('[data-formancy-part="resume-notice"]')).toBeNull()
      expect(screen.queryByRole('region')).toBeNull()
    })
  })

  describe('when answers were set aside', () => {
    test('it names them', async () => {
      await mount(LOSSY)

      expect(within(region()).getByText(/nickname/)).toBeTruthy()
      expect(within(region()).getByText(/fax/)).toBeTruthy()
    })

    test('it says the answers were kept, not deleted', async () => {
      await mount(LOSSY)

      // The thing somebody actually wants to know. "Two answers were removed"
      // reads as data loss; they are still in the submission under `__orphaned`,
      // and saying so is the difference between a warning and a fright.
      expect(within(region()).getByText(/still/i)).toBeTruthy()
    })

    test('it takes focus, so it is not missed on a page somebody scrolled', async () => {
      await mount(LOSSY)

      expect(document.activeElement).toBe(region())
    })

    test('it is not also a live region, which would announce it twice', async () => {
      await mount(LOSSY)

      // The same reasoning the error summary carries: focusing a container already
      // announces it, so role="alert" or aria-live on top of that is the classic
      // double-announcement bug.
      expect(region().getAttribute('role')).toBe('region')
      expect(region().getAttribute('aria-live')).toBeNull()
    })

    test('a label the caller supplies is used instead of the field key', async () => {
      await mount(LOSSY, { nickname: 'What we should call you' })

      // `nickname` is the key the schema used; it is not what the question said.
      expect(screen.getByText(/What we should call you/)).toBeTruthy()
      // And one without a label still appears, rather than being dropped for
      // want of a nicer name.
      expect(screen.getByText(/fax/)).toBeTruthy()
    })
  })

  /**
   * What a server really answers. The fixture above was made up, with a bare key for a path and nothing in it
   * but removals, and every case here passed while a new question was named as one that had gone.
   */
  describe('from what a server reports', () => {
    const form = (fields: unknown[]): FormSchema => ({ specVersion: '7', id: 'f', title: 'F', model: { fields } }) as FormSchema
    const name = { key: 'name', type: 'text', label: 'Your name' }
    const changes = diffSchemas(
      form([name, { key: 'fax', type: 'text', label: 'Fax number' }]),
      form([name, { key: 'age', type: 'number', label: 'Age', required: true }]),
    )

    test('it names the questions that are gone, in their words, and none that is new', async () => {
      await mount({ severity: 'lossy', changes, setAside: [{ path: 'fax', label: 'Fax number' }] })

      expect(named()).toEqual(['Fax number'])
      expect(screen.getByText(/One question is no longer on this form/)).toBeTruthy()
    })

    // A host may have asked the question in words of its own, which are the ones the person knows it by.
    test('the host’s own words for a question come first', async () => {
      await mount({ severity: 'lossy', changes, setAside: [{ path: 'fax', label: 'Fax number' }] }, { fax: 'Your fax' })

      expect(named()).toEqual(['Your fax'])
    })

    // An older server sends the changes alone. What it can say is still only what was removed.
    test('and from a server that does not say which, it takes the ones removed', async () => {
      await mount({ severity: 'lossy', changes })

      expect(named()).toEqual(['fax'])
    })

    // "0 questions are no longer on this form", over nothing, when an option had gone.
    test('where nothing answered is gone, it says that questions changed and to look them through', async () => {
      await mount({ severity: 'lossy', changes, setAside: [] })

      expect(screen.getByText(/Some questions may be different now/)).toBeTruthy()
      expect(screen.queryByText(/no longer on this form/)).toBeNull()
      expect(screen.queryByRole('list')).toBeNull()
    })
  })

  describe('when the form changed too much to rebind', () => {
    test('it says the draft is being shown as it was, and cannot be submitted', async () => {
      await mount({ severity: 'breaking', changes: [] })

      // The read-only case. Somebody looking at a form they cannot submit needs to
      // be told that before they fill it in again, not after.
      expect(within(region()).getByText(/cannot be submitted/i)).toBeTruthy()
    })
  })
}
