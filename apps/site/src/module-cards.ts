import { HL7_MARK } from './products/product.js'

/**
 * What the landing page's card for each paid module says (0242): its name, its subheading, its
 * promise, what it covers, its links, and HL7's sentence for the module that names HL7's marks.
 * `modules.tsx` draws them, each beside its module's sketch.
 *
 * Words rather than markup, in a file of their own, because two readers need them: the page,
 * and `readme.test.ts`, which holds the repository's README to the same promises (0275). A
 * component file that also exported this list would cost the page Fast Refresh.
 *
 * What each card says was read from the module's repository on `READ_ON`; nothing here checks
 * it again, so the page dates it.
 */
export const CARDS = [
  {
    id: 'data',
    name: 'Formancy Data',
    subheading: 'Forms over the database you already run',
    promise: 'Your existing PostgreSQL or SQL Server database, as forms in your own React, Angular or Vue application, under your own rules.',
    chips: ['PostgreSQL · SQL Server', 'Your rules on every request', 'Lookups and child records', 'CSV, bulk changes, actions'],
    links: [
      { label: 'What Formancy Data does', href: '/products/data/' },
      { label: 'Try the live demo', href: 'https://formancy.ai/data/demo/?lang=en' },
    ],
  },
  {
    id: 'report',
    name: 'Formancy Report',
    subheading: 'The documents your business sends',
    promise: 'Invoices, quotations and sales reports, designed inside your Angular or React application and printed from your own data as PDF or Word.',
    chips: ['PDF and Word', 'Swiss QR-bill · EPC QR code', 'Factur-X · XRechnung', 'Charts'],
    links: [
      { label: 'What Formancy Report does', href: '/products/report/' },
      { label: 'Try it in the Studio', href: 'https://formancy.ai/report/?lang=en' },
    ],
  },
  {
    id: 'health',
    name: 'Formancy Health',
    subheading: 'Records healthcare can exchange',
    // What Health's README says it does: SDC for the form and its answers, a base R4 document
    // Bundle for a PDF, and CH ORF on CH Core for a Swiss referral. A PDF is refused in a CH
    // ORF document, so the profiles are said of the referral alone.
    promise:
      'Your formancy forms and a person’s answers as HL7® FHIR® R4 resources, your PDFs in a FHIR document Bundle, and Swiss referrals as CH ORF on CH Core.',
    chips: ['HL7® FHIR® R4', 'SDC Questionnaire', 'CH Core · CH ORF', 'PDF in a DocumentReference'],
    links: [
      { label: 'What Formancy Health does', href: '/products/health/' },
      { label: 'Try the demo', href: 'https://formancy.ai/health/?lang=en' },
    ],
    mark: HL7_MARK,
  },
] as const
