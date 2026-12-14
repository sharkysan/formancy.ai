// Many engines over one document, each compiling the document's rules and all built from one
// prepared form (0260). Runs against the BUILT package (dist/), so it measures what ships, not what
// vitest transforms: `pnpm build` first, then `pnpm bench:prepared` in packages/core.
//
// Warm: every variant runs untimed first. Each figure is the median of RUNS runs of N engines,
// built with fixed capabilities and no answers, which is the construction and the first pass of
// the rules and nothing after it: not a keystroke, a validation or memory. No budget, so it exits
// 0 whatever it measures: docs/architecture/09-quality-requirements.md §9.3 dates what it printed.
import { readFileSync } from 'node:fs'
import { createFormEngine, prepareForm } from '../dist/index.mjs'

const N = 200
const RUNS = 9
const WARM = 3
const CLOCK = { now: () => 1_726_000_000_000, today: () => '2026-09-19', random: () => 0.5 }

/** A shipped template, small: the rules a real form of its kind has. */
const template = JSON.parse(readFileSync(new URL('../../../templates/healthcare-administration/patient-registration.form.json', import.meta.url), 'utf8'))

/** A larger document: 30 numbers, a visible, required and validate rule each, a computed chain of 10 over them, and a list with two row rules. */
function synthetic() {
  const fields = []
  const rules = []
  for (let i = 0; i < 30; i++) {
    fields.push({ key: `n${i}`, type: 'number' })
    rules.push({ target: `n${i}`, kind: 'visible', cel: `n0 == null || n0 >= ${i}.0` })
    rules.push({ target: `n${i}`, kind: 'required', cel: `n1 != null && n1 > ${i}.0` })
    rules.push({ target: `n${i}`, kind: 'validate', cel: `n${i} == null || n${i} < 1000000.0`, code: 'too_large' })
  }
  for (let i = 0; i < 10; i++) {
    fields.push({ key: `c${i}`, type: 'number' })
    rules.push({ target: `c${i}`, kind: 'computed', cel: i === 0 ? '(n0 == null ? 0.0 : n0) + (n1 == null ? 0.0 : n1)' : `c${i - 1} * 2.0` })
  }
  fields.push({
    key: 'lines',
    type: 'repeater',
    fields: [
      { key: 'qty', type: 'number' },
      { key: 'price', type: 'number' },
      { key: 'sum', type: 'number' },
    ],
  })
  rules.push({ target: 'lines[].sum', kind: 'computed', cel: '(item.qty == null ? 0.0 : item.qty) * (item.price == null ? 0.0 : item.price)' })
  rules.push({ target: 'lines[].price', kind: 'validate', cel: 'item.price == null || item.price >= 0.0', code: 'negative' })
  return { specVersion: '7', id: 'synthetic', title: 'Synthetic', model: { fields }, logic: { rules } }
}

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]

/** The median of RUNS timed runs of `run`, in milliseconds. */
function timed(run) {
  const times = []
  for (let r = 0; r < RUNS; r++) {
    const start = performance.now()
    run()
    times.push(performance.now() - start)
  }
  return median(times)
}

for (const [name, schema] of [
  ['template patient-registration', template],
  ['synthetic', synthetic()],
]) {
  const own = () => {
    for (let i = 0; i < N; i++) createFormEngine({ schema, capabilities: CLOCK })
  }
  const prepared = () => {
    const preparedForm = prepareForm(schema)
    for (let i = 0; i < N; i++) createFormEngine({ schema, prepared: preparedForm, capabilities: CLOCK })
  }
  const preparing = () => {
    for (let i = 0; i < N; i++) prepareForm(schema)
  }
  for (const run of [own, prepared, preparing]) for (let w = 0; w < WARM; w++) run()

  const each = (ms) => `${(ms / N).toFixed(3)} ms`
  console.log(
    `${name}, ${schema.logic?.rules?.length ?? 0} rules: an engine compiling its own ${each(timed(own))}, ` +
      `one from a prepared form ${each(timed(prepared))} (preparing it once included), preparing it alone ${each(timed(preparing))}`,
  )
}
