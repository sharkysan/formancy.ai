import type { RendererDriver, SubmitResult } from './driver.js'
import { BACK_COMMAND, NEXT_COMMAND, addItemCommand, removeItemCommand } from './paths.js'
import type { FixtureStep, StepKind } from './types.js'
import { codesAt, shownAsCodes, summarize } from './messages.js'
import { structuralEqual, withoutRowIds } from './compare.js'

/*
 * What each step does to the form and what it asserts: the step's half of a run, which a new step
 * kind is written in. Split out of `runner.ts` when the budget refused the read-only steps (0258):
 * running a fixture — mounting, auditing, reporting what failed — changes for other reasons than
 * what one step means, as `compare.ts`'s equality did before it.
 */

export interface RunContext {
  readonly driver: RendererDriver
  /** The most recent `submit`, which `expectSubmit` asserts against. */
  lastSubmit?: SubmitResult
}

export interface Mismatch {
  readonly detail: string
  readonly expected: unknown
  readonly actual: unknown
}

export async function performStep(step: FixtureStep, context: RunContext): Promise<Mismatch | undefined> {
  const { driver } = context

  if ('set' in step) {
    for (const [path, value] of Object.entries(step.set)) await driver.fill(path, value)
    return undefined
  }

  if ('activate' in step) {
    await driver.activate(step.activate)
    return undefined
  }

  if ('addItem' in step) {
    await driver.activate(addItemCommand(step.addItem))
    return undefined
  }

  if ('removeItem' in step) {
    await driver.activate(removeItemCommand(step.removeItem.path, step.removeItem.index))
    return undefined
  }

  if ('next' in step) {
    await driver.activate(NEXT_COMMAND)
    return undefined
  }

  if ('back' in step) {
    await driver.activate(BACK_COMMAND)
    return undefined
  }

  if ('submit' in step) {
    context.lastSubmit = await driver.submit()
    return undefined
  }

  if ('expectVisible' in step) {
    const visible = await driver.visibleFields()
    const missing = step.expectVisible.filter((path) => !visible.includes(path))
    if (missing.length === 0) return undefined
    return {
      detail: `${list(missing)} should be visible`,
      expected: [...step.expectVisible],
      actual: [...visible],
    }
  }

  if ('expectHidden' in step) {
    const visible = await driver.visibleFields()
    const shown = step.expectHidden.filter((path) => visible.includes(path))
    if (shown.length === 0) return undefined
    return {
      detail: `${list(shown)} should be hidden`,
      expected: [],
      actual: shown,
    }
  }

  if ('expectValue' in step) {
    const expected = step.expectValue
    const actual: Record<string, unknown> = {}
    for (const path of Object.keys(expected)) actual[path] = await driver.valueOf(path)
    if (structuralEqual(expected, actual)) return undefined
    return { detail: 'values differ', expected, actual }
  }

  if ('expectShown' in step) {
    if (driver.shownOf === undefined) {
      return {
        detail: 'this driver has no shownOf, so it cannot say what a control shows; implement it, or skip the case saying why',
        expected: step.expectShown,
        actual: undefined,
      }
    }
    const actual: Record<string, string> = {}
    for (const path of Object.keys(step.expectShown)) actual[path] = await driver.shownOf(path)
    if (structuralEqual(step.expectShown, actual)) return undefined
    return { detail: 'the text shown differs', expected: step.expectShown, actual }
  }

  if ('expectOffered' in step) {
    if (driver.offers === undefined) {
      return {
        detail: 'this driver has no offers, so it cannot say whether a control is drawn; implement it, or skip the case saying why',
        expected: step.expectOffered,
        actual: undefined,
      }
    }
    const actual: Record<string, boolean> = {}
    for (const command of Object.keys(step.expectOffered)) actual[command] = await driver.offers(command)
    if (structuralEqual(step.expectOffered, actual)) return undefined
    return { detail: 'the controls a person can find differ', expected: step.expectOffered, actual }
  }

  if ('expectReadOnly' in step) {
    if (driver.readOnlyOf === undefined) {
      return {
        detail: 'this driver has no readOnlyOf, so it cannot say whether a control takes an answer; implement it, or skip the case saying why',
        expected: step.expectReadOnly,
        actual: undefined,
      }
    }
    const actual: Record<string, boolean> = {}
    for (const path of Object.keys(step.expectReadOnly)) actual[path] = await driver.readOnlyOf(path)
    if (structuralEqual(step.expectReadOnly, actual)) return undefined
    return { detail: 'which controls take an answer differs', expected: step.expectReadOnly, actual }
  }

  if ('expectOptions' in step) {
    if (driver.optionsOf === undefined) {
      return {
        detail: 'this driver has no optionsOf, so it cannot say what a control offers to choose; implement it, or skip the case saying why',
        expected: step.expectOptions,
        actual: undefined,
      }
    }
    const actual: Record<string, readonly string[]> = {}
    for (const path of Object.keys(step.expectOptions)) actual[path] = await driver.optionsOf(path)
    if (structuralEqual(step.expectOptions, actual)) return undefined
    return { detail: 'the options a person can choose from differ', expected: step.expectOptions, actual }
  }

  if ('expectErrors' in step) {
    const messages = await driver.errorsFor()
    const expected: Record<string, readonly string[]> = {}
    const actual: Record<string, readonly string[]> = {}
    for (const [path, codes] of Object.entries(step.expectErrors)) {
      expected[path] = [...codes].sort()
      actual[path] = codesAt(messages, path)
    }
    if (!structuralEqual(expected, actual)) return { detail: 'message codes differ', expected, actual }
    const coded = shownAsCodes(messages)
    if (coded.length === 0) return undefined
    return { detail: 'an error is shown as its code rather than said', expected: [], actual: coded.map(summarize) }
  }

  if ('expectNoErrors' in step) {
    const scope = step.expectNoErrors
    const messages = await driver.errorsFor()
    const offending = scope === true ? messages : messages.filter((message) => scope.includes(message.path))
    if (offending.length === 0) return undefined
    return { detail: 'there should be no messages', expected: [], actual: offending.map(summarize) }
  }

  if ('expectSubmit' in step) {
    const result = context.lastSubmit
    if (result === undefined) {
      return { detail: 'no submit step has run yet', expected: step.expectSubmit, actual: undefined }
    }
    if (result.status !== step.expectSubmit.status) {
      return {
        detail: `submit was ${result.status}`,
        expected: step.expectSubmit.status,
        actual: { status: result.status, messages: result.messages.map(summarize) },
      }
    }
    const data = step.expectSubmit.data
    if (data !== undefined && !structuralEqual(data, withoutRowIds(result.data))) {
      return {
        detail: 'the submitted payload differs',
        expected: data,
        actual: withoutRowIds(result.data),
      }
    }
    return undefined
  }

  if ('expectPage' in step) {
    const page = await driver.currentPage()
    if (page === step.expectPage) return undefined
    return { detail: 'the wizard is on another page', expected: step.expectPage, actual: page }
  }

  return assertNever(step)
}

/**
 * Which steps can change the DOM, and therefore what is worth auditing after.
 *
 * A total record rather than a list, so the day a step kind is added the
 * compiler asks whether it mutates instead of quietly answering no — and a
 * new interactive step that silently stopped being audited is precisely the
 * hole this table exists to keep shut.
 *
 * The `expect*` kinds are reads. Auditing after one would audit the same DOM
 * twice and report the same violation twice.
 */
export const MUTATES: Record<StepKind, boolean> = {
  set: true,
  activate: true,
  addItem: true,
  removeItem: true,
  next: true,
  back: true,
  submit: true,
  expectVisible: false,
  expectHidden: false,
  expectValue: false,
  expectShown: false,
  expectOffered: false,
  expectReadOnly: false,
  expectOptions: false,
  expectErrors: false,
  expectNoErrors: false,
  expectSubmit: false,
  expectPage: false,
}

function list(paths: readonly string[]): string {
  return paths.map((path) => JSON.stringify(path)).join(', ')
}

function assertNever(value: never): never {
  throw new TypeError(`Unhandled step: ${JSON.stringify(value)}`)
}
