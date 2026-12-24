import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { isAboutARow } from '@formancy/builder-core'
import type { CommandHelp, LayoutCommand, TreeCommand } from '@formancy/builder-core'
import { takeHostOutOfLayout } from './host.js'

/**
 * What a tree can be told, under it: each key, and a button that does the same (0289).
 *
 * The React builder's `CommandLegend`, drawn as the same elements. A command with nothing to act on
 * is said to be unavailable and is not `disabled`, which would drop the focus of whoever just
 * removed the last row with it.
 */
@Component({
  selector: 'formancy-command-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl [attr.data-formancy-part]="part()">
      @for (entry of commands(); track entry.keys) {
        <div>
          <dt>{{ entry.keys }}</dt>
          <dd>
            @if (entry.command; as command) {
              <button type="button" [attr.aria-disabled]="!hasRow() && isAboutARow(command) ? true : null" (click)="run.emit(command)">{{ entry.what }}</button>
            } @else {
              {{ entry.what }}
            }
          </dd>
        </div>
      }
    </dl>
  `,
})
export class FormancyCommandLegend<Command extends TreeCommand | LayoutCommand> {
  readonly part = input.required<'builder-keys' | 'layout-keys'>()
  readonly commands = input.required<ReadonlyArray<CommandHelp<Command>>>()
  /** Whether somebody is on a row, which an empty tree has none of. */
  readonly hasRow = input.required<boolean>()
  readonly run = output<Command>()

  protected readonly isAboutARow = isAboutARow

  constructor() {
    takeHostOutOfLayout()
  }
}
