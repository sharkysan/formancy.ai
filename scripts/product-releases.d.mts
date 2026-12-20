/**
 * Types for `product-releases.mjs`, which is plain JavaScript because the workflow that runs
 * it installs nothing.
 *
 * Hand-written, like `site-headers.d.mts`. What it cannot drift on is behaviour:
 * `apps/docs/src/product-releases.test.ts` calls the functions.
 */

/** Where formancy.ai serves the product pages. */
export const SITE: string

/** The GitHub account the modules' repositories are under. */
export const OWNER: string

/** A module as `apps/site/src/paid-modules.json` lists it. */
export interface PaidModule {
  readonly name: string
  readonly product: string
  readonly repository: string
  readonly pages: readonly string[]
  readonly sitemaps: readonly string[]
}

/** The release `html`'s SoftwareApplication names as its `softwareVersion`, or undefined when no such node names one. */
export function servedVersion(html: string): string | undefined

/**
 * What is wrong, one sentence each: `served` maps a module's `product` to the release its
 * page names, `latest` its `repository` to the tag of its latest release, either undefined
 * where it was not read.
 */
export function problems(
  modules: readonly PaidModule[],
  served: Readonly<Record<string, string | undefined>>,
  latest: Readonly<Record<string, string | undefined>>,
): string[]
