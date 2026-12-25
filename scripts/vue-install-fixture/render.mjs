/** The form as a server sends it, where there is no document: importing the package, or drawing it, must not ask for one. */
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createFormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider } from '@formancy/vue'

const engine = createFormEngine({
  schema: {
    specVersion: '3',
    id: 'sent',
    title: 'Sent',
    model: {
      fields: [
        { key: 'name', type: 'text', label: 'Name', required: true },
        { key: 'notes', type: 'richtext', label: 'Notes' },
        { key: 'mark', type: 'signature', label: 'Signature' },
      ],
    },
  },
})
const html = await renderToString(createSSRApp({ render: () => h(FormancyProvider, { engine }, () => h(FormancyForm)) }))
for (const label of ['Name', 'Notes', 'Signature']) {
  if (!html.includes(`>${label}<`)) throw new Error(`the server's page has no ${label}: ${html.slice(0, 400)}`)
}
