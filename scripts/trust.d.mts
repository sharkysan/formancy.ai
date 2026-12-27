/** `fetch`, or what stands in for it in a test. */
export type Ask = (
  url: string | URL,
  init: { readonly method: string; readonly headers: Readonly<Record<string, string>>; readonly signal: AbortSignal },
) => Promise<Response>

export function refusals(names: readonly string[], env: Readonly<Record<string, string | undefined>>, ask?: Ask): Promise<string[]>
