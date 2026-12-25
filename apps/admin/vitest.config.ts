import { defineConfig } from 'vitest/config'
import { RENDER_TIMEOUT_MS, coverage } from '../../vitest.coverage.ts'

export default defineConfig({
  test: {
    coverage,
    // Catching a hang, not policing speed; see the note on the constant.
    testTimeout: RENDER_TIMEOUT_MS,
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    environment: 'jsdom',
    passWithNoTests: true,
  },
})
