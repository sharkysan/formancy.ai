/**
 * A malformed fixture must fail loudly rather than silently testing nothing.
 *
 * The cheapest way to make a conformance suite worthless is a case that no
 * longer asserts what its name says — a typo in a path, a step key that was
 * renamed, an expectation with nothing to expect against. Every one of those is
 * rejected here, with the position in the file that caused it.
 */

import { COMMAND_SEPARATOR, fieldAtPath, pageKeys, parseCommand } from './paths.js'
import type { ConformanceSchema, Fixture, FixtureStep, StepKind } from './types.js'
import { validateSchema } from './validate-schema.js'
import { refusedReadOnly, validateMount } from './mount.js'
import { asRecord, describeValue, isJsonValue, isStringArray } from './values.js'

export interface FixtureProblem {
  /** Where in the fixture, e.g. `steps[3].expectErrors.canton`. */
  readonly path: string
  readonly message: string
}

/** Thrown by `parseFixture`, carrying every problem found rather than the first. */
export class FixtureError extends Error {
  readonly problems: readonly FixtureProblem[]

  constructor(problems: readonly FixtureProblem[], label: string) {
    super(formatProblems(problems, label))
    this.name = 'FixtureError'
    this.problems = problems
  }
}

function formatProblems(problems: readonly FixtureProblem[], label: string): string {
  const lines = problems.map((problem) => `  - ${problem.path}: ${problem.message}`)
  return `Invalid fixture ${label}:\n${lines.join('\n')}`
}

/**
 * Every step key, in the order a reader of a fixture meets them.
 *
 * `Record<StepKind, true>` rather than a bare array so the compiler rejects a
 * step kind added to `FixtureStep` and forgotten here — a step key the
 * validator does not know is reported as a typo, which would turn a new step
 * kind into a mystery "unknown step" error at the far end of the toolchain.
 */
const STEP_KEYS: Record<StepKind, true> = {
  set: true,
  activate: true,
  addItem: true,
  removeItem: true,
  next: true,
  back: true,
  submit: true,
  expectVisible: true,
  expectHidden: true,
  expectValue: true,
  expectShown: true,
  expectOffered: true,
  expectReadOnly: true,
  expectOptions: true,
  expectErrors: true,
  expectNoErrors: true,
  expectSubmit: true,
  expectPage: true,
}

const stepKeyNames = Object.keys(STEP_KEYS)

/**
 * Membership goes through a Set, never through the `in` operator on the record:
 * `'toString' in STEP_KEYS` is true via Object.prototype, so `in` would accept
 * any inherited name as a step key or a field type and crash the validator
 * further down. The records above stay for their compile-time totality only.
 */
const STEP_KEY_SET: ReadonlySet<string> = new Set(stepKeyNames)

/** The single key of a parsed step, for reporting. */
export function stepKind(step: FixtureStep): StepKind {
  const keys = Object.keys(step).filter((key) => STEP_KEY_SET.has(key))
  // Unreachable for a parsed fixture: `validateFixture` rejects any other shape.
  if (keys.length !== 1) throw new TypeError(`Not a step: ${JSON.stringify(step)}`)
  return keys[0] as StepKind
}

/** Validate and narrow, or throw a `FixtureError` naming every problem. */
export function parseFixture(value: unknown): Fixture {
  const problems = validateFixture(value)
  if (problems.length > 0) throw new FixtureError(problems, labelOf(value))
  return value as Fixture
}

function labelOf(value: unknown): string {
  const record = asRecord(value)
  const name = record?.['name']
  return typeof name === 'string' && name !== '' ? `"${name}"` : '(unnamed)'
}

/** Validate a value against the fixture format. An empty result means valid. */
export function validateFixture(value: unknown): readonly FixtureProblem[] {
  const fixture = asRecord(value)
  if (fixture === undefined) {
    return [{ path: '$', message: `expected an object, got ${describeValue(value)}` }]
  }

  const problems: FixtureProblem[] = []

  if (typeof fixture['name'] !== 'string' || fixture['name'] === '') {
    problems.push({ path: 'name', message: 'expected a non-empty string' })
  }
  if (fixture['description'] !== undefined && typeof fixture['description'] !== 'string') {
    problems.push({ path: 'description', message: 'expected a string' })
  }
  if (fixture['tags'] !== undefined && !isStringArray(fixture['tags'])) {
    problems.push({ path: 'tags', message: 'expected an array of strings' })
  }

  const schemaProblems = validateSchema(fixture['schema'], 'schema')
  problems.push(...schemaProblems)

  // Path references are only checked against a schema that is itself sound;
  // otherwise one broken schema reports a problem per step and buries its cause.
  const schema = schemaProblems.length === 0 ? (fixture['schema'] as ConformanceSchema) : undefined

  const initialValues = fixture['initialValues']
  if (initialValues !== undefined) {
    const record = asRecord(initialValues)
    if (record === undefined) {
      problems.push({ path: 'initialValues', message: 'expected an object' })
    } else {
      problems.push(...validateValueMap(record, 'initialValues', schema))
    }
  }

  problems.push(...validateMount(fixture))

  const steps = fixture['steps']
  if (!Array.isArray(steps)) {
    problems.push({ path: 'steps', message: `expected an array, got ${describeValue(steps)}` })
  } else if (steps.length === 0) {
    problems.push({ path: 'steps', message: 'expected at least one step' })
  } else {
    let submitted = false
    steps.forEach((step, index) => {
      problems.push(...validateStep(step, `steps[${index}]`, schema, submitted))
      if (asRecord(step)?.['submit'] === true) submitted = true
      if (fixture['readOnly'] !== true) return
      for (const [key, payload] of Object.entries(asRecord(step) ?? {})) {
        const refusal = refusedReadOnly(key, payload)
        if (refusal !== undefined) problems.push({ path: `steps[${index}].${key}`, message: refusal })
      }
    })
  }

  return problems
}

function validateStep(value: unknown, at: string, schema: ConformanceSchema | undefined, precededBySubmit: boolean): FixtureProblem[] {
  const step = asRecord(value)
  if (step === undefined) {
    return [{ path: at, message: `expected an object, got ${describeValue(value)}` }]
  }

  const keys = Object.keys(step)
  const known = keys.filter((key) => STEP_KEY_SET.has(key))

  if (known.length === 0) {
    return [
      {
        path: at,
        message: `unknown step ${JSON.stringify(keys[0] ?? '')}; expected exactly one of ${stepKeyNames.join(', ')}`,
      },
    ]
  }
  if (known.length > 1 || known.length !== keys.length) {
    return [
      {
        path: at,
        message: `expected exactly one step key, got ${keys.map((key) => JSON.stringify(key)).join(', ')}`,
      },
    ]
  }

  const kind = known[0] as StepKind
  const payload = step[kind]
  const where = `${at}.${kind}`

  switch (kind) {
    case 'set':
    case 'expectValue': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object of path to value' }]
      if (Object.keys(record).length === 0) {
        return [{ path: where, message: 'expected at least one path' }]
      }
      return validateValueMap(record, where, schema)
    }

    case 'expectShown': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object of path to the text shown' }]
      if (Object.keys(record).length === 0) return [{ path: where, message: 'expected at least one path' }]
      return Object.entries(record).flatMap(([path, text]) => {
        const problems = fieldPathProblems(path, `${where}.${path}`, schema)
        if (typeof text !== 'string') problems.push({ path: `${where}.${path}`, message: 'expected the text the control shows' })
        return problems
      })
    }

    case 'expectOffered': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object of command path to true or false' }]
      if (Object.keys(record).length === 0) return [{ path: where, message: 'expected at least one command' }]
      return Object.entries(record).flatMap(([path, offered]) => {
        const problems = commandPathProblems(path, `${where}.${path}`, schema)
        if (typeof offered !== 'boolean') problems.push({ path: `${where}.${path}`, message: 'expected true or false' })
        return problems
      })
    }

    case 'expectReadOnly': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object of path to true or false' }]
      if (Object.keys(record).length === 0) return [{ path: where, message: 'expected at least one path' }]
      return Object.entries(record).flatMap(([path, readOnly]) => {
        const problems = fieldPathProblems(path, `${where}.${path}`, schema)
        if (typeof readOnly !== 'boolean') problems.push({ path: `${where}.${path}`, message: 'expected true or false' })
        return problems
      })
    }

    case 'expectOptions': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object of path to the option values drawn' }]
      if (Object.keys(record).length === 0) return [{ path: where, message: 'expected at least one path' }]
      return Object.entries(record).flatMap(([path, values]) => {
        const problems = choicePathProblems(path, `${where}.${path}`, schema)
        if (!isStringArray(values)) problems.push({ path: `${where}.${path}`, message: 'expected an array of option values, in the order drawn' })
        return problems
      })
    }

    case 'expectVisible':
    case 'expectHidden': {
      if (!isStringArray(payload)) return [{ path: where, message: 'expected an array of paths' }]
      if (payload.length === 0) return [{ path: where, message: 'expected at least one path' }]
      return payload.flatMap((path, index) => fieldPathProblems(path, `${where}[${index}]`, schema))
    }

    case 'expectErrors': {
      const record = asRecord(payload)
      if (record === undefined) {
        return [{ path: where, message: 'expected an object of path to message codes' }]
      }
      if (Object.keys(record).length === 0) {
        return [{ path: where, message: 'expected at least one path' }]
      }
      return Object.entries(record).flatMap(([path, codes]) => {
        const problems = fieldPathProblems(path, `${where}.${path}`, schema)
        if (!isStringArray(codes)) {
          problems.push({
            path: `${where}.${path}`,
            message: 'expected an array of message codes, e.g. ["required"]',
          })
        }
        return problems
      })
    }

    case 'expectNoErrors': {
      if (payload === true) return []
      if (!isStringArray(payload)) return [{ path: where, message: 'expected true or an array of paths' }]
      if (payload.length === 0) return [{ path: where, message: 'expected true or at least one path' }]
      return payload.flatMap((path, index) => fieldPathProblems(path, `${where}[${index}]`, schema))
    }

    case 'submit':
    case 'next':
    case 'back':
      return payload === true ? [] : [{ path: where, message: 'expected true' }]

    case 'expectSubmit': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected an object' }]
      const problems: FixtureProblem[] = []
      if (!precededBySubmit) {
        // There is no submit result to assert against, so the step would either
        // pass for free or fail for a reason that has nothing to do with the
        // renderer. Either way the case stops meaning what it says.
        problems.push({ path: where, message: 'no submit step runs before it' })
      }
      if (record['status'] !== 'accepted' && record['status'] !== 'rejected') {
        problems.push({ path: `${where}.status`, message: 'expected "accepted" or "rejected"' })
      }
      if (record['data'] !== undefined && !isJsonValue(record['data'])) {
        problems.push({ path: `${where}.data`, message: 'expected JSON' })
      }
      return problems
    }

    case 'activate': {
      if (typeof payload !== 'string' || payload === '') {
        return [{ path: where, message: 'expected a field path or a command path such as "contacts#add"' }]
      }
      const target = payload.split(COMMAND_SEPARATOR)[0] ?? ''
      // A bare command such as "#next" addresses the form itself, not a field.
      return target === '' ? [] : fieldPathProblems(target, where, schema)
    }

    case 'addItem': {
      if (typeof payload !== 'string' || payload === '') {
        return [{ path: where, message: 'expected a repeater path' }]
      }
      return repeaterPathProblems(payload, where, schema, 'addLabel')
    }

    case 'removeItem': {
      const record = asRecord(payload)
      if (record === undefined) return [{ path: where, message: 'expected { path, index }' }]
      const problems: FixtureProblem[] = []
      if (typeof record['path'] !== 'string' || record['path'] === '') {
        problems.push({ path: `${where}.path`, message: 'expected a repeater path' })
      } else {
        problems.push(...repeaterPathProblems(record['path'], `${where}.path`, schema, 'removeLabel'))
      }
      if (typeof record['index'] !== 'number' || !Number.isInteger(record['index']) || record['index'] < 0) {
        problems.push({ path: `${where}.index`, message: 'expected a non-negative integer' })
      }
      return problems
    }

    case 'expectPage': {
      if (typeof payload !== 'string' || payload === '') {
        return [{ path: where, message: 'expected a page key' }]
      }
      if (schema !== undefined && !pageKeys(schema).includes(payload)) {
        return [{ path: where, message: `no page with key ${JSON.stringify(payload)}` }]
      }
      return []
    }

    default:
      return assertNever(kind)
  }
}

function validateValueMap(record: Record<string, unknown>, at: string, schema: ConformanceSchema | undefined): FixtureProblem[] {
  return Object.entries(record).flatMap(([path, value]) => {
    const problems = fieldPathProblems(path, `${at}.${path}`, schema)
    if (!isJsonValue(value)) {
      problems.push({ path: `${at}.${path}`, message: `expected JSON, got ${describeValue(value)}` })
    }
    return problems
  })
}

/**
 * A path a fixture names must exist in the schema it ships with.
 *
 * Without this check a typo turns an assertion into a tautology: `expectHidden`
 * on a misspelled path passes, and the case silently tests nothing for years.
 */
function fieldPathProblems(path: string, at: string, schema: ConformanceSchema | undefined): FixtureProblem[] {
  if (schema === undefined) return []
  if (fieldAtPath(schema, path) === undefined) {
    return [{ path: at, message: `no field at path ${JSON.stringify(path)}` }]
  }
  return []
}

/**
 * A command a step asks about must be one a driver knows and, for a row's control, name a
 * repeater with the label it is found by: a command nobody can find is never there, so `false`
 * for it would pass whatever the renderer draws.
 */
function commandPathProblems(path: string, at: string, schema: ConformanceSchema | undefined): FixtureProblem[] {
  const parsed = parseCommand(path)
  if (parsed === undefined) return [{ path: at, message: 'expected a command path such as "#submit", "contacts#add" or "contacts[0]#remove"' }]
  if (parsed.command === 'add') return repeaterPathProblems(parsed.repeater, at, schema, 'addLabel')
  if (parsed.command === 'remove') return repeaterPathProblems(parsed.repeater, at, schema, 'removeLabel')
  // Next and Back are drawn only in a wizard, so on a form without pages `false` for either asserts nothing.
  if ((parsed.command === 'next' || parsed.command === 'back') && schema !== undefined && pageKeys(schema).length === 0) {
    return [{ path: at, message: 'a form without pages draws no Next or Back for this to find' }]
  }
  return []
}

/**
 * A control `expectOptions` reads must be one that draws options to choose from: a field with
 * none has none to leave out, so an empty list for it would pass whatever the renderer drew.
 */
function choicePathProblems(path: string, at: string, schema: ConformanceSchema | undefined): FixtureProblem[] {
  if (schema === undefined) return []
  const field = fieldAtPath(schema, path)
  if (field === undefined) return [{ path: at, message: `no field at path ${JSON.stringify(path)}` }]
  if (field.type !== 'select' && field.type !== 'radio' && field.type !== 'selectboxes') {
    return [{ path: at, message: `expected a select, a radio group or a list of ticks, but ${JSON.stringify(path)} is a ${field.type}` }]
  }
  // What a driver reads is a list drawn whole and named by the document's own labels (0034): a
  // typeahead or a tag picker lists nothing until somebody types, and a source's rows are not the
  // document's, so `[]` there would pass for any renderer.
  if (field.widget !== undefined) {
    return [
      {
        path: at,
        message: `expected a choice drawn as a list, but ${JSON.stringify(path)} is drawn as a ${field.widget}, which lists nothing until somebody types`,
      },
    ]
  }
  if (field.optionsSource !== undefined) {
    return [
      {
        path: at,
        message: `expected a choice listing its own options, but ${JSON.stringify(path)} lists the rows of a source, which the document does not name`,
      },
    ]
  }
  return []
}

function repeaterPathProblems(path: string, at: string, schema: ConformanceSchema | undefined, control: 'addLabel' | 'removeLabel'): FixtureProblem[] {
  if (schema === undefined) return []
  const field = fieldAtPath(schema, path)
  if (field === undefined) {
    return [{ path: at, message: `no field at path ${JSON.stringify(path)}` }]
  }
  if (field.type !== 'repeater') {
    return [{ path: at, message: `expected a repeater, but ${JSON.stringify(path)} is a ${field.type}` }]
  }
  // The step will press this control, and a driver may only press by
  // accessible name, so a repeater without the name cannot run the step.
  const label = field[control]
  if (typeof label !== 'string' || label === '') {
    return [
      {
        path: at,
        message: `repeater ${JSON.stringify(path)} needs a non-empty ${control}: drivers press its ${
          control === 'addLabel' ? 'add' : 'remove'
        } control by accessible name only`,
      },
    ]
  }
  return []
}

function assertNever(value: never): never {
  throw new TypeError(`Unhandled step kind: ${String(value)}`)
}
