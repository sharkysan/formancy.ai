#!/usr/bin/env node
/**
 * Install the packed Vue package into a Vue project that knows nothing about this repository, type-check it, draw it on
 * a server, build it, and run it in Chromium.
 *
 * **Why `install-test.mjs` cannot.** Its consumer is a few lines of TypeScript. A Vue project is read by Vue's own
 * checker and compiled by Vue's own plugin, and which Vue does that is the project's. Whether `@formancy/vue` works with
 * the oldest its peer range admits is a question only a project at that version answers (0134). Asked for the first time,
 * it was not 3.5.0, which the package declared: the code ran there, and its declarations name a component type that 3.5.2
 * brought.
 *
 * `FORMANCY_VUE` chooses the version: CI runs the lowest the peer range admits and the newest; a run on one machine takes
 * the newest.
 *
 * **What it proves.** The tarballs install. `vue-tsc` with `skipLibCheck` off reads the declarations, and refuses what
 * they do not allow, so they are read and not passed over as `any`; it reads the components the documentation shows, too.
 * The form is drawn where there is no document. The
 * built page runs under a content security policy that lets no code be made from text, so no template is compiled there,
 * with a control of the project's own, content under a field, a service of the host's and a submit that comes back. It
 * does not run the shared cases under that version: those run against the workspace's own Vue, and the compatibility page
 * says so.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { closure, pack, publishable, repo, run } from './pack.mjs'
import { serve } from './serve-page.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const VUE = process.env.FORMANCY_VUE ?? '^3.5.48'

/** Every policy a strict host sends for code and styles: from its own files, and none made from text. */
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'"

const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'formancy-vue-install-')))
let failed = false
let server

try {
  const all = publishable()
  // The editor too, which the page on Vue hands to the renderer: that it fits is the checker's to say.
  const packages = new Map([...closure(all, '@formancy/vue'), ...closure(all, '@formancy/tiptap')].map((entry) => [entry.name, entry]))
  const tarballs = pack([...packages.values()], work)
  console.log(`packed ${[...tarballs.keys()].join(', ')}`)

  const project = join(work, 'consumer')
  mkdirSync(project, { recursive: true })
  cpSync(join(here, 'vue-install-fixture'), project, { recursive: true })
  // Every component the page on Vue shows, whole, as somebody who copies it has it. What it imports beside the packages
  // stands in the fixture, and a page without one would be a check of nothing.
  const page = readFileSync(join(repo, 'apps', 'docs', 'src', 'content', 'docs', 'start', 'vue.md'), 'utf8')
  const shown = [...page.matchAll(/^```vue\n(.*?)^```$/gms)].map(([, block]) => block).filter((block) => block.includes('<script setup'))
  if (shown.length < 5) throw new Error(`the page on Vue shows ${String(shown.length)} components, so the reading of it is wrong`)
  shown.forEach((block, index) => writeFileSync(join(project, 'src', 'page', `shown-${String(index + 1)}.vue`), block))

  writeFileSync(
    join(project, 'package.json'),
    `${JSON.stringify(
      {
        name: 'formancy-vue-install-test',
        private: true,
        type: 'module',
        dependencies: { ...Object.fromEntries([...tarballs].map(([name, file]) => [name, `file:${file}`])), vue: VUE },
        devDependencies: { '@vitejs/plugin-vue': '^6.1.2', typescript: '~6.0.3', vite: '^8.3.0', 'vue-tsc': '^3.4.4' },
      },
      null,
      2,
    )}\n`,
  )
  writeFileSync(
    join(project, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          strict: true,
          target: 'ES2022',
          module: 'preserve',
          moduleResolution: 'bundler',
          lib: ['ES2023', 'DOM'],
          noEmit: true,
          // OFF, deliberately: the published declarations are what is on trial.
          skipLibCheck: false,
          types: ['vite/client'],
        },
        // The project's own files, and not its build's configuration, which reads Vite's Node-flavoured declarations.
        include: ['src'],
      },
      null,
      2,
    )}\n`,
  )

  console.log(`installing them into a Vue ${VUE} project…`)
  // npm, not pnpm: pnpm under a workspace can still find the workspace.
  run('npm', ['install', '--no-audit', '--no-fund', '--loglevel', 'error'], project)
  const installed = JSON.parse(readFileSync(join(project, 'node_modules', 'vue', 'package.json'), 'utf8')).version

  console.log(`type-checking it with Vue ${installed}…`)
  run('npx', ['vue-tsc', '--noEmit', '-p', 'tsconfig.json'], project)

  console.log('drawing it on a server…')
  execFileSync(process.execPath, ['render.mjs'], { cwd: project, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

  console.log('building it…')
  run('npx', ['vite', 'build'], project)

  console.log('running it in Chromium, under a strict policy…')
  const { chromium } = await import('playwright')
  server = await serve(join(project, 'dist'), { 'content-security-policy': POLICY })
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    // What the policy refuses is said on the console and nowhere else, and so is a warning of Vue's.
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text())
    })
    await page.goto(`http://127.0.0.1:${String(server.address().port)}/`)
    const email = page.getByLabel('Email')
    try {
      await email.waitFor({ timeout: 30_000 })
    } catch {
      throw new Error(['the form never rendered', ...errors].join('\n'))
    }

    const problems = []
    const holds = (what, right) => {
      if (!right) problems.push(what)
    }
    holds('the nickname is not drawn by the project’s own control', await page.getByLabel('Nickname').evaluate((box) => box.hasAttribute('data-own')))
    holds('the host’s content is not under the field it was given', (await page.locator('[data-under="EMAIL"]').textContent()) === 'asked by email')
    holds('a field a rule hides is drawn', (await page.getByLabel('Notes').count()) === 0)
    await page.getByLabel('There is more to say').check()
    await page.getByLabel('Notes').fill('Call back.')

    // Sent without what is required, it is refused, and the summary has the focus.
    await page.getByRole('button', { name: 'Submit' }).click()
    holds(
      'the refusal does not bring anybody to the summary',
      await page.evaluate(() => document.activeElement?.getAttribute('data-formancy-part') === 'error-summary'),
    )
    await email.fill('ada@example.org')
    await page.getByLabel('Nickname').fill('Ada')
    await page.getByLabel('Receipt').setInputFiles({ name: 'receipt.txt', mimeType: 'text/plain', buffer: Buffer.from('12.50') })
    await page.getByText('receipt.txt').first().waitFor({ timeout: 10_000 })
    await page.getByRole('button', { name: 'Submit' }).click()
    const outcome = (await page.locator('#outcome').textContent({ timeout: 10_000 })) ?? ''
    for (const answer of ['ada@example.org', 'Ada', 'Call back.', 'receipt.txt'])
      holds(`the submit came back without ${answer}: ${outcome}`, outcome.includes(answer))
    problems.push(...errors.map((message) => `the page said: ${message}`))
    if (problems.length > 0) throw new Error(problems.join('\n'))
  } finally {
    await browser.close()
  }

  console.log(`\nVue install test passed: the packed Vue package runs under Vue ${installed}`)
} catch (error) {
  failed = true
  console.error('\nVue install test FAILED')
  console.error(error.message)
  const detail = `${error.stdout ?? ''}${error.stderr ?? ''}`
  if (detail.trim() !== '') console.error(detail.slice(0, 6000))
} finally {
  server?.close()
  // FORMANCY_KEEP leaves the project behind, to look at a failure rather than guess.
  if (process.env.FORMANCY_KEEP === undefined) rmSync(work, { recursive: true, force: true })
  else console.error('kept: ' + work)
}

process.exit(failed ? 1 : 0)
