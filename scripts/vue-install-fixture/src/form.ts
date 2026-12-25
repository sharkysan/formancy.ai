import type { FormSchema } from '@formancy/spec'

/** A field drawn by the package, one drawn by the project, one that needs a service, and one behind a tick. */
export const schema: FormSchema = {
  specVersion: '3',
  id: 'contact',
  title: 'Contact',
  model: {
    fields: [
      { key: 'email', type: 'text', label: 'Email', required: true },
      { key: 'nickname', type: 'text', label: 'Nickname' },
      { key: 'receipt', type: 'file', label: 'Receipt' },
      { key: 'more', type: 'checkbox', label: 'There is more to say' },
      { key: 'notes', type: 'textarea', label: 'Notes' },
    ],
  },
  logic: { rules: [{ target: 'notes', kind: 'visible', cel: 'more == true' }] },
}
