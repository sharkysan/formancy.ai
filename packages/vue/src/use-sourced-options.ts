import { computed, onMounted, onWatcherCleanup, ref, shallowRef, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { withoutWithdrawn } from '@formancy/core'
import type { FieldSnapshot } from '@formancy/core'
import { acceptRemoteAnswer, capRemoteAnswer, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers, RemoteCompleteness, RemoteOption, RemoteOptionsAnswer } from '@formancy/spec'
import { useFormEngine } from './context.js'
import { useOptionsSources } from './options-source.js'
import type { OptionsRequest, OptionsSource } from './options-source.js'
import { useOptionsAnswers } from './use-options-answers.js'

/** What a control that offers a list from a source knows of that source. */
export interface RemoteState {
  /** The document names a source this deployment does not have. */
  readonly unavailable: boolean
  /** A request is in flight, which the control says with `aria-busy` rather than by disabling. */
  readonly busy: boolean
  /** The rows were found for the text in the box now, and not for one before it: those stay on the screen until the source has answered, and Enter takes none of them (0327). */
  readonly isCurrent: boolean
  /** The last request failed. Its own flag, so a theme's `data-state` is read off the state and not off a sentence (0171). */
  readonly failed: boolean
  /** How many characters are needed before anything is asked. */
  readonly needs: number
  /**
   * What the last answer left out. Kept while a newer search is in flight, because the rows on screen are still that answer's; reset only where those rows
   * stop being shown.
   */
  readonly completeness: RemoteCompleteness
}

export interface SourcedOptions {
  /** What the control offers right now. */
  readonly options: ComputedRef<ReadonlyArray<{ value: string; label: string }>>
  /** Null when the document carries its own options — the ordinary case. */
  readonly remote: ComputedRef<RemoteState | null>
  /** Ask again. A select's only way back from a failure: nobody can type into one, and its query never changes. */
  retry(this: void): void
}

const DEBOUNCE_MS = 250
const MAX_ROWS = 50
const COMPLETE: RemoteCompleteness = { kind: 'complete' }

/** What a search came to: its rows, what they leave out, and the answers and the text they were asked for with. */
interface Found {
  readonly rows: readonly RemoteOption[]
  readonly completeness: RemoteCompleteness
  readonly answers: OptionsAnswers | undefined
  readonly query: string | undefined
}
const NOTHING: Found = { rows: [], completeness: COMPLETE, answers: undefined, query: undefined }

/** Asks inside a promise, so a source that throws at once fails as one that rejects does. */
const ask = (source: OptionsSource, request: OptionsRequest): Promise<RemoteOptionsAnswer> => new Promise((settle) => settle(source.resolve(request)))

/** A select's one answer, or a list's every answer, as the values a source is asked to name. */
function storedValues(value: unknown): string[] {
  const all = Array.isArray(value) ? value : [value]
  return all.filter((item): item is string => typeof item === 'string' && item !== '')
}

/**
 * What a choice offers: the document's own options, or a source's, searched for and named (0177, 0252).
 *
 * `enabled` is whether this is the control that will be drawn. A select asks for its options and then hands over to the typeahead where the field has that
 * widget, and only one of the two may ask the source.
 */
export function useSourcedOptions(
  asked: { path: MaybeRefOrGetter<string>; field: ComputedRef<FieldSnapshot> | { readonly value: FieldSnapshot } },
  query: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
): SourcedOptions {
  const engine = useFormEngine()
  const sources = useOptionsSources()
  const name = computed(() => asked.field.value.def.optionsSource)
  const source = computed(() => (name.value === undefined ? undefined : sources?.[name.value]))
  const path = computed(() => toValue(asked.path))
  const minQueryLength = computed(() => source.value?.minQueryLength ?? 0)
  const maxRows = computed(() => source.value?.maxRows ?? MAX_ROWS)
  const stored = computed(() => storedValues(asked.field.value.value))
  const reads = computed(() => ({ reads: asked.field.value.def.optionsReads, path: path.value }))
  const answers = useOptionsAnswers(() => reads.value)

  const found = shallowRef<Found>(NOTHING)
  const busy = shallowRef(false)
  const failed = shallowRef(false)
  const attempt = shallowRef(0)

  const request = (kind: OptionsRequest['kind'], more: Pick<OptionsRequest, 'query' | 'values' | 'limit' | 'signal'>): OptionsRequest => ({
    kind,
    source: name.value ?? '',
    path: path.value,
    answers: answers.value,
    locale: engine.locale(),
    ...more,
  })

  // Once it is on the page. A server draws a form and has sent it before a source could answer, so each would be asked for nothing.
  const drawn = ref(false)
  onMounted(() => {
    drawn.value = true
  })

  /*
   * The search, after a pause in typing, and taken back by its signal rather than ignored: a request nobody wants any more is one a host should be able to
   * stop. An answer to one that was taken back is not read either, since a source may not look at its signal.
   *
   * `attempt` by a function: a `shallowRef` itself among several sources has Vue call every time any of them was looked at, changed or not, and each answer chosen
   * asked the source again.
   */
  watch(
    [source, name, path, answers, () => attempt.value, () => toValue(query), () => drawn.value && toValue(enabled), () => asked.field.value.disabled] as const,
    ([from, , , told, , words, wanted, disabled]) => {
      busy.value = false
      if (!wanted || from === undefined) return
      // A disabled field asks for no page: nobody can choose from it, so a search would be a read for a list nobody opens.
      if (disabled) {
        failed.value = false
        found.value = { ...found.value, completeness: COMPLETE }
        return
      }
      // Whatever a search comes to, no rows among it, is for the text it was made for.
      const nothing: Found = { ...NOTHING, answers: told, query: words }
      if (words.trim().length < minQueryLength.value) {
        found.value = nothing
        return
      }

      const controller = new AbortController()
      const settle = (answer: RemoteOptionsAnswer | undefined): void => {
        if (controller.signal.aborted) return
        // Refused whole rather than filtered: a partial list silently lacks the row somebody came for.
        const accepted = answer === undefined ? undefined : acceptRemoteAnswer(answer)
        busy.value = false
        failed.value = accepted === undefined
        if (accepted === undefined) {
          found.value = nothing
          return
        }
        const { shown, completeness } = capRemoteAnswer(accepted, maxRows.value)
        found.value = { rows: shown, completeness, answers: told, query: words }
      }
      const timer = setTimeout(() => {
        // Busy only once a request is on its way, so nothing is announced at every key.
        busy.value = true
        failed.value = false
        ask(from, request('search', { query: words, values: [], limit: maxRows.value, signal: controller.signal })).then(settle, () => settle(undefined))
      }, from.debounceMs ?? DEBOUNCE_MS)
      onWatcherCleanup(() => {
        clearTimeout(timer)
        controller.abort()
      })
    },
    { immediate: true },
  )

  /*
   * The names of what is already stored, each asked for ONCE: remembered as asked for and not worked out from the answer, since a source may not know a value
   * a resumed form holds, and would be asked for it for ever. Once more only where its request was taken back before it answered (0258).
   */
  const named = shallowRef<ReadonlyMap<string, string>>(new Map())
  const askedFor = new Set<string>()
  watch(
    [source, name, path, () => stored.value.join('\u0000'), () => drawn.value && toValue(enabled)] as const,
    ([from, , , , wanted]) => {
      if (!wanted || from === undefined) return
      // Every value not asked for yet in one request: a list of ticks resumed with five answers asks once, not five times.
      const unnamed = stored.value.filter((value) => !named.value.has(value) && !askedFor.has(value))
      if (unnamed.length === 0) return
      for (const value of unnamed) askedFor.add(value)

      const controller = new AbortController()
      let settled = false
      ask(from, request('labels', { query: '', values: unnamed, limit: unnamed.length, signal: controller.signal })).then(
        (answer) => {
          settled = true
          const accepted = controller.signal.aborted ? undefined : acceptRemoteAnswer(answer)
          if (accepted !== undefined) named.value = new Map([...named.value, ...accepted.options.map((row) => [row.value, row.label] as const)])
        },
        // A name that does not arrive is nothing anybody can act on: the control shows the value, as for an option with no label.
        () => {
          settled = true
        },
      )
      onWatcherCleanup(() => {
        if (!settled) for (const value of unnamed) askedFor.delete(value)
        controller.abort()
      })
    },
    { immediate: true },
  )

  // Rows asked for with other answers are another list — the cantons of the country before — and are put away at once, or a person could choose from them
  // until the new search answers. A new query keeps them, since they still answer what the list is narrowed by.
  const current = computed(() => (found.value.answers !== undefined && sameOptionsAnswers(found.value.answers, answers.value) ? found.value : NOTHING))

  return {
    options: computed(() => {
      const field = asked.field.value
      // The document's own options are the ones an `offered` rule can withdraw; the field's own answer stays among them (0262).
      if (name.value === undefined) {
        return withoutWithdrawn(
          (field.def.options ?? []).map((option) => ({ value: option.value, label: engine.text(option.label) ?? option.value })),
          field,
        )
      }
      // A stored answer is always offered, also where the query does not match it: dropped, the control would show an empty box over an answer.
      const { rows } = current.value
      const unlisted = stored.value.filter((value) => !rows.some((row) => row.value === value))
      return [...unlisted.map((value) => ({ value, label: named.value.get(value) ?? value })), ...rows]
    }),
    remote: computed(() =>
      name.value === undefined
        ? null
        : {
            unavailable: source.value === undefined,
            busy: busy.value,
            isCurrent: current.value.query?.trim() === toValue(query).trim(),
            failed: failed.value,
            needs: minQueryLength.value,
            completeness: current.value.completeness,
          },
    ),
    retry: () => {
      attempt.value += 1
    },
  }
}
