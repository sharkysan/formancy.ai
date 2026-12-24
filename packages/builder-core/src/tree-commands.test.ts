import { describe, expect, test } from 'vitest'
import { historyCommandFor, isAboutARow, layoutCommandFor, layoutCommands, treeCommandFor, treeCommands } from './tree-commands.js'
import { base } from './session.test.js'
import { createBuilderSession } from './session.js'

describe('the commands of the two trees (0289)', () => {
  const session = createBuilderSession(base)

  // A row naming a key that does something else, or nothing, is a legend that lies: both are read
  // from one file now, and this holds the two tables in it to each other.
  test('each key a legend names runs the command of its row', () => {
    for (const { keys, command } of treeCommands(session, { blocks: true })) {
      if (command !== undefined) expect(treeCommandFor(keys) ?? historyCommandFor(keys.replace('Ctrl+', '')), keys).toBe(command)
    }
    for (const { keys, command } of layoutCommands(session)) {
      if (command !== undefined) expect(layoutCommandFor(keys) ?? historyCommandFor(keys.replace('Ctrl+', '')), keys).toBe(command)
    }
  })

  // Without a row a command has neither a button nor a word about its key.
  test('and each command has a row', () => {
    const named = (rows: ReadonlyArray<{ command?: string }>) => new Set(rows.flatMap(({ command }) => command ?? []))
    expect(named(treeCommands(session, { blocks: true }))).toEqual(
      new Set(['add', 'addPage', 'unwrap', 'duplicate', 'move', 'saveBlock', 'remove', 'undo', 'redo']),
    )
    expect(named(layoutCommands(session))).toEqual(new Set(['add', 'move', 'unwrap', 'wrap', 'remove', 'undo', 'redo']))
  })

  // A command about a row that is offered where there is none does nothing and says nothing.
  test('adding, and undo and redo, are what is left in a tree with no rows', () => {
    const left = [...treeCommands(session, { blocks: true }), ...layoutCommands(session)]
      .flatMap(({ command }) => command ?? [])
      .filter((command) => !isAboutARow(command))
    expect(new Set(left)).toEqual(new Set(['add', 'addPage', 'undo', 'redo']))
  })

  test('saving a block is named only where the host keeps blocks', () => {
    expect(treeCommands(session).some(({ command }) => command === 'saveBlock')).toBe(false)
  })

  test('a letter is the same command with Caps Lock on, and Backspace the same as Delete', () => {
    expect(treeCommandFor('A')).toBe('add')
    expect(layoutCommandFor('W')).toBe('wrap')
    expect(treeCommandFor('Backspace')).toBe('remove')
  })

  // A key's name is looked up in an object, and `constructor` is in every one.
  test('any other key is nobody’s', () => {
    for (const key of ['x', 'Enter', 'constructor', 'toString']) expect(treeCommandFor(key), key).toBeUndefined()
  })
})
