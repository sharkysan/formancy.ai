# 0300 — The renderers are driven through the shared suite by one driver

- **Status:** accepted
- **Date:** 2026-12-25
- **Extends:** [0033](0033-one-suite-n-drivers.md), whose renderers each had a driver
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/react/src/conformance.test.tsx`, `packages/angular/src/conformance.test.ts` and
  `packages/angular/material/src/conformance.test.ts`, which run the suite through it.

## Context

A driver stands between a fixture and a renderer: it finds a field by its name, fills it, and says what is visible, what a
box shows and which errors are said. React and Angular each had one of five hundred and fifty lines, the second copied from
the first. All that was their own was how a form is drawn and how one waits for the framework.

They came apart. Both dropped the locale a fixture asked for. Angular's compared a page's name before it was translated, and
nobody saw it until a fixture was in German. A driver that is wrong says that a renderer is right, so the copies were the
one place where a difference between two renderers could hide from the suite that looks for it.

A third renderer would have brought a third copy.

## Decision

**One driver, `createPageDriver`, drives every renderer that draws in a page.** A renderer gives it three functions: draw this
form, do this and wait until it is drawn, and clear up.

**It tells a control what a browser tells it**, all of it: a box is entered and left with two events each, and a key is one and
a change another. Which of them a renderer listens to is the renderer's.

**It is in a package of its own that is not published**, `packages/renderer-suite`. `@formancy/conformance` imports nothing of a
page and no engine, so whoever tests a renderer that has neither takes neither along.

## Consequences

**A fault in the driver is a fault for all of them at once**, where each copy had its own. That is the point, and it is also what
it costs: a renderer can no longer be excused by its driver.

**Whoever writes a renderer elsewhere still writes a driver.** Publishing this one would make its three functions a contract to
keep. It can be done when somebody asks.

## Alternatives considered

**A part of `@formancy/conformance`.** It would ask everybody who takes the suite for an engine, a testing library and an
accessibility checker.

**Leaving the copies.** They are the same decision made twice, and nothing would say when they differ.
