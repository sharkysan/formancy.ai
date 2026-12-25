import { describe, test } from 'vitest'
import { describeConformance } from '@formancy/conformance'
import { createVueDriver } from './conformance-driver.js'

/**
 * The same fixtures that React and Angular run, driven through the real renderer by accessible name and role alone, with none left out (0305).
 */
describeConformance(() => createVueDriver(), { name: 'Vue renderer conformance', test: { describe, test } })
