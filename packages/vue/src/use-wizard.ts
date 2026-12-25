import type { Ref } from 'vue'
import { useFormEngine } from './context.js'
import { fromEngine } from './from-engine.js'

/** Where a paged form stands. */
export interface WizardPosition {
  readonly page: number
  readonly pageCount: number
  /** Whether there is a live page after this one. Not `page < pageCount - 1` once a page can be walked past: the last live page is not always the last. */
  readonly canGoNext: boolean
  readonly canGoBack: boolean
}

export interface WizardBinding {
  readonly position: Readonly<Ref<WizardPosition>>
  /** Resolves true iff the page advanced; a failed validation keeps the page. */
  next(this: void): Promise<boolean>
  back(this: void): void
  /** Unvalidated jump — error navigation, never a way past a gate. */
  goTo(this: void, pageIndex: number): void
}

/**
 * The wizard's live position. Throws on an unpaged form rather than degrading to a pseudo-wizard of one page: a stepper drawn
 * over a flat form is a bug in the caller, and a loud error at once beats a mute component.
 */
export function useWizard(): WizardBinding {
  const wizard = useFormEngine().wizard()
  if (wizard === undefined) throw new Error('useWizard needs a schema with pages; this form has none')

  return {
    // Read whenever the wizard calls, and not only when the page is another: walking past a page changes which steps there
    // are and leaves the position alone.
    position: fromEngine(
      () => wizard,
      (now, onChange) => now.subscribe(onChange),
      (now) => ({ page: now.page(), pageCount: now.pageCount, canGoNext: now.canGoNext(), canGoBack: now.canGoBack() }),
    ),
    next: () => wizard.next(),
    back: () => wizard.back(),
    goTo: (pageIndex) => wizard.goTo(pageIndex),
  }
}
