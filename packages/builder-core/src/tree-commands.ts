import type { BuilderSession } from './session.js'

/**
 * What the two trees can be told to do, and by which key: one table for the key handler, the
 * legend and the buttons in it, in both builders
 * ([0289](../../../docs/decisions/0289-every-command-of-a-tree-has-a-button.md)).
 *
 * The keys were a `switch` in each of four components and the legend a list beside them, so a
 * command could be in one and not in the other, and none of them had a button.
 */

/** A command on the structure tree. */
export type TreeCommand = 'add' | 'addPage' | 'unwrap' | 'duplicate' | 'move' | 'saveBlock' | 'remove' | 'undo' | 'redo'
/** A command on the arrangement's tree. */
export type LayoutCommand = 'add' | 'move' | 'unwrap' | 'wrap' | 'remove' | 'undo' | 'redo'

/** One row of a legend: the key, what it does, and the command, where the row is one command. */
export interface CommandHelp<Command extends string> {
  readonly keys: string
  readonly what: string
  /** Absent for the arrows, which move among rows a pointer reaches by itself. */
  readonly command?: Command
}

const TREE_KEYS: Readonly<Record<string, TreeCommand>> = {
  a: 'add',
  p: 'addPage',
  u: 'unwrap',
  d: 'duplicate',
  m: 'move',
  b: 'saveBlock',
  Delete: 'remove',
  Backspace: 'remove',
}

const LAYOUT_KEYS: Readonly<Record<string, LayoutCommand>> = {
  a: 'add',
  m: 'move',
  u: 'unwrap',
  w: 'wrap',
  Delete: 'remove',
  Backspace: 'remove',
}

/** Whether a command is about the row somebody is on, so that a tree with no rows has nothing for it. */
export function isAboutARow(command: TreeCommand | LayoutCommand): boolean {
  return !['add', 'addPage', 'undo', 'redo'].includes(command)
}

/** What Ctrl and a key do to the document, in either tree. */
export function historyCommandFor(key: string): 'undo' | 'redo' | undefined {
  const name = key.toLowerCase()
  return name === 'z' ? 'undo' : name === 'y' ? 'redo' : undefined
}

/** The structure tree's command for a key, as a `KeyboardEvent` names it. */
export function treeCommandFor(key: string): TreeCommand | undefined {
  return commandFor(TREE_KEYS, key)
}

/** The arrangement tree's command for a key, as a `KeyboardEvent` names it. */
export function layoutCommandFor(key: string): LayoutCommand | undefined {
  return commandFor(LAYOUT_KEYS, key)
}

function commandFor<Command extends string>(keys: Readonly<Record<string, Command>>, key: string): Command | undefined {
  // A letter with Shift or Caps Lock is the same command.
  const name = key.length === 1 ? key.toLowerCase() : key
  return Object.hasOwn(keys, name) ? keys[name] : undefined
}

/** The structure tree's legend, in the session's language. */
export function treeCommands(
  session: BuilderSession,
  /** Whether the host keeps blocks: only then is saving one a command worth naming (0135). */
  options: { blocks?: boolean } = {},
): ReadonlyArray<CommandHelp<TreeCommand>> {
  const { text } = session
  return [
    { keys: '↑ ↓', what: text('keys.arrows.what') },
    { keys: 'a', what: text('keys.add.what'), command: 'add' },
    { keys: 'p', what: text('keys.addPage.what'), command: 'addPage' },
    { keys: 'u', what: text('keys.unwrap.what'), command: 'unwrap' },
    { keys: 'd', what: text('keys.duplicate.what'), command: 'duplicate' },
    { keys: 'm', what: text('keys.move.what'), command: 'move' },
    ...(options.blocks === true ? [{ keys: 'b', what: text('keys.block.what'), command: 'saveBlock' } as const] : []),
    { keys: text('keys.delete.key'), what: text('keys.delete.what'), command: 'remove' },
    { keys: text('keys.undo.key'), what: text('keys.undo.what'), command: 'undo' },
    { keys: text('keys.redo.key'), what: text('keys.redo.what'), command: 'redo' },
  ]
}

/** The arrangement tree's legend, in the session's language. */
export function layoutCommands(session: BuilderSession): ReadonlyArray<CommandHelp<LayoutCommand>> {
  const { text } = session
  return [
    { keys: '↑ ↓', what: text('keys.layout.arrows.what') },
    { keys: 'a', what: text('keys.layout.add.what'), command: 'add' },
    { keys: 'm', what: text('keys.layout.move.what'), command: 'move' },
    { keys: 'u', what: text('keys.layout.unwrap.what'), command: 'unwrap' },
    { keys: 'w', what: text('keys.layout.wrap.what'), command: 'wrap' },
    { keys: text('keys.delete.key'), what: text('keys.layout.delete.what'), command: 'remove' },
    { keys: text('keys.undo.key'), what: text('keys.undo.what'), command: 'undo' },
    { keys: text('keys.redo.key'), what: text('keys.redo.what'), command: 'redo' },
  ]
}
