import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { CSS_TARGET } from '../../css-target.ts'
import { countDecisionRecords, countFieldTypes, newestFrozenSpecVersion, packageVersion } from './decision-records.ts'

/** The faces every page's first screen is set in: the headlines' and the text's, latin only. */
const FIRST_SCREEN = ['archivo-latin-wdth-normal', 'ibm-plex-sans-latin-400-normal']

/** The pages whose headline ends in the serif (`h1 em`), and the face it is set in. */
const SERIF_HEADLINE = /^\/(templates|angular-form-builder|products\/[^/]+)\/index\.html$/
const SERIF = 'fraunces-latin-opsz-italic'

/**
 * Asks for the faces a page's first screen is set in while the page is parsed, rather than once
 * its stylesheet has been read and its text laid out in a fallback. The text was drawn twice,
 * and the second drawing moved what was under it: measured on 2026-12-22, a layout shift of
 * 0.14 on `/products/data/` and 0.11 on `/angular-form-builder/`, both above the 0.1 a page is
 * meant to stay under. The faces are the site's own files (0154), found by name in the bundle,
 * so a renamed one fails the build rather than preloading nothing.
 */
function preloadFaces(): Plugin {
  return {
    name: 'formancy:preload-faces',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_, { bundle, path }) {
        if (bundle === undefined) return undefined
        const faces = SERIF_HEADLINE.test(path) ? [...FIRST_SCREEN, SERIF] : FIRST_SCREEN
        return faces.map((face) => {
          const file = Object.values(bundle).find((output) => output.type === 'asset' && output.names.includes(`${face}.woff2`))
          if (file === undefined) throw new Error(`${path} would preload ${face}.woff2, and the build has no such face: has the font package renamed it?`)
          return {
            tag: 'link',
            attrs: { rel: 'preload', href: `/${file.fileName}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head' as const,
          }
        })
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), preloadFaces()],
  define: {
    __DECISION_RECORDS__: countDecisionRecords(),
    __FIELD_TYPES__: countFieldTypes(),
    __PACKAGE_VERSION__: JSON.stringify(packageVersion()),
    __FROZEN_SPEC_VERSION__: JSON.stringify(newestFrozenSpecVersion()),
  },
  build: {
    // Not Vite's default, which rewrites `:dir(rtl)` as a list of languages (0123).
    cssTarget: CSS_TARGET,
    assetsInlineLimit: 0,
    rolldownOptions: {
      // Every page of the site. `pnpm build` then runs `vite build --ssr src/render.tsx`,
      // which builds from that entry instead of these inputs, and `prerender.mjs` writes its
      // markup into each of these pages: the product pages first (0242), and all of them
      // since (0243).
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        templates: fileURLToPath(new URL('./templates/index.html', import.meta.url)),
        angular: fileURLToPath(new URL('./angular-form-builder/index.html', import.meta.url)),
        // The paid modules' product pages (0242).
        'products-data': fileURLToPath(new URL('./products/data/index.html', import.meta.url)),
        'products-report': fileURLToPath(new URL('./products/report/index.html', import.meta.url)),
        'products-health': fileURLToPath(new URL('./products/health/index.html', import.meta.url)),
        // The two notices: a stylesheet and no script (`src/notices.tsx`).
        legal: fileURLToPath(new URL('./legal/index.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy/index.html', import.meta.url)),
      },
    },
  },
  server: {
    port: 4384,
    // Fail rather than wander. Vite's default is to take the next free port,
    // which turns a stale dev server from an error into a page at an address
    // nobody was told about — and CONTRIBUTING.md writes this port down, so a
    // moving one makes it wrong.
    strictPort: true,
  },
})
