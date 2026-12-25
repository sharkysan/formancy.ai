import type { FieldDef } from '@formancy/spec'

export interface Scale {
  readonly min: number
  readonly max: number
  readonly step: number
}

/** Both ends of a field's scale, or nothing, which is no scale to draw. A missing step is one, as it is to the browser's own slider. */
export function scaleOf({ min, max, step }: FieldDef): Scale | undefined {
  if (min === undefined || max === undefined || max <= min) return undefined
  return { min, max, step: step !== undefined && step > 0 ? step : 1 }
}

/** Every value on a scale, both ends included: 0 to 10 is eleven of them. Half a step of slack, since a binary fraction does not end where a decimal one does. */
export function stepsOf({ min, max, step }: Scale): number[] {
  const steps: number[] = []
  for (let value = min; value <= max + step / 2; value += step) steps.push(Math.round(value / step) * step)
  return steps
}
