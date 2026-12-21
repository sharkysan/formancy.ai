import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const themes = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'themes')

/**
 * The form themes, by the name each scopes itself to: a stylesheet that says
 * `[data-formancy-theme='…']` is one a host can choose, as `apps/docs/src/themes.test.ts` tells them
 * apart. A new theme is held by every browser check that reads this the moment it exists. One place,
 * since the checks that put each theme on a control are only as complete as the list they read.
 */
export function themeNames() {
  return readdirSync(themes)
    .filter((name) => name.endsWith('.css'))
    .map((name) => /\[data-formancy-theme='([a-z-]+)'\]/.exec(readFileSync(join(themes, name), 'utf8'))?.[1])
    .filter((name) => name !== undefined)
}
