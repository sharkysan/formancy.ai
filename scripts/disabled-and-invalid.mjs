/**
 * What a control both disabled and invalid is asked of its computed paint, by each check that draws
 * the two together: `rating-browser-test.mjs` a rating step, and `checked-browser-test.mjs` a checkbox
 * and a radio. A control that is both shows both, so it keeps what each state draws where the other
 * leaves it alone, and the edge, where invalid is said, is invalid's. One decision, kept in one place,
 * so that the two checks cannot come to ask it differently unnoticed.
 *
 * `paintOf(state, value)` gives a control's paint in a state, `at rest`, `disabled`, `invalid` or
 * `disabled and invalid`, and a value, `off` or `on`: an object of parts, each a string, among them
 * `top edge` and `bottom edge`, each a colour and a style, `<colour> <style>`.
 */

/** An edge's colour, without the style it is read with. */
const colourOf = (edge) => edge.slice(0, edge.lastIndexOf(' '))

/**
 * Whether a control both disabled and invalid draws its edges in the colour invalid alone draws them
 * in, wherever invalid changes an edge from rest, off and on: the edge is where a control says
 * invalid, and Blueprint's and Dusk's chosen rating step, disabled and invalid, drew the faded or
 * grey edge disabled gives it, because the rule for a chosen step disabled outweighed the one for
 * invalid. Its style is disabled's to keep: Paper dots the vermilion foot of one both.
 */
export function edgeProblems(paintOf) {
  const found = []
  for (const value of ['off', 'on']) {
    for (const part of ['top edge', 'bottom edge']) {
      const [rest, invalid, both] = ['at rest', 'invalid', 'disabled and invalid'].map((state) => colourOf(paintOf(state, value)[part]))
      if (invalid !== rest && both !== invalid) found.push(`${value}, its ${part} is ${both}, and invalid alone draws it ${invalid}`)
    }
  }
  return found
}

/**
 * Whether a control both disabled and invalid keeps each part either state draws alone where the
 * other leaves that part as at rest, off and on: neither state's rules may take away a part only the
 * other paints. Pop's chosen rating step, both, was drawn as invalid alone, its yellow and its lift
 * kept, because invalid's rule outweighed disabled's. Where both paint a part, the edge is invalid's,
 * `edgeProblems` holds, and the rest is the theme's to choose.
 */
export function keptProblems(paintOf) {
  const found = []
  for (const value of ['off', 'on']) {
    const [rest, disabled, invalid, both] = ['at rest', 'disabled', 'invalid', 'disabled and invalid'].map((state) => paintOf(state, value))
    for (const part of Object.keys(rest)) {
      for (const [state, own, other] of [
        ['disabled', disabled, invalid],
        ['invalid', invalid, disabled],
      ]) {
        if (own[part] !== rest[part] && other[part] === rest[part] && both[part] !== own[part])
          found.push(`${value}, its ${part} is ${both[part]}, where ${state} alone draws ${own[part]} and the other leaves it as at rest`)
      }
    }
  }
  return found
}
