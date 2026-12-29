import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, input, provideZonelessChangeDetection } from '@angular/core'
import type { Provider } from '@angular/core'
import type { ComponentFixture } from '@angular/core/testing'
import { TestBed } from '@angular/core/testing'
import { render } from '@testing-library/angular'
import type { RendererDriver } from '@formancy/conformance'
import { createPageDriver, nextTask } from '@formancy/renderer-suite'
import type { FormToDraw, PageRenderer } from '@formancy/renderer-suite'
import { focusControl } from './focus-control.js'
import {
  FormancyErrorSummary,
  FormancyForm,
  FormancyResumeNotice,
  provideFormancy,
  provideFormancyNumberSeparators,
  provideFormancyOptionsSources,
  provideFormancyRichTextEditor,
  provideFormancyScanner,
  provideFormancyUploader,
} from './index.js'

/** A page with a form in it, the notice of a changed draft over that as a host puts it there, and an error summary where a case asks for one. */
@Component({
  selector: 'formancy-tested-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyErrorSummary, FormancyForm, FormancyResumeNotice, NgTemplateOutlet],
  template: `
    <ng-template #page>
      <formancy-resume-notice [migration]="form().notice" [labels]="form().labels ?? {}" />
      @if (form().summary) {
        <formancy-error-summary [labels]="form().labels" />
      }
      <formancy-form
        [layout]="form().layout"
        [labels]="form().labels"
        [submitLabel]="form().submitLabel"
        [review]="form().review ?? false"
        [hideSubmit]="form().hideSubmit ?? false"
        (submitted)="form().onSubmit($event)"
      />
    </ng-template>
    @if (form().inForm) {
      <form><ng-container *ngTemplateOutlet="page" /></form>
    } @else {
      <ng-container *ngTemplateOutlet="page" />
    }
  `,
})
class TestedPage {
  readonly form = input.required<FormToDraw>()
}

/**
 * The Angular renderer as the shared tests drive it: how it draws a form, and how one waits for Angular.
 *
 * Zoneless: nothing schedules change detection but signals, so every interaction settles through `fixture.whenStable()` plus
 * one macrotask, which is for the wizard, whose `next()` resolves a promise before the page signal moves.
 */
export function angularRenderer(
  /**
   * Providers added to every form — how the Material adapter runs this suite with its registry in place, so a design system
   * is held to the same fixtures as the defaults.
   */
  extra: { providers?: readonly Provider[] } = {},
): PageRenderer {
  let fixture: ComponentFixture<TestedPage> | undefined

  return {
    settle: async (action) => {
      await action()
      await fixture?.whenStable()
      await nextTask()
      await fixture?.whenStable()
    },
    focusControl,
    clear: () => {
      TestBed.resetTestingModule()
      fixture = undefined
    },
    draw: async (form) => {
      const { engine, uploader, scanner, richTextEditor, optionsSources, numberSeparators, words } = form
      const view = await render(TestedPage, {
        providers: [
          provideZonelessChangeDetection(),
          provideFormancy(engine, words === undefined ? {} : { words }),
          ...(uploader === undefined ? [] : [provideFormancyUploader(uploader)]),
          ...(scanner === undefined ? [] : [provideFormancyScanner(scanner)]),
          ...(richTextEditor === undefined ? [] : [provideFormancyRichTextEditor(richTextEditor)]),
          ...(optionsSources === undefined ? [] : [provideFormancyOptionsSources(optionsSources)]),
          ...(numberSeparators === undefined ? [] : [provideFormancyNumberSeparators(numberSeparators)]),
          ...(extra.providers ?? []),
        ],
        inputs: { form },
      })
      fixture = view.fixture
    },
  }
}

export const createAngularDriver = (extra: { providers?: readonly Provider[] } = {}): RendererDriver => createPageDriver(angularRenderer(extra))
