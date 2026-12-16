/*
 * The protocol types, taken from the React package — and that is a smell this
 * module is in a position to notice rather than fix. `OptionsSource`,
 * `OptionsSources` and `Scanner` are declared **independently and identically**
 * in `@formancy/react` and `@formancy/angular`; the two declare the same types
 * today, each documented in its renderer's words, and nothing makes them stay that
 * way.
 *
 * The capabilities below are passed to BOTH providers and typecheck structurally
 * against each, which is why this works at all — and why the page this source
 * answers is held to both declarations of what a source may answer by the
 * workspace's typecheck, the only thing that holds them together. Recorded as debt in
 * `docs/architecture/11-risks-and-debt.md` rather than moved, because moving a
 * published type is a change to two packages' public surfaces.
 */
import type { CapabilitySource } from '@formancy/core'
import type { OptionsSources, Scanner } from '@formancy/react'
import type { RelayChat } from '@formancy/builder-core'

/**
 * What this deployment supplies, for both renderers.
 *
 * A control's real behaviour exists only where a host supplies the capability:
 * without an options source a `select` naming one renders a message instead of a
 * chooser, without an uploader a file field says there is nowhere to put bytes,
 * and without a scanner a code field is an ordinary text input. A playground
 * missing them would show the fallback and call it the feature.
 *
 * **Its own module because the page has two renderers**, and these were local to
 * the React component. The Angular half was therefore bootstrapped without them
 * and quietly rendered one control fewer — `deliveryPoint`, a typeahead over
 * `pickup-points`, which had no list to resolve. Found by comparing the two panes
 * by accessible name rather than by looking at them; the pane was not empty, and
 * one missing control out of twenty-three is not something an eye catches.
 *
 * So the capabilities belong to the DEPLOYMENT rather than to a renderer, and
 * this is the deployment. One source, provided twice.
 */
/**
 * A stand-in for a deployment's own list, so the demo shows the real behaviour.
 *
 * This is the half a form document deliberately does NOT carry: the document says
 * `optionsSource: "pickup-points"` and this says what that name means. In a real
 * deployment `resolve` is a call to whatever already holds the list — an internal
 * API, a database, a directory — and nothing in formancy ever makes a request of
 * its own.
 *
 * Slow on purpose, by a quarter of a second: the busy state, the debounce and the
 * "searching" announcement are the parts of this that only exist under latency, and a
 * demo that answered instantly would show none of them.
 *
 * **It answers a page, as a database would**
 * ([0177](../../../docs/decisions/0177-a-source-may-say-its-list-goes-on.md)). It reads
 * one row more than the control can show, to know whether there are more, and counts
 * nothing: a count reads every matching row on every keystroke, which is the scan paging
 * exists to avoid. So opening *Where to collect it* says there are more without saying how many,
 * and typing narrows it to silence. And one point it holds has no code yet, so a select
 * could not store it: the source withholds that row and counts it, which is what typing
 * `chur` shows, rather than leaving the visitor to read "no such point" for one that exists.
 *
 * **It narrows by the area it is told**
 * ([0252](../../../docs/decisions/0252-a-list-from-a-source-can-be-told-the-answers-it-depends-on.md)).
 * *Where to collect it* reads `pickupArea`, so every search carries the area chosen above it
 * in `answers`, and this offers the points in that area. Nobody has chosen one, and the
 * answer is left out; one was chosen and cleared, and it is `null`: every point, either way. The document only says which answer the source is told;
 * what it means for the list is decided here, as a deployment's own query would decide it.
 *
 * These are the points a person can choose, each in the area of the country it is in.
 */
const POINTS: ReadonlyArray<{ label: string; area: 'german' | 'french' | 'italian' }> = [
  { label: 'Zürich Hauptbahnhof', area: 'german' },
  { label: 'Zürich Oerlikon', area: 'german' },
  { label: 'Bern Bahnhof', area: 'german' },
  { label: 'Basel SBB', area: 'german' },
  { label: 'Genève Cornavin', area: 'french' },
  { label: 'Lausanne Flon', area: 'french' },
  { label: 'Luzern Bahnhof', area: 'german' },
  { label: 'St. Gallen Bahnhof', area: 'german' },
  { label: 'Lugano Centro', area: 'italian' },
  { label: 'Winterthur Altstadt', area: 'german' },
]

export const PICKUP_POINTS = POINTS.map(({ label }, index) => ({ value: `p${String(index + 1)}`, label }))

/**
 * Every point the stand-in's table holds, in the order it reads them: the ones above, and
 * one with no code yet. Kept apart from `PICKUP_POINTS`, because it is not a point anybody
 * can choose, and nothing that offers a list should be able to offer it by mistake.
 */
const TABLE: readonly { code: string | null; label: string; area: string }[] = [
  ...PICKUP_POINTS.map((point, index) => ({ code: point.value, label: point.label, area: POINTS[index]!.area })),
  { code: null, label: 'Chur Bahnhof', area: 'german' },
]

export const DEMO_OPTIONS_SOURCES: OptionsSources = {
  'pickup-points': {
    minQueryLength: 0,
    maxRows: 6,
    resolve: ({ kind, query, values, answers, limit, signal }) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (kind === 'labels') {
            resolve(PICKUP_POINTS.filter((point) => values.includes(point.value)))
            return
          }
          // The narrowing is the SOURCE's, not the control's: it was handed the
          // query, and a control that re-filtered its answer would drop rows the
          // source matched on data the person cannot see.
          const folded = query.trim().toLowerCase()
          // `WHERE area = $1`, when the person has chosen one. An area nobody chose is not in
          // `answers` at all, and one chosen and then cleared is `null`, as the select holds it:
          // either is "every area".
          const area = answers['pickupArea']
          const matching = TABLE.filter((row) => (typeof area !== 'string' || row.area === area) && row.label.toLowerCase().includes(folded))
          // `LIMIT limit + 1`, in a database: the extra row says whether the list goes
          // on, and is never shown.
          const read = matching.slice(0, limit + 1)
          const page = read.slice(0, limit)
          resolve({
            options: page.flatMap((row) => (row.code === null ? [] : [{ value: row.code, label: row.label }])),
            more: read.length > limit,
            // Withheld and counted, never filtered out unsaid.
            withheld: page.filter((row) => row.code === null).length,
          })
        }, 250)
        // Honouring the signal is the point of it: a keystroke that supersedes an
        // earlier one should cancel the work, not just ignore the answer.
        signal.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(new DOMException('Superseded', 'AbortError'))
        })
      }),
  },
}

/**
 * The playground's stand-in for a camera.
 *
 * `widget: "scanner"` needs a host to supply the camera, the permission prompt and the
 * decoder, because no renderer may own any of the three
 * ([0071](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0071-a-scanner-is-supplied-not-built.md)).
 * This page has none of them and is not going to grow a decoder to demonstrate a
 * widget, so it supplies the honest version: a prompt, exactly as the rich-text link
 * button asks for an address rather than building a dialog this project would then own
 * the accessibility of.
 *
 * It demonstrates everything about the widget except the decoding — the button, its
 * name, the value landing in the engine, and the `pattern` refusing a scan the same way
 * it refuses typing. `window.prompt` even has the contract's own shape: a string, or
 * `null` when somebody cancels.
 */
export const DEMO_SCANNER: Scanner = async ({ label }) => window.prompt(`Stand-in for a camera. What does the code for "${label}" read?`)

/** The clock the rules read, the same for every viewer. */
const CLOCK = {
  now: () => Date.now(),
  today: () => new Date().toISOString().slice(0, 10),
  random: () => Math.random(),
}

/** Who the playground can be viewed as. What the switch calls each is the form switches' (`form-switches.tsx`), in the form's language. */
export type ViewerId = 'nobody' | 'reviewer'

/** Somebody the playground can be viewed as: what the page's *Viewing as* switch offers. */
export interface Viewer {
  readonly id: ViewerId
  /**
   * The clock and their roles, for both renderers' engines and the rules tab's explanation alike,
   * so a rule is explained by the date and the viewer the form beside it used. Made once per
   * viewer, and `roles()` closes over a list that never changes, as 0261 asks of a host: another
   * viewer is another source, and so another pair of engines, rather than this one answering otherwise.
   */
  readonly capabilities: CapabilitySource
}

function viewer(id: ViewerId, roles: readonly string[]): Viewer {
  return { id, capabilities: { ...CLOCK, roles: () => roles } }
}

/**
 * Who the playground can be viewed as, the first being who it opens as.
 *
 * Nobody first, as a visitor is nobody in particular, so a rule asking for a role shows what it shows
 * somebody holding none. Said rather than left out: without `roles` the engine refuses a document
 * calling `hasRole` (0261), and a visitor read a sentence meant for a host where the form should have
 * been. Then a reviewer, the role the starter's internal note asks for, so a visitor can watch a rule
 * answer differently for somebody else.
 */
export const VIEWERS: readonly [Viewer, ...Viewer[]] = [viewer('nobody', []), viewer('reviewer', ['reviewer'])]

/**
 * Where a visitor takes the model's turn: a chat of their own, in a new tab.
 *
 * formancy.ai makes no request to any other site
 * ([0154](../../../docs/decisions/0154-the-website-makes-no-request-to-any-other-site.md)),
 * so the playground's model is a relay: both prompt panes ask it, the relay pane shows the
 * request, the visitor copies it into a chat with a model under their own account and
 * pastes the answer back, and every check after the paste runs in this tab
 * ([0160](../../../docs/decisions/0160-a-person-carries-the-models-turn.md)). It replaced
 * a stand-in that had the visitor *play* the model in a dialog showing the request's last
 * line, so nobody could use a real one here.
 *
 * **The one place a service is named**, and it is this deployment's choice: neither
 * builder names one, and without this the pane links nowhere and the request is copied
 * all the same. A link is navigation the visitor chooses, not a request the page makes,
 * and the address is the chat's front door — no prompt is ever put in a URL, where it
 * would sit in a history, a log and a referrer.
 */
export const RELAY_CHAT: RelayChat = { name: 'Claude', href: 'https://claude.ai/new' }
