import { DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core'
import type { Signal, WritableSignal } from '@angular/core'
import { acceptRemoteAnswer, capRemoteAnswer, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers, RemoteCompleteness, RemoteOption, RemoteOptionsAnswer } from '@formancy/spec'
import { injectOptionsSources } from './options-source.js'
import type { OptionsRequest, OptionsSource } from './options-source.js'

/**
 * A field's options, from the document or from the deployment.
 *
 * The same contract the React binding states in `use-sourced-options.ts`, written
 * out here rather than shared: the async lifecycle is expressed in this framework's
 * own primitives, and a shared abstraction would report that both bindings
 * implemented it when one had not. What a control SAYS about it is not decided here:
 * `optionsStatus` in `@formancy/core/words` decides that once, for both (0177).
 *
 * `optionsSource` decides which answers EXIST rather than how they are shown, so the
 * plain `<select>` honours it as well as the typeahead, and a list of ticks and the tag
 * picker as well as both — one ignoring it would render an empty chooser over a field that
 * collects something. Those two hold a list, so what is stored is a list of values here, a
 * select's one answer being a list of one (0215).
 */

export interface SourcedOptionsState {
  /** The rows a source returned for the answers the list reads now; empty until one does. */
  rows: Signal<readonly RemoteOption[]>
  /** Names for values the form already holds, so a resumed draft is not blank. */
  named: Signal<ReadonlyMap<string, string>>
  /** The document names a source this deployment does not have. */
  unavailable: Signal<boolean>
  /** A request is in flight. The control says `aria-busy`; it never disables itself. */
  busy: Signal<boolean>
  /**
   * The rows were found for the text in the box now, and not for one before it: those stay on the screen until the source has answered,
   * and Enter takes none of them (0327).
   */
  isCurrent: Signal<boolean>
  /**
   * The last request failed, or its answer was refused. Its own signal, so a theme's
   * `data-state` is read off the state and not off the sentence — which keyed on English
   * prose, and would have stopped matching the day the sentence was said in German (0171).
   */
  failed: Signal<boolean>
  /**
   * What the last SETTLED answer left out, kept while a newer search is in flight: the
   * rows on screen are still that answer's, and a search that settles on the same
   * sentence then changes nothing a screen reader would hear again. Put away with the
   * rows when an answer the list reads changes.
   */
  completeness: Signal<RemoteCompleteness>
  /** The source's minimum query length, or 0. */
  needs: Signal<number>
  /** Whether this field is sourced at all. False is the ordinary case. */
  sourced: Signal<boolean>
  /**
   * Ask again what was last asked. A plain select's only way back from a failure: its
   * query never changes, so nothing else would ever ask.
   */
  retry(): void
}

/**
 * What a control hands over, by name.
 *
 * Named rather than positional: `enabled` and `disabled` are two signals of one type,
 * and swapped they would compile and invert the control.
 */
export interface SourcedOptionsInputs {
  /**
   * The source the document names, or undefined for a field that lists its own.
   *
   * The name, not the field's definition: a signal compares by identity, and a definition
   * rebuilt on every snapshot re-ran the search on every choice and every blur.
   */
  sourceName: Signal<string | undefined>
  /**
   * The field's DATA PATH — `canton`, or `people[1].canton` inside a repeater.
   *
   * Which is what `OptionsRequest.path` promises. Both renderers sent the field KEY,
   * so a resolver could not tell two same-named sourced fields apart and never saw
   * which row it was answering for.
   */
  dataPath: () => string
  /** What the form holds, as `storedValues` reads it, for the names to ask the source for. */
  stored: Signal<readonly string[]>
  /** What the control types into; a plain select passes a constant empty one. */
  query: Signal<string>
  /**
   * What the fields this one reads hold (`optionsReads`), in its own row; `{}` when it reads
   * none. The search tracks it, so a changed answer asks again and aborts the search in flight.
   * The names of what is stored read it untracked: a stored value is named the same whatever the
   * list is narrowed by (0252).
   */
  answers: Signal<OptionsAnswers>
  locale: () => string
  /**
   * Whether this instance is the one that will render.
   *
   * A select that carries `widget: "typeahead"` delegates to another component, and
   * both extend the same base — so both wire this up and both ask. React added the
   * same flag for the same reason; without it a sourced typeahead sent every request
   * twice, and one set of answers was read by nobody.
   */
  enabled: Signal<boolean>
  /**
   * Disabled by a rule. Nothing is searched for a field nobody can change: it asks only
   * for the name of what it holds.
   */
  disabled: Signal<boolean>
}

const DEBOUNCE_MS = 250
const MIN_QUERY = 0
const MAX_ROWS = 50

/** This binding's "nothing left out", one value, so storing it again is no change. */
const COMPLETE: RemoteCompleteness = { kind: 'complete' }

/**
 * A source asked, with a throw before it returns a promise counted as a failure. A `resolve` that is
 * not `async` can throw — a host's bug, or a write into the frozen answers it is told (0252) — and
 * thrown out of the debounce timer or the effect that names what is stored, it escaped every
 * `.catch` here: a search said it was busy for as long as the form was open, and the error reached
 * the page uncaught. Settled through a promise, it is a source that failed, as a rejection is.
 */
function ask(source: OptionsSource, request: OptionsRequest): Promise<RemoteOptionsAnswer> {
  return new Promise((settle) => {
    settle(source.resolve(request))
  })
}

/** No rows, one value, for a list whose rows were asked for with other answers. */
const NONE: readonly RemoteOption[] = []

/**
 * Wire a field's remote options up.
 *
 * Called from a component's field context, so it may inject. A plain select's query
 * is a constant empty one, which asks the source for everything and shows what fits.
 */
export function injectSourcedOptions(inputs: SourcedOptionsInputs): SourcedOptionsState {
  const { sourceName, dataPath, stored, query, answers, locale, enabled, disabled } = inputs
  const sources = injectOptionsSources()
  const destroyRef = inject(DestroyRef)

  const rows: WritableSignal<readonly RemoteOption[]> = signal([])
  const named: WritableSignal<ReadonlyMap<string, string>> = signal(new Map())
  const busy = signal(false)
  const failed = signal(false)
  const completeness = signal<RemoteCompleteness>(COMPLETE)
  /** Moved by `retry` and read by the search, so asking again is the search re-running. */
  const attempt = signal(0)
  /**
   * The answers the rows were asked for with. Rows asked for with others are another list — the
   * cantons of the country before — and are put away as the answer changes, by the `computed`s
   * handed out below, not when the new search answers, or a person could choose from them
   * meanwhile. A new query keeps them through its search, since they still answer what the list is
   * narrowed by.
   */
  const rowsFor = signal(answers())
  const current = computed(() => sameOptionsAnswers(rowsFor(), answers()))
  /** And the text they were asked for with, which the box may have gone on from. */
  const rowsQuery = signal<string | undefined>(undefined)

  const source = computed(() => {
    const name = sourceName()
    return name === undefined ? undefined : sources?.[name]
  })

  let generation = 0
  let inFlight: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Every labels request still in the air, so a destroy can abort all of them. */
  const labelRequests = new Set<AbortController>()

  const stop = (): void => {
    if (timer !== undefined) clearTimeout(timer)
    inFlight?.abort()
  }
  destroyRef.onDestroy(() => {
    stop()
    for (const controller of labelRequests) controller.abort()
    labelRequests.clear()
  })

  // The search, debounced and superseded by ABORTING rather than by ignoring: a
  // request nobody wants any more is one a host should be able to cancel, and the
  // signal is the only way to say so.
  effect(() => {
    const resolver = source()
    const text = query()
    const name = sourceName() ?? ''
    const path = dataPath()
    const off = disabled()
    const told = answers()
    attempt()

    stop()
    // Bumped BEFORE every early return, not after one. Deleting characters back under
    // the minimum aborts whatever is in flight, and with the generation unchanged that
    // abort arrived at a handler that still believed it was current -- so backspacing
    // reported the source as broken, and left the box marked busy with nothing in
    // flight. A rule disabling the field mid-search is the same abort.
    const mine = (generation += 1)
    if (!enabled() || resolver === undefined) return

    if (off) {
      // Nothing is searched for a field nobody can change, and nothing said stands.
      busy.set(false)
      failed.set(false)
      completeness.set(COMPLETE)
      return
    }

    const minQueryLength = resolver.minQueryLength ?? MIN_QUERY
    const maxRows = resolver.maxRows ?? MAX_ROWS

    // Whatever a search comes to, no rows among it, is for the text it was made for.
    const settle = (found: readonly RemoteOption[], left: RemoteCompleteness): void => {
      rows.set(found)
      completeness.set(left)
      rowsFor.set(told)
      rowsQuery.set(text)
    }
    /** A failed or refused answer: nothing to offer, and nothing it said still stands. */
    const fail = (): void => {
      failed.set(true)
      settle([], COMPLETE)
    }

    if (text.trim().length < minQueryLength) {
      settle([], COMPLETE)
      busy.set(false)
      return
    }

    // `completeness` is NOT reset when a search starts: it describes the rows still on
    // screen until the answer that replaces them arrives.
    const controller = new AbortController()
    inFlight = controller
    timer = setTimeout(() => {
      busy.set(true)
      failed.set(false)
      void ask(resolver, {
        kind: 'search',
        source: name,
        path,
        query: text,
        values: [],
        answers: told,
        locale: locale(),
        limit: maxRows,
        signal: controller.signal,
      })
        .then((answer) => {
          if (mine !== generation) return
          // Refused whole rather than filtered: a partial list silently lacks the row
          // somebody came for, and they cannot tell that from a source that has none.
          const accepted = acceptRemoteAnswer(answer)
          if (accepted === undefined) {
            fail()
            return
          }
          const { shown, completeness: left } = capRemoteAnswer(accepted, maxRows)
          settle(shown, left)
        })
        .catch(() => {
          if (mine === generation) fail()
        })
        .finally(() => {
          if (mine === generation) busy.set(false)
        })
    }, resolver.debounceMs ?? DEBOUNCE_MS)
  })

  // The names of what is already stored. Without this, a resumed draft, a wizard page
  // change or a datagrid row move — which remounts every control in the row by design
  // — renders an empty box over an answer the form holds. A disabled field asks too:
  // the name of what it holds is all it shows.
  //
  // Asked at most ONCE per value, and remembered as "asked" rather than inferred from
  // the answer. A source is entitled not to know a value: a resumed form may hold one
  // the list no longer offers, and a host may implement only `kind: 'search'`. Inferring
  // from the answer meant the map was replaced, the signal changed, the effect re-ran
  // and it asked again — measured in the React binding at 602 requests in 300ms.
  const askedFor = new Set<string>()
  effect(() => {
    const resolver = source()
    const values = stored()
    if (!enabled() || resolver === undefined || values.length === 0) return
    // Every value not yet asked about, in one request: a list of ticks resumed with five
    // answers asks once, not five times.
    const known = named()
    const unnamed = values.filter((value) => !known.has(value) && !askedFor.has(value))
    if (unnamed.length === 0) return
    for (const value of unnamed) askedFor.add(value)

    // Registered, so a destroy aborts it. The search request was; this one was not,
    // which left a request outliving the component that asked for it -- and a host
    // honouring the signal had no way to know nobody was listening any more.
    const controller = new AbortController()
    labelRequests.add(controller)
    void ask(resolver, {
      kind: 'labels',
      source: sourceName() ?? '',
      path: dataPath(),
      query: '',
      values: unnamed,
      answers: untracked(answers),
      locale: locale(),
      limit: unnamed.length,
      signal: controller.signal,
    })
      .then((answer) => {
        // Through the same gate as a search, so a page names values as a list does and
        // an answer refused there names nothing here.
        const accepted = acceptRemoteAnswer(answer)
        if (accepted === undefined) return
        const next = new Map(named())
        for (const row of accepted.options) next.set(row.value, row.label)
        named.set(next)
      })
      // A name that does not arrive is not an error anybody can act on: the control
      // shows the raw value, exactly as it does for an option with no label.
      .catch(() => undefined)
      .finally(() => labelRequests.delete(controller))
  })

  return {
    rows: computed(() => (current() ? rows() : NONE)),
    named: named.asReadonly(),
    busy: busy.asReadonly(),
    isCurrent: computed(() => current() && rowsQuery()?.trim() === query().trim()),
    failed: failed.asReadonly(),
    completeness: computed(() => (current() ? completeness() : COMPLETE)),
    // `computed`, not a bare arrow: the template reads these, and a plain function
    // would re-run on every change detection instead of when its inputs move.
    needs: computed(() => source()?.minQueryLength ?? MIN_QUERY),
    sourced: computed(() => sourceName() !== undefined),
    unavailable: computed(() => sourceName() !== undefined && source() === undefined),
    retry: () => attempt.update((count) => count + 1),
  }
}

/** A select's one answer, or a list's every answer, as the values a source is asked to name. */
export function storedValues(value: unknown): readonly string[] {
  if (typeof value === 'string') return value === '' ? [] : [value]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item !== '')
}

/** Two lists of stored values hold the same, so the names asked for do not move. */
export function sameValues(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}
