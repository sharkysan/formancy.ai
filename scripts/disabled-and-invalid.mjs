/**
 * What a control both disabled and invalid is asked, by each check that draws the two together:
 * `rating-browser-test.mjs` a rating step, and `checked-browser-test.mjs` a checkbox and a radio. The
 * questions each state is read by, against what and as showing what, and what the computed paint of
 * the two together must keep. One decision, kept in one place, so that the two checks cannot come to
 * ask it differently unnoticed: a check that dropped "against disabled" from its own copy would pass a
 * control drawn as one only disabled.
 *
 * `paintOf(state, value)` gives a control's paint in a state, `at rest`, `disabled`, `invalid` or
 * `disabled and invalid`, and a value, `off` or `on`: an object of parts, each a string, among them
 * `top edge` and `bottom edge`, each a colour and a style, `<colour> <style>`.
 */

/** The states that are the field's, not the keyboard's: each is asked whether it is seen, and whether chosen still is. */
export const FIELD_STATES = ['disabled', 'invalid', 'disabled and invalid']

/**
 * What is asked of the field's states: what each is read against, and what the difference between the
 * two says. A control both disabled and invalid is read against each alone, so it shows both, and
 * against at rest, so it does not pass by being drawn as at rest while each alone is seen.
 */
export const FIELD_QUESTIONS = [
  { state: 'disabled', against: 'at rest', shows: 'disabled' },
  { state: 'invalid', against: 'at rest', shows: 'invalid' },
  { state: 'disabled and invalid', against: 'at rest', shows: 'disabled and invalid' },
  { state: 'disabled and invalid', against: 'invalid', shows: 'disabled' },
  { state: 'disabled and invalid', against: 'disabled', shows: 'invalid' },
]

/** A question's name, and its cell's on a faint list after the theme: the state, and what it is read against where that is not at rest. */
export const asked = ({ state, against }) => (against === 'at rest' ? state : `${state} against ${against}`)

/** An edge's colour, without the style it is read with. */
const colourOf = (edge) => edge.slice(0, edge.lastIndexOf(' '))

/**
 * Whether a control both disabled and invalid draws its edges in the colour invalid alone draws them
 * in, wherever invalid changes an edge from rest, off and on: the edge is where a control says
 * invalid, and Blueprint's and Dusk's chosen rating step, disabled and invalid, drew the faded or
 * grey edge disabled gives it, because the rule for a chosen step disabled outweighed the one for
 * invalid. Its style is disabled's to keep: Paper dots the vermilion foot of one both. `asked` counts
 * the edges invalid changes, so a theme that says invalid elsewhere is told apart from one that passed.
 */
function edgeProblems(paintOf) {
  const found = []
  let asked = 0
  for (const value of ['off', 'on']) {
    for (const part of ['top edge', 'bottom edge']) {
      const [rest, invalid, both] = ['at rest', 'invalid', 'disabled and invalid'].map((state) => colourOf(paintOf(state, value)[part]))
      if (invalid === rest) continue
      asked++
      if (both !== invalid) found.push(`${value}, its ${part} is ${both}, and invalid alone draws it ${invalid}`)
    }
  }
  return { asked, found }
}

/**
 * Whether a control both disabled and invalid keeps each part either state draws alone where the
 * other leaves that part as at rest, off and on: neither state's rules may take away a part only the
 * other paints. Pop's chosen rating step, both, was drawn as invalid alone, its yellow and its lift
 * kept, because invalid's rule outweighed disabled's. Where both paint a part, the edge is invalid's,
 * `edgeProblems` holds, and the rest is the theme's to choose. `asked` counts the parts one paints
 * and the other leaves.
 */
function keptProblems(paintOf) {
  const found = []
  let asked = 0
  for (const value of ['off', 'on']) {
    const [rest, disabled, invalid, both] = ['at rest', 'disabled', 'invalid', 'disabled and invalid'].map((state) => paintOf(state, value))
    for (const part of Object.keys(rest)) {
      for (const [state, own, other] of [
        ['disabled', disabled, invalid],
        ['invalid', invalid, disabled],
      ]) {
        if (own[part] === rest[part] || other[part] !== rest[part]) continue
        asked++
        if (both[part] !== own[part])
          found.push(`${value}, its ${part} is ${both[part]}, where ${state} alone draws ${own[part]} and the other leaves it as at rest`)
      }
    }
  }
  return { asked, found }
}

/**
 * Asks a control both disabled and invalid, by its computed paint, for invalid's edge and for what
 * each state alone keeps, each check named after `named`. A question with nothing in it to ask, as
 * where invalid changes no edge, is printed as not asked, with the reason, rather than passed: a
 * count of checks that passed then counts only checks that asked something.
 */
export function bothChecks(paintOf, named, check) {
  for (const { asks, ask, none } of [
    { asks: 'takes the edge invalid draws', ask: edgeProblems, none: 'invalid alone changes no edge here, so there is no edge of its to keep' },
    {
      asks: 'keeps what each draws alone',
      ask: keptProblems,
      none: 'each part one state paints, the other paints too, so neither alone paints a part to keep',
    },
  ]) {
    const { asked, found } = ask(paintOf)
    if (asked === 0) console.log(`  skip  ${named}, disabled and invalid, ${asks}, off and on: not asked, ${none}`)
    else check(`${named}, disabled and invalid, ${asks}, off and on`, found.length === 0 ? null : found.join('; '))
  }
}
