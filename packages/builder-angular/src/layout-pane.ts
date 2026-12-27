import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core'
import {
  layoutRowKeys,
  addLayoutAndSay,
  describeLayoutTarget,
  dropLayoutAndSay,
  flattenLayout,
  historyCommandFor,
  isAboutARow,
  layoutDropLocation,
  layoutCommandFor,
  layoutCommands,
  moveLayoutAndSay,
  nameOfPath,
  redoAndSay,
  removeLayoutAndSay,
  undoAndSay,
  unwrapLayoutAndSay,
  wrapAndSay,
  wrapCandidates,
} from '@formancy/builder-core'
import type { LayoutCommand } from '@formancy/builder-core'
import type { FormSchema } from '@formancy/spec'
import { FormancyCommandDialog } from './command-dialog.js'
import { FormancyCommandLegend } from './command-legend.js'
import { takeHostOutOfLayout } from './host.js'
import type { BuilderSession, LayoutLocation, LayoutNode, LayoutTreeNode } from './types.js'
import { FormancyLayoutAdd } from './layout-add.js'
import { BuilderTextPipe } from './text.pipe.js'
import { followFocus } from './tree-focus.js'
import { injectBuilderView } from './view.js'

interface Target {
  location: LayoutLocation
  label: string
}

function samePath(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((step, at) => b[at] === step)
}

let nextId = 0

/**
 * The arrangement editor for Angular: rows, columns, sections, codes and fields,
 * by keyboard.
 *
 * A separate pane rather than a mode of the structure tree, for the reason the
 * React one gives: the model answers *what does this form collect* and the
 * arrangement answers *where does it appear*, and a field can be in one without
 * being in the other. One tree showing both would have to pretend those are the
 * same question.
 *
 * What may be added, what a new node looks like, which destinations exist and how
 * each is described, what may be wrapped with what, and every sentence a command
 * produces come from `@formancy/builder-core` — shared with the React pane. This
 * pane used to answer the first of those itself, and its answer had drifted to
 * three containers: it listed the fields the arrangement leaves out and gave no way
 * to place one ([0116](../../../docs/decisions/0116-what-a-builder-says-is-decided-once.md)).
 */
@Component({
  selector: 'formancy-layout-pane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BuilderTextPipe, FormancyCommandDialog, FormancyCommandLegend, FormancyLayoutAdd],
  template: `
    <div data-formancy-part="layout-pane" (keydown)="onPaneKeyDown($event)">
      <div data-formancy-part="tree-guide">
        @if (name() !== undefined) {
          <p [id]="hint" data-formancy-part="tree-hint">{{ 'layout.hint' | builderText: text() }}</p>
        }
        <!-- One polite region for this pane. role="status" already implies
             aria-live="polite"; setting both announces everything twice. -->
        <p role="status" data-formancy-part="layout-status">{{ announcement() }}</p>
      </div>
      @if (name() === undefined) {
        <p data-formancy-part="layout-empty">{{ 'layout.none' | builderText: text() }}</p>
        <button type="button" (click)="addLayout()">
          {{ 'layout.addLayout' | builderText: text() }}
        </button>
      } @else {
        <ul
          #tree
          role="tree"
          [attr.aria-label]="treeName()"
          [attr.aria-describedby]="hint"
          data-formancy-part="layout-tree"
          [attr.tabindex]="count() === 0 ? 0 : -1"
          (keydown)="onKeyDown($event)"
        >
          @for (row of rows(); track row.path.join('.'); let position = $index) {
            <!-- A second route to commands that already work without it. -->
            <li
              #item
              role="treeitem"
              [attr.aria-level]="row.depth + 1"
              [attr.aria-selected]="position === index()"
              data-formancy-part="layout-node"
              [attr.data-kind]="row.node.kind"
              [attr.tabindex]="position === index() ? 0 : -1"
              (focus)="focusedIndex.set(position)"
              (click)="focusedIndex.set(position)"
              draggable="true"
              [attr.data-dragging]="isDragging(row) ? 'true' : null"
              [attr.data-drop]="dropEdgeFor(position)"
              (dragstart)="onDragStart(row, $event)"
              (dragend)="onDragEnd()"
              (dragover)="onDragOver(row, position, $event)"
              (dragleave)="dropTarget.set(null)"
              (drop)="onDrop(row, $event)"
            >
              {{ row.name }}
            </li>
          }
        </ul>

        @if (count() === 0) {
          <p data-formancy-part="layout-empty">
            {{ 'layout.placesNothing' | builderText: text() }}
          </p>
        }

        <button type="button" data-formancy-part="tree-add" (click)="run('add')">{{ 'layout.addTitle' | builderText: text() }}</button>

        @if (unplaced().length > 0) {
          <!-- Named, not hidden. A field the only arrangement leaves out is
               collected by the form and invisible to everyone filling it in, and
               that is exactly the mistake this pane can prevent. -->
          <div data-formancy-part="layout-unplaced">
            <h3>{{ 'layout.unplaced' | builderText: text() }}</h3>
            <ul>
              @for (path of unplaced(); track path) {
                <li>{{ nameOf(path) }}</li>
              }
            </ul>
          </div>
        }

        <!-- A loop of one, which draws the conversation anew each time it is asked. -->
        @for (time of adding() === null ? [] : [adding()]; track time) {
          <formancy-layout-add
            [session]="session()"
            [layout]="name()!"
            (said)="onSaid($event)"
            (closed)="cancelDialog()"
          />
        }
      }

      @if (moving() !== null) {
        <div
          formancyCommandDialog
          [attr.aria-label]="'tree.moveTitle' | builderText: text() : { name: moving()!.name }"
          data-formancy-part="layout-move"
        >
          <ul>
            @for (target of moveTargets(); track targetKey(target)) {
              <li>
                <button type="button" (click)="completeMove(target)">{{ target.label }}</button>
              </li>
            }
          </ul>
          <button type="button" (click)="cancelDialog()">
            {{ 'dialog.cancel' | builderText: text() }}
          </button>
        </div>
      }

      @if (wrapping() !== null) {
        <div
          formancyCommandDialog
          [attr.aria-label]="'layout.wrapTitle' | builderText: text() : { name: wrapping()!.name }"
          data-formancy-part="layout-wrap"
        >
          <p>{{ 'layout.wrapHelp' | builderText: text() : { name: wrapping()!.name } }}</p>
          <ul>
            @for (candidate of wrapChoices(); track candidate.path.join('.')) {
              <li>
                <button type="button" (click)="completeWrap(candidate)">
                  {{ candidate.name }}
                </button>
              </li>
            }
          </ul>
          <button type="button" (click)="cancelDialog()">
            {{ 'dialog.cancel' | builderText: text() }}
          </button>
        </div>
      }

      @if (name() !== undefined) {
        <formancy-command-legend [part]="'layout-keys'" [commands]="commands()" [hasRow]="count() > 0" (run)="run($event)" />
      }
    </div>
  `,
})
export class FormancyLayoutPane {
  readonly session = input.required<BuilderSession>()
  /** Which arrangement to edit. Defaults to the first one the form has. */
  readonly layout = input<string | undefined>(undefined)
  /** The tree's accessible name, before the arrangement's own. The session's words by default. */
  readonly label = input<string | undefined>(undefined)
  /**
   * The node the person is on, as its index path, or `null` when the
   * arrangement is empty. Keyed on the PATH rather than the position: an edit
   * that reorders the arrangement leaves a position pointing at another node.
   */
  readonly selected = output<readonly number[] | null>()

  protected readonly view = injectBuilderView(this.session)
  /** Every word this pane shows, in the language the session was opened in (0114). */
  protected readonly text = computed(() => this.session().text)
  protected readonly commands = computed(() => layoutCommands(this.session()))

  protected readonly focusedIndex = signal(0)
  protected readonly name = computed(() => this.layout() ?? (this.view().document.layouts ?? [])[0]?.name)
  /**
   * The add conversation while it is open, as which time it was asked, so that asking again starts it
   * over. About one arrangement, and gone with it. Its three steps are `FormancyLayoutAdd`'s.
   */
  protected readonly adding = linkedSignal<string | undefined, number | null>({ source: () => this.name(), computation: () => null })
  private times = 0
  /**
   * Gone with the form it was asked of, as the one below is: an item is known by its place, and in
   * another form that place is somebody else's.
   */
  protected readonly moving = linkedSignal<FormSchema, LayoutTreeNode | null>({ source: () => this.view().document, computation: () => null })
  /**
   * The item waiting to be paired into a row.
   *
   * The same two-step shape the move command uses — press the key, then choose
   * from a list — rather than a second idiom to learn. The focused item ends up
   * FIRST in the row, because a rule somebody can state beats an order that
   * depends on document position.
   */
  protected readonly wrapping = linkedSignal<FormSchema, LayoutTreeNode | null>({ source: () => this.view().document, computation: () => null })
  protected readonly dialogOpen = computed(() => this.adding() !== null || this.moving() !== null || this.wrapping() !== null)
  protected readonly announcement = signal('')
  protected readonly hint = `formancy-layout-hint-${String((nextId += 1))}`
  protected readonly dragging = signal<readonly number[] | null>(null)
  protected readonly dropTarget = signal<{ index: number; edge: 'before' | 'after' } | null>(null)

  private readonly tree = viewChild<ElementRef<HTMLElement>>('tree')
  private readonly items = viewChildren<ElementRef<HTMLElement>>('item')
  private listed = ''
  private focusedKey: string | null = null

  protected readonly treeName = computed(() =>
    this.text()('layout.treeName', {
      label: this.label() ?? this.text()('layout.label'),
      name: this.name() ?? '',
    }),
  )
  protected readonly rows = computed((): LayoutTreeNode[] => {
    const name = this.name()
    return name === undefined ? [] : flattenLayout(this.view().document, name, this.text())
  })
  protected readonly count = computed(() => this.rows().length)
  protected readonly index = computed(() => (this.count() === 0 ? 0 : Math.min(this.focusedIndex(), this.count() - 1)))
  protected readonly focused = computed((): LayoutTreeNode | undefined => this.rows()[this.index()])
  protected readonly selectedPath = computed((): string | null => {
    const node = this.focused()
    return node === undefined ? null : node.path.join('.')
  })
  protected readonly unplaced = computed((): string[] => {
    const name = this.name()
    // Read through the view so it follows the document, not through the session
    // directly — which would be a value nothing tells this component to refresh.
    void this.view()
    return name === undefined ? [] : this.session().unplacedFields(name)
  })
  protected readonly moveTargets = computed((): Target[] => {
    const node = this.moving()
    return node === null ? [] : this.targetsFor(node.path)
  })
  protected readonly wrapChoices = computed((): LayoutTreeNode[] => {
    const subject = this.wrapping()
    return subject === null ? [] : wrapCandidates(this.rows(), subject)
  })

  private readonly settle = followFocus({ tree: this.tree, rows: this.items, index: this.index, dialogOpen: this.dialogOpen })

  constructor() {
    takeHostOutOfLayout()
    // Keep focus on the NODE across an edit, not on the number. Guarded on the
    // list changing, and the position read and written inside `untracked`: an
    // Angular effect that reads the signal it writes is a cycle, and Angular
    // answers one by not scheduling any further change detection — silently
    // ([0091](../../../docs/decisions/0091-a-second-builder-is-a-binding.md)).
    effect(() => {
      const rows = this.rows()
      untracked(() => {
        // By what each is and not by where: after a move, the place is another item's.
        const keys = layoutRowKeys(rows)
        const listing = keys.join('|')
        if (listing === this.listed) return
        this.listed = listing
        const at = this.focusedKey === null ? -1 : keys.indexOf(this.focusedKey)
        if (at !== -1 && at !== this.focusedIndex()) this.focusedIndex.set(at)
      })
    })

    // After the one above, which reads what this wrote before the edit.
    effect(() => {
      const key = layoutRowKeys(this.rows())[this.index()] ?? null
      untracked(() => (this.focusedKey = key))
    })

    effect(() => {
      const path = this.selectedPath()
      untracked(() => {
        this.selected.emit(path === null ? null : path.split('.').map(Number))
      })
    })
  }

  protected isDragging(row: LayoutTreeNode): boolean {
    const from = this.dragging()
    return from !== null && samePath(from, row.path)
  }

  protected dropEdgeFor(position: number): string | null {
    const target = this.dropTarget()
    return target?.index === position ? target.edge : null
  }

  protected onDragStart(row: LayoutTreeNode, event: DragEvent): void {
    this.dragging.set(row.path)
    if (event.dataTransfer === null) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', row.path.join('.'))
  }

  protected onDragEnd(): void {
    this.dragging.set(null)
    this.dropTarget.set(null)
  }

  protected onDragOver(row: LayoutTreeNode, position: number, event: DragEvent): void {
    const from = this.dragging()
    const name = this.name()
    if (from === null || name === undefined) return
    const edge = edgeOf(event)
    // Only a legal drop shows an indicator and accepts one: an indicator over an
    // illegal target promises a move that will not happen.
    if (layoutDropLocation(this.view().document, name, from, row.path, edge) === undefined) {
      this.dropTarget.set(null)
      return
    }
    event.preventDefault()
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move'
    this.dropTarget.set({ index: position, edge })
  }

  protected onDrop(row: LayoutTreeNode, event: DragEvent): void {
    event.preventDefault()
    const from = this.dragging()
    const name = this.name()
    this.dragging.set(null)
    this.dropTarget.set(null)
    if (from === null || name === undefined) return

    const location = layoutDropLocation(this.view().document, name, from, row.path, edgeOf(event))
    if (location === undefined) return

    // Naming what moved, which "Moved." did not.
    // And the one that moved is the one that is meant next, by a key as well.
    const rows = this.rows()
    this.focusedKey = layoutRowKeys(rows)[rows.findIndex(({ path }) => samePath(path, from))] ?? null
    this.announcement.set(dropLayoutAndSay(this.session(), { layout: name, path: from }, location))
    this.settle()
  }

  protected nameOf(path: string): string {
    return nameOfPath(this.view().document, path)
  }

  protected targetKey(target: Target): string {
    return `${target.location.parent.join('.')}:${String(target.location.index)}`
  }

  /** One command, from its key or from its button (0289). */
  protected run(command: LayoutCommand): void {
    // About the item somebody is on, and an arrangement that places nothing has none: said by the
    // button already.
    if (this.focused() === undefined && isAboutARow(command)) return
    // One question at a time, and the last one asked is the one that is meant.
    this.closeDialogs()
    this.settle()
    switch (command) {
      case 'add':
        this.times += 1
        this.adding.set(this.times)
        return
      case 'undo':
        this.announcement.set(undoAndSay(this.session()))
        return
      case 'redo':
        this.announcement.set(redoAndSay(this.session()))
        return
      default: {
        const name = this.name()
        const focused = this.focused()
        if (focused !== undefined && name !== undefined) this.runOn(focused, name, command)
      }
    }
  }

  private runOn(focused: LayoutTreeNode, name: string, command: Exclude<LayoutCommand, 'add' | 'undo' | 'redo'>): void {
    switch (command) {
      case 'move':
        // An empty palette is a real answer — the only row in a layout has
        // nowhere else to be — and saying so beats opening an empty dialog.
        if (this.targetsFor(focused.path).length === 0) this.announcement.set(this.text()('said.nowhereToMove', { name: focused.name }))
        else this.moving.set(focused)
        return
      case 'wrap':
        if (wrapCandidates(this.rows(), focused).length === 0) this.announcement.set(this.text()('said.nothingBeside', { name: focused.name }))
        else this.wrapping.set(focused)
        return
      case 'unwrap':
        this.announcement.set(unwrapLayoutAndSay(this.session(), { layout: name, path: focused.path }))
        return
      case 'remove':
        // Said plainly by builder-core: the field is still collected, it only has
        // no place in this arrangement. Anything else reads as a deletion.
        // By its number from here on: a second one that is the same in everything would be taken for it.
        this.focusedKey = null
        this.announcement.set(removeLayoutAndSay(this.session(), { layout: name, path: focused.path }))
        return
    }
  }

  protected onKeyDown(event: KeyboardEvent): void {
    // Let the browser have its own shortcuts. Undo and redo are the pane's, below.
    if (event.altKey || event.metaKey || event.ctrlKey) return

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        this.focusedIndex.set(Math.max(0, Math.min(this.index() + 1, this.count() - 1)))
        return
      case 'ArrowUp':
        event.preventDefault()
        this.focusedIndex.set(Math.max(this.index() - 1, 0))
        return
      case 'Home':
        event.preventDefault()
        this.focusedIndex.set(0)
        return
      case 'End':
        event.preventDefault()
        this.focusedIndex.set(Math.max(0, this.count() - 1))
        return
      default:
        break
    }

    const command = layoutCommandFor(event.key)
    // A command about an item is nobody's key where there is none.
    if (command === undefined || (this.focused() === undefined && isAboutARow(command))) return
    event.preventDefault()
    this.run(command)
  }

  /**
   * What is heard wherever in the pane the focus is: the way out of a dialog, and undo and redo.
   *
   * On the pane rather than on the document, so it cannot swallow a key from anything else on the
   * page.
   */
  protected onPaneKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.dialogOpen()) {
      event.preventDefault()
      // Not the host's dialog as well, where the builder stands in one.
      event.stopPropagation()
      this.cancelDialog()
      return
    }
    if (!event.ctrlKey || event.altKey || event.metaKey) return
    const command = historyCommandFor(event.key)
    if (command === undefined) return
    event.preventDefault()
    this.run(command)
  }

  protected onSaid(said: string): void {
    this.announcement.set(said)
    this.settle()
  }

  protected addLayout(): void {
    this.announcement.set(addLayoutAndSay(this.session()))
    this.settle()
  }

  protected completeMove(target: Target): void {
    const node = this.moving()
    const name = this.name()
    this.moving.set(null)
    if (node === null || name === undefined) return
    this.announcement.set(moveLayoutAndSay(this.session(), { layout: name, path: node.path }, target))
    this.settle()
  }

  protected completeWrap(partner: LayoutTreeNode): void {
    const subject = this.wrapping()
    const name = this.name()
    this.wrapping.set(null)
    if (subject === null || name === undefined) return
    // The focused item first, so the order is the one the person chose rather
    // than the one the document happened to have.
    this.announcement.set(wrapAndSay(this.session(), name, subject.path, partner.path))
    this.settle()
  }

  protected cancelDialog(): void {
    this.closeDialogs()
    this.settle()
  }

  private closeDialogs(): void {
    this.adding.set(null)
    this.moving.set(null)
    this.wrapping.set(null)
  }

  private targetsFor(what: LayoutNode | readonly number[]): Target[] {
    const name = this.name()
    if (name === undefined) return []
    const from = Array.isArray(what) ? (what as readonly number[]) : undefined
    return this.session()
      .validLayoutTargets(name, what)
      .map((location) => ({
        location,
        label: describeLayoutTarget(this.view().document, location, from, this.text()),
      }))
  }
}

/** Which half of the row the pointer is over. */
function edgeOf(event: DragEvent): 'before' | 'after' {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return event.clientY < box.top + box.height / 2 ? 'before' : 'after'
}
