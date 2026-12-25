import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'
import { RENDER_TIMEOUT_MS, coverage } from '../../vitest.coverage.ts'

export default defineConfig({
  // As the build compiles them, so a test sees the markup a host gets.
  plugins: [vue({ template: { compilerOptions: { comments: false } } })],
  // Vue with its compiler, for the hosts that the tests write as templates. The renderer itself never needs it.
  resolve: { alias: [{ find: /^vue$/, replacement: 'vue/dist/vue.esm-bundler.js' }] },
  define: { __VUE_OPTIONS_API__: true, __VUE_PROD_DEVTOOLS__: false, __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false },
  test: {
    coverage,
    // Catching a hang, not policing speed; see the note on the constant.
    testTimeout: RENDER_TIMEOUT_MS,
    include: ['src/**/*.test.ts'],
    environment: 'jsdom',
  },
})
