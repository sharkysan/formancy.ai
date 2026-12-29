import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core'
import {
  addOtherOption,
  changeFieldType,
  createBuilderText,
  propertiesOffered,
  inWords,
  languageEdited,
  nameOf,
  offerFieldWords,
  offersOther,
  paletteEntries,
  retypeTargets,
} from '@formancy/builder-core'
import type { BuilderText, PaletteEntry, Typing } from '@formancy/builder-core'
import type { FieldType } from '@formancy/spec'
import type { BuilderSession, DataGridColumn, EditableProperty, FieldDef, FieldOption } from './types.js'
import { takeHostOutOfLayout } from './host.js'
import { FormancyColumnsEditor } from './columns-editor.js'
import { onceLeftEmpty } from './left-empty.js'
import { FormancyNumberBox } from './number-box.js'
import { FormancyOptionsEditor } from './options-editor.js'
import { injectBuilderView } from './view.js'

let nextId = 0

/**
 * One property's control, generated from the spec's own JSON Schema.
 *
 * Shared by the field panel and, later, the layout panel: two renderings of "a
 * property from the schema" would drift, and the drift would be invisible —
 * both panels would look fine and one would quietly stop offering a kind the
 * schema grew.
 *
 * **It keeps a draft of the text**, for the reason the options editor does. The
 * document refuses invalid states and a person typing passes through them.
 * Measured in the React panel: `span` is `anyOf: [integer, const "all"]`, so
 * typing "all" offers "a", then "al", then "all" — the first two are refused,
 * the document does not change, and a box bound straight to it re-renders empty,
 * so the next keystroke lands in an empty box. The word could not be typed at
 * all. The box shows the draft, every edit is offered to the session, and a
 * refusal leaves the document where it was.
 */
@Component({
  selector: 'formancy-property',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyColumnsEditor, FormancyNumberBox, FormancyOptionsEditor],
  template: `
    @if (property().kind === 'options') {
      <formancy-options-editor
        [options]="asOptions(value())"
        [text]="text()"
        [pictures]="property().pictures === true"
        [exclusive]="property().exclusive === true"
        [keepPlace]="property().keepPlace === true"
        [list]="property().list ?? 'options'"
        (changed)="changed.emit($event.length === 0 ? undefined : $event)"
        (left)="left.emit($event)"
      />
    } @else if (property().kind === 'columns') {
      <!-- A datagrid's columns name this field's own children, so the editor
           needs them. Nothing else in the panel does, which is why they are
           passed rather than reached for. -->
      <formancy-columns-editor
        [columns]="asColumns(value())"
        [children]="childFields()"
        [text]="text()"
        (changed)="changed.emit($event.length === 0 ? undefined : $event)"
        (left)="left.emit($event)"
      />
    } @else {
      <div data-formancy-part="property">
        <label [attr.for]="id">{{ property().title }}</label>

        @switch (property().kind) {
          @case ('boolean') {
            <input
              [attr.id]="id"
              [attr.aria-describedby]="hintId()"
              type="checkbox"
              [checked]="asBoolean(value())"
              (change)="onCheck($event)"
            />
          }
          @case ('enum') {
            <select
              [attr.id]="id"
              [attr.aria-describedby]="hintId()"
              (change)="onSelect($event)"
            >
              <option value="" [selected]="asText(value()) === ''"></option>
              @for (choice of property().choices ?? []; track choice) {
                <option [value]="choice" [selected]="asText(value()) === choice">{{ choice }}</option>
              }
            </select>
          }
          @case ('strings') {
            <!-- One per line, not comma-separated: a media type has no comma in
                 it but an extension list somebody pastes from elsewhere often
                 does, and a separator that appears inside a value is one that
                 silently splits it. -->
            <textarea
              [attr.id]="id"
              [attr.aria-describedby]="hintId()"
              rows="3"
              [value]="asLines(value())"
              (input)="onLines($event)"
            ></textarea>
          }
          @case ('number') {
            <formancy-builder-number-box
              [boxId]="id"
              [value]="asNumber(value())"
              [minimum]="property().minimum"
              [describedBy]="hintId()"
              [text]="text()"
              (changed)="changed.emit($event)"
            />
          }
          @default {
            <input
              [attr.id]="id"
              [attr.aria-describedby]="hintId()"
              type="text"
              [value]="draft()"
              (input)="onText($event)"
              (blur)="onLeave($event)"
            />
          }
        }

        @if (property().description !== '') {
          <p [attr.id]="id + '-hint'" data-formancy-part="property-hint">
            {{ property().description }}
          </p>
        }
      </div>
    }
  `,
})
export class FormancyProperty {
  readonly property = input.required<EditableProperty>()
  readonly value = input<unknown>(undefined)
  /** The field's own children, which only the columns editor needs. */
  readonly childFields = input<readonly FieldDef[]>([])
  /** The session's language, for the two editors that have words of their own. */
  readonly text = input<BuilderText>(createBuilderText())
  readonly changed = output<unknown>()
  /** The same value, once somebody has left a box of words empty: while typing it is only on its way to others. */
  readonly left = output<unknown>()

  protected readonly id = `formancy-property-${String((nextId += 1))}`

  private readonly local = signal<string | null>(null)
  /** What this control last sent, so its own echo is not adopted as a change. */
  private pushed = ''

  protected readonly hintId = computed(() => (this.property().description === '' ? null : `${this.id}-hint`))

  protected readonly draft = computed((): string => {
    const incoming = this.asText(this.value())
    const held = this.local()
    if (held !== null && incoming === this.pushed) return held
    return incoming
  })

  constructor() {
    takeHostOutOfLayout()
  }

  protected asText(raw: unknown): string {
    return typeof raw === 'string' || typeof raw === 'number' ? String(raw) : ''
  }

  protected asNumber(raw: unknown): number | undefined {
    return typeof raw === 'number' ? raw : undefined
  }

  protected asBoolean(raw: unknown): boolean {
    return typeof raw === 'boolean' ? raw : this.property().default === true
  }

  protected asLines(raw: unknown): string {
    return Array.isArray(raw) ? (raw as unknown[]).map(String).join('\n') : ''
  }

  protected asOptions(raw: unknown): FieldOption[] {
    return Array.isArray(raw) ? (raw as FieldOption[]) : []
  }

  protected asColumns(raw: unknown): DataGridColumn[] {
    return Array.isArray(raw) ? (raw as DataGridColumn[]) : []
  }

  protected onCheck(event: Event): void {
    this.changed.emit((event.target as HTMLInputElement).checked)
  }

  protected onSelect(event: Event): void {
    this.changed.emit((event.target as HTMLSelectElement).value)
  }

  protected onLines(event: Event): void {
    const next = (event.target as HTMLTextAreaElement).value
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
    this.changed.emit(next.length === 0 ? undefined : next)
  }

  protected onLeave(event: Event): void {
    onceLeftEmpty(event, () => this.left.emit(undefined))
  }

  protected onText(event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    const property = this.property()

    // A property the format writes as "a number or a word" — `span` is
    // `anyOf: [integer, const "all"]` — needs the number handed over AS a
    // number. Read from the schema, never from the property's name, so the
    // next one written that way works without anybody remembering this.
    if (property.numericAlternative === true && /^-?\d+(\.\d+)?$/.test(raw)) {
      this.offer(raw, Number(raw))
      return
    }
    this.offer(raw, raw === '' ? undefined : raw)
  }

  private offer(text: string, parsed: unknown): void {
    this.local.set(text)
    this.pushed = this.asText(parsed)
    this.changed.emit(parsed)
  }
}

/**
 * The property panel: what the schema says this field type has.
 *
 * Generated rather than written out per type. Hand-write twenty-five panels and
 * they rot within two releases; generated, a property the format grows appears
 * with its own title and description and nobody has to remember it exists.
 *
 * The definition comes from the SESSION rather than from an input. A panel handed
 * a definition captured before the edit renders controls whose value never
 * changes, so every keystroke resets the box and only the last character
 * survives — a bug any consumer would reproduce by wiring it the obvious way.
 */
@Component({
  selector: 'formancy-property-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyProperty],
  template: `
    @if (def(); as field) {
      <div data-formancy-part="property-panel">
        <h2>{{ heading() }}</h2>
        <p data-formancy-part="property-panel-type">{{ field.type }}</p>
        @if (language(); as locale) {
          <p data-formancy-part="property-panel-language">{{ session().text('property.language', { locale }) }}</p>
        }
        @if (kinds().length > 0) {
          <!-- What kind of question the field asks, among the kinds it may become (0192). -->
          <div data-formancy-part="property">
            <label [for]="kindId">{{ kindLabel() }}</label>
            <select [id]="kindId" (change)="retype($event)">
              <option [value]="field.type" selected>{{ ownKind() }}</option>
              @for (kind of kinds(); track kind.type) {
                <option [value]="kind.type">{{ kind.title }}</option>
              }
            </select>
          </div>
        }

        <!-- By field and property: a control kept for the next field would keep what was typed
             for this one, and each writes to the field it was drawn for (0288). -->
        @for (row of rows(); track row.id) {
          <formancy-property
            [property]="row.property"
            [value]="shown()?.[row.property.name]"
            [childFields]="field.fields ?? []"
            [text]="session().text"
            (changed)="set(row.keyPath, row.property.name, $event)"
            (left)="set(row.keyPath, row.property.name, $event, 'left')"
          />
        }

        <!-- The option, the field asking what and the rules on it, in one step and one undo:
             three constructs an author would otherwise put together by hand (0202). -->
        @if (offersOther()) {
          <button type="button" (click)="addOther()">{{ session().text('other.add') }}</button>
        }
      </div>
    }
  `,
})
export class FormancyPropertyPanel {
  readonly session = input.required<BuilderSession>()
  /** The field being edited. Its definition is read from the live document. */
  readonly keyPath = input.required<readonly string[]>()

  protected readonly view = injectBuilderView(this.session)

  protected readonly def = computed((): FieldDef | undefined => {
    const path = this.keyPath()
    return this.view().nodes.find((candidate) => candidate.keyPath.length === path.length && candidate.keyPath.every((key, at) => key === path[at]))?.def
  })
  protected readonly heading = computed(() => {
    const field = this.def()
    return field === undefined ? '' : nameOf(this.view().document, field)
  })
  protected readonly rows = computed(() => {
    const keyPath = this.keyPath()
    return this.properties().map((property) => ({ id: `${keyPath.join('.')}/${property.name}`, keyPath, property }))
  })
  /** What the field's translated texts say, not the references the document holds (0288). */
  protected readonly shown = computed(() => inWords(this.view().document, this.def()) as Record<string, unknown> | undefined)
  /** The language the words here are in, where the form has others that keep theirs (0288). */
  protected readonly language = computed(() => languageEdited(this.view().document, this.def()))
  protected readonly properties = computed((): EditableProperty[] => {
    const field = this.def()
    return field === undefined ? [] : propertiesOffered(field, this.session().text)
  })

  constructor() {
    takeHostOutOfLayout()
  }

  protected readonly kindId = `formancy-property-${String((nextId += 1))}`
  protected readonly kindLabel = computed(() => this.session().text('retype.label'))
  /** The kinds this field may become; none for a group, a page or a repeater (0192). */
  protected readonly kinds = computed((): PaletteEntry[] => {
    this.view()
    return retypeTargets(this.session(), this.keyPath())
  })
  protected readonly ownKind = computed(() => {
    const type = this.def()?.type ?? ''
    return paletteEntries(undefined, this.session().text).find((entry) => entry.type === type)?.title ?? type
  })

  protected readonly offersOther = computed(() => {
    const field = this.def()
    return field !== undefined && offersOther(field)
  })

  protected addOther(): void {
    addOtherOption(this.session(), this.keyPath())
  }

  protected retype(event: Event): void {
    changeFieldType(this.session(), this.keyPath(), (event.target as HTMLSelectElement).value as FieldType)
  }

  protected set(keyPath: readonly string[], name: string, value: unknown, when: Typing = 'typing'): void {
    offerFieldWords(this.session(), keyPath, name, value, when)
  }
}
