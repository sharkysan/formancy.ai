import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'

/**
 * The form the start page is about: a ticket for a conference, short enough to be a line with five stops.
 *
 * The plan at the top of the page sends people through it, and further down it is there to be filled in. One document for both, so
 * what the plan says of a stop is what the form does there.
 */
export const TICKET: FormSchema = {
  specVersion: '5',
  id: 'conference-ticket',
  title: 'Conference ticket',
  model: {
    fields: [
      { key: 'name', type: 'text', label: 'Name', required: true, autocomplete: 'name' },
      { key: 'email', type: 'text', label: 'Email', required: true, format: 'email', autocomplete: 'email' },
      {
        key: 'pass',
        type: 'radio',
        label: 'Pass',
        required: true,
        options: [
          { value: 'day', label: 'Conference' },
          { value: 'full', label: 'With workshops' },
        ],
      },
      {
        key: 'workshop',
        type: 'select',
        label: 'Workshop',
        required: true,
        options: [
          { value: 'a11y', label: 'Accessible forms' },
          { value: 'hosting', label: 'Self-hosting' },
        ],
      },
      { key: 'total', type: 'number', label: 'Total, CHF', description: 'Worked out from your pass.' },
    ],
  },
  logic: {
    rules: [
      { target: 'workshop', kind: 'visible', cel: "pass == 'full'" },
      { target: 'total', kind: 'visible', cel: 'pass != null' },
      { target: 'total', kind: 'computed', cel: "pass == 'full' ? 790.0 : 490.0" },
    ],
  },
}

/** The ticket with an arrangement, which is what somebody drags about: each question on a line of its own. */
export const ARRANGED: FormSchema = {
  ...TICKET,
  layouts: [{ name: 'web', nodes: TICKET.model.fields.map(({ key }) => ({ kind: 'field', path: key })) }],
}

/** An engine over a document of the page's. The day is fixed: no rule of the form asks for it. */
export function engineOf(
  schema: FormSchema,
  formId: string,
  initialValue?: Readonly<Record<string, unknown>>,
  mode: 'client' | 'server' = 'client',
): FormEngine {
  return createFormEngine({
    schema,
    mode,
    formId,
    capabilities: { now: () => 0, today: () => '2027-01-01', random: () => 0.5 },
    ...(initialValue === undefined ? {} : { initialValue }),
  })
}

/** The browser's engine or the server's, over the ticket. */
export function ticketEngine(mode: 'client' | 'server', initialValue?: Readonly<Record<string, unknown>>): FormEngine {
  return engineOf(TICKET, `ticket-${mode}`, initialValue, mode)
}

const VERA = { name: 'Vera Muster', email: 'vera@example.com', pass: 'full', workshop: 'a11y' }

/** Somebody who is sent through the form. */
export interface Trip {
  readonly id: string
  /** What is particular about them, on the button that sends them. */
  readonly case: string
  readonly answers: Readonly<Record<string, string>>
  /** What the browser is made to claim, by somebody who opens its tools. */
  readonly claims?: number
  /** What comes of it. */
  readonly said: string
}

/** The one the page opens on first: two lines that say the same are two lines, and this is why there are two. */
export const TRIPS: readonly [Trip, ...Trip[]] = [
  {
    id: 'cheat',
    case: 'Changes the total',
    answers: VERA,
    claims: 1,
    said: 'The browser was made to say CHF 1. Your server stores CHF 790.',
  },
  { id: 'full', case: 'Books workshops', answers: VERA, said: 'Both ask every question and work out the same total.' },
  { id: 'day', case: 'Conference only', answers: { ...VERA, pass: 'day' }, said: 'Both skip the workshop, because nobody is asked for one.' },
  {
    id: 'email',
    case: 'Mistypes the email',
    answers: { ...VERA, email: 'vera@' },
    said: 'The browser stops at the email. Sent anyway, it stops at the server too.',
  },
]

/** What became of one question on the way through. */
export interface Stop {
  readonly key: string
  readonly label: string
  /** Asked, skipped because a rule says so, or where it ends. Nothing for a question after that. */
  readonly state: 'called' | 'passed' | 'ends' | 'after'
  /** What stands there, for the total. */
  readonly value: string | undefined
  /** What was answered there, in the words of the form, or nothing where nobody was asked. */
  readonly answer: string | undefined
}

export interface Line {
  readonly end: 'browser' | 'server'
  readonly stops: readonly Stop[]
  /** Whether it arrives, and is stored. */
  readonly arrives: boolean
}

/**
 * Sends somebody through the form at one end, as the engine there has it: what is asked, what is wrong and what the total is come from the
 * engine and from nothing written here.
 */
export function lineOf(trip: Trip, end: Line['end']): Line {
  const engine = ticketEngine(end === 'browser' ? 'client' : 'server', { ...trip.answers, ...(trip.claims === undefined ? {} : { total: trip.claims }) })
  const { errors, valid } = engine.validate()
  let ended = false
  const stops = TICKET.model.fields.map(({ key, label, options }): Stop => {
    const { visible, value } = engine.getFieldSnapshot([key])
    const wrong = errors[key] !== undefined
    const state = ended ? 'after' : wrong ? 'ends' : visible ? 'called' : 'passed'
    ended ||= wrong
    // What a person made of the page is the one thing the browser's engine does not say: it works the total out as well.
    const shown = key !== 'total' ? undefined : String(end === 'browser' ? (trip.claims ?? value) : value)
    const given = trip.answers[key]
    const chosen = options?.find((option) => option.value === given)?.label
    const answer = state === 'passed' || state === 'after' ? undefined : typeof chosen === 'string' ? chosen : given
    return { key, label: typeof label === 'string' ? label : key, state, value: shown, answer }
  })
  return { end, stops, arrives: valid }
}
