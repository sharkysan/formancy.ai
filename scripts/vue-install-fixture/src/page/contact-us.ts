import type { CapabilitySource } from '@formancy/core'

export { schema } from '../form'
export const capabilities: CapabilitySource = { now: () => 0, today: () => '2026-12-25', random: () => 0.5 }
