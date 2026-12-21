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

/** What formancy.ai answered for a page: the release it names, or why it could not be read. */
export type ServedAnswer = { readonly release: string; readonly unread?: undefined } | { readonly unread: string; readonly release?: undefined }

/** The release `html`'s SoftwareApplication names as its `softwareVersion`, or undefined when no such node names one. */
export function namedRelease(html: string): string | undefined

/** Where this repository keeps `module`'s product page, from its root: the file the site sends for it. */
export function pageFile(module: PaidModule): string

/**
 * What formancy.ai's `response` to a page's request says: the release the page names, or why
 * it could not be read -- a status other than success, a challenge, which Cloudflare marks with
 * `cf-mitigated` whatever its status, or no release in what came back.
 */
export function servedAnswer(response: Response): Promise<ServedAnswer>

/**
 * What is wrong, one sentence each: `pages` maps a module's `product` to the release its file
 * here names, `latest` its `repository` to the tag of its latest release, either undefined
 * where it was not read, and `served` its `product` to formancy.ai's answer for the page. A
 * page formancy.ai did not let be read is none of them; `unread` says it.
 */
export function problems(
  modules: readonly PaidModule[],
  pages: Readonly<Record<string, string | undefined>>,
  latest: Readonly<Record<string, string | undefined>>,
  served: Readonly<Record<string, ServedAnswer | undefined>>,
): string[]

/** The pages formancy.ai did not let be read, one sentence each, which fail nothing. */
export function unread(modules: readonly PaidModule[], served: Readonly<Record<string, ServedAnswer | undefined>>): string[]
