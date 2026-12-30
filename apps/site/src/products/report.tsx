import { PLAYGROUND } from '../chrome.js'
import { ReportExample } from '../module-examples/report.js'
import type { Product } from './product.js'
import { github } from './product.js'

/**
 * `/products/report/` (0242), read from formancy.ai-report on 2026-11-25 at 0.3.0's `main`, and
 * again on 2026-12-23 at 0.4.0's tag and on 2026-12-29 at 0.5.0's and, the day it came out, at 0.6.0's, every sentence, and on 2026-12-30 at 0.7.0's for
 * the Formancy Data it reads, its notes saying that nothing else a report is or prints has changed:
 * each capability names what its README and the packages under `packages/` do today, each
 * said as a buyer would ask it. Report's own pages at `/report/<language>/` speak to the
 * searches for each topic; this one is the overview in formancy.ai's room, and links each of
 * them by its topic rather than repeating them. What Report does not do yet is its start
 * page's *What it does not do yet*, which the hero and `further` link, and this page leaves it
 * there (0245); its roadmap says what comes next. If the module changes, this changes by hand.
 */

const REPOSITORY = 'formancy.ai-report'
const PAGES = 'https://formancy.ai/report/en/'

export const REPORT: Product = {
  page: 'report',
  name: 'Formancy Report',
  repository: REPOSITORY,
  title: 'Formancy Report: invoices, PDF and Word from your data',
  description:
    'Invoices with a Swiss QR-bill or EPC QR code, e-invoices, quotations and sales reports with charts, designed in your app and printed as PDF or Word.',
  h1: (
    <>
      The documents your business sends, <em>designed inside your application</em>
    </>
  ),
  lede:
    'Formancy Report is a report designer you host yourself, built natively for Angular and for React. A person lays out an invoice, a quotation or a ' +
    'sales report in your application; your application hands over the data and prints a PDF, or writes the same document as a Word file. Totals are ' +
    'exact, and a QR-bill and an EPC QR code are checked against SIX’s and the EPC’s rules before the PDF is made.',
  // The Studio, then the files it makes: a visitor already on a page about Report is sent to
  // its output next, and Report's own pages in four languages wait among the links.
  ctas: [
    { label: 'Try it in the Studio', href: 'https://formancy.ai/report/?lang=en' },
    { label: 'Download the sample PDFs and Word files', href: github(REPOSITORY, 'samples/README.md') },
    { label: 'See an order in a real database become an invoice, with Formancy Data', href: 'https://formancy.ai/report/demo/en/' },
    { label: 'Its own pages, in English, German, French and Italian', href: PAGES },
    { label: 'Read the getting-started guide', href: github(REPOSITORY, 'docs/getting-started.md') },
    { label: 'Source on GitHub', href: github(REPOSITORY) },
  ],
  example: {
    figure: <ReportExample variant="page" />,
    real: {
      label: 'See the sample as the renderer printed it, in four languages',
      href: `${github(REPOSITORY, 'docs/starters.md')}#the-invoice-in-four-languages-and-the-euro-invoice-from-six-countries`,
    },
  },
  capabilities: [
    {
      label: 'Designers that live in your application',
      detail:
        'Your users lay out reports in a visual editor built natively for Angular 22 and for React 19, in English, German or French, with exact undo and a ' +
        'keyboard path for every drag. Every expression is checked against your data’s fields before anything prints, and a text that reads a value which ' +
        'may be missing is warned of until it says what prints then.',
    },
    {
      label: 'Exact PDFs, or a clear refusal',
      detail:
        'Totals are exact and rounded once, and values are formatted for the report’s language, in Node or in a browser. A report that cannot ' +
        'be drawn whole is refused with the reason, never cut short.',
    },
    {
      label: 'Word files your customers can keep editing',
      detail:
        'The same report comes out as a .docx, with repeating table headers, page numbers, pictures, QR codes, Word’s own charts and the ' +
        'QR-bill’s slip. What it cannot carry, such as a place to sign, is refused with the reason. Word lays out the lines and the pages.',
    },
    {
      label: 'Swiss QR-bill and EPC QR code',
      detail:
        'The QR-bill follows SIX’s implementation guidelines 2.3 and 2.4, and the EPC QR code for a SEPA transfer follows EPC069-12. Account, ' +
        'reference and texts are checked before the PDF is made. The amount is the one your template names, never rounded, and beside an e-invoice ' +
        'it has to be the amount due.',
    },
    {
      label: 'A new account, typed once',
      detail:
        'A new IBAN typed in the designer changes the QR-bill, the payment codes, the e-invoice and the lines of text it is written in, in every ' +
        'language of the report, in one step that can be undone.',
    },
    {
      label: 'An address that stands in the envelope’s window',
      detail:
        'Choose left or right, and page 1 has the address where a Swiss C5 envelope shows it, by the Swiss Post’s measures, in the PDF and, as far ' +
        'as Word’s layout keeps it, in the Word file. A PDF whose letterhead leaves no room for it is refused, with the reason.',
    },
    {
      label: 'E-invoices: Factur-X / ZUGFeRD and XRechnung 3.0',
      detail:
        'A Factur-X / ZUGFeRD PDF/A-3b carries its EN 16931 XML inside it; an XRechnung 3.0 is the XML your application sends, with a labelled ' +
        'PDF copy. Either may correct an earlier invoice, which it names, or be the final one after payments on account. In CI, Mustang, KoSIT’s validator ' +
        'and veraPDF judge its samples.',
    },
    {
      label: 'Bar, line and pie charts',
      detail:
        'A person adds a chart in the designer, drawn from the report’s own rows and totalled exactly as its tables are. Apache ECharts lays it ' +
        'out in the PDF, where a long name under a bar is broken between its words, and the .docx gets Word’s own chart.',
    },
    {
      label: 'One template in several languages',
      detail:
        'A report’s words are written once per language, and each render prints in the one it names; a missing word refuses the render rather ' +
        'than printing a gap. A report that is no e-invoice can be drawn as PDF/A-2b for the archive, or is refused with the reason.',
    },
    {
      label: 'AI suggestions a person accepts or refuses',
      detail:
        'The AI model your application provides proposes missing translations, or a change somebody describes. Each is held to the report’s format ' +
        'first and applied only once a person accepts it. No such suggestion changes what the payment part or a payment code says, or who is asked ' +
        'to sign. Printing uses no AI.',
    },
    {
      label: 'Places to sign on the PDF',
      detail:
        'A report marks where each signer signs or dates, and the renderer says where each place landed on the PDF. Formancy Report writes the ' +
        'request for one hosted and one self-hosted signing service, after each one’s documentation, and your application sends it.',
    },
    {
      label: 'Your data where it lives',
      detail:
        'Data comes from your application’s own JSON, from a Formancy Data 0.10.0 server, that release only, read page by page and not at one moment, ' +
        'or from a formancy form’s submissions, each read against the form version that collected it, with its photos and its drawn signature. Your ' +
        'application hands over every image; none is fetched from an address.',
    },
  ],
  further: {
    lede: 'Formancy Report’s own pages, in English, German, French and Italian, say more about most of these, and its repository holds the samples.',
    links: [
      { label: 'Formancy Report, in four languages', href: PAGES },
      { label: 'The Swiss QR-bill', href: `${PAGES}swiss-qr-bill/` },
      { label: 'The EPC QR code', href: `${PAGES}epc-qr-code/` },
      { label: 'Reports for healthcare', href: `${PAGES}healthcare/` },
      { label: 'Writing an envelope for signing', href: `${github(REPOSITORY, 'docs/getting-started.md')}#8-write-the-quotations-envelope-for-signing` },
      { label: 'Every starter, as PDF and, where it has one, Word', href: github(REPOSITORY, 'samples/README.md') },
    ],
  },
  jobs: [
    'Invoices paid by a Swiss QR-bill, in German, French, Italian or English',
    'Euro invoices with an EPC QR code for a SEPA transfer, held to the EPC’s rules',
    'Factur-X / ZUGFeRD e-invoices, and XRechnung 3.0 for German public buyers',
    'Payment reminders with the QR-bill and what is overdue',
    'Quotations, and order confirmations with several tables and a first page of their own',
    'A monthly sales report with a bar chart and a pie, totalled from the same lines as its table',
    'Product data sheets in several languages from one template',
    'Site visit reports from a formancy form’s submissions, and service inspection reports with a photo',
    'A flat’s handover report with its defects by room, photos of the flat and a place for the owner to sign',
    'Referral letters, medical reports and invoices to patients as paginated PDFs',
    'Handing a customer the Word file of a document so they can go on editing it',
  ],
  whoFor:
    'Software vendors and in-house teams whose Angular or React application has to send documents. A person designs the template in your ' +
    'application. Your application hands over the data and prints it, on your server or in the browser.',
  fits: [
    'formancy — the spec, the engine, the renderers, the builder and the backend — is Apache-2.0 and free, and stays so. Formancy Report depends on ' +
      'its released packages at exact versions.',
    'In your application, a person designs a report in Formancy Report’s builder for React or for Angular. Your application prints it with its PDF ' +
      'renderer, on your server or in the browser, or writes it with its Word writer, and reads formancy submissions through its forms package, each ' +
      'against the form version that collected it. Its README names each package.',
    'The Studio opens on a simpler editor, our example, which is in no package. Press “Build the template” there for the builder your application gets.',
    <>
      The forms those submissions come from are formancy’s: try the <a href={PLAYGROUND}>playground</a>, or, for an Angular application, the{' '}
      <a href="/angular-form-builder/">Angular form builder</a>.
    </>,
  ],
  release: {
    version: '0.7.0',
    date: '2026-12-30',
    preview: true,
    said: 'A developer preview. The report format is still version 0, a draft: a report written now is not promised to be read by a later release.',
  },
  readOn: '2026-12-30',
  licence: {
    line: 'Formancy Report Source-Available Licence, Version 1, in force from 14 October 2026. Not reviewed by a lawyer.',
    rows: [
      ['Read the source and fork the repository', 'Free'],
      ['Evaluate, develop and test — including in companies', 'Free'],
      ['Run in production, internally or customer-facing', 'Paid licence'],
      ['Redistribute inside another software product', 'Separate commercial agreement'],
      ['Customer data, report templates and generated documents', 'Remain the customer’s'],
    ],
    howToBuy:
      'Production licences are requested from the Rightsholder at info@formancy.ai, as section 9 of the licence says. There is no published price. ' +
      'In production its Formancy Data provider, and its optional server, which keeps template drafts, each need a Formancy Data production licence ' +
      'too, for the Data packages they depend on.',
  },
}
