import type { ConformanceSchema, JsonValue, SubmitStatus } from './types.js'

/**
 * A driver is the adapter between one fixture suite and one implementation.
 *
 * The same fixtures run through the engine in Node, the engine in a browser, both
 * renderers and the server's revalidation endpoint. Five drivers, one suite.
 *
 * **A DRIVER RESOLVES A FIELD BY ACCESSIBLE NAME AND ROLE. NOTHING ELSE.**
 * `getByRole('textbox', { name })`, `getByLabelText(name)`. Never a test id, never a CSS
 * selector, never a component instance, never a framework-internal handle. A renderer
 * whose markup cannot be queried that way fails conformance
 * ([0034](../../../docs/decisions/0034-accessible-name-only.md)).
 *
 * The one thing a driver may use its own knowledge for is the mapping from a fixture's
 * data path to the name to query: it mounted the schema, so it can read
 * `fieldAtPath(schema, path).label`. The names are the fixture's `label`, `addLabel` and
 * `removeLabel`, resolved in the locale the form was mounted in, and for the controls a
 * renderer draws of its own accord — Next, Back, Submit, a row's position, a ranking's
 * buttons — the words that renderer draws for them in that locale. Never a name a driver
 * invents: the built-in drivers read the renderers' words from `@formancy/core/words`
 * ([0171](../../../docs/decisions/0171-the-renderers-words-are-the-forms-language.md)).
 *
 * **The rule is enforced by review, not mechanically.** `validateFixture` refuses a
 * fixture whose visible leaf fields lack a `label`, which makes the names available; it
 * cannot see a driver that queries by test id anyway. A shared driver test suite that
 * mounts deliberately broken markup and asserts the driver cannot find it is follow-up
 * work.
 */
export interface RendererDriver {
  /**
   * Render the schema and resolve once the form is interactive — after the
   * first calculation pass, so `valueOf` on a calculated field is meaningful.
   */
  mount(schema: ConformanceSchema, options?: MountOptions): Promise<void>

  /**
   * Put a value into the control at `path` the way a person would: focus it,
   * change it, and let it blur. A driver that writes the value into the
   * engine's state directly tests nothing about the renderer.
   */
  fill(path: string, value: JsonValue): Promise<void>

  /**
   * Press a control. Either a field path, or a command path such as
   * `contacts#add`, `contacts[1]#remove`, `#next` or `#back`; see
   * `COMMAND_SEPARATOR`. The accessible name to press comes from the schema —
   * a repeater's `addLabel` and `removeLabel` — and, for Next, Back and a row's
   * position, from the words the renderer draws in the mounted locale.
   */
  activate(path: string): Promise<void>

  /**
   * The data paths currently in the accessible tree.
   *
   * The reference implementation is: for every field path in the mounted
   * schema, query by that field's role and accessible name, and keep the ones
   * that are found. So "visible" means "reachable by a person using the form",
   * not `display !== 'none'` — a field hidden with `aria-hidden` or moved off
   * screen is correctly reported as hidden.
   */
  visibleFields(): Promise<readonly string[]>

  /**
   * The value shown by the control at `path`, read through the control rather
   * than from the engine, so a renderer that fails to reflect a calculated
   * value into its input fails the case.
   */
  valueOf(path: string): Promise<JsonValue>
  /**
   * The text the control at `path` shows, as a person reads it off the screen: `1'234.50`, where
   * `valueOf` reads 1234.5 (0254). For `expectShown`.
   *
   * Optional, so a driver written before it still compiles, and a driver with no DOM has nothing
   * shown. A step asking a driver without it fails rather than passes, saying so: a driver that
   * cannot read a look skips the case by name, with its reason, as `describeConformance` allows.
   */
  shownOf?(path: string): Promise<string>

  /**
   * Whether a person can find the control a command path names — `#submit`, `#next`, `#back`,
   * `contacts#add`, `contacts[1]#remove` — by its role and accessible name: the control `submit`
   * and `activate` would press, looked for the same way. For `expectOffered`.
   *
   * Optional, as `shownOf` is: a step asking a driver without it fails rather than passes, saying so.
   */
  offers?(command: string): Promise<boolean>

  /**
   * Whether the control at `path`, found by its accessible name, takes no answer from a person: a
   * box drawn `readonly`, or a control saying `aria-readonly="true"`. For `expectReadOnly`.
   * Optional, as `offers` is.
   */
  readOnlyOf?(path: string): Promise<boolean>

  /**
   * The option values a person can choose from in the control at `path` — a select's options but
   * its empty one, a radio group's radios, a list of ticks' boxes — in the order drawn, found by
   * role inside the control its accessible name finds. For `expectOptions`: an option an `offered`
   * rule withdraws is not among them, and one the field holds is (0262). Optional, as `offers` is.
   */
  optionsOf?(path: string): Promise<readonly string[]>

  /**
   * Validation messages, from the accessible error text associated with the
   * control (`aria-describedby`, `aria-errormessage`, `role="alert"`). With no
   * argument, every message in the form.
   *
   * A renderer says an error rather than showing its code (0191), so a message's `code`
   * cannot be read from its words: this package's renderers carry it on each sentence's
   * element as `data-formancy-code`, and their drivers read it there.
   */
  errorsFor(path?: string): Promise<readonly ConformanceMessage[]>

  /**
   * The key of the wizard page a person is on, from the page's accessible
   * identity — the step marked `aria-current="step"`, or the accessible name of
   * the region. `undefined` when the form is not paginated.
   */
  currentPage(): Promise<string | undefined>

  /**
   * A stable text rendering of the accessible tree, in the shape Playwright's
   * `ariaSnapshot()` produces. The runner attaches it to a failure, because the
   * person reading the failure is usually debugging a renderer they did not
   * write and cannot see the screen.
   */
  ariaSnapshot(): Promise<string>

  /** Submit the form as a person would: press the submit control. */
  submit(): Promise<SubmitResult>

  /**
   * Audit the rendered form and report every accessibility violation in it.
   *
   * Called on the freshly mounted form and again after every step that can
   * change the DOM, because the interesting failures are not in the initial
   * render — they are in the state a form reaches after an error appears, a
   * row is added or a tab is opened, which is exactly where a hand-written
   * audit never looks.
   *
   * **The auditor belongs to the driver, not to this package.** Three reasons,
   * and the first is sufficient: this package is published and framework-free,
   * and adding axe-core to it would put a browser dependency in the tree of
   * every consumer including the Node engine driver. The second is that only
   * the driver has a DOM to audit. The third is that a third party certifying
   * a renderer may well have standardised on a different auditor, and the
   * contract here is *zero violations*, not *axe specifically*.
   *
   * Optional, because a driver with no DOM has nothing to audit: the in-process
   * engine driver and the server's revalidation driver both leave it out. A
   * driver that DOES render markup and omits it is not audited, which is a
   * choice its author is making in the open rather than one this package can
   * make for them.
   */
  audit?(): Promise<readonly AccessibilityViolation[]>

  /** Tear down. Optional: an in-process engine driver has nothing to tear down. */
  unmount?(): Promise<void>
}

/**
 * One thing wrong with the rendered markup.
 *
 * Shaped after axe-core's result because that is what nearly every
 * implementation will have to hand, but deliberately not axe's own type: a
 * published contract that imported one auditor's types would make that auditor
 * part of the contract.
 */
export interface AccessibilityViolation {
  /** The rule that failed, e.g. `label` or `aria-valid-attr-value`. Stable. */
  readonly id: string
  readonly impact?: 'minor' | 'moderate' | 'serious' | 'critical'
  /** One line the renderer's author can act on. */
  readonly help: string
  readonly helpUrl?: string
  /**
   * The offending markup, one entry per node, as a selector or an HTML
   * fragment. Never empty: a violation nobody can locate is a violation nobody
   * will fix.
   */
  readonly nodes: readonly string[]
}

export interface MountOptions {
  readonly initialValues?: Readonly<Record<string, JsonValue>>
  /** BCP 47. A driver may not ignore it, any more than `Fixture.locale` lets it. */
  readonly locale?: string
  /** A named entry of the schema's `layouts` to draw the form with; absent, model order. */
  readonly layout?: string
  /** Open the form read-only (`Fixture.readOnly`, 0258). A driver may not ignore it, as `locale`. */
  readonly readOnly?: boolean
}

/**
 * A validation message.
 *
 * Fixtures assert on `code`, never on `text`: a suite that asserted on human
 * wording would fail on every copy edit and could not run under two locales,
 * and the renderers would then quietly stop being held to anything.
 */
export interface ConformanceMessage {
  readonly path: string
  /** Machine-readable and stable, e.g. `required`, `minLength`, `pattern`. */
  readonly code: string
  /**
   * What a person actually reads. Its wording is never asserted; that it is not the code
   * itself is, where a driver reports it (0191).
   */
  readonly text?: string
  readonly severity?: 'error' | 'warning'
}

export interface SubmitResult {
  readonly status: SubmitStatus
  /** The payload, present only when accepted. */
  readonly data?: JsonValue
  readonly messages: readonly ConformanceMessage[]
}

/**
 * A driver, or a way to make one. A browser renderer wants a fresh instance per
 * case; an in-process engine is happy to be reused.
 */
export type DriverFactory = () => RendererDriver | Promise<RendererDriver>
