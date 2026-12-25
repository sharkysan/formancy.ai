import { provideZonelessChangeDetection } from '@angular/core'
import type { Provider } from '@angular/core'
import type { ComponentFixture } from '@angular/core/testing'
import { TestBed } from '@angular/core/testing'
import { render } from '@testing-library/angular'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver } from '@formancy/renderer-suite'
import { FormancyForm, provideFormancy } from './index.js'

/**
 * The Angular renderer, driven by the shared suite: how it draws a form, and how one waits for Angular.
 *
 * Zoneless: nothing schedules change detection but signals, so every interaction settles through `fixture.whenStable()` plus
 * one macrotask, which is for the wizard, whose `next()` resolves a promise before the page signal moves.
 */
export function createAngularDriver(
  /**
   * Providers added to every form — how the Material adapter runs this suite with its registry in place, so a design system
   * is held to the same fixtures as the defaults.
   */
  extra: { providers?: readonly Provider[] } = {},
): RendererDriver {
  let fixture: ComponentFixture<FormancyForm> | undefined

  return createPageDriver({
    settle: async (action) => {
      action()
      await fixture?.whenStable()
      await new Promise((resolve) => setTimeout(resolve, 0))
      await fixture?.whenStable()
    },
    clear: () => {
      TestBed.resetTestingModule()
      fixture = undefined
    },
    draw: async ({ engine, layout, onSubmit }) => {
      const view = await render(FormancyForm, {
        providers: [provideZonelessChangeDetection(), provideFormancy(engine), ...(extra.providers ?? [])],
        inputs: layout === undefined ? {} : { layout },
        on: { submitted: onSubmit },
      })
      fixture = view.fixture
    },
  })
}
