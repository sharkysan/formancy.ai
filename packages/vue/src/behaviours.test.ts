import { describeBehaviours } from '@formancy/renderer-suite'
import { vueRenderer } from './conformance-driver.js'

describeBehaviours(vueRenderer())
