/**
 * The code the start page writes by hand, one component for each framework, in a module of its own so that
 * `apps/docs/src/site-snippets.test.ts` can hold it to the packages it names: that the command installs only published packages,
 * and that the component imports only what those packages export. Each is whole: it runs beside the `ticket.json` the page shows with it, which is the form of its plan. Code in prose goes stale while the page goes on showing it.
 */
export interface StartSnippet {
  readonly framework: 'React' | 'Angular' | 'Vue'
  /** The oldest version the package takes. */
  readonly from: string
  readonly install: string
  readonly file: string
  readonly code: string
  /** The page of the documentation that goes on from here. */
  readonly guide: string
}

/** What the engine is made of, the same in all three. */
const MADE = `createFormEngine({
  schema: ticket as FormSchema,
  // What a rule may ask of your page: the time, the day and chance.
  capabilities: {
    now: Date.now,
    today: () => new Date().toISOString().slice(0, 10),
    random: Math.random,
  },
})`

/** What becomes of the answers, the same in all three. */
const SEND = `const send = (outcome: SubmitOutcome) => {
  if (!outcome.ok) return
  void fetch('/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(outcome.data),
  })
}`

export const START: readonly [StartSnippet, ...StartSnippet[]] = [
  {
    framework: 'React',
    from: 'React 19',
    install: 'npm install @formancy/react @formancy/core @formancy/spec @formancy/themes',
    file: 'ticket.tsx',
    code: `import { useState } from 'react'
import { createFormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider } from '@formancy/react'
import type { SubmitOutcome } from '@formancy/react'
import type { FormSchema } from '@formancy/spec'
import '@formancy/themes/blueprint.css'
import ticket from './ticket.json'

// An engine for each form on the page, made with it.
const newEngine = () =>
  ${MADE.replaceAll('\n', '\n  ')}

${SEND}

export function Ticket() {
  const [engine] = useState(newEngine)
  return (
    <div data-formancy-theme="blueprint">
      <FormancyProvider engine={engine}>
        <FormancyForm onSubmit={send} />
      </FormancyProvider>
    </div>
  )
}`,
    guide: '/docs/start/react/',
  },
  {
    framework: 'Angular',
    from: 'Angular 22',
    install: 'npm install @formancy/angular @formancy/core @formancy/spec @formancy/themes',
    file: 'ticket.ts',
    code: `// The theme goes into angular.json: "styles": ["node_modules/@formancy/themes/blueprint.css"]
import { Component } from '@angular/core'
import { FormancyForm, provideFormancy } from '@formancy/angular'
import type { SubmitOutcome } from '@formancy/angular'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import ticket from './ticket.json'

// One engine: this component is on the page once.
const engine = ${MADE}

${SEND}

@Component({
  selector: 'app-ticket',
  imports: [FormancyForm],
  providers: [provideFormancy(engine)],
  template: \`<formancy-form (submitted)="send($event)" />\`,
  host: { 'data-formancy-theme': 'blueprint' },
})
export class Ticket {
  readonly send = send
}`,
    guide: '/docs/start/angular/',
  },
  {
    framework: 'Vue',
    from: 'Vue 3.5.2',
    install: 'npm install @formancy/vue @formancy/core @formancy/spec @formancy/themes',
    file: 'Ticket.vue',
    code: `<script setup lang="ts">
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { FormancyForm, FormancyProvider } from '@formancy/vue'
import type { SubmitOutcome } from '@formancy/vue'
import '@formancy/themes/blueprint.css'
import ticket from './ticket.json'

const engine = ${MADE}

${SEND}
</script>

<template>
  <div data-formancy-theme="blueprint">
    <FormancyProvider :engine="engine">
      <FormancyForm @submit="send" />
    </FormancyProvider>
  </div>
</template>`,
    guide: '/docs/start/vue/',
  },
]

/** What it takes to start the server of a release without a checkout, as the self-hosting guide has it. */
export const runs = (version: string): string => `curl -O https://raw.githubusercontent.com/sharkysan/formancy.ai/main/compose.published.yaml
curl -O https://raw.githubusercontent.com/sharkysan/formancy.ai/main/.env.example
cp .env.example .env
# Now open .env: it asks for a signing secret, and an address and a password for the first admin
FORMANCY_VERSION=v${version} docker compose -f compose.published.yaml up -d`
