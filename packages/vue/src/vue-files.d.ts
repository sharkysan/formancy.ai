/**
 * A `.vue` file, for a tool that reads TypeScript and no templates: the linter. The checker of this package, `vue-tsc`, reads the
 * file itself, and finds this for none.
 */
declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent
  export default component
}
