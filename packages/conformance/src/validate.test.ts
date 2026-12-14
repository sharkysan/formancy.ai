import { describe, expect, test } from 'vitest'
import type { ConformanceSchema, Fixture } from './types.js'
import { FixtureError, parseFixture, stepKind, validateFixture } from './validate.js'

const minimal = {
  name: 'a minimal fixture',
  schema: {
    specVersion: '1',
    id: 'contact',
    title: 'Contact us',
    model: { fields: [{ key: 'email', type: 'text', label: 'Email' }] },
  },
  steps: [{ set: { email: 'ada@example.com' } }],
}

/** JSON round-trip rather than structuredClone: no Node or DOM globals, and a
 *  fixture is JSON by definition. */
function revise(edit: (draft: Record<string, unknown>) => void): unknown {
  const draft = JSON.parse(JSON.stringify(minimal)) as Record<string, unknown>
  edit(draft)
  return draft
}
const nested: ConformanceSchema = {
  specVersion: '1',
  id: 'nested',
  title: 'Nested',
  model: {
    fields: [
      {
        key: 'details',
        type: 'page',
        label: 'Your details',
        fields: [
          { key: 'firstName', type: 'text', label: 'First name' },
          {
            key: 'address',
            type: 'group',
            label: 'Address',
            fields: [{ key: 'street', type: 'text', label: 'Street' }],
          },
          {
            key: 'contacts',
            type: 'repeater',
            label: 'Contacts',
            addLabel: 'Add contact',
            removeLabel: 'Remove contact',
            fields: [{ key: 'email', type: 'text', label: 'Email' }],
          },
        ],
      },
    ],
  },
}

describe('parseFixture', () => {
  test('returns the fixture when it is well formed', () => {
    expect(parseFixture(minimal)).toEqual(minimal)
  })

  test('throws a FixtureError naming the fixture and every problem', () => {
    const broken = revise((draft) => {
      draft['steps'] = [{ nonsense: true }, { expectVisible: ['nope'] }]
    })

    const error = (() => {
      try {
        parseFixture(broken)
        return undefined
      } catch (thrown) {
        return thrown
      }
    })()

    expect(error).toBeInstanceOf(FixtureError)
    expect((error as FixtureError).problems).toHaveLength(2)
    expect((error as FixtureError).message).toContain('a minimal fixture')
    expect((error as FixtureError).message).toContain('steps[0]')
    expect((error as FixtureError).message).toContain('steps[1]')
  })
})

describe('validateFixture rejects', () => {
  function problemsOf(value: unknown): string[] {
    return validateFixture(value).map((problem) => `${problem.path}: ${problem.message}`)
  }

  test('a value that is not an object', () => {
    expect(problemsOf('nope')[0]).toContain('$: expected an object')
  })

  test('a missing name', () => {
    expect(problemsOf(revise((draft) => delete draft['name']))).toEqual(['name: expected a non-empty string'])
  })

  test('an empty step list, because a fixture that asserts nothing passes for free', () => {
    expect(problemsOf(revise((draft) => (draft['steps'] = [])))).toEqual(['steps: expected at least one step'])
  })

  test('a step with no recognised key', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectVisable: ['email'] }])))
    expect(problems[0]).toContain('steps[0]')
    expect(problems[0]).toContain('expectVisable')
  })

  test('a step carrying two step keys, because its order of effect is undefined', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ submit: true, expectVisible: ['email'] }])))
    expect(problems[0]).toContain('steps[0]')
    expect(problems[0]).toContain('exactly one')
  })

  test('a schema without the fields array', () => {
    const problems = problemsOf(revise((draft) => (draft['schema'] = { specVersion: '1' })))
    expect(problems).toContain('schema.model: expected an object, got undefined')
  })

  test('a field with an unknown type', () => {
    const problems = problemsOf(
      revise((draft) => {
        draft['schema'] = {
          ...minimal.schema,
          model: { fields: [{ key: 'email', type: 'emale' }] },
        }
      }),
    )
    expect(problems[0]).toContain('schema.model.fields[0].type')
  })

  test('a step referencing a path that no field in the schema has', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectVisible: ['emial'] }])))
    expect(problems).toEqual(['steps[0].expectVisible[0]: no field at path "emial"'])
  })

  test('an expectErrors key that no field in the schema has', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectErrors: { emial: ['required'] } }])))
    expect(problems[0]).toContain('steps[0].expectErrors.emial')
  })

  // What a control shows is text: a number here would be compared with the text and never match,
  // or be read as the value, which `expectValue` already asserts.
  test('an expectShown whose text is not a string, or whose path no field has', () => {
    expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectShown: { email: 12 } }])))).toEqual([
      'steps[0].expectShown.email: expected the text the control shows',
    ])
    expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectShown: { phone: '12' } }])))[0]).toContain('steps[0].expectShown.phone')
  })

  test('an expectPage naming something that is not a page', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectPage: 'email' }])))
    expect(problems[0]).toContain('steps[0].expectPage')
  })

  test('an expectSubmit with no submit before it, which would assert on nothing', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectSubmit: { status: 'accepted' } }])))
    expect(problems[0]).toContain('steps[0].expectSubmit')
    expect(problems[0]).toContain('submit')
  })

  test('an initialValues key that no field in the schema has', () => {
    const problems = problemsOf(revise((draft) => (draft['initialValues'] = { emial: 'x' })))
    expect(problems[0]).toContain('initialValues.emial')
  })

  test('an index on a field that is not a repeater, which addresses nothing', () => {
    const problems = problemsOf(revise((draft) => (draft['steps'] = [{ expectVisible: ['email[0]'] }])))
    expect(problems).toEqual(['steps[0].expectVisible[0]: no field at path "email[0]"'])
  })

  /**
   * An expectation with nothing to expect against passes for free forever.
   * `set` and `expectValue` already refuse an empty map; the four below must
   * hold the same line.
   */
  describe('a vacuous assertion, which would certify nothing', () => {
    test('expectVisible with no paths', () => {
      expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectVisible: [] }])))).toEqual(['steps[0].expectVisible: expected at least one path'])
    })

    test('expectHidden with no paths', () => {
      expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectHidden: [] }])))).toEqual(['steps[0].expectHidden: expected at least one path'])
    })

    test('expectErrors with no paths', () => {
      expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectErrors: {} }])))).toEqual(['steps[0].expectErrors: expected at least one path'])
    })

    test('expectShown with no paths', () => {
      expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectShown: {} }])))).toEqual(['steps[0].expectShown: expected at least one path'])
    })

    test('expectNoErrors with an empty path list', () => {
      expect(problemsOf(revise((draft) => (draft['steps'] = [{ expectNoErrors: [] }])))).toEqual([
        'steps[0].expectNoErrors: expected true or at least one path',
      ])
    })
  })

  /**
   * `'toString' in object` walks Object.prototype, so a hostile or mistyped
   * key inherited from there must neither crash the validator (its contract is
   * to return problems, never to throw) nor pass as a known name.
   */
  describe('a key inherited from Object.prototype', () => {
    test('as a step key is a returned problem, not a thrown TypeError', () => {
      const value = revise((draft) => (draft['steps'] = [{ toString: true }]))

      const problems = validateFixture(value)

      expect(problems).toHaveLength(1)
      expect(problems[0]?.message).toContain('unknown step')
    })

    test('as a field type is a problem', () => {
      const problems = problemsOf(
        revise((draft) => {
          draft['schema'] = {
            ...minimal.schema,
            model: { fields: [{ key: 'email', type: 'constructor', label: 'Email' }] },
          }
        }),
      )
      expect(problems[0]).toContain('schema.model.fields[0].type')
    })
  })

  /**
   * A driver reaches a control by role and accessible name, and nothing else —
   * see driver.ts. A fixture without the names is therefore a case no driver
   * can run honestly, so the validator refuses it.
   */
  describe('a fixture a driver cannot reach by accessible name', () => {
    test('a visible leaf field without a label', () => {
      const problems = problemsOf(
        revise((draft) => {
          draft['schema'] = {
            ...minimal.schema,
            model: { fields: [{ key: 'email', type: 'text' }] },
          }
        }),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('schema.model.fields[0].label')
    })

    test('hidden and static fields carry no accessible name, so they are exempt', () => {
      const problems = problemsOf(
        revise((draft) => {
          draft['schema'] = {
            ...minimal.schema,
            model: {
              fields: [
                { key: 'email', type: 'text', label: 'Email' },
                { key: 'trackingId', type: 'hidden' },
                { key: 'blurb', type: 'static' },
              ],
            },
          }
        }),
      )
      expect(problems).toEqual([])
    })

    test('an addItem step on a repeater without an addLabel', () => {
      const problems = problemsOf({
        name: 'nested',
        schema: withoutRepeaterLabels(),
        steps: [{ addItem: 'contacts' }],
      })
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('steps[0].addItem')
      expect(problems[0]).toContain('addLabel')
    })

    test('a removeItem step on a repeater without a removeLabel', () => {
      const problems = problemsOf({
        name: 'nested',
        schema: withoutRepeaterLabels(),
        steps: [{ removeItem: { path: 'contacts', index: 0 } }],
      })
      expect(problems).toHaveLength(1)
      expect(problems[0]).toContain('steps[0].removeItem.path')
      expect(problems[0]).toContain('removeLabel')
    })

    /** The nested schema minus the repeater's control labels. */
    function withoutRepeaterLabels(): unknown {
      const draft = JSON.parse(JSON.stringify(nested)) as {
        model: { fields: { fields: Record<string, unknown>[] }[] }
      }
      const page = draft.model.fields[0]
      const contacts = page?.fields[2]
      if (contacts !== undefined) {
        delete contacts['addLabel']
        delete contacts['removeLabel']
      }
      return draft
    }
  })

  /**
   * The pre-spec fixture dialect: `children`, and behaviour inlined on the
   * field. The review proved a `children` schema mounts as an EMPTY form in
   * the engine and passes anyway, so the old spelling must be a loud error
   * rather than an ignored extra key.
   */
  describe('the pre-spec fixture dialect', () => {
    test('a field declaring children instead of fields', () => {
      const problems = problemsOf(
        revise((draft) => {
          draft['schema'] = {
            ...minimal.schema,
            model: {
              fields: [
                {
                  key: 'details',
                  type: 'group',
                  label: 'Details',
                  children: [{ key: 'email', type: 'text', label: 'Email' }],
                },
              ],
            },
          }
        }),
      )
      expect(problems.some((problem) => problem.includes('.children') && problem.includes('fields'))).toBe(true)
    })

    test.each(['visibleWhen', 'requiredWhen', 'calculate'])('a field declaring inline %s', (key) => {
      const problems = problemsOf(
        revise((draft) => {
          draft['schema'] = {
            ...minimal.schema,
            model: { fields: [{ key: 'email', type: 'text', label: 'Email', [key]: 'x' }] },
          }
        }),
      )
      expect(problems.some((problem) => problem.includes(key) && problem.includes('logic'))).toBe(true)
    })
  })

  /**
   * The logic section is the spec's, verbatim, so the validator holds it to
   * the spec: a rule aiming at a path the model does not define would run
   * against nothing, and the case would pass while asserting nothing.
   */
  describe('the logic section', () => {
    function withLogic(logic: unknown): unknown {
      return {
        name: 'nested',
        schema: { ...JSON.parse(JSON.stringify(nested)), logic },
        steps: [{ expectVisible: ['firstName'] }],
      }
    }

    test('accepts rules aimed at form-scope and row-scope data paths', () => {
      expect(
        validateFixture(
          withLogic({
            rules: [
              { target: 'address.street', kind: 'visible', cel: "firstName != ''" },
              { target: 'contacts[].email', kind: 'validate', cel: "item.email.contains('@')", code: 'email' },
            ],
          }),
        ),
      ).toEqual([])
    })

    test('rejects a rule whose target is no data path of the model', () => {
      const problems = problemsOf(withLogic({ rules: [{ target: 'contacts.email', kind: 'visible', cel: 'true' }] }))
      expect(problems).toEqual(['schema.logic.rules[0].target: no field at data path "contacts.email"'])
    })

    test('rejects a row target written with a concrete index, which is a step path, not a rule target', () => {
      const problems = problemsOf(withLogic({ rules: [{ target: 'contacts[0].email', kind: 'visible', cel: 'true' }] }))
      expect(problems[0]).toContain('schema.logic.rules[0].target')
    })

    test('rejects a kind that is not one of the five', () => {
      const problems = problemsOf(withLogic({ rules: [{ target: 'firstName', kind: 'shown', cel: 'true' }] }))
      expect(problems[0]).toContain('schema.logic.rules[0].kind')
      expect(problems[0]).toContain('visible')
    })

    test('rejects an empty cel expression', () => {
      const problems = problemsOf(withLogic({ rules: [{ target: 'firstName', kind: 'visible', cel: '' }] }))
      expect(problems).toEqual(['schema.logic.rules[0].cel: expected a non-empty CEL expression'])
    })

    test('rejects a code that is not a non-empty string', () => {
      const problems = problemsOf(withLogic({ rules: [{ target: 'firstName', kind: 'validate', cel: 'true', code: 7 }] }))
      expect(problems).toEqual(['schema.logic.rules[0].code: expected a non-empty string'])
    })

    test('rejects a logic section that is not an object with rules', () => {
      expect(problemsOf(withLogic('nope'))[0]).toContain('schema.logic')
      expect(problemsOf(withLogic({ rules: 'nope' }))[0]).toContain('schema.logic.rules')
    })

    test('rejects an empty rules array, which says there is behaviour and then has none', () => {
      expect(problemsOf(withLogic({ rules: [] }))[0]).toContain('schema.logic.rules')
    })
  })
})

/**
 * The locale a fixture mounts in.
 *
 * A fixture may ask for a locale other than the document's default, which is
 * the only way this suite can hold a renderer to translating anything at all.
 * `resolveText` falls back to the default locale for a string it cannot find —
 * correct in a product, and fatal in a fixture: a case asking for `de` against
 * a document with no `de` catalogue would render entirely in English, find
 * every label by its English name and pass while certifying nothing.
 *
 * The same shape as the vacuous-assertion refusals above. A fixture that
 * cannot fail is worse than a fixture that is missing.
 */
describe('the locale a fixture mounts in', () => {
  const translated = (locale: unknown): unknown =>
    revise((draft) => {
      draft['locale'] = locale
      const schema = draft['schema'] as Record<string, unknown>
      schema['model'] = { fields: [{ key: 'email', type: 'text', label: { $t: 'email' } }] }
      schema['i18n'] = {
        defaultLocale: 'en',
        messages: { en: { email: 'Email' }, de: { email: 'E-Mail' } },
      }
    })

  test('is refused when the document has no catalogue for it', () => {
    expect(validateFixture(translated('fr'))).toEqual([
      {
        path: 'locale',
        message: 'no catalogue for "fr": the fixture would fall back to the default locale and assert nothing',
      },
    ])
  })

  test('and refused on a document with no catalogues at all, which is the plainest form of it', () => {
    expect(validateFixture(revise((draft) => (draft['locale'] = 'de')))).toEqual([
      {
        path: 'locale',
        message: 'no catalogue for "de": the fixture would fall back to the default locale and assert nothing',
      },
    ])
  })

  test('and refused for what it is when it is not a string', () => {
    expect(validateFixture(translated(7))).toEqual([{ path: 'locale', message: 'expected a non-empty string' }])
  })

  test('but accepted when the document can actually be read in it', () => {
    expect(validateFixture(translated('de'))).toEqual([])
  })
})

/**
 * The layout a fixture mounts with.
 *
 * A renderer given a layout name it cannot find falls back to model order — correct in a
 * product, where a mistyped name should not empty the form, and fatal in a fixture: a case
 * about how a layout is drawn would be run against no layout at all and pass. Refused for
 * the reason a locale with no catalogue is.
 */
describe('the layout a fixture mounts with', () => {
  const arranged = (layout: unknown): unknown =>
    revise((draft) => {
      draft['layout'] = layout
      const schema = draft['schema'] as Record<string, unknown>
      schema['model'] = { fields: [{ key: 'email', type: 'text', label: 'Email' }] }
      schema['layouts'] = [{ name: 'web', nodes: [{ kind: 'field', path: 'email' }] }]
    })

  test('is refused when the document has no layout by that name', () => {
    expect(validateFixture(arranged('print'))).toEqual([
      {
        path: 'layout',
        message: 'no layout called "print": the form would be drawn in model order and assert nothing about the layout',
      },
    ])
  })

  test('and refused for what it is when it is not a string', () => {
    expect(validateFixture(arranged(7))).toEqual([{ path: 'layout', message: 'expected a non-empty string' }])
  })

  test('but accepted when the document has it', () => {
    expect(validateFixture(arranged('web'))).toEqual([])
  })
})

describe('validateFixture accepts', () => {
  function fixtureWithSteps(steps: readonly unknown[]): unknown {
    return { name: 'nested', schema: nested, steps }
  }

  test('a path through a page, a group and a repeater item', () => {
    expect(
      validateFixture(
        fixtureWithSteps([
          { expectVisible: ['firstName', 'address.street', 'contacts[0].email'] },
          { expectPage: 'details' },
          { addItem: 'contacts' },
          { removeItem: { path: 'contacts', index: 0 } },
          { activate: 'contacts#add' },
          { next: true },
          { back: true },
          { expectNoErrors: true },
          { submit: true },
          { expectSubmit: { status: 'rejected' } },
        ]),
      ),
    ).toEqual([])
  })
})

describe('stepKind', () => {
  test('names the single key of the step, for reporting', () => {
    const fixture: Fixture = parseFixture(minimal)
    expect(fixture.steps.map(stepKind)).toEqual(['set'])
  })
})

/**
 * A fixture opened read-only (0258), and the two steps that say what a person can do with what is
 * drawn. A typo in either would assert against nothing: a command no driver knows is never found,
 * so `false` for it passes whatever the renderer draws.
 */
describe('a fixture opened read-only', () => {
  const opened = (readOnly: unknown, steps: readonly unknown[] = [{ expectVisible: ['firstName'] }]): unknown => ({
    name: 'viewed',
    schema: nested,
    readOnly,
    steps,
  })

  test('is refused for what it is when readOnly is not a boolean', () => {
    expect(validateFixture(opened('yes'))).toEqual([{ path: 'readOnly', message: 'expected true or false' }])
  })

  // The control is not drawn, so the driver would crash looking for it: a case that cannot run is
  // a bug in the suite, refused here rather than reported as the renderer's.
  test('is refused when a step presses a control a read-only form does not draw', () => {
    expect(validateFixture(opened(true, [{ submit: true }, { addItem: 'contacts' }, { removeItem: { path: 'contacts', index: 0 } }]))).toEqual([
      { path: 'steps[0].submit', message: 'a form opened read-only draws no control for this step to press' },
      { path: 'steps[1].addItem', message: 'a form opened read-only draws no control for this step to press' },
      { path: 'steps[2].removeItem', message: 'a form opened read-only draws no control for this step to press' },
    ])
  })

  // `activate` presses a command path as `submit` and the row steps do, so the same controls are
  // missing: these validated, and the driver crashed looking for them — a case that cannot run,
  // reported as the renderer's. Next and Back are drawn read-only, and a field is pressed as ever.
  test('is refused when a step activates a command a read-only form does not draw', () => {
    const activating = [
      { activate: '#submit' },
      { activate: 'contacts#add' },
      { activate: 'contacts[0]#remove' },
      { activate: '#next' },
      { activate: 'firstName' },
    ]
    expect(validateFixture(opened(true, activating))).toEqual([
      { path: 'steps[0].activate', message: 'a form opened read-only draws no control for this step to press' },
      { path: 'steps[1].activate', message: 'a form opened read-only draws no control for this step to press' },
      { path: 'steps[2].activate', message: 'a form opened read-only draws no control for this step to press' },
    ])
    expect(validateFixture(opened(false, activating))).toEqual([])
  })

  // No box of a read-only form takes an answer, and a choice is drawn as its answer in words: on a
  // radio, a list of ticks, a matrix or a ranking the driver looks for the group the answer box
  // replaced and throws, and on a text box it types into one that keeps nothing. A case that cannot
  // run, reported as the renderer's.
  test('is refused when a step gives an answer, which a read-only form takes from nobody', () => {
    const answering = [{ set: { firstName: 'Ada' } }]
    expect(validateFixture(opened(true, answering))).toEqual([
      { path: 'steps[0].set', message: 'a form opened read-only takes no answer for this step to give' },
    ])
    expect(validateFixture(opened(false, answering))).toEqual([])
  })

  test('but accepted otherwise, and those steps with it when it is not read-only', () => {
    expect(validateFixture(opened(true))).toEqual([])
    expect(validateFixture(opened(false, [{ submit: true }, { addItem: 'contacts' }]))).toEqual([])
  })
})

describe('expectOffered', () => {
  const offered = (payload: unknown): unknown => ({ name: 'offered', schema: nested, steps: [{ expectOffered: payload }] })

  test('is accepted for the form commands and a repeater’s add and remove', () => {
    expect(validateFixture(offered({ '#submit': false, '#next': true, '#back': false, 'contacts#add': false, 'contacts[0]#remove': false }))).toEqual([])
  })

  test('is refused for a key that is not a command, a command no driver knows, or a path with no repeater', () => {
    expect(validateFixture(offered({ firstName: true, '#send': true, 'firstName#add': false, 'contacts[0]#add': false }))).toEqual([
      { path: 'steps[0].expectOffered.firstName', message: 'expected a command path such as "#submit", "contacts#add" or "contacts[0]#remove"' },
      { path: 'steps[0].expectOffered.#send', message: 'expected a command path such as "#submit", "contacts#add" or "contacts[0]#remove"' },
      { path: 'steps[0].expectOffered.firstName#add', message: 'expected a repeater, but "firstName" is a text' },
      { path: 'steps[0].expectOffered.contacts[0]#add', message: 'expected a command path such as "#submit", "contacts#add" or "contacts[0]#remove"' },
    ])
  })

  // Next and Back are drawn only in a wizard: on a form without pages, `false` for either passes
  // whatever the renderer draws, and asserts nothing.
  test('is refused for Next or Back on a form without pages', () => {
    const flat = { name: 'flat', schema: minimal.schema, steps: [{ expectOffered: { '#next': false, '#back': false, '#submit': true } }] }
    expect(validateFixture(flat)).toEqual([
      { path: 'steps[0].expectOffered.#next', message: 'a form without pages draws no Next or Back for this to find' },
      { path: 'steps[0].expectOffered.#back', message: 'a form without pages draws no Next or Back for this to find' },
    ])
  })

  test('is refused for an answer that is not true or false, and for no commands', () => {
    expect(validateFixture(offered({ '#submit': 'no' }))).toEqual([{ path: 'steps[0].expectOffered.#submit', message: 'expected true or false' }])
    expect(validateFixture(offered({}))).toEqual([{ path: 'steps[0].expectOffered', message: 'expected at least one command' }])
  })
})

describe('expectReadOnly', () => {
  const fixed = (payload: unknown): unknown => ({ name: 'fixed', schema: nested, steps: [{ expectReadOnly: payload }] })

  test('is accepted for fields the schema has', () => {
    expect(validateFixture(fixed({ firstName: true, 'address.street': false, 'contacts[0].email': true }))).toEqual([])
  })

  test('is refused for a path no field has, an answer that is not true or false, and no paths', () => {
    expect(validateFixture(fixed({ phone: true }))).toEqual([{ path: 'steps[0].expectReadOnly.phone', message: 'no field at path "phone"' }])
    expect(validateFixture(fixed({ firstName: 1 }))).toEqual([{ path: 'steps[0].expectReadOnly.firstName', message: 'expected true or false' }])
    expect(validateFixture(fixed({}))).toEqual([{ path: 'steps[0].expectReadOnly', message: 'expected at least one path' }])
  })
})

describe('expectOptions', () => {
  const choices: ConformanceSchema = {
    specVersion: '7',
    id: 'choices',
    title: 'Choices',
    model: {
      fields: [
        { key: 'status', type: 'select', label: 'Status', options: [{ value: 'draft', label: 'Draft' }] },
        { key: 'decision', type: 'radio', label: 'Decision', options: [{ value: 'draft', label: 'Draft' }] },
        { key: 'labels', type: 'selectboxes', label: 'Labels', options: [{ value: 'draft', label: 'Draft' }] },
        { key: 'note', type: 'text', label: 'Note' },
      ],
    },
  }
  const listing = (payload: unknown): unknown => ({ name: 'listing', schema: choices, steps: [{ expectOptions: payload }] })

  // Refused, a case could not say what a plain choice offers, the one thing the step is for; an
  // empty list is what a choice whose every option is withdrawn draws.
  test('is accepted for a select, a radio group and a list of ticks, and an empty list', () => {
    expect(validateFixture(listing({ status: ['draft'], decision: [], labels: ['draft'] }))).toEqual([])
  })

  // A field with no options to draw has none to leave out, so an empty list for it would pass
  // whatever the renderer drew: the case would assert nothing while reading as though it did.
  test('is refused for a field that draws no options, a path no field has, and no paths', () => {
    expect(validateFixture(listing({ note: [] }))).toEqual([
      { path: 'steps[0].expectOptions.note', message: 'expected a select, a radio group or a list of ticks, but "note" is a text' },
    ])
    expect(validateFixture(listing({ phone: [] }))).toEqual([{ path: 'steps[0].expectOptions.phone', message: 'no field at path "phone"' }])
    expect(validateFixture(listing({}))).toEqual([{ path: 'steps[0].expectOptions', message: 'expected at least one path' }])
  })

  // A string where the list belongs would be compared with a list and fail in every renderer, the
  // fixture's mistake reported as theirs.
  test('is refused for an answer that is not a list of option values', () => {
    expect(validateFixture(listing({ status: 'draft' }))).toEqual([
      { path: 'steps[0].expectOptions.status', message: 'expected an array of option values, in the order drawn' },
    ])
  })

  // A typeahead or a tag picker draws no list until somebody types, and a list from a source names
  // rows the document does not: a driver has nothing it can read by name there, and `{ status: [] }`
  // passed for any renderer.
  test('is refused for a choice drawn as a typeahead or a tag picker, or listed by a source', () => {
    const drawnOtherwise = {
      specVersion: '7',
      id: 'listing',
      title: 'Listing',
      model: {
        fields: [
          { key: 'status', type: 'select', label: 'Status', widget: 'typeahead', options: [{ value: 'draft', label: 'Draft' }] },
          { key: 'labels', type: 'selectboxes', label: 'Labels', widget: 'tagpicker', options: [{ value: 'draft', label: 'Draft' }] },
          { key: 'canton', type: 'select', label: 'Canton', optionsSource: 'cantons' },
        ],
      },
    }
    expect(validateFixture({ name: 'listing', schema: drawnOtherwise, steps: [{ expectOptions: { status: [], labels: [], canton: [] } }] })).toEqual([
      {
        path: 'steps[0].expectOptions.status',
        message: 'expected a choice drawn as a list, but "status" is drawn as a typeahead, which lists nothing until somebody types',
      },
      {
        path: 'steps[0].expectOptions.labels',
        message: 'expected a choice drawn as a list, but "labels" is drawn as a tagpicker, which lists nothing until somebody types',
      },
      {
        path: 'steps[0].expectOptions.canton',
        message: 'expected a choice listing its own options, but "canton" lists the rows of a source, which the document does not name',
      },
    ])
  })
})
