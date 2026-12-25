<!-- Part of formancy: https://github.com/sharkysan/formancy.ai -->

# @formancy/themes

Four reference themes, the builders' stylesheet and the admin's palette. CSS
only — no JavaScript, no build step, no dependency on any renderer.

## What they are for

The renderers ship **zero CSS**. That claim is easy to make and hard to trust,
so these files exist to test it: the same markup and the same engine, dressed
as four products that do not look related.

| | Blueprint | Dusk | Pop | Paper |
| --- | --- | --- | --- | --- |
| Feels like | a technical drawing | a dark app | a sticker sheet | a printed page |
| Ground | white | dark | cream or white | paper or white |
| Controls | boxes, 3px corners | inset wells, 10px corners | outlined, hard shadow | a line to write on |
| Type | IBM Plex Sans | Space Grotesk | Archivo, heavy | Fraunces, spaced small capitals for labels |
| Choices | drawn boxes and circles | lit wells | chips | hairline boxes, italic when chosen |
| Invalid shown as | a bar on the leading edge | a ring around the control | a pink sticker | a vermilion line and an italic note |
| Required shown as | an asterisk | the word "required" | a star | a footnote asterisk |
| Active wizard step | a numbered, underlined word | a lit dot on a track | a yellow badge | a roman numeral, underlined |

If supporting any of them had required changing a component, the headless
claim would be false. None did.

## Use

```ts
import '@formancy/themes/blueprint.css'
import '@formancy/themes/dusk.css'
import '@formancy/themes/pop.css'
import '@formancy/themes/paper.css'
```

```html
<div data-formancy-theme="blueprint">…your form…</div>
```

Every theme is scoped under `[data-formancy-theme]`, so a page can load all of
them and switch by changing one attribute — which is what the playground and
the landing page do. `workbench.css` and `room.css`, below, are not themes and
are not scoped: each sets its variables on `:root`, for the whole page.

Each theme sets its own text colour, colour scheme and `box-sizing` on its
subtree, so it does not depend on the host page's reset. It does not paint the
page behind the form: Pop and Paper look best on the ground colour they
declare as `--fm-ground`, and fine on white.

Buttons you draw under a field are dressed as the theme's quiet ones. The one that matters says so, and wears what the button
that sends wears:

```html
<button type="button" data-formancy-action="main">Mark as shipped</button>
```

Blueprint has a second density, for a form somebody fills in all day:

```html
<div data-formancy-theme="blueprint" data-formancy-density="compact">…your form…</div>
```

The boxes are lower, the labels stand before them in a column of their own, one question to a line, and the choices of a
group in a line. What the form puts side by side stands one under the other. All of it is for a device whose pointer is a
mouse or a touchpad: on a phone or a tablet everything keeps its size. Where the element has less than `24rem` inside its
padding the labels stay above their boxes, and only the boxes are lower.

Give the element a width, or something round it that does. In a dialog, which is as wide as what is in it, it takes
`30rem` or what room there is, and nothing at all in Safari before 17. It is a CSS container, so it takes no `container` of
your own. `--fm-label-size` is the width of the labels, three tenths of the element's unless you set it, and at most
`10rem`. The other three themes have no such density.

Blueprint's measures are variables, where you want others than either. What you leave out stays as it is:

| Variable | What it measures | As it comes |
|---|---|---|
| `--fm-step` | the room between two fields | `1.125rem` |
| `--fm-control-size` | the height of a text box, a date, a select, a typeahead and a file picker | `2.625rem` |
| `--fm-control-pad` | the room above and below the text in one | `0.5rem` |
| `--fm-text-size` | the size of labels, answers and options | `0.9375rem` |

```css
@media (pointer: fine) {
  .orders [data-formancy-theme='blueprint'] {
    --fm-step: 0.75rem;
    --fm-control-size: 2rem;
    --fm-control-pad: 0.1875rem;
    --fm-text-size: 0.875rem;
  }
}
```

The theme sets them on the element that carries it, so your rule has to name that element too, with more weight, as
this one does. Set on something round it, they do not get through. Help text, static text, the numbers of a ranking and
the buttons keep the sizes they have.

Under a finger a control wants its height, so keep a denser form to `pointer: fine`, as here, and no control under
24 pixels, which is the least a target may be. A control's text needs room, too: 1.4 times `--fm-text-size`, twice
`--fm-control-pad` and the two borders have to fit into `--fm-control-size`, with a pixel to spare for a time, or the
control is higher than you said.

Fonts are referenced, not bundled, and every theme falls back to a system stack.
formancy.ai serves its faces itself from Fontsource's packages rather than from a
font service, so opening a page tells no other site who opened it. Fontsource names
a variable face `<Family> Variable`, so Pop asks for `Archivo` then
`Archivo Variable`, and Paper for `Fraunces` then `Fraunces Variable`: either
spelling of the face, whichever way a page loads it.

## The builders: `workbench.css`

`workbench.css` dresses both builders — the tree, the palettes, the inspector, the logic
panel, the prompt pane and the relay beside it, the scenarios, blocks, a datagrid's columns
and the translations — through the `data-formancy-part` hooks they emit, and every part
they emit has a rule here. It needs no pane of its own around them: the admin's, `.wb-pane`,
only says more. What dresses the buttons of the panes outside it weighs nothing, every selector
under `:where()`, so a page that says nothing about a builder's button gets the workbench's and a
page with any rule of its own about it — `button { … }`, `:focus-visible { … }` — keeps its own.
It is not a form theme and nothing depends on it. Change how it looks through its tokens
rather than with rules of your own:

| Token | What it colours |
|---|---|
| `--wb-ink`, `--wb-muted` | text, and quiet text |
| `--wb-bench`, `--wb-panel`, `--wb-surface` | the ground, a pane, a control or a card |
| `--wb-rule` | lines and borders |
| `--wb-signal`, `--wb-on-signal` | focus and the primary action, and the text on it |
| `--wb-chosen` | the ground of a chosen row; made of the signal and the surface unless you set it |
| `--wb-field-edge` | the line round something to type in or choose from |
| `--wb-derived` | what the builder worked out rather than what was typed: a type, a path |
| `--wb-invalid`, `--wb-ok`, `--wb-caution` | broken, fine, and costing something |
| `--wb-sans`, `--wb-mono` | the two faces |

## The room: `room.css`

`room.css` is the palette formancy.ai's self-hosted admin is drawn in — white sheets on a tinted
ground, one violet for what a person acts on and a teal for what the system says of itself — so that an
application meant to be the same room imports it rather than copying the values. The admin
imports it the same way. It is custom properties on `:root` and `color-scheme: light`, and
nothing else: no rule for any element, and no face loaded. Your own stylesheet reads them.

```ts
import '@formancy/themes/workbench.css'
import '@formancy/themes/room.css' // after the workbench
```

| Variable | What it is |
|---|---|
| `--ground` | the page, behind everything |
| `--glass` | a panel on the ground |
| `--text`, `--muted` | text, and quiet text |
| `--edge`, `--edge-strong` | a line, and the line round something to type in or press |
| `--client`, `--on-client` | violet: what the person acts on, and the text on it |
| `--chosen` | the ground of a chosen row |
| `--server` | teal: what the system did, or worked out |
| `--invalid`, `--ok`, `--warn` | broken, fine, and half-way |
| `--display` | the face for headings: Archivo, then IBM Plex Sans |

It also sets every colour of `workbench.css` to the room's — `--wb-ink`, `--wb-bench`,
`--wb-panel`, `--wb-surface`, `--wb-rule`, `--wb-muted`, `--wb-signal`, `--wb-derived`,
`--wb-on-signal`, `--wb-chosen`, `--wb-field-edge`, `--wb-invalid`, `--wb-ok` and `--wb-caution` — and leaves its faces
as the workbench sets them. Those take effect only after `workbench.css`: both say `:root`, so
whichever loads later wins.

The faces are not loaded. `--display` names Archivo and IBM Plex Sans, and the workbench's
faces are IBM Plex; a page loads them itself, as the admin does from Fontsource, or falls back
to the system's.

The names are what you write `var()` around, so they are this package's API, and a value is
the room: a change to one changes every page that imports it, and the changelog says so.

## Right to left, and your bundler

Every file here that lays anything out — the four themes, and `workbench.css`, which styles
the two builders — says which side a thing is on in reading order: logical properties, and
`:dir(rtl)` where CSS has no logical form, as for an icon's `background-position` or the bar
an inset shadow draws down one side of a selected item. Set `dir="rtl"` on the page, or on
anything above the form or the builder, and the layout follows.

**That holds only while `:dir()` reaches the browser as written.** A bundler targeting
browsers older than the ones `:dir()` shipped in rewrites it. Vite's default target had
Lightning CSS turn every `:dir(rtl)` into `:is(:lang(ar), :lang(he), …)`, which follows
the page's *language* instead: `dir="rtl"` on a page whose `lang` is not on that list
changes nothing, and the builder's marks stay on the left. Measured in this repository's
own playground. Set the CSS target to the browsers these stylesheets are written for —
each the first release with both `:dir()` and `color-mix()`:

```ts
// vite.config.ts
export default defineConfig({
  build: { cssTarget: ['chrome120', 'edge120', 'firefox113', 'safari16.4', 'ios16.4'] },
})
```

A stylesheet loaded with a plain `<link>` is not rewritten and needs nothing.

## Writing your own

Copy one and change it. The surface is `data-formancy-part` attributes, and every
part either renderer emits that has anything to draw is styled in every form theme
shipped here — `apps/docs/src/themes.test.ts` fails on one that is not — so a copy
already names them all. These are where to start, not the whole list:

- fields: `field` (with `data-state="invalid|valid"`), `label`, `error`,
  `required-hint`, `radio-option`, `checkbox-option`, `static`
- repeaters: `repeater`, `repeater-legend`, `row`
- layouts: `layout-row`, `layout-column`, `layout-section`,
  `layout-section-heading`, `layout-table` (with `data-columns`),
  `layout-tabs`, `tablist`, `tab`, `tabpanel`
- wizard and submit: `stepper`, `wizard-nav`, `submit`
- errors: `error-summary`, `error-summary-heading`
- rich text: `richtext-toolbar`, `richtext-button`, `richtext-preview`,
  `richtext`, `visually-hidden`
- files: `file-list`, `file-item`, `file-status`, `file-unavailable`

`visually-hidden` has to be hidden by every theme — it is the only name the
rich text toolbar's buttons have, so it is moved off screen, never removed.

Controls are plain `input`, `select` and `textarea` inside `[data-formancy-part="field"]`.
Nothing is a class, so nothing collides with your design system.
