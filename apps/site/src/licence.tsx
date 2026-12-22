import type { ReactElement } from 'react'
import { REPO } from './chrome.js'

/**
 * The licence section: what is free, and a paragraph on the modules built on it that are not.
 *
 * A file of its own because `app.tsx` is at its ceiling in `size.test.ts`, whose
 * note names the seam as one section per file. The section wrapper stays in the
 * page, which owns the journey it reports to; this is what goes inside it.
 *
 * It no longer lists the modules (0280). The cards right above it show each module once,
 * every link beside its terms, and a second list of the same three under "Apache-2.0. The
 * whole thing." read as the page saying it twice. What stays is the paragraph that bridges
 * the two: not free, each under a licence of its own, free to evaluate, and where to ask.
 */

export function Licence(): ReactElement {
  return (
    <>
      <div className="licence-claim">
        <h2>Apache-2.0. The whole thing.</h2>
        <p className="lede">
          The spec, the engine, both renderers, the builder and the backend. No paywalled accessibility, no premium components, no clause that turns running it
          for your own users into distribution.
        </p>
        <div className="actions">
          <a className="action" href={REPO} rel="noreferrer noopener">
            github.com/sharkysan/formancy.ai
          </a>
        </div>
      </div>

      {/* What the licence actually gives, beside the claim rather than under it: the
          section was a centred paragraph with a screen of air around it, and the three
          things below are the reason Apache-2.0 was chosen over MIT rather than
          decoration. */}
      <dl className="licence-terms">
        <div>
          <dt>An express patent grant</dt>
          <dd>With a retaliation clause, which is the term an acquirer&rsquo;s open-source office looks for first. MIT has none.</dd>
        </div>
        <div>
          <dt>Running it is not distributing it</dt>
          <dd>Offering a form to your own users triggers nothing. No source disclosure, no obligation that arrives with your first visitor.</dd>
        </div>
        <div>
          <dt>Attribution that travels</dt>
          <dd>A NOTICE file ships in every package, and the licence text with it — checked before a release can publish.</dd>
        </div>
      </dl>

      {/* Right under "the whole thing", because that is where a visitor decides what is
          free: the modules the cards above showed are said here to be outside it, in a
          paragraph that links none of them, so no link stands here without its terms. */}
      <p className="licence-modules">
        <strong>Not free: the modules built on formancy.</strong> Each has a repository and a source-available licence of its own, not Apache-2.0. Reading the
        source, evaluating and developing with it cost nothing, in a company too; running it in production needs a paid licence. There is no published price yet
        — ask at <a href="mailto:info@formancy.ai">info@formancy.ai</a>.
      </p>

      {/* The paragraph a buyer with a regulator behind them is looking for, and the
          disclaimer is half of it rather than a hedge on it: conformity attaches to a
          device with an intended purpose, a component cannot have one, and a supplier
          who claims otherwise is the one to be suspicious of. The two halves travel
          together -- `apps/docs/src/claims.test.ts` fails if either is left behind,
          and if a document named here is not where the link says. */}
      <p className="licence-provenance">
        <strong>Built to be incorporated.</strong> formancy is not a medical device and claims no conformity. It ships the characterisation a manufacturer needs
        under IEC 62304 to treat it as software of known provenance — a{' '}
        <a href={`${REPO}/blob/main/docs/regulatory/SOUP-DECLARATION.md`} rel="noreferrer noopener">
          SOUP declaration
        </a>
        , a{' '}
        <a href={`${REPO}/blob/main/docs/regulatory/SAFETY-ANALYSIS.md`} rel="noreferrer noopener">
          safety analysis
        </a>
        , the{' '}
        <a href={`${REPO}/blob/main/docs/regulatory/LIFECYCLE.md`} rel="noreferrer noopener">
          lifecycle
        </a>{' '}
        and the{' '}
        <a href={`${REPO}/tree/main/docs/decisions`} rel="noreferrer noopener">
          design rationale
        </a>{' '}
        — as an input to your risk analysis, not a substitute for it.
      </p>
    </>
  )
}
