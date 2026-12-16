import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

const manifest = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as {
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

export default defineConfig({
  entry: ['src/index.ts', 'src/main.ts'],
  format: ['esm'],
  // No JSDoc in the JavaScript: the declarations carry it to an editor (§9.3).
  outputOptions: { comments: { jsdoc: false, legal: true, annotation: true } },
  dts: true,
  clean: true,
  // `main.mjs` is the bin an MCP client launches. Without this the shebang
  // survives but the file is not executable, and the client reports that it
  // could not start the server rather than why.
  shims: true,
  // Carry no package inside, and fail the build where one would be carried or imported without
  // being a runtime dependency. tsdown bundles whatever is not a dependency, and the server and
  // server-core are devDependencies here for the tests (0264). Two routes in, one option each:
  // - `onlyBundle: []` refuses a package resolved from `node_modules`, so a third party. It does
  //   not see a workspace package, which pnpm resolves through a link to its own directory:
  //   server-core built cleanly into MCP's bundle past it.
  // - So `neverBundle` leaves every formancy package outside as an import, and `onlyImport`
  //   refuses an import of anything the manifest does not depend on at runtime.
  deps: {
    onlyBundle: [],
    neverBundle: [/^@formancy\//],
    onlyImport: Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies }),
  },
})
