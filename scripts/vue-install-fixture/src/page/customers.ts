import type { OptionsSource } from '@formancy/vue'

export const customers: OptionsSource = { maxRows: 6, resolve: () => Promise.resolve([{ value: '1', label: 'Ada' }]) }
