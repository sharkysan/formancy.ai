import { configure } from '@testing-library/react'

/**
 * How long a test waits for something to appear on the page.
 *
 * The testing library's second is a limit on the machine and not on the admin. Under coverage a runner of GitHub's took more
 * than that to draw the builder of a form that was open already, so a pull request that had not touched the admin was red.
 * Half of what a whole case may take (`RENDER_TIMEOUT_MS`): a thing that never comes is still said by name, with the page
 * as it was, and not as a case that ran out of time.
 */
configure({ asyncUtilTimeout: 10_000 })
