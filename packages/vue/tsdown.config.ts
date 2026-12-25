import { defineConfig } from 'tsdown'
import vue from 'unplugin-vue/rolldown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  plugins: [
    // The templates are compiled here, into calls of Vue's own functions. A host's page needs no compiler, which makes code
    // from text and so is refused by a strict content security policy. And their comments are for whoever reads the source:
    // Vue draws a template's comments into the page, where a hundred fields carried seventy kilobytes of them.
    vue({ isProduction: true, template: { compilerOptions: { comments: false } } }),
    {
      // The checker writes the types of a component by the name of the package they are in, which is one of Vue's own and
      // none of a host's: where a host's packages see only what they ask for, every component was `any` without a word.
      name: 'declarations-name-vue',
      renderChunk: (code, chunk) => (chunk.fileName.endsWith('.d.mts') ? { code: code.replaceAll('"@vue/runtime-core"', '"vue"'), map: null } : null),
    },
  ],
  // No JSDoc in the JavaScript: the declarations carry it to an editor (§9.3).
  outputOptions: { comments: { jsdoc: false, legal: true, annotation: true } },
  dts: { tsc: { vue: true } },
  clean: true,
})
