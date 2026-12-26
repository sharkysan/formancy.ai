import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked, viewChild, viewChildren } from '@angular/core'
import type { ElementRef } from '@angular/core'
import type { FieldSnapshot } from '@formancy/core'
import { applyRichCommand } from '@formancy/spec'
import type { RichCommand } from '@formancy/spec'
import { FormancyRichText } from '../rich-text.js'
import { injectRichTextEditorFactory } from '../rich-text-editor.js'
import type { RichTextEditorHandle, RichTextEditorState } from '../rich-text-editor.js'
import type { FormWordId } from '@formancy/core/words'
import { FormancyTextPipe, injectFormText } from '../text.js'
import { FieldComponentBase, FormancyFieldShell } from './field-shell.js'

/**
 * What the engine composed for the field's control, for a surface that is none.
 *
 * All of it, rather than each by its name: `aria-invalid` and `aria-busy` come and go, and one that is not on a list here
 * would be said by every control but this one. By `aria-labelledby`, since a label's `for` does not reach a div, and with
 * `aria-disabled`, since a div has no `disabled`.
 */
function surfaceState({ props: { control, label }, disabled }: FieldSnapshot): RichTextEditorState {
  const attributes: Record<string, string> = {
    id: control.id,
    'aria-labelledby': label.id,
    // The editing surface is a CHILD of the mount point, so it is the element a theme has to style. Named here rather than
    // left as the editor library's own class, so a theme is not coupled to TipTap.
    'data-formancy-part': 'richtext-surface',
  }
  for (const [name, value] of Object.entries(control)) {
    if (name.startsWith('aria-') && value !== undefined) attributes[name] = String(value)
  }
  if (disabled) attributes['aria-disabled'] = 'true'
  return { editable: !disabled, attributes }
}

/**
 * The rich text control, over a stored grammar rather than HTML.
 *
 * One file per control, because a control changes for its own reasons.
 * These were one 1,909-line file — the second largest in the repository,
 * and the place things went.
 */
/**
 * Formatted text, written as the restricted markup the spec defines.
 *
 * **Two surfaces over one value.** By default a toolbar over a textarea, whose
 * transformations live in `@formancy/spec` so a Bold button cannot mean one
 * thing here and something else in React. When the host provides an editor
 * factory, a contenteditable surface instead — which was refused in
 * [0052](../../../docs/decisions/0052-richtext-is-not-html.md) and admitted in
 * [0061](../../../docs/decisions/0061-tiptap-over-the-closed-grammar.md) once
 * the reason was read properly: 0052's argument was against a string of HTML
 * crossing the boundary, not against contenteditable, and a ProseMirror schema
 * built from the grammar cannot produce markup the grammar has no way to store.
 *
 * The factory is the host's because ProseMirror is larger than this whole
 * package and most forms have no rich-text field. Its absence is the default and
 * costs only the WYSIWYG surface.
 */
@Component({
  selector: 'formancy-rich-text-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyFieldShell, FormancyRichText, FormancyTextPipe],
  template: `
    <formancy-field-shell [field]="field" [label]="context.label" [path]="context.path">
      @if (make !== null) {
        <!-- The toolbar stays. An editor library brings keyboard shortcuts and
             no toolbar UI, so leaving ours out left Bold reachable by Ctrl+B and
             by no visible control. One toolbar drives either surface, over the
             same RichCommand values. The preview does go: the surface IS the
             preview, which is the whole reason somebody wanted it. -->
        <div
          role="toolbar"
          [attr.aria-label]="toolbarLabel()"
          data-formancy-part="richtext-toolbar"
          (keydown)="onToolbarKey($event)"
        >
          @for (entry of commands; track entry.command; let i = $index) {
            <button
              type="button"
              #toolbarButton
              [disabled]="field.snapshot().disabled"
              [attr.tabindex]="i === active() ? 0 : -1"
              data-formancy-part="richtext-button"
              (focus)="active.set(i)"
              (click)="press(entry.command)"
            >
              <span aria-hidden="true">{{ entry.glyph }}</span>
              <span data-formancy-part="visually-hidden">{{ entry.name | formancyText }}</span>
            </button>
          }
        </div>
        <div #editorHost data-formancy-part="richtext-editor" (focusout)="field.touch()"></div>
      } @else {
      <!-- The ARIA toolbar pattern: ONE tab stop for the row, arrows within
           it. Five buttons that each took a tab press would put five stops
           between a keyboard user and the box they came to type in. -->
      <div
        role="toolbar"
        [attr.aria-label]="toolbarLabel()"
        data-formancy-part="richtext-toolbar"
        (keydown)="onToolbarKey($event)"
      >
        @for (entry of commands; track entry.command; let i = $index) {
          <button
            type="button"
            #toolbarButton
            [disabled]="field.snapshot().disabled"
            [attr.tabindex]="i === active() ? 0 : -1"
            data-formancy-part="richtext-button"
            (focus)="active.set(i)"
            (click)="press(entry.command)"
          >
            <span aria-hidden="true">{{ entry.glyph }}</span>
            <span data-formancy-part="visually-hidden">{{ entry.name | formancyText }}</span>
          </button>
        }
      </div>
      <textarea
        #box
        [id]="control().id"
        [attr.name]="control().name"
        [attr.aria-describedby]="control()['aria-describedby']"
        [attr.aria-invalid]="control()['aria-invalid']"
        [attr.aria-busy]="control()['aria-busy']"
        [attr.aria-required]="control()['aria-required']"
        [disabled]="field.snapshot().disabled"
        rows="5"
        [value]="text()"
        (keydown)="onKey($event)"
        (input)="field.setValue($any($event.target).value)"
        (blur)="field.touch()"
      ></textarea>
      <div data-formancy-part="richtext-preview">
        @if (text().trim() !== '') {
          <formancy-rich-text [source]="text()" />
        }
      </div>
      }
    </formancy-field-shell>
  `,
})
export class FormancyRichTextField extends FieldComponentBase {
  protected readonly text = computed(() => {
    const value = this.field.snapshot().value
    return typeof value === 'string' ? value : ''
  })

  protected readonly active = signal(0)

  /** Each button's name is the form's word for its command (0171); the glyph is decoration. */
  protected readonly commands: ReadonlyArray<{
    command: RichCommand
    name: FormWordId
    glyph: string
  }> = [
    { command: 'strong', name: 'richtext.strong', glyph: 'B' },
    { command: 'emphasis', name: 'richtext.emphasis', glyph: 'I' },
    { command: 'link', name: 'richtext.link', glyph: '↗' },
    { command: 'bulletList', name: 'richtext.bulletList', glyph: '•' },
    { command: 'orderedList', name: 'richtext.orderedList', glyph: '1.' },
  ]

  private readonly words = injectFormText()

  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box')
  private readonly toolbarButtons = viewChildren<ElementRef<HTMLButtonElement>>('toolbarButton')

  protected readonly make = injectRichTextEditorFactory()
  private readonly editorHost = viewChild<ElementRef<HTMLDivElement>>('editorHost')
  private handle: RichTextEditorHandle | undefined

  /**
   * What the form says of the surface: a rule that locks the field or opens it, a refusal, a check. An editor works through
   * its own document to take it on, so it is told when something is new and not for a key that changes none of it, and the
   * signal is the same one until then.
   */
  private readonly surface = computed<RichTextEditorState>(() => surfaceState(this.field.snapshot()), {
    equal: (one, other) => JSON.stringify(one) === JSON.stringify(other),
  })
  private told: RichTextEditorState | undefined

  /**
   * Mount once, then feed.
   *
   * A contenteditable rebuilt when the value changes loses the caret, the
   * selection and the undo stack, which is the difference between an editor and
   * a box that fights you. So the effect mounts on its first run and afterwards
   * only pushes a value that came from somewhere other than this editor —
   * comparing first, because pushing back the change it just reported would move
   * the caret to the end after every keystroke.
   */
  private readonly mounted = effect(() => {
    const next = this.text()
    const element = this.editorHost()?.nativeElement
    const make = this.make
    if (element === undefined || make === null) return

    if (this.handle === undefined) {
      // As it is now: an editor may report an answer while it is being made, and what comes of that is news to it.
      const made = untracked(this.surface)
      this.handle = make({
        element,
        value: next,
        onChange: (value) => {
          this.field.setValue(value)
        },
        ...made,
      })
      this.told = made
      return
    }

    if (this.handle.value() === next) return

    // And never while the person is in the editor.
    //
    // Without this the editor reverts its own change. Pressing Bold updates the
    // document, reports the new answer, and the signal re-runs this effect — but
    // for one run `next` is still the answer from BEFORE the command. That run
    // sees a difference, pushes the stale answer back, un-bolds the word and
    // reports THAT. Observed in the playground: the stored value went to
    // `**hello**` and back to `hello` on its own.
    //
    // A value arriving from elsewhere while somebody is typing is rare; losing
    // what they just did is not recoverable. So the sync waits for them to leave,
    // and the comparison above catches it then.
    if (element.contains(document.activeElement)) return

    this.handle.setValue(next)
  })

  private readonly telling = effect(() => {
    const state = this.surface()
    if (this.handle === undefined || this.told === state) return
    this.told = state
    this.handle.update?.(state)
  })

  private readonly cleanup = inject(DestroyRef).onDestroy(() => {
    // ProseMirror holds DOM listeners and a plugin state. One left per mounted
    // form is a leak that only shows up in a long-lived admin app.
    this.handle?.destroy()
    this.handle = undefined
  })

  /** Named with the field: a form may have several of these, and "toolbar"
   *  five times says nothing about which question is being answered. */
  protected toolbarLabel(): string {
    return this.words('richtext.toolbar', { label: this.context.label })
  }

  protected press(command: RichCommand): void {
    if (command === 'link') {
      // A prompt rather than a dialog this package would then own the
      // accessibility of. A host wanting its own replaces the field through
      // the component registry.
      const href = window.prompt(this.words('richtext.linkAddress'))
      if (href === null || href === '') return
      this.run(command, href)
      return
    }
    this.run(command)
  }

  protected onKey(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey)) return
    const key = event.key.toLowerCase()
    const command = key === 'b' ? 'strong' : key === 'i' ? 'emphasis' : undefined
    if (command === undefined) return
    event.preventDefault()
    this.run(command)
  }

  protected onToolbarKey(event: KeyboardEvent): void {
    const last = this.commands.length - 1
    const to =
      event.key === 'ArrowRight'
        ? this.active() + 1
        : event.key === 'ArrowLeft'
          ? this.active() - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : undefined
    if (to === undefined) return
    event.preventDefault()
    const index = (to + this.commands.length) % this.commands.length
    this.active.set(index)
    this.toolbarButtons()[index]?.nativeElement.focus()
  }

  private run(command: RichCommand, href?: string): void {
    // With a WYSIWYG surface mounted the markers are not what somebody
    // typed, so inserting them would put literal asterisks into their
    // answer. The command goes to the editor instead.
    if (this.handle !== undefined) {
      this.handle.run(command, href)
      return
    }

    const element = this.box()?.nativeElement
    if (element === undefined) return

    const next = applyRichCommand(command, { value: this.text(), start: element.selectionStart, end: element.selectionEnd }, href === undefined ? {} : { href })
    this.field.setValue(next.value)
    // After the signal has been written through to the DOM. An editor that
    // drops the caret to the end after every button is one nobody can use for
    // a second word.
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(next.start, next.end)
    })
  }
}
