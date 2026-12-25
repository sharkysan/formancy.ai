import { describeOffered } from '@formancy/renderer-suite'
import { angularRenderer } from '../../src/conformance-driver'
import { provideFormancyMaterial } from './index'

/**
 * An option a rule withdraws (0262), where Material draws the choice: its native select, its radio group and its group of
 * ticks read the engine's list by themselves, and hand the focus on by themselves when a box goes. The cases every renderer
 * is held to, with Material's controls in place of the defaults.
 */
describeOffered(angularRenderer({ providers: [provideFormancyMaterial()] }))
