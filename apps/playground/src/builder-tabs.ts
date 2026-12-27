/** The builder's tabs, in the order they are drawn: the first is where it opens. */
export const TABS = ['fields', 'arrangement', 'rules', 'translations'] as const

export type BuilderTab = (typeof TABS)[number]
