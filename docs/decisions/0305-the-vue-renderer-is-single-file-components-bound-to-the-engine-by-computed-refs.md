# 0305 — The Vue renderer is single-file components, bound to the engine by computed refs

- **Status:** accepted
- **Date:** 2026-12-25
- **Changes:** [0007](0007-react-and-angular-first.md), whose deferral of Vue ends here
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/vue/src/conformance.test.ts` and `packages/vue/src/behaviours.test.ts`, which run the fixtures and the
  shared cases through the renderer, none left out; `packages/vue/src/from-engine.test.ts`, on the engine and what a host does with it;
  `packages/vue/src/host-content.test.ts`, on what a host draws in a slot, in each way it can write one. `pnpm test:e2e:vue` installs
  the package into a Vue project, at the oldest Vue it takes and the newest, and runs it in Chromium under a policy that makes no code
  from text. `scripts/vue-beside-browser-test.mjs`, in `pnpm test:browser`, measures that each part of a form stands where React's does, and that the
  playground brings somebody to the form Vue draws.

## Context

React and Angular draw every field the spec has, and one suite holds both to the same behaviour. 0007 put Vue off until
that had been proven, and called it the architecture's exam: a small job if the abstraction held, and a large one if it
leaked.

The foundation was reviewed by somebody who had not built it before any control was written on it. What follows is what
stood after that.

## Decision

**`@formancy/vue` is a renderer and no builder.** A form made in either builder, or by hand, is drawn in a Vue application.

**Its components are `.vue` files, compiled before they are published.** What a host installs is JavaScript that calls Vue's
functions. The compiler that makes code from text at run time is not needed, and a strict content security policy refuses it.
The comments of the templates are left out: Vue draws them into the page.

**The engine is constant below its provider**, and is the host's own object. `FormancyProvider` unwraps what a host keeps in
a `ref` or a store, hands it down by injection, and draws all its content anew for another engine, the host's own components
in it included. So nothing below asks whether it is still the same form.

**No style is written into the page.** What a control needs, a drawing surface that does not scroll or the width of a column, is set by a
directive once it is there (`css.ts`). As `:style` a server writes it as an attribute, which a policy without `unsafe-inline` refuses,
and Vue does not set it again.

**The engine's call says that something is new, and what it is is asked where it is read** (`from-engine.ts`). A value read
straight after it was set is the new one, a path no field has is refused to whoever asked, and nothing is thrown into the
engine while it tells the others.

**What a host adds to a field are slots**, `field-addition` and `field-beside`, given the field's path. What it hears are
events. **What a form needs of a host is given by injection keys**: `uploaderKey`, `optionsSourcesKey`, `scannerKey` and
`richTextEditorKey`, with `provide` for one form or `app.provide` for an application, which is how Vue hands anything down.

**A box is written only where it does not already say the answer**, by the rule every renderer shares (`boxSays` in
`@formancy/spec`), and a tick or a choice is put back where the engine's answer is another.

**It is held to the same fixtures as the other two, through the same driver
([0300](0300-the-renderers-are-driven-by-one-driver.md)), and to the same cases over what a form does with somebody at it
([0303](0303-what-a-form-does-with-somebody-at-it-is-held-by-one-set-of-cases.md)), with none skipped.** The cases found what reading did
not: a space before each option's name, a digit lost between two quick keys in a time, a summary that did not take the focus.
**What Vue applications do and one form on an empty page does not is held by cases of its own** (`packages/vue/src/hosts-ways.test.ts`):
another arrangement while the form is drawn, a form in another's slot, `v-model`, a server. A reviewer who had not written it found each.

## Consequences

**A third renderer is a third place where each control is written by hand** ([0033](0033-one-suite-n-drivers.md)), and every
new widget costs one more.

**Every tool that read TypeScript has to read `.vue` as well**: the linter, the formatter, the coverage, the size of a file and the
guards over what a renderer draws and says. `vue-tsc` is a second reason, beside Angular, why TypeScript stays where it is.

**A component with several roots takes no `class` and no `id`.** `<FormancyForm class="…">` does nothing, as in React, and Vue
says so while one develops. A host puts the form in an element of its own.

**A host that changes a value it has handed over changes it for the engine as well**, unannounced: the snapshot is frozen and the
answers in it are not. Vue's `reactive` makes that easier to do than React does.

**Vue 3.5.2 is the oldest it takes**: 3.5 for props that stay reactive when they are taken apart and for `useTemplateRef`, and its
third release because the declarations of the package name a component type the first two do not have. The code runs there, and a
host's type check does not.

## Alternatives considered

**Render functions in TypeScript.** No tools to add, and three hundred lines of nested calls for a control that somebody who
knows Vue reads at a glance as a template.

**A function for each service, as Angular has**, `provideFormancyUploader(…)`. In Vue it would hold one call of `provide`.

**A component of the React renderer inside Vue.** It would ship two frameworks to a page that has one.
