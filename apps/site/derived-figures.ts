import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * What the site says about the repository in numbers, read from it when the site is built rather
 * than written into a page, where such numbers went stale.
 */

/**
 * How many templates the gallery offers, which the landing page says too.
 *
 * From the catalogue, whose entries the gallery draws, so the two pages cannot name two numbers;
 * a template added is on both the moment it is merged.
 */
export function countTemplates(): number {
  const catalogue = readFileSync(fileURLToPath(new URL('../../templates/catalog.json', import.meta.url)), 'utf8')
  const { templates } = JSON.parse(catalogue) as { templates?: unknown }
  if (!Array.isArray(templates) || templates.length === 0) {
    // Loudly, not zero. A silent 0 on the landing page reads as a deliberate claim.
    throw new Error('templates/catalog.json lists no templates to count')
  }
  return templates.length
}

/** A template as the start page lists it. */
export interface TemplateRow {
  readonly id: string
  readonly title: string
  readonly area: string
  readonly questions: number
}

/**
 * What the start page says of each template, counted in its document when the site is built.
 *
 * Here and not on the page, which would carry eighteen documents to a visitor to show them a number for each. A question is
 * whatever somebody answers: a page, a group and a list are what holds some, and a text or a hidden field asks nothing.
 */
export function templateRows(): readonly TemplateRow[] {
  const at = (path: string): string => fileURLToPath(new URL(`../../templates/${path}`, import.meta.url))
  const { templates } = JSON.parse(readFileSync(at('catalog.json'), 'utf8')) as {
    templates: ReadonlyArray<{ id: string; title: { en: string }; area: string; schema: string }>
  }
  interface Field {
    readonly type: string
    readonly fields?: readonly Field[]
  }
  const asked = (fields: readonly Field[]): number =>
    fields.reduce((sum, field) => sum + (field.fields !== undefined ? asked(field.fields) : field.type === 'static' || field.type === 'hidden' ? 0 : 1), 0)
  return templates.map(({ id, title, area, schema }) => {
    const document = JSON.parse(readFileSync(at(schema), 'utf8')) as { model: { fields: readonly Field[] } }
    return { id, title: title.en, area, questions: asked(document.model.fields) }
  })
}

/**
 * How many field types the spec defines, counted when the site is built.
 *
 * The page carried a literal `15`, and a test caught it going stale the first time a
 * type was added — which is the test working and also the wrong shape. Counted from
 * the spec's own list, adding a type puts the number on the page and nobody has to
 * remember.
 *
 * Read from the source text rather than by importing `@formancy/spec`, because this
 * file runs inside the Vite config before the workspace packages are built, and a
 * config that needs a build to run is a config that breaks a clean checkout.
 */
export function countFieldTypes(): number {
  const source = readFileSync(fileURLToPath(new URL('../../packages/spec/src/types.ts', import.meta.url)), 'utf8')
  const block = /export const FIELD_TYPES = \[([\s\S]*?)\] as const/.exec(source)?.[1]
  if (block === undefined) {
    // Loudly, not zero. A silent 0 on the landing page reads as a deliberate claim.
    throw new Error('Could not find FIELD_TYPES in packages/spec/src/types.ts')
  }
  return [...block.matchAll(/'[a-z]+'/g)].length
}

/**
 * The version every package carries, read when the site is built.
 *
 * The footer said `packages 0.1.0, pre-alpha` as a literal, and a release is exactly the
 * branch that changes it while the page is never the branch that shows it -- the same
 * argument as the two counts above, and the same mistake they were written for. One
 * number across every manifest is what makes reading one of them enough
 * (0009-independent-spec-version).
 *
 * From the root manifest rather than by importing anything, because this runs inside the
 * Vite config before the workspace is built.
 */
export function packageVersion(): string {
  const manifest = readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8')
  const version = (JSON.parse(manifest) as { version?: unknown }).version
  if (typeof version !== 'string') {
    // Loudly, not a placeholder. A footer claiming a version nobody released is worse
    // than a build that failed.
    throw new Error('The root package.json has no version to put on the page')
  }
  return version
}

/**
 * The newest spec version `MIGRATIONS.md` calls frozen, read when the site is built: the newest
 * format a document can be written in and kept.
 *
 * Not the version the released packages write, and the footer does not pair it with theirs. It
 * named `CURRENT_SPEC_VERSION` beside the packages' version, which once spec 7 opened would have
 * said a release speaks a version none does (0249); and a version is frozen in one pull request and
 * released in another — spec 5 froze on 2026-10-27, and 0.8.0, the first release to write it, came
 * the next day — so even the newest frozen one is, for a while, in no release.
 *
 * From the text rather than by importing anything, for the reason `packageVersion` gives.
 */
export function newestFrozenSpecVersion(): string {
  const migrations = readFileSync(fileURLToPath(new URL('../../MIGRATIONS.md', import.meta.url)), 'utf8')
  const frozen = [...migrations.matchAll(/^## Spec version (\d+) is FROZEN/gm)].map((match) => Number(match[1]))
  if (frozen.length === 0) {
    // Loudly, as above: a footer naming no version, or a guessed one, is worse than no build.
    throw new Error('MIGRATIONS.md calls no spec version frozen')
  }
  return String(Math.max(...frozen))
}
