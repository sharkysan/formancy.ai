import { isAboutARow } from '@formancy/builder-core'
import type { CommandHelp, LayoutCommand, TreeCommand } from '@formancy/builder-core'
import type { ReactElement } from 'react'

/**
 * What a tree can be told, under it: each key, and a button that does the same (0289).
 *
 * The legend rather than a toolbar beside it. It named every command already, so a button there
 * adds a way in and no second list to read.
 */
export function CommandLegend<Command extends TreeCommand | LayoutCommand>({
  part,
  commands,
  hasRow,
  onRun,
}: {
  part: 'builder-keys' | 'layout-keys'
  commands: ReadonlyArray<CommandHelp<Command>>
  /** Whether somebody is on a row, which an empty tree has none of. */
  hasRow: boolean
  onRun: (command: Command) => void
}): ReactElement {
  return (
    <dl data-formancy-part={part}>
      {commands.map(({ keys, what, command }) => (
        <div key={keys}>
          <dt>{keys}</dt>
          <dd>
            {command === undefined ? (
              what
            ) : (
              // Said to be unavailable and not `disabled`, which would drop the focus of whoever
              // just removed the last row with it.
              <button type="button" aria-disabled={!hasRow && isAboutARow(command) ? true : undefined} onClick={() => onRun(command)}>
                {what}
              </button>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
