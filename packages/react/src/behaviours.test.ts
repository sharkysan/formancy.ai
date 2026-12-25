import { describeBehaviours } from '@formancy/renderer-suite'
import { reactRenderer } from './conformance-driver.js'

describeBehaviours(reactRenderer())
