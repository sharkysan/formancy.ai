/// <reference types="vite/client" />
// Vite's own types, for two things this app leans on: side-effect CSS
// imports, which carry no types of their own, and `import.meta.env.DEV` —
// which is how the playground link knows whether the two apps are one
// origin or two dev servers.

/** The number of decision records, counted at build time (see decision-records.ts). */
declare const __DECISION_RECORDS__: number
declare const __FIELD_TYPES__: number
declare const __PACKAGE_VERSION__: string
/** The newest spec version MIGRATIONS.md calls frozen, not paired with the packages' (see decision-records.ts). */
declare const __FROZEN_SPEC_VERSION__: string
