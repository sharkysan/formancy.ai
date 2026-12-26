import { eslintConfig } from '@formancy/code-style'
import { defineConfig, globalIgnores } from 'eslint/config'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

/**
 * The repository's lint rules: the formancy repositories' shared ones,
 * `@formancy/code-style` (0225), given formancy.ai's paths.
 * `apps/docs/src/lint.test.ts` holds what is passed here.
 */
export default [
  // Written by packages/spec/scripts/generate-validator.mjs from the schema,
  // in a form nobody reads; .prettierignore leaves it too.
  globalIgnores(['packages/spec/src/generated/document-validator.js']),
  ...eslintConfig({
    root: import.meta.dirname,
    // The tsconfigs `pnpm typecheck` runs, by glob, so that a new package or
    // app is linted with types without an edit here; tsconfig.tools.json
    // brings the vitest, Vite and tsdown configs into the typecheck. The
    // Angular packages' tsconfig.spec.json is not named: it is the Angular
    // compiler's, over the same files tsconfig.json holds, tests among them.
    project: ['./packages/*/tsconfig.json', './apps/*/tsconfig.json', './tsconfig.tools.json'],
    // Prettier reads the root's and .prettierignore alone, so what the
    // second says is repeated in .prettierignore.
    ignoreFiles: ['.gitignore', 'apps/docs/.gitignore'],
    tests: ['**/*.{test,spec}.{ts,tsx,mts,cts,js,mjs}'],
    // The install fixtures import the packed tarballs, which the workspace
    // does not resolve; the install gates type-check them, in the consumer
    // projects that have them.
    untyped: ['scripts/install-fixture/**', 'scripts/angular-install-fixture/**', 'scripts/vue-install-fixture/**'],
    // The scripts that drive Playwright, the reader of pixels some of them hand the page, and the
    // module whose functions put a control on the page and take its picture.
    browser: [
      'scripts/*browser-test.mjs',
      'scripts/angular-install-test.mjs',
      'scripts/vue-install-test.mjs',
      'scripts/seen-in-pixels.mjs',
      'scripts/control-pictures.mjs',
      'scripts/readme-admin-picture.mjs',
      'scripts/readme-playground-picture.mjs',
      'scripts/site-pictures.mjs',
      'scripts/site-share-pictures.mjs',
    ],
    react: [
      'packages/react/**/*.{ts,tsx}',
      'packages/builder-react/**/*.{ts,tsx}',
      'apps/admin/**/*.{ts,tsx}',
      'apps/playground/**/*.{ts,tsx}',
      'apps/site/**/*.{ts,tsx}',
    ],
  }),
  // The Vue renderer's components, which no other formancy repository has: the shared rules for their scripts, read out of the
  // file by Vue's own parser, and Vue's for their templates. Those about how a template is laid out are Prettier's.
  ...defineConfig({
    files: ['packages/vue/**/*.vue', 'scripts/vue-install-fixture/**/*.vue'],
    extends: [tseslint.configs.recommended, vue.configs['flat/recommended']],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // Named by what they are and not by two words: a file is `form/field-slot.vue`, and its name in a template is its import's.
      'vue/multi-word-component-names': 'off',
      // Every optional prop is left out by leaving it out, which is what "undefined" says in its type.
      'vue/require-default-prop': 'off',
      // How a template is laid out is Prettier's.
      'vue/html-self-closing': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      // `type` before `v-bind` is a default that the engine's own attributes may not override, and after it one they may.
      'vue/attributes-order': 'off',
    },
  }),
]
