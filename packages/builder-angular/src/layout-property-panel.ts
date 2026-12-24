import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { editableLayoutPropertiesFor, inWords, languageEdited, layoutNodeAt, layoutPropertyHeading, offerLayoutWords } from '@formancy/builder-core'
import type { Typing } from '@formancy/builder-core'
import { takeHostOutOfLayout } from './host.js'
import type { BuilderSession, EditableProperty, LayoutAddress, LayoutNode } from './types.js'
import { FormancyProperty } from './property-panel.js'
import { injectBuilderView } from './view.js'

/**
 * The property panel for a node in the arrangement.
 *
 * Generated from the spec's JSON Schema, exactly as the field panel is and for the
 * same reason. Writes go through one generic command, `setLayoutNodeProperty`,
 * attempted against the validator — so a span wider than its table leaves the
 * document where it was, and this panel does not have to know that rule.
 *
 * It is also where the property control's **draft** earns its keep. `span` is
 * `anyOf: [integer, const "all"]`, so typing "all" offers "a", then "al", then
 * "all" — the first two are refused, and a box bound straight to the document
 * re-renders empty, putting the next keystroke into an empty box. The word cannot
 * be typed at all.
 */
@Component({
  selector: 'formancy-layout-property-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormancyProperty],
  template: `
    @if (node(); as current) {
      <div data-formancy-part="layout-property-panel">
        <h2>{{ heading() }}</h2>
        <p data-formancy-part="property-panel-type">{{ current.kind }}</p>
        @if (language(); as locale) {
          <p data-formancy-part="property-panel-language">{{ session().text('property.language', { locale }) }}</p>
        }

        <!-- No "nothing to configure" branch, because there is no such node:
             every layout kind the format defines can span, so the list is never
             empty. properties.test.ts derives that, so a kind added without a
             property fails there rather than reaching a branch nobody could see.
             The React panel carried one and it could never render. -->
        <!-- By node and property, as the field panel's are, each writing to the node it was drawn for. -->
        @for (row of rows(); track row.id) {
          <formancy-property
            [property]="row.property"
            [value]="shown()?.[row.property.name]"
            [text]="session().text"
            (changed)="set(row.address, row.property.name, $event)"
            (left)="set(row.address, row.property.name, $event, 'left')"
          />
        }
      </div>
    }
  `,
})
export class FormancyLayoutPropertyPanel {
  readonly session = input.required<BuilderSession>()
  /** The node being edited, read live from the document rather than captured. */
  readonly address = input.required<LayoutAddress>()

  protected readonly view = injectBuilderView(this.session)

  protected readonly node = computed((): LayoutNode | undefined => {
    const at = this.address()
    return layoutNodeAt(this.view().document, at.layout, at.path)
  })
  /** The kind, not the node's own label, which is one of the properties edited here. */
  protected readonly heading = computed(() => {
    const node = this.node()
    return node === undefined ? '' : layoutPropertyHeading(node.kind, this.session().text)
  })
  protected readonly rows = computed(() => {
    const address = this.address()
    return this.properties().map((property) => ({ id: `${address.layout}/${address.path.join('.')}/${property.name}`, address, property }))
  })
  /** What a translated heading says, not the reference the document holds (0288). */
  protected readonly shown = computed(() => inWords(this.view().document, this.node()) as Record<string, unknown> | undefined)
  /** The language the words here are in, where the form has others that keep theirs (0288). */
  protected readonly language = computed(() => languageEdited(this.view().document, this.node()))
  protected readonly properties = computed((): EditableProperty[] => editableLayoutPropertiesFor(this.node()?.kind ?? '', this.session().text))

  constructor() {
    takeHostOutOfLayout()
  }

  protected set(address: LayoutAddress, name: string, value: unknown, when: Typing = 'typing'): void {
    offerLayoutWords(this.session(), address, name, value, when)
  }
}
