import type { ReactElement } from 'react'
import './shell.css'
import './start.css'
import { PLAYGROUND, SiteBar, SiteFooter } from './chrome.js'
import { DressedForm } from './dressed-form.js'
import { Licence } from './licence.js'
import { LinePlan } from './line-plan.js'
import { Modules } from './modules.js'
import dragged from './pictures/dragged.webp'
import dragging from './pictures/dragging.webp'
import publishingNarrow from './pictures/publishing-narrow.webp'
import publishing from './pictures/publishing.webp'
import { Code, StartCode } from './start-code.js'
import { runs } from './start-snippets.js'
import { TemplateBoard } from './template-board.js'
import { Transcript } from './transcript.js'

/** What `scripts/site-pictures.mjs` takes of a question that is dragged, in the picture's own pixels. */
const DRAG = { width: 994, height: 504 }

/**
 * formancy.ai.
 *
 * The page makes one argument and opens with it: the same engine runs in the browser and on the server, so both come to the same
 * answer. The plan at the top has them do it. What follows is what somebody asks next, in the order they ask it: how a form is built, how it gets into their
 * application, whether it looks like theirs, what happens when the form changes, whether there is one already, where it runs, and what
 * it costs.
 *
 * Violet is the browser and teal is the server, there and nowhere else for ornament.
 */
export function App(): ReactElement {
  return (
    <>
      <a className="skip" href="#start">
        Skip to content
      </a>

      <SiteBar current="home" />

      <main id="start">
        <section className="band opening">
          <h1>Same rules, both ends.</h1>
          <p className="lede">
            An open-source form builder. Drag a form together and run it in React, Angular or Vue. One engine checks each answer in the browser and again on
            your server.
          </p>
          <LinePlan />
          <div className="onwards">
            <a className="press" href={PLAYGROUND}>
              Open the playground
            </a>
            <a className="onward" href="/docs/">
              Read the documentation
            </a>
            <p className="terms">
              Free and open source, Apache-2.0. <a href="#run">Beta</a>.
            </p>
          </div>
        </section>

        <section className="band sheet" id="build">
          <div className="split">
            <h2>Build it by dragging.</h2>
            <p>
              Add a question and drag it to its place on the form. The keyboard has the same moves. What comes out is a JSON file for a page of your own:
              formancy hosts none. The builder comes with the server, and as a component for your own React or <a href="/angular-form-builder/">Angular</a>{' '}
              application. For Vue there is no builder yet: build the form in one of these, and Vue draws it.
            </p>
          </div>
          <div className="drag">
            <figure>
              <img
                src={dragging}
                width={DRAG.width}
                height={DRAG.height}
                loading="lazy"
                alt="The ticket form in the builder. Email is held by the pointer over the right edge of Name, where a bar shows that it will stand beside it."
              />
              <figcaption>Email is dragged to the edge of Name.</figcaption>
            </figure>
            <figure>
              <img src={dragged} width={DRAG.width} height={DRAG.height} loading="lazy" alt="The same form after that. Name and Email stand side by side." />
              <figcaption>Let go there, and it shares the row.</figcaption>
            </figure>
          </div>
          <a className="onward" href={`${PLAYGROUND}?template=events-registration&tab=arrangement`}>
            Try it in the playground
          </a>
        </section>

        <section className="band split" id="frameworks">
          <div>
            <h2>One form in React, Angular or Vue.</h2>
            <p>
              The form is a JSON document. Each framework draws it with components of its own, and one shared set of tests holds all three to the same
              behaviour, for the keyboard and for screen readers too.
            </p>
            <p>{`${String(__FIELD_TYPES__)} field types, no eval anywhere, and it runs under a strict content security policy.`}</p>
            <p>
              In the <a href={PLAYGROUND}>playground</a> you preview your form in React, Angular and Vue.
            </p>
          </div>
          <StartCode />
        </section>

        <section className="band sheet split" id="looks">
          <div>
            <h2>It looks like your product.</h2>
            <p>
              Start with one of four themes, or draw every field with components of your own. This is the conference ticket from the top of the page. Fill it
              in, and give it another dress.
            </p>
          </div>
          <DressedForm />
        </section>

        <section className="band" id="changes">
          <div className="split">
            <h2>See what a change does before it is out.</h2>
            <p>
              Publishing says first what would change, in words, and how many of your newest 200 answers would no longer get through. Every answer stays with
              the version it was given to. This is the admin, which comes with the server.
            </p>
          </div>
          <picture>
            <source media="(max-width: 46rem)" srcSet={publishingNarrow} width={728} height={560} />
            <img
              src={publishing}
              width={2480}
              height={1240}
              loading="lazy"
              alt="The form builder, asking “Publish version 2?”. It says that 10 of the 30 responses would no longer be accepted, because the telephone number has to be answered now, and offers “Publish version 2” and “Not yet”."
            />
          </picture>
        </section>

        <section className="band sheet" id="templates">
          <h2>{`${String(__TEMPLATES__)} forms to start from.`}</h2>
          <p>
            Each is written in English, German and French, and comes with examples that check its rules. Open one and change what does not fit. The playground
            keeps nothing: take the form with you as JSON, into the admin of your server or to whoever builds your page.
          </p>
          <TemplateBoard />
          <a className="onward" href="/templates/">
            Read what each one asks
          </a>
        </section>

        <section className="band split" id="run">
          <div>
            <h2>On your own server.</h2>
            <p>
              The optional server is a container beside your PostgreSQL. It checks and stores answers, keeps drafts, calls your webhooks, exports CSV and
              records who read what. You build forms and read the answers in its admin. The page people fill them in on is one of yours, and the server sends
              nothing anywhere you have not set up.
            </p>
            <p>It is a beta: take it to evaluate, and do not put it on the public internet yet.</p>
          </div>
          <div>
            <Code said="Start the server">{runs(__PACKAGE_VERSION__)}</Code>
            <p className="start-from">Then the admin is at http://localhost:4380/admin/ on that machine.</p>
            <p className="ways">
              <a className="onward" href="/docs/start/self-hosting/">
                Self-hosting guide
              </a>
              <a className="onward" href="/docs/start/self-hosting/#composing-the-server-yourself">
                Put it into a server of your own
              </a>
            </p>
          </div>
        </section>

        <section className="band sheet split" id="agents">
          <div>
            <h2>Let your coding agent write it.</h2>
            <p>
              One line gives Claude Code, or any other MCP client, the tools for it. The agent writes a form, is told what is wrong with a rule, and mends it
              before anybody sees it. Checking a form needs no server; publishing one takes yours.
            </p>
            <Code said="Give Claude Code the tools">claude mcp add formancy -- npx -y @formancy/mcp</Code>
          </div>
          <Transcript />
        </section>

        <section className="band" id="modules">
          <Modules />
        </section>

        <section className="band sheet" id="licence">
          <Licence />
        </section>

        <section className="band closing" id="start-now">
          <h2>Try it with a form of yours.</h2>
          <div className="onwards">
            <a className="press" href={PLAYGROUND}>
              Open the playground
            </a>
            <a className="onward" href="/docs/">
              Read the documentation
            </a>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  )
}
