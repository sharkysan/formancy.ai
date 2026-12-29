import type { ReactElement, ReactNode } from 'react'
import PAID_MODULES from './paid-modules.json'
import './shell.css'
import './chrome.css'

/**
 * The chrome both pages of formancy.ai are hung in.
 *
 * The site grew a second page — the templates gallery — and that page wrote its
 * own header, its own brand mark, its own navigation and its own footer. Not
 * merely different: the mark was a letter set in Georgia inside a rounded
 * square, where the site's mark is the favicon, a violet stem and teal arms
 * saying the same thing the whole page says about the browser and the server.
 *
 * Copying the markup across would have made them agree once. This makes them
 * unable to disagree, which is the question CLAUDE.md asks of any duplication:
 * if these two ever diverge, would anybody find out? The matching half is
 * `chrome.css`, over the tokens in `shell.css`.
 *
 * The navigation is one list, and a page names itself rather than restating the
 * list — so adding a page to the site adds it to every page's navigation, and
 * the one place it could be forgotten no longer exists.
 */

export const REPO = 'https://github.com/sharkysan/formancy.ai'

/*
 * The playground is a separate Vite app on its own port in development and a
 * sibling directory in the build. Written with the trailing slash: whether
 * `/playground` resolves to `/playground/index.html` depends on the static
 * host, and asking for the address we actually mean removes the host from the
 * question.
 */
export const PLAYGROUND = import.meta.env.DEV ? 'http://localhost:4381/' : '/playground/'

/** Where a page can be, for the entry that marks itself as current: the paid modules' product pages (0242), then the two notices. */
export type Page = 'home' | 'templates' | 'angular' | 'data' | 'report' | 'health' | 'legal' | 'privacy'

/**
 * The mark, which is also the favicon.
 *
 * Violet stem, teal arms — the browser and the server, the same pair the whole
 * site is about. The colours come from `--client` and `--server` in the
 * stylesheet rather than from attributes here, so a theme change reaches it.
 */
export function Mark(): ReactElement {
  return (
    <svg className="mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="18" fill="var(--inset)" />
      <rect className="stem" x="14" y="14" width="12" height="36" rx="6" />
      <rect className="arm" x="30" y="14" width="20" height="12" rx="6" />
      <rect className="arm" x="30" y="30" width="14" height="12" rx="6" />
    </svg>
  )
}

interface Link {
  readonly href: string
  readonly label: string
  /** The page it is, or the pages it is the section of, where it says that somebody is there. */
  readonly page?: Page
  readonly within?: readonly Page[]
}

/*
 * The links in the bar, in reading order: what it makes, how it works, what costs money, and the source. The playground comes after them as the one
 * thing to press.
 *
 * Fewer than there were. "Angular" led to a page made for people who search for a form builder for it, from before there was a renderer for
 * Vue, and stood there as though formancy were for Angular. "Run it" went to a section of the landing page and read as though it ran the
 * demonstration (0320). Both are in the menu and the footer, by names that say what they are.
 *
 * "Paid modules" names no module and says in its own words that what it leads to
 * is paid, so it can sit in the bar, where 0241 would not let a module's name
 * stand without its terms (0242). It leads to the landing page's section, where
 * each module says its terms. `within` is the pages it is the section of: on a
 * product page it is marked as where the visitor is, and not as the page itself,
 * since it goes elsewhere.
 */
const LINKS: readonly Link[] = [
  { href: '/templates/', label: 'Templates', page: 'templates' },
  { href: '/docs/', label: 'Docs' },
  { href: '#modules', label: 'Paid modules', within: ['data', 'report', 'health'] },
  { href: REPO, label: 'GitHub' },
]

const SELF_HOSTING: Link = { href: '/docs/start/self-hosting/', label: 'Self-hosting' }

/** The page for whoever searches for a form builder for Angular. It shows the builder at work, so it stands with what there is to see (0321). */
const ANGULAR_BUILDER: Link = { href: '/angular-form-builder/', label: 'Angular form builder', page: 'angular' }

/** A way in for each framework: its quickstart. */
const FRAMEWORKS: readonly Link[] = [
  { href: '/docs/start/react/', label: 'React quickstart' },
  { href: '/docs/start/angular/', label: 'Angular quickstart' },
  { href: '/docs/start/vue/', label: 'Vue quickstart' },
]

/** `page` for the link to the page itself; `true` for the section a product page belongs to, which is another page. */
const currentness = (link: Link, current: Page): 'page' | 'true' | undefined =>
  link.page === current ? 'page' : link.within?.includes(current) === true ? 'true' : undefined

const MENU = 'site-menu'

function BarLink({ link, current, className }: { link: Link; current: Page; className?: string }): ReactElement {
  return (
    <a
      className={className}
      // An anchor is a destination on the landing page. From anywhere else
      // it has to carry the page it belongs to or it goes nowhere.
      href={link.href.startsWith('#') && current !== 'home' ? `/${link.href}` : link.href}
      aria-current={currentness(link, current)}
      rel={link.href.startsWith('https:') ? 'noreferrer noopener' : undefined}
    >
      {link.label}
    </a>
  )
}

/**
 * The bar, sticky at the top of every page.
 *
 * `current` is the page asking, not a path read from the location: the page
 * knows what it is, and reading `window.location` would make the marker wrong
 * under server rendering and right only after hydration.
 */
export function SiteBar({ current }: { current: Page }): ReactElement {
  return (
    <header className="bar">
      <strong>
        <a href="/" aria-label="formancy.ai home">
          <Mark />
          formancy.ai
        </a>
      </strong>
      <nav className="links" aria-label="Main">
        {LINKS.map((link) => (
          <BarLink key={link.href} link={link} current={current} className="optional" />
        ))}
        <a className="bar-cta" href={PLAYGROUND}>
          Playground
        </a>
        {/* Where the bar has no room for its links. The browser opens and closes it, so it works before a script has arrived; it was a link to the
            foot of the page, thirteen thousand pixels down a phone. */}
        <button type="button" className="bar-more" popoverTarget={MENU}>
          Menu
        </button>
      </nav>
      {/* A link to a part of the page one is on leads there and leaves the menu open over it: it is shut by whoever followed one. */}
      <nav
        id={MENU}
        className="menu"
        popover="auto"
        aria-label="Menu"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a') !== null && 'hidePopover' in event.currentTarget) event.currentTarget.hidePopover()
        }}
      >
        <ul>
          {[...LINKS, ANGULAR_BUILDER, SELF_HOSTING].map((link) => (
            <li key={link.href}>
              <BarLink link={link} current={current} />
            </li>
          ))}
        </ul>
        <ul aria-label="Frameworks">
          {FRAMEWORKS.map((link) => (
            <li key={link.href}>
              <BarLink link={link} current={current} />
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}

/**
 * The footer, which says what somebody needs to check the claim above it, and links every page there is.
 *
 * The versions are read rather than typed, for the reason the landing page
 * derives its counts: a number written into prose goes stale, and these are the
 * first thing an integrator compares against what they have installed. The spec
 * version was typed, and said 2 for two versions after the spec reached 4.
 *
 * Each paid module is linked by its name to its product page, which this
 * site builds and which links the pages the module's own repository serves under
 * formancy.ai (0242), read from `paid-modules.json`, the list `scripts/build-web.mjs`
 * holds the sitemaps to and the product pages to. The address is relative, because the
 * product pages are this build's own and are served beside every page of it, in
 * development and on a preview too. And each item says the module's terms beside the
 * link, since next to "Apache-2.0" a bare name reads as part of it (0179).
 */
export function SiteFooter(): ReactElement {
  return (
    <footer>
      <FooterGroup name="Product">
        {[
          { href: PLAYGROUND, label: 'Playground' },
          ...LINKS.filter(({ href }) => !href.startsWith('#') && href !== REPO),
          ANGULAR_BUILDER,
          SELF_HOSTING,
          { href: REPO, label: 'Source on GitHub' },
        ].map((link) => (
          <li key={link.href}>
            <BarLink link={link} current="home" />
          </li>
        ))}
      </FooterGroup>
      <FooterGroup name="Frameworks">
        {FRAMEWORKS.map((link) => (
          <li key={link.href}>
            <BarLink link={link} current="home" />
          </li>
        ))}
      </FooterGroup>
      <FooterGroup name="Paid modules">
        {PAID_MODULES.map((module) => (
          <li key={module.name}>
            <a href={module.product}>{module.name}</a>, not free · paid in production
          </li>
        ))}
      </FooterGroup>
      <FooterGroup name="About">
        <li>
          <a href="mailto:info@formancy.ai">Contact</a>
        </li>
        <li>
          <a href="https://x.com/formancyai">formancy on X</a>
        </li>
        <li>
          <a href="/legal/">Legal notice</a>
        </li>
        <li>
          <a href="/privacy/">Privacy</a>
        </li>
      </FooterGroup>
      <p className="footer-mark">{`Apache-2.0 · packages ${__PACKAGE_VERSION__}, beta · spec version ${__FROZEN_SPEC_VERSION__} is the newest frozen`}</p>
    </footer>
  )
}

function FooterGroup({ name, children }: { name: string; children: ReactNode }): ReactElement {
  const id = `footer-${name.toLowerCase().replace(' ', '-')}`
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="footer-name">
        {name}
      </h2>
      <ul>{children}</ul>
    </section>
  )
}
