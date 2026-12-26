/// <reference types="vite/client" />
// Vite's own types, for two things this app leans on: side-effect CSS
// imports, which carry no types of their own, and `import.meta.env.DEV` —
// which is how the playground link knows whether the two apps are one
// origin or two dev servers.

/** The number of field types and of templates, counted at build time (see derived-figures.ts). */
declare const __FIELD_TYPES__: number
declare const __TEMPLATES__: number

/** What the start page says of each template, counted when the site is built (`derived-figures.ts`). */
declare const __TEMPLATE_ROWS__: ReadonlyArray<{
  readonly id: string
  readonly title: string
  readonly area: string
  readonly questions: number
}>
declare const __PACKAGE_VERSION__: string
/** The newest spec version MIGRATIONS.md calls frozen, not paired with the packages' (see derived-figures.ts). */
declare const __FROZEN_SPEC_VERSION__: string
