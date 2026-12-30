import type { ReactElement, ReactNode } from 'react'
import { SiteBar, SiteFooter } from './chrome.js'
import type { Page } from './chrome.js'

/**
 * The legal notice and the privacy notice, on the site's ground, in its faces, with its bar and
 * its footer.
 *
 * They were two files of HTML in `public/`, each with a `<style>` of its own: a near-black of
 * their own, the machine's sans-serif, a link colour nothing else used, and a row of three links
 * for a bar. So a visitor who followed "Privacy" from the footer landed on what read as another
 * site. They are rendered by the build into static pages, as the others are (`render.tsx`), and
 * stay static: their entries link `notice.css` and load no script, and nothing on them needs one.
 * Their root is `#notice` rather than `#root`, so the check that every page's root is taken over
 * by React (`static-pages-browser-test.mjs`) does not look for a script these do not have.
 *
 * The words are the notices' own, as they were. In development the root is empty: only the
 * build writes it.
 */
function Notice({ current, children }: { current: Page; children: ReactNode }): ReactElement {
  return (
    <div className="notice-page">
      <a className="skip" href="#start">
        Skip to content
      </a>
      <SiteBar current={current} />
      <main id="start" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  )
}

export function LegalNotice(): ReactElement {
  return (
    <Notice current="legal">
      <h1>Legal notice</h1>
      <h2>Responsible for this website</h2>
      <p>
        Daniel Bacher
        <br />
        Untertor 17
        <br />
        8400 Winterthur
        <br />
        Switzerland
      </p>
      <p>
        E-mail: <a href="mailto:info@formancy.ai">info@formancy.ai</a>
      </p>
      <p>There is no commercial register entry and no VAT number.</p>
      <h2>Software licences</h2>
      <p>
        The core formancy software is distributed under <a href="https://github.com/sharkysan/formancy.ai/blob/main/LICENSE">Apache-2.0</a>.{' '}
        <a href="https://github.com/sharkysan/formancy.ai-data/blob/main/LICENSE.md">Formancy Data</a>,{' '}
        <a href="https://github.com/sharkysan/formancy.ai-report/blob/main/LICENSE.md">Formancy Report</a> and{' '}
        <a href="https://github.com/sharkysan/formancy.ai-health/blob/main/LICENSE.md">Formancy Health</a> are offered under source-available licences of their
        own, under which running them in production needs a paid licence; each states its terms in its repository.
      </p>
      <p>
        What this website says about the products is not a regulatory certification and does not replace the terms of their licences. Statutory rights remain
        unaffected.
      </p>
    </Notice>
  )
}

export function PrivacyNotice(): ReactElement {
  return (
    <Notice current="privacy">
      <h1>Privacy notice</h1>
      <p>Updated 30 December 2026</p>
      <h2>Who is responsible</h2>
      <p>
        Daniel Bacher, Untertor 17, 8400 Winterthur, Switzerland, <a href="mailto:info@formancy.ai">info@formancy.ai</a>.
      </p>
      <h2>What the pages ask for</h2>
      <p>
        The pages of formancy.ai, its documentation and its playground load everything they use from formancy.ai: no font, script or editor from another site,
        and no analytics, advertising or tracking of any kind. Every change to the site is checked in a browser, which fails when a page asks another site for
        anything (<a href="https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0154-the-website-makes-no-request-to-any-other-site.md">0154</a>).
      </p>
      <h2>What they keep in your browser</h2>
      <p>
        No cookie. The documentation remembers whether you chose its light or dark theme, in your browser&rsquo;s local storage under the key{' '}
        <code>starlight-theme</code>, and that value stays in your browser. Nothing else is kept: the same browser check fails when a page keeps anything this
        notice does not name (
        <a href="https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0232-the-website-keeps-nothing-in-a-browser-the-privacy-notice-does-not-name.md">
          0232
        </a>
        ).
      </p>
      <h2>What you type into an example</h2>
      <p>
        formancy.ai is a set of files, served as they are: there is no server behind it to receive what you type into an example or into the playground, and the
        pages send it nowhere else. The playground can prepare a request to an AI model for you to copy. The page sends it to no one; if you paste it into a
        chat service, that service receives it under your account and its own terms.
      </p>
      <h2>The product demonstrations</h2>
      <p>
        The demonstrations of <a href="/data/examples/">Formancy Data</a>, <a href="/report/?lang=en">Formancy Report</a> and{' '}
        <a href="/health/?lang=en">Formancy Health</a> are built in their own repositories, whose browser checks hold that a demonstration asks no other site
        for anything. They run in your browser. Read from the live site on 4 November 2026: none of them sets a cookie or uses your browser&rsquo;s storage, and
        none sends what you type anywhere, since its code requests nothing but its own files.
      </p>
      <p>
        <a href="/report/en/">Formancy Report&rsquo;s product pages</a>, in English, German, French and Italian, are pages of text. Read from the live site on
        22 November 2026: they set no cookie, their content security policy lets them load nothing but Formancy Report&rsquo;s own files on formancy.ai, and
        their code keeps nothing in your browser.
      </p>
      <p>
        The demo <a href="/report/demo/en/">&ldquo;From order to invoice&rdquo;</a> of Formancy Report works with the live demo of Formancy Data, described
        below. When you press its button, it signs in there, and what you type is sent to that server. Until you close the tab, it keeps in your browser&rsquo;s
        session storage that you opened a copy, the invoices you made and the year&rsquo;s figures before them, under keys that start{' '}
        <code>formancy-demo-</code>.
      </p>
      <p>
        <a href="/data/demo/?lang=en">The live demo of Formancy Data</a> works otherwise. When you sign in, it starts a server and a database of your own on
        Cloudflare, and what you type there is sent to that server. Cloudflare holds it there until the server stops, up to about seven and a half minutes after
        your last request and an hour after it started at the latest, and then everything you changed is gone. Its data is invented, and what you type should be
        too. Signing in sets one cookie, <code>__Secure-formancy-data-demo</code>, which holds a random name for your server and nothing else and goes when you
        close the browser. The page keeps the choices you make on it in your browser&rsquo;s local storage, under keys that start{' '}
        <code>formancy-data-host.</code>: which renderer draws a record, the layout, where its dividers sit, how close together the page is drawn, which page it
        is, which list you opened last, the language you chose, whether the demonstration&rsquo;s controls are shown, and each grid&rsquo;s columns and the list
        it shows. It keeps nothing you type into a record there, and asks no other site for anything. The language is also sent to your server with the
        page&rsquo;s requests. This is what its repository&rsquo;s guide and code say, as read on 22 November 2026, and on 26 December 2026 for how long a
        server runs, the cookie and the choices the page keeps, and on 29 December 2026 for the list opened last and the language.
      </p>
      <p>
        So that nobody takes every server, one internet connection may have three at a time. To count them, the demonstration makes a code from your IP address
        when you sign in, and not before. The address itself is not stored and does not reach your server. The code is kept at Cloudflare while your server
        holds its place, a little over an hour after the server started at the latest. As long as it is kept, whoever runs the demonstration could find the
        address again by trying addresses until one makes the same code. This is what its repository&rsquo;s code and records say, as read on 26 December 2026.
      </p>
      <h2>Cloudflare, which delivers the pages</h2>
      <p>
        The website is delivered by Cloudflare, Inc., USA. When you open a page, Cloudflare processes your IP address, the address of the page, the time, your
        browser&rsquo;s details and security signals, to deliver the page and to protect the site from abuse. Cloudflare also asks your browser, by a Network
        Error Logging header, to report to Cloudflare a request that failed; one that succeeded is not reported. Cloudflare states that it complies with the
        EU-U.S. Data Privacy Framework, its UK extension and the Swiss-U.S. Data Privacy Framework, and relies on standard contractual clauses otherwise; its
        privacy policy names no period for which it keeps these records. Read{' '}
        <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare&rsquo;s privacy policy</a>. Read from the live site on 4 November 2026: the pages set no
        cookie, and hold no Cloudflare analytics, Zaraz or Turnstile script.
      </p>
      <h2>E-mail</h2>
      <p>
        If you write to info@formancy.ai, Cloudflare Email Routing receives the message and forwards it to the operator&rsquo;s own mailbox. Your address and
        what you write are used to answer you, kept while the enquiry and any follow-up need them, and then deleted.
      </p>
      <h2>Your rights</h2>
      <p>
        Under the Swiss Federal Act on Data Protection, and the EU General Data Protection Regulation where it applies, you can ask what data about you is
        processed, have it corrected or deleted, and object to its processing: write to info@formancy.ai. You can also complain to a supervisory authority, in
        Switzerland the Federal Data Protection and Information Commissioner.
      </p>
    </Notice>
  )
}
