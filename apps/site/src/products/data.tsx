import { PLAYGROUND } from '../chrome.js'
import { DataExample } from '../module-examples/data.js'
import type { Product } from './product.js'
import { github } from './product.js'

/**
 * `/products/data/` (0242), read from formancy.ai-data on 2026-11-25 at 0.5.0's `main`, and
 * again on 2026-12-20 at `main` after 0.6.0, for its release, a file of records and a lookup
 * narrowed by another field (0273), on 2026-12-21 at 0.7.0, the release that brought those two,
 * for its release alone, on 2026-12-23 at 0.7.1, which changed its images and no package's
 * code, every sentence again, and on 2026-12-25 at 0.8.0, every sentence once more, for its
 * filter over several values, its search as somebody types and a record's next step, with the
 * number alone turned to 0.8.1 of the same day, and to 0.9.0 on 2026-12-27, and on 2026-12-29 at 0.9.1's tag, every sentence, for its
 * count of a list and a form's words in several languages, and for what older sentences said of the packages that only the repository's
 * host page does, and on 2026-12-30 at 0.10.0's tag, for forms in Vue and refusals in the person's language:
 * each capability names what its README, `docs/guide/capabilities.md` and the files under
 * `packages/data-core/src` and `packages/data-server/src` do today. Each is said as a buyer
 * would ask it; the guide that `further` links says it in full. What it does not do yet its
 * README says under that heading, and what is not tested the guide's tested-on page, which
 * `further` links; this page leaves both there (0245). If the module changes, this changes by
 * hand.
 */

const REPOSITORY = 'formancy.ai-data'
/** In English, as this page is: without `lang` the demo goes by the browser. The slash stands before the `?`, or nothing is found. */
const DEMO = 'https://formancy.ai/data/demo/?lang=en'

export const DATA: Product = {
  page: 'data',
  name: 'Formancy Data',
  repository: REPOSITORY,
  title: 'Formancy Data: forms over your PostgreSQL or SQL Server',
  description:
    'Turn an existing PostgreSQL or SQL Server database into forms in your React, Angular or Vue app, generated from what an account may do, under your rules.',
  h1: (
    <>
      Your existing database, <em>as forms in your own application</em>
    </>
  ),
  lede:
    'Formancy Data turns the tables of your PostgreSQL or SQL Server database into forms inside your React, Angular or Vue application. It generates each ' +
    'form from what the connected account may do, checks your rules on every request, and knows people by the signed token (JWT) your ' +
    'application already issues. You host it.',
  ctas: [
    { label: 'Try the live demo', href: DEMO },
    { label: 'See generated forms in React, Angular and Vue', href: 'https://formancy.ai/data/examples/' },
    { label: 'Read the getting-started guide', href: github(REPOSITORY, 'docs/getting-started.md') },
    { label: 'Source on GitHub', href: github(REPOSITORY) },
  ],
  example: {
    figure: <DataExample variant="page" />,
    real: { label: 'Try the live demo: the real server and PostgreSQL, over sample data', href: DEMO },
    next: {
      name: 'Formancy Report',
      link: { label: 'Turn an order into an invoice, printed by Formancy Report', href: 'https://formancy.ai/report/demo/en/' },
    },
  },
  capabilities: [
    {
      label: 'Forms from the database you already run',
      detail:
        'Point it at a table and it generates the form and its lookups from what the connected account may read and write. It says what it ' +
        'inferred, made read-only or left out, and why.',
    },
    {
      label: 'Your rules, checked on every request',
      detail:
        'A policy says who may read, create, change and delete which fields and which rows, and the server checks it on every request. People ' +
        'are known by your application’s own signed token: Formancy Data keeps no users or passwords of its own.',
    },
    {
      label: 'Lists, lookups and child records',
      detail:
        'Your application asks for the records a person may see a page at a time, sorted, searched, counted up to 10,000, and filtered by one ' +
        'value of a column or several. Each person keeps views of their own. A lookup offers only the rows a person may choose, such as active ' +
        'customers only, or the towns of the region already picked. A record’s child rows can be listed with it, as the demo does in tabs.',
    },
    {
      label: 'Saves that overwrite nobody',
      detail:
        'To change or delete records, a form needs a version in the table: SQL Server’s rowversion, or a column that every program writing to it ' +
        'increments. A save made over somebody else’s newer change is then refused, not written over it. A record and its child rows can be saved ' +
        'in one transaction, and exact numbers stay exact to the last digit.',
    },
    {
      label: 'Buttons that run your own procedures',
      detail:
        'Bind a PostgreSQL function or a SQL Server procedure to a form, and the roles the policy names can run it over the open record or the ' +
        'ones they chose, in one transaction and never twice for one request.',
    },
    {
      label: 'CSV files in and out, bulk changes and deletes',
      detail:
        'People download what their list shows as one CSV file, whole or not at all, and create records from a CSV file, each line checked ' +
        'first. They change or delete the records they chose on a page in one go, and are told what became of each.',
    },
    {
      label: 'One form in several languages',
      detail:
        'A published form holds the translations you import, in as many languages as you like. Your application asks for one, and the menu, the ' +
        'form and a CSV file’s headings come in it. What the server refuses can be said in it too, by a function of yours.',
    },
    {
      label: 'Schema changes caught before they break a form',
      detail:
        'An administrator, or a command in your deploy pipeline, compares the database with what a published form relies on. If a change to the ' +
        'form’s own table breaks it all the same, the server refuses to read or save.',
    },
    {
      label: 'A studio for the administrator',
      detail:
        'Connect, generate, set the policy, arrange, publish and review changes in one place, with every version kept and a second person’s ' +
        'approval when you want one. You build the studio from the repository. The server comes as one signed image, and writes an audit line for ' +
        'each request it handles.',
    },
  ],
  further: {
    lede: 'Formancy Data’s own guide says each of these in full, and links the decision records behind them.',
    links: [
      { label: 'What it does, in full', href: github(REPOSITORY, 'docs/guide/capabilities.md') },
      { label: 'What it is tested on', href: github(REPOSITORY, 'docs/guide/tested-on.md') },
      { label: 'Its packages', href: github(REPOSITORY, 'docs/guide/packages.md') },
      { label: 'The studio', href: github(REPOSITORY, 'docs/guide/studio.md') },
      { label: 'In a Vue application', href: github(REPOSITORY, 'docs/guide/vue.md') },
      { label: 'The host page', href: github(REPOSITORY, 'docs/guide/host.md') },
      { label: 'The live demo', href: github(REPOSITORY, 'docs/guide/live-demo.md') },
    ],
  },
  jobs: [
    'Order entry and order lists over the database an ERP or a shop already writes',
    'Customer master data kept by clerks, each tenant seeing only its own rows',
    'Back-office screens for a SaaS product’s own PostgreSQL, inside the product’s React, Angular or Vue app',
    'An order with its lines and deliveries, saved together in one transaction',
    'Status workflows such as draft, placed, shipped, where each move is allowed only to named roles',
    'An “approve” or “ship” button that runs a SQL Server procedure or a PostgreSQL function that returns nothing',
    'A clerk downloading the records of their list as CSV, and none they may not see',
    'A supplier’s CSV file turned into records, each line checked first',
    'A visit whose town is picked only from the towns of its region',
    'A deploy that stops when a migration tried on staging breaks one of the published forms you name',
    'An administrator you allow to browse, reading the rows of any table or view the connection’s database account can read',
  ],
  whoFor:
    'Teams and software vendors whose data already lives in PostgreSQL or Microsoft SQL Server and whose staff need to list, search, enter and change ' +
    'it inside their own React, Angular or Vue application. They want this without hand-writing a form, an endpoint and a permission check for every ' +
    'table, and without the module bringing a schema, users or passwords of its own. The administrator works in the studio. The people filling in ' +
    'forms use your application, signed in with the token it already issues.',
  fits: [
    'formancy — the spec, the engine, the renderers, the builder and the backend — is Apache-2.0 and free, and stays so. Formancy Data depends on ' +
      'its released packages at exact versions and copies none of their code.',
    <>
      Your application draws each form with formancy’s own renderer, <code>@formancy/react</code>, <code>@formancy/angular</code> or <code>@formancy/vue</code>,
      and reads and saves records through Formancy Data’s browser client. The host page in its repository, which the live demo runs, is an example: it draws the
      lists, tabs and buttons itself, and each record with formancy’s renderer for React or Angular. Formancy Data’s server runs as one signed image beside your
      database. The packages page of its guide, linked above, names each package.
    </>,
    <>
      To see formancy on its own first, open the <a href={PLAYGROUND}>playground</a>, or the <a href="/angular-form-builder/">Angular form builder</a>.
    </>,
  ],
  release: {
    version: '0.10.0',
    date: '2026-12-30',
    preview: false,
    said:
      'This page describes that release. The live demo, the examples page and the guides linked on this page follow the repository’s main branch, ' +
      'which can hold work the next release will bring.',
  },
  readOn: '2026-12-30',
  licence: {
    line: 'Formancy Data Source-Available Licence, Version 1.1, in force from 11 October 2026. Not reviewed by a lawyer.',
    rows: [
      ['Read the source and fork the repository', 'Free'],
      ['Evaluate, develop and test — including in companies', 'Free'],
      ['Run in production, internally or customer-facing', 'Paid licence'],
      ['Redistribute inside another software product', 'Separate commercial agreement'],
      ['Customer data and generated form definitions', 'Remain the customer’s'],
    ],
    howToBuy:
      'Production licences are requested from the Rightsholder at info@formancy.ai, as section 9 of the licence says, and so is the separate agreement ' +
      'redistribution needs. There is no published price: it will be set after the first design partners.',
  },
}
