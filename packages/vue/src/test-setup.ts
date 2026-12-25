import { createApp, nextTick } from 'vue'
import type { App, Component } from 'vue'
import { afterEach } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FieldDef, FormSchema } from '@formancy/spec'

/** What the renderer's own tests share: a form from its fields, and an application on the page that is gone after each case. */
const running: Array<{ app: App; host: HTMLElement }> = []
afterEach(() => {
  for (const { app, host } of running.splice(0)) {
    app.unmount()
    host.remove()
  }
})

const CLOCK = { now: () => 0, today: () => '2026-12-25', random: () => 0.5 }

export function engineOf(fields: readonly FieldDef[], more: Partial<FormSchema> = {}, initialValue?: Record<string, unknown>): FormEngine {
  const schema: FormSchema = { specVersion: '7', id: 'form', title: 'Form', model: { fields: [...fields] }, ...more }
  return createFormEngine({ schema, capabilities: CLOCK, ...(initialValue === undefined ? {} : { initialValue }) })
}

/** Draws a component on the page. What Vue warns of fails the case: a warning is a fault of the renderer's or of the case's. */
export async function draw(component: Component): Promise<{ app: App; host: HTMLElement }> {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(component)
  app.config.warnHandler = (message) => {
    // Said of an error that is thrown to the case as well, which is the one to read.
    if (message.startsWith('Unhandled error')) return
    throw new Error(`Vue warns: ${message}`)
  }
  app.mount(host)
  running.push({ app, host })
  await nextTick()
  return { app, host }
}
