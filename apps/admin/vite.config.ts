import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { monacoFromThisSite } from '../../monaco-from-this-site.ts'
import { MONACO_VS } from './src/monaco-path.ts'

/**
 * The licence of each face, beside the faces. The server's image hands them out (0291), and their
 * licence asks to go with them; the bundler gathers those of the scripts it bundles, and a font is none.
 */
function licencesOfTheFaces(): Plugin {
  const { resolve } = createRequire(import.meta.url)
  const { dependencies } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { dependencies: Record<string, string> }
  return {
    name: 'licences-of-the-faces',
    apply: 'build',
    generateBundle() {
      const faces = Object.keys(dependencies).filter((name) => name.startsWith('@fontsource'))
      const source = faces.map((name) => `${name}\n\n${readFileSync(join(dirname(resolve(`${name}/package.json`)), 'LICENSE'), 'utf8')}`).join('\n\n')
      this.emitFile({ type: 'asset', fileName: 'licences-of-the-faces.txt', source })
    },
  }
}

export default defineConfig(({ command }) => ({
  // The build is served by the server at /admin/, or at whatever path a proxy puts that under, so
  // it names its own files relatively (0291).
  base: command === 'build' ? './' : '/',
  // MIT asks for its notice with every copy, and the server's image is one.
  build: { license: { fileName: 'licences.txt' } },
  plugins: [react(), monacoFromThisSite(MONACO_VS), licencesOfTheFaces()],
  server: {
    port: 4382,
    // Fail rather than wander: the readme writes this port down, and a moved
    // admin is a second one running against the same API without saying so.
    strictPort: true,
    // The server has no CORS on purpose (SP-6 owns cross-origin policy);
    // in development the admin reaches it through this same-origin proxy.
    //
    // `127.0.0.1` and never `localhost`: the server binds `0.0.0.0`, which is IPv4 only,
    // while Node resolves `localhost` to `::1` first on Windows. The proxy then answers
    // 502 for every call and the admin shows an empty list of forms with nothing saying
    // why -- measured, not guessed: `curl` against the IPv4 address answered 401 and
    // against `[::1]` answered nothing at all.
    proxy: { '/api': { target: 'http://127.0.0.1:4380', changeOrigin: true, rewrite: (p) => p.slice('/api'.length) } },
  },
}))
