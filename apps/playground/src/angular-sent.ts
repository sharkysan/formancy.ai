import { InjectionToken } from '@angular/core'
import type { SubmitOutcome } from '@formancy/angular'

/** Who hears what the form handed over. By injection, as the engine comes: a component that is bootstrapped has no parent to emit to. */
export const ON_SENT = new InjectionToken<(outcome: SubmitOutcome) => void>('the playground, told what a form handed over')
