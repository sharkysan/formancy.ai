import { inject } from 'vue'
import type { InjectionKey } from 'vue'
import type { FormEngine } from '@formancy/core'
import { createFormText } from '@formancy/core/words'
import type { FormText } from '@formancy/core/words'

/**
 * The engine reaches components by injection, never through props handed down: a form is one engine, and
 * every composable resolves against it. Constant for whatever is below a provider, which draws its content
 * anew for another engine, so nothing here has to ask whether it is still the same form.
 */
export const ENGINE: InjectionKey<FormEngine> = Symbol('formancy-engine')

/**
 * The form's own words, in the language its questions are read in (0171). Beside the engine rather than on it,
 * because the engine has no buttons — the server runs the same one.
 */
export const TEXT: InjectionKey<FormText> = Symbol('formancy-words')

export function useFormEngine(): FormEngine {
  const engine = inject(ENGINE, undefined)
  if (engine === undefined) throw new Error('formancy composables need a <FormancyProvider :engine="…"> above them')
  return engine
}

let english: FormText | undefined

/**
 * The form's words, in the language the reader chose for it.
 *
 * English outside a `FormancyProvider`, which has no engine to take a language from — a resume notice a host
 * draws beside the form rather than inside its provider. Never the browser's language: the form's is the one
 * the reader chose, and the browser's is the one their machine came with.
 */
export function useFormText(): FormText {
  return inject(TEXT, () => (english ??= createFormText({ locale: '' })), true)
}
