import { PLAYGROUND } from '../chrome.js'
import { HealthExample } from '../module-examples/health.js'
import type { Product } from './product.js'
import { HL7_MARK, github } from './product.js'

/**
 * `/products/health/` (0242), read from formancy.ai-health on 2026-11-25 at 0.1.0's `main`, and
 * again on 2026-12-21 at 0.2.0, and on 2026-12-29 at 0.3.0's tag, every sentence, for the
 * Observations it brought (0273). `docs/release/limitations.json` at the tag says what each
 * decision leaves out, and says less than the README of a number typed into a form. Each
 * capability names what its README's *What it does* and the packages under
 * `packages/health-*` do today, and the validator's caveat what its README's *The validator
 * gate* says offline leaves unchecked. What is not in 0.3.0 its README says, which `further`
 * links, and the page leaves it there (0245). `further`'s anchors are the headings of the
 * README on `main` as read on 2026-12-29, and the README renames *What 0.3.0 is* at each
 * release, so a reading for the next release reads them again. That it is not intended as a
 * medical device is its intended purpose, not an absence, and `whoFor` says it in its README's
 * words. HL7's marks name the standard and never the module, a page or an address (Health
 * 0003), so the title says "FHIR R4 resources"; and the page carries HL7's sentence word for
 * word. A German word is marked `lang="de"`, so a screen reader does not say it as English. If
 * the module changes, this changes by hand.
 */

const REPOSITORY = 'formancy.ai-health'
/** In English, as this page is: without `lang` the demo goes by the browser. */
const DEMO = 'https://formancy.ai/health/?lang=en'
const README = github(REPOSITORY, 'README.md')

export const HEALTH: Product = {
  page: 'health',
  name: 'Formancy Health',
  repository: REPOSITORY,
  title: 'Formancy Health: forms and PDFs as FHIR R4 resources',
  description: 'Export formancy forms and answers as HL7® FHIR® R4 SDC resources, PDFs in a FHIR document Bundle, and Swiss referrals as CH ORF on CH Core.',
  h1: (
    <>
      Forms, answers and PDFs, <em>exported to the HL7® FHIR® standard</em>
    </>
  ),
  lede:
    'Formancy Health turns a formancy form into an SDC Questionnaire, a person’s answers into its QuestionnaireResponse, and a PDF, such as a ' +
    'Formancy Report referral letter, into a DocumentReference in a document Bundle. A Swiss referral is written as CH ORF 3.0.2 on CH Core 6.0.0. It ' +
    'is a library: your application calls it, gets FHIR R4 JSON back and sends it itself.',
  ctas: [
    { label: 'Try the demo', href: DEMO },
    { label: 'Read the getting-started guide', href: github(REPOSITORY, 'docs/getting-started.md') },
    { label: 'Source on GitHub', href: github(REPOSITORY) },
  ],
  example: {
    figure: <HealthExample variant="page" />,
    real: { label: 'Try the demo, which makes these resources in your browser', href: DEMO },
  },
  capabilities: [
    {
      label: 'A formancy form as an SDC Questionnaire',
      detail:
        'A form becomes an SDC 4.0.0 Questionnaire (HL7’s Structured Data Capture guide), one item per field, translated into the languages the host ' +
        'asks for. It reads the forms formancy 0.17.0’s admin writes and carries such properties as their help texts, example answers and defaults ' +
        'into the Questionnaire. A form that cannot be one is refused whole.',
    },
    {
      label: 'A submission as a QuestionnaireResponse',
      detail:
        'A person’s answers become a QuestionnaireResponse to that Questionnaire, each answer of its item’s type. It is refused whole where an answer ' +
        'cannot be one.',
    },
    {
      label: 'Measurements in the answers, as Observations',
      detail:
        'Your application names the fields that are observations, each by a code such as LOINC’s and, for a number, its unit. From a completed response ' +
        'each answer comes out as an Observation, a blood pressure as one with its two numbers. A number without a unit is refused; whether a code fits ' +
        'its question is yours to say.',
    },
    {
      label: 'A PDF in a DocumentReference, and a document Bundle',
      detail:
        'A PDF, such as a Formancy Report referral letter, is carried by its own bytes. A document Bundle holds the Composition first and then only ' +
        'what it refers to, every reference resolved.',
    },
    {
      label: 'A PDF/A-2b from Formancy Report 0.3.0, its declaration checked',
      detail:
        'A PDF your application declares PDF/A-2b, naming Formancy Report 0.3.0’s Node renderer as what drew it, is attached when the PDF’s own ' +
        'metadata says it is one; any other PDF declared PDF/A is refused, a later Formancy Report’s too. That is what the PDF says of itself, not proof ' +
        'it conforms: in the validator gate, veraPDF judges the synthetic corpus’s letter alone.',
    },
    {
      label: 'Swiss referrals as CH ORF 3.0.2 on CH Core 6.0.0',
      detail:
        'A referral is written as HL7 Switzerland’s Order & Referral by Form document, with its patient and author in CH Core’s profiles and its ' +
        'orders in CH ORF’s.',
    },
    {
      label: 'GLN and AHV numbers checked',
      detail: 'A GLN or an AHV number whose form or check digit is wrong is refused, where the HL7 FHIR validator only warns.',
    },
    {
      label: 'Refused whole, never half exported',
      detail:
        'What a profile cannot say refuses the whole export, with the refusals listed together, each naming where it is and never quoting a value. Widgets ' +
        'and layouts, which say only how a form looks, are not carried.',
    },
    {
      label: 'Exact decimals, and the same bytes each time',
      detail:
        'A decimal handed over as text is written as that text, so 70.50 stays 70.50. A number somebody answers is written as formancy stores it, so 70.50 ' +
        'typed into a form is 70.5. The same input gives the same bytes.',
    },
    {
      label: 'Judged by the HL7 FHIR validator',
      detail:
        'A gate of its own runs the HL7 FHIR validator offline, against guide packages pinned by SHA-256, over what the packages write of a synthetic ' +
        'corpus. It runs with no terminology server, so a code from LOINC, SNOMED CT or UCUM is not checked.',
    },
  ],
  further: {
    lede: 'Formancy Health’s README says each of these in full, with the decision record behind it.',
    links: [
      { label: 'What it does', href: `${README}#what-it-does` },
      { label: 'What 0.3.0 is, and is not', href: `${README}#what-030-is` },
      { label: 'Its intended purpose', href: `${README}#intended-purpose` },
      { label: 'The validator gate', href: `${README}#the-validator-gate` },
      { label: 'The formats it targets', href: `${README}#the-formats-it-targets` },
    ],
  },
  jobs: [
    <>
      Sending a Swiss referral (<span lang="de">Zuweisung</span>) to a specialist as a CH ORF document
    </>,
    'Publishing a formancy form to a partner system as an SDC Questionnaire, in several languages',
    'Handing a FHIR server the QuestionnaireResponse of a submission, which your application sends',
    'Attaching a Formancy Report referral letter PDF to a FHIR document Bundle',
    'Handing on a weight or a blood pressure from a completed form as an Observation, under the code your application names',
    'Catching a wrong GLN or AHV check digit before the document leaves your application',
  ],
  whoFor: (
    <>
      Vendors of the software that hospitals and practices run. Their forms, a patient’s answers and the letters they print have to leave the application as
      FHIR R4 JSON for a Swiss partner system: a referral (<span lang="de">Zuweisung</span>) as CH ORF, its people in CH Core. The vendor’s application calls
      the packages, gets the JSON back and sends it itself. It is a library, not a server. It is not intended as a medical device.
    </>
  ),
  fits: [
    'formancy — the spec, the engine, the renderers, the builder and the backend — is Apache-2.0 and free, and stays so. Formancy Health depends on ' +
      'its released packages at exact versions and copies none of their code.',
    <>
      Its packages depend on one another and on formancy’s <code>@formancy/spec</code> alone, with no framework, no Node API and no network call. Your
      application hands them a form, its answers, a PDF or a referral, and sends what they give back. Formancy Report and Formancy Data are optional beside it:
      a host that exports only forms needs neither.
    </>,
    <>
      The forms it exports are formancy’s: build one in the <a href={PLAYGROUND}>playground</a>.
    </>,
  ],
  release: {
    version: '0.3.0',
    date: '2026-12-26',
    preview: true,
    said:
      'A developer preview, not yet for the production export of a person’s record. No lawyer has read the licence, the intended purpose or the ' +
      'trademark position.',
  },
  readOn: '2026-12-29',
  licence: {
    line: 'Formancy Health Source-Available Licence, Version 1, in force from 16 October 2026. Not reviewed by a lawyer.',
    rows: [
      ['Read the source and fork the repository', 'Free'],
      ['Evaluate, develop and test — including in companies', 'Free'],
      ['Run in production, internally or customer-facing', 'Paid licence'],
      ['Redistribute inside another software product', 'Separate commercial agreement'],
      ['Customer data, health records and generated FHIR resources', 'Remain the customer’s'],
    ],
    howToBuy:
      'Production licences are requested from the Rightsholder at info@formancy.ai, as section 9 of the licence says. There is no published price. ' +
      'Formancy Report’s and Formancy Data’s packages keep their own licences: a host running them beside these needs that product’s production ' +
      'licence as well.',
  },
  // Report's page on its healthcare documents, in a group named by Report's terms rather than
  // Health's, since it leads to the other module.
  related: {
    name: 'Formancy Report',
    link: { label: 'Formancy Report’s letters and reports for healthcare', href: 'https://formancy.ai/report/en/healthcare/' },
  },
  mark: HL7_MARK,
}
