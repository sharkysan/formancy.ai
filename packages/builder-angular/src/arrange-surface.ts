import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, signal, untracked, viewChild } from '@angular/core'
import { arrangeDrop, arrangeDropAndSay, flattenLayout, gapNeighbour, historyCommandFor, redoAndSay, undoAndSay } from '@formancy/builder-core'
import { takeHostOutOfLayout } from './host.js'
import type { ArrangeDrop, BuilderSession, DrawnNode } from './types.js'
import { BuilderTextPipe } from './text.pipe.js'
import { injectBuilderView } from './view.js'

const LAYOUT_ATTR = 'data-formancy-layout-path'
const FIELD_ATTR = 'data-formancy-field-path'
const SELECTOR = `[${LAYOUT_ATTR}],[${FIELD_ATTR}]`

/** What has an undo of its own, for what was typed there. */
const BOXES = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])'

/** A drop, plus the element to draw the indicator on. */
type DropTarget = ArrangeDrop & { element: HTMLElement }

/** A node on screen, with the element it was drawn as. */
type Drawn = DrawnNode & { element: HTMLElement }

/**
 * The row or the table an element stands in, beside its siblings; undefined for one that stands on a line of its own.
 *
 * The nearest element round it that is a part of the form, and not its parent: Angular leaves an element of its own round each component,
 * which is no part, and asking the parent found every question of a row on a line of its own. A drop beside it then built a row inside its half.
 *
 * A table child that spans is wrapped in a `layout-cell`, and the table is round that. Missing that step offered side zones on a field in a
 * two-column table, and the dropped field landed below its target rather than beside it.
 */
function rowRound(element: HTMLElement): HTMLElement | undefined {
  let round = element.parentElement?.closest<HTMLElement>('[data-formancy-part]')
  if (round?.dataset['formancyPart'] === 'layout-cell') round = round.parentElement?.closest<HTMLElement>('[data-formancy-part]')
  const part = round?.dataset['formancyPart']
  return part === 'layout-row' || part === 'layout-table' ? (round ?? undefined) : undefined
}

/**
 * Arranging the form on the form itself, rather than on a tree beside it.
 *
 * The Angular half of [0050](../../../docs/decisions/0050-arrange-in-two-places.md),
 * and the last thing the React builder had that this one did not. Three rules
 * keep it from turning the renderer into an editor, and they are the React
 * surface's rules because they are properties of the arrangement rather than of
 * a framework.
 *
 * **The renderer knows nothing about this.** `@formancy/angular` emits
 * `data-formancy-layout-path` on every container and `data-formancy-field-path`
 * on every field, both inert. This reads them from the outside. Nothing in the
 * renderer imports anything from here, and a form in production carries two
 * attributes nobody reads.
 *
 * **It is a second route to commands that already work.** Every move goes
 * through `session.moveLayoutNode` or `session.wrapLayoutNodes` — the same calls
 * the arrangement tree makes and the same calls the keyboard makes. WCAG 2.2
 * SC 2.5.7 is satisfied by that keyboard path existing, not by anything here
 * ([0046](../../../docs/decisions/0046-keyboard-before-drag.md)), which is also
 * why this is off unless a caller turns it on: a preview somebody is typing into
 * should not be picking up drags.
 *
 * **Where a drop lands is decided once, in `@formancy/builder-core`.** This file
 * reads a pointer, marks the DOM and announces the outcome. It does not have an
 * opinion about which half of an element you are over, because two opinions
 * would be two answers to a question somebody asks by pointing at one place
 * ([0091](../../../docs/decisions/0091-a-second-builder-is-a-binding.md)).
 */
@Component({
  selector: 'formancy-arrange-surface',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuilderTextPipe],
  template: `
    <div
      #surface
      [attr.data-formancy-part]="enabled() ? 'arrange-surface' : null"
      [attr.data-arranging]="enabled() ? 'true' : null"
      [attr.tabindex]="enabled() ? -1 : null"
      (keydown)="onKeyDown($event)"
      (dragstart)="onDragStart($event)"
      (dragend)="onDragEnd()"
      (dragover)="onDragOver($event)"
      (dragleave)="clearIndicators()"
      (drop)="onDrop($event)"
    >
      @if (enabled()) {
        <p data-formancy-part="arrange-hint">{{ 'layout.surfaceHint' | builderText: session().text }}</p>
      }
      <ng-content />
      @if (enabled()) {
        <p role="status" data-formancy-part="arrange-status">{{ announcement() }}</p>
      }
    </div>
  `,
})
export class FormancyArrangeSurface {
  readonly session = input.required<BuilderSession>()

  /** Which arrangement the preview inside is rendering. */
  readonly layout = input.required<string>()

  /**
   * Off by default. The form is a form until an editor says otherwise, and a
   * draggable input is a form you cannot select text in.
   */
  readonly enabled = input(false)

  protected readonly view = injectBuilderView(this.session)
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface')
  private readonly dragging = signal<readonly number[] | null>(null)
  protected readonly announcement = signal('')

  /** Which elements this has marked, so the marks can be taken off again. */
  private readonly marked = new Set<HTMLElement>()

  constructor() {
    takeHostOutOfLayout()
    /*
     * Marking what can be picked up.
     *
     * Done to the DOM rather than in a template because the markup belongs to
     * the renderer — the whole point of the project is that it does. Re-run on
     * every accepted command, because the rendered tree is replaced, and kept up
     * with the DOM in between: what is projected here is redrawn by whoever drew
     * it, when they choose — a field a rule shows, or a preview in another
     * framework — and an element arriving after this ran carried no mark and could
     * not be picked up. Only arrivals are observed; the marks are
     * attributes, so putting them on does not call this again.
     *
     * Reads `document()` to re-run, and writes only to the DOM: nothing here
     * touches a signal. An effect that wrote one it also read would be a cycle,
     * and Angular's answer to a cycle is to stop scheduling change detection
     * with no error at all — which looks exactly like frozen bindings. The
     * `untracked` is belt and braces for the same reason.
     */
    effect((onCleanup) => {
      // Read for the dependency, not for the value: a command replaced the
      // rendered tree, so whatever was marked is gone.
      void this.view()
      const on = this.enabled()
      untracked(() => {
        this.unmark()
        if (!on) return
        const root = this.surface().nativeElement
        this.mark(root)
        const arriving = new MutationObserver(() => this.mark(root))
        arriving.observe(root, { childList: true, subtree: true })
        onCleanup(() => arriving.disconnect())
      })
    })
  }

  private mark(root: HTMLElement): void {
    for (const element of this.marked) if (!element.isConnected) this.marked.delete(element)
    for (const element of root.querySelectorAll<HTMLElement>(SELECTOR)) {
      if (this.marked.has(element) || this.pathOfElement(element) === undefined) continue
      element.draggable = true
      element.dataset['arrangeable'] = 'true'
      this.marked.add(element)
    }
  }

  private unmark(): void {
    for (const element of this.marked) {
      element.draggable = false
      delete element.dataset['arrangeable']
      delete element.dataset['drop']
      delete element.dataset['dragging']
    }
    this.marked.clear()
  }

  /**
   * The layout node each field is placed at, by its data path.
   *
   * Once per document rather than once per element: a pointer between two nodes
   * asks it of everything drawn there, on every `dragover`.
   */
  private readonly fieldNodes = computed(() => {
    const placed = new Map<string, readonly number[]>()
    for (const row of flattenLayout(this.view().document, this.layout(), this.session().text)) {
      if (row.node.kind === 'field') placed.set(row.node.path, row.path)
    }
    return placed
  })

  /**
   * Which layout node each element on screen came from.
   *
   * A container says so itself. A field does not — it knows its data path, not
   * its position in the arrangement — so it is looked up, which is sound because
   * the validator forbids placing one field twice in a layout.
   */
  private pathOfElement(element: Element | null): readonly number[] | undefined {
    const found = element?.closest(SELECTOR)
    if (found === null || found === undefined) return undefined

    const declared = found.getAttribute(LAYOUT_ATTR)
    if (declared !== null) return declared.split('.').map(Number)

    const dataPath = found.getAttribute(FIELD_ATTR)
    if (dataPath === null || dataPath === '') return undefined
    return this.fieldNodes().get(dataPath)
  }

  /**
   * The nearest element under `element` that names a node of this arrangement, and the
   * node's path.
   *
   * Not simply the nearest carrying an attribute: a repeater's rows name their fields —
   * `items[0].name` — which no arrangement places, and stopping there left a pointer on a
   * row aiming at nothing rather than at the repeater around it.
   */
  private nodeUnder(element: Element | null): { element: HTMLElement; path: readonly number[] } | undefined {
    let at = element?.closest<HTMLElement>(SELECTOR) ?? null
    while (at !== null) {
      const path = this.pathOfElement(at)
      if (path !== undefined) return { element: at, path }
      at = at.parentElement?.closest<HTMLElement>(SELECTOR) ?? null
    }
    return undefined
  }

  /**
   * Every node drawn inside `scope`, and where.
   *
   * A loop rather than `flatMap`: ng-packagr compiles this package against its own
   * default library, which predates it.
   */
  private drawnIn(scope: Element): Drawn[] {
    const drawn: Drawn[] = []
    for (const element of scope.querySelectorAll<HTMLElement>(SELECTOR)) {
      const path = this.pathOfElement(element)
      if (path !== undefined) drawn.push({ element, path, box: element.getBoundingClientRect() })
    }
    return drawn
  }

  protected clearIndicators(): void {
    for (const element of this.surface().nativeElement.querySelectorAll<HTMLElement>('[data-drop]')) {
      delete element.dataset['drop']
    }
  }

  private targetFor(event: MouseEvent): DropTarget | undefined {
    const dragged = this.dragging()
    if (dragged === null) return undefined
    const under = event.target as Element | null
    if (under === null) return undefined
    const node = this.nodeUnder(under)

    // Under nothing that names a node, the pointer is over the form itself, and the
    // form's children are the top-level nodes.
    const over = node?.path ?? []
    const pointer = { x: event.clientX, y: event.clientY }

    // Between two children of what is under the pointer, the nearer child is aimed at;
    // anywhere else, what is under it is.
    const aimed =
      gapNeighbour(over, this.drawnIn(node?.element ?? under), pointer) ??
      (node === undefined ? undefined : { ...node, box: node.element.getBoundingClientRect() })
    if (aimed === undefined) return undefined

    const row = rowRound(aimed.element)
    const drop = arrangeDrop({
      document: this.view().document,
      layout: this.layout(),
      dragged,
      over: aimed.path,
      box: aimed.box,
      pointer,
      sideBySide: row !== undefined,
      ...(row === undefined ? {} : { row: row.getBoundingClientRect() }),
      direction: getComputedStyle(aimed.element).direction === 'rtl' ? 'rtl' : 'ltr',
    })
    if (drop === undefined) return undefined
    return { ...drop, element: drop.kind === 'move' && drop.over !== undefined && row !== undefined ? row : aimed.element }
  }

  protected onDragStart(event: DragEvent): void {
    const node = this.nodeUnder(event.target as Element)
    if (node === undefined) return
    const { path } = node
    // The innermost arrangeable element wins, and the browser has already
    // decided that by dispatching from it.
    event.stopPropagation()
    this.dragging.set(path)
    node.element.dataset['dragging'] = 'true'
    if (event.dataTransfer !== null) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', path.join('.'))
    }
  }

  protected onDragEnd(): void {
    this.dragging.set(null)
    this.letGo()
  }

  /** Nothing is held any more: the marks of where it was and where it would land go. */
  private letGo(): void {
    this.clearIndicators()
    for (const element of this.surface().nativeElement.querySelectorAll<HTMLElement>('[data-dragging]')) delete element.dataset['dragging']
  }

  protected onDragOver(event: DragEvent): void {
    const target = this.targetFor(event)
    this.clearIndicators()
    // Only a drop the session will accept gets an indicator. One over an illegal
    // target promises a move that will not happen.
    if (target === undefined) return
    event.preventDefault()
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move'
    // Distinct from before/after, so somebody aiming for a row does not see the
    // same line they get for a move. And a move names its axis: inside a row or
    // a table the drop lands beside the field, so the line goes down its side.
    target.element.dataset['drop'] = target.kind === 'wrap' ? `wrap-${target.side}` : target.axis === 'inline' ? `inline-${target.edge}` : target.edge
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault()
    const target = this.targetFor(event)
    const from = this.dragging()
    this.dragging.set(null)
    this.letGo()
    if (target === undefined || from === null) return

    const session = this.session()

    // Announced through a live region either way, because a drag that changes
    // the document silently is a change somebody using a screen reader with a
    // pointer never hears about. What it does and says is builder-core's: the side
    // aimed at decides the order, and a new row goes where the thing dropped ON
    // was — the same decision the React surface reads (0117).
    this.announcement.set(arrangeDropAndSay(session, this.layout(), from, target))
    // A drag leaves the keyboard where it was, which is nowhere near: the next key is about what was just done.
    this.surface().nativeElement.focus({ preventScroll: true })
  }

  /** Undo and redo, wherever in the form the keyboard is but in a box, which has an undo of its own for what was typed there. */
  protected onKeyDown(event: KeyboardEvent): void {
    if (!this.enabled() || !event.ctrlKey || event.altKey || event.metaKey) return
    // Where it was pressed, inside an element of the host's own as well, which says of everything in it that it is itself.
    const [pressed] = event.composedPath()
    if (pressed instanceof Element && pressed.closest(BOXES) !== null) return
    const command = historyCommandFor(event.key)
    if (command === undefined) return
    event.preventDefault()
    this.announcement.set(command === 'undo' ? undoAndSay(this.session()) : redoAndSay(this.session()))
  }
}
