import { childNodes, isCelNode } from './ast.js'
import type { CelNode, ExpressionAst } from './ast.js'
import { ExpressionError } from './errors.js'
import { parse } from './parse.js'
import type { ParsedExpression } from './parse.js'
import type { RewriteOutcome } from './rewrite.js'

/**
 * The reads whose path is not written out: a list's column through the list, `items.exists(i, i.qty > 0.0)` or `items[0].qty`, an answer of what an expression gives,
 * `dyn(address).city`, and one that is asked for by its name, `"city" in address` (0322).
 *
 * Apart from `chains.ts`, which answers what an expression depends on and reads only what stands there: the engine orders by that, and to depend on `items` is right for each of
 * these. This one asks where in the model a value comes from, for whoever changes the model, and follows it through what the language can do with a list. Paths are written as the
 * model writes them, `items[].qty`, whichever row is meant.
 */

/**
 * Where a value is from: a place of the model, a list whose elements are from somewhere, a map the expression wrote, or one of several, where that hangs on the answers. `unnamed` are the members whose name is worked out. `made` is any
 * other value the expression made, which has no members, and `nothing` is what may stand for any of them, an empty list or `null`.
 */
type Origin =
  | { readonly place: string; readonly by?: Selection }
  | { readonly of: Origin }
  | { readonly members: ReadonlyMap<string, Origin>; readonly unnamed: readonly Origin[] }
  | { readonly among: readonly Origin[] }
  | 'made'
  | 'nothing'

/** A member of a value whose place is known. */
interface Selection {
  readonly path: string
  /** The place it is selected from. */
  readonly from: string
  /** What names the member in the source: the key after a dot, the brackets with it, or the word in `"city" in address`. */
  readonly start: number
  readonly end: number
  readonly how: 'dot' | 'brackets' | 'word'
  /** Whether the path is not one that stands there. */
  readonly through: boolean
  /** The selection it is made of, where that stands right before it. */
  readonly before: Selection | undefined
}

interface Reads {
  readonly selections: Selection[]
  /** The places of which a member is read by a name that is worked out, or each by its name in turn. */
  readonly byAnyName: Set<string>
  /** Where a member is read that is, or may be, one of a map the expression wrote: what it has there is its own, whatever the form calls it. */
  readonly ofItsOwn: Set<number>
}

type Scope = ReadonlyMap<string, Origin>

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

/** The macros that name a row, `list.exists(row, …)`. `map` with three arguments has a condition in the middle. */
const OVER_A_LIST: ReadonlySet<string> = new Set(['all', 'exists', 'exists_one', 'filter', 'map'])

/**
 * Rewrites every read of `from` that `rewritePath` does not see into one of `to`, both as the model writes a path: `items[].qty`.
 *
 * It splices the source and checks what comes of it, as `rewritePath` does and for its reasons. **What it cannot follow it refuses**, where it could be the path that moves: a member of
 * that name, of a value that may be a row of that list and may be of another, or a name that is worked out. Left as it is, such a rule would read what is no longer there, and nobody would be told.
 */
export function rewriteReadsThrough(source: string, from: string, to: string): RewriteOutcome {
  const parsed = parse(source)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  const reads = readsOf(parsed.ast, source)

  const cannotFollow = (why: string): RewriteOutcome => ({
    ok: false,
    error: new ExpressionError({
      kind: 'policy',
      code: 'rewrite_cannot_follow',
      message: `"${from}" is read here in a way that cannot be followed to "${to}": ${why}`,
      source,
      hint: 'Write the read out, or change the expression by hand.',
    }),
  })

  const member = from.slice(from.lastIndexOf('.') + 1)
  // Of a list a row is taken by its number, and `items[].qty` is in `items` as in one. Of anything else it is a name, and it may be that of what moves, or of what that is in.
  const open = [...reads.byAnyName].find((place) => from.startsWith(`${place}.`))
  if (open !== undefined) return cannotFollow(`what is read of "${open}" is named by what the expression works out.`)
  const splices = new Map<number, { start: number; end: number; text: string }>()
  for (const selection of reads.selections) {
    if (selection.path !== from || !selection.through) continue
    if (reads.ofItsOwn.has(selection.end) || reads.selections.some((other) => other.end === selection.end && other.path !== from)) {
      return cannotFollow(`"${member}" may be read of something else there as well.`)
    }
    // The nearest place both paths go through, and from there on the other one: `i.dims.w` that becomes `i.w` is changed from `dims` on.
    let first: Selection | undefined = selection
    while (first !== undefined && !to.startsWith(`${first.from}.`)) first = first.before
    if (first === undefined) return cannotFollow(`it is no longer in "${selection.from}", which is what is read there.`)
    const rest = to.slice(first.from.length + 1)
    if (selection.how === 'word' && !IDENTIFIER.test(rest)) {
      return cannotFollow(`"${member}" is asked for by its name in "${selection.from}", and there it is no longer.`)
    }
    splices.set(selection.end, { start: first.start, end: selection.end, text: { dot: rest, brackets: `.${rest}`, word: JSON.stringify(rest) }[first.how] })
  }
  if (splices.size === 0) return { ok: true, source, changed: false }

  let rewritten = source
  // Right to left, so that what is still to be spliced stands where it stood.
  for (const { start, end, text } of [...splices.values()].sort((a, b) => b.start - a.start)) {
    rewritten = rewritten.slice(0, start) + text + rewritten.slice(end)
  }

  // Each read by itself and not each path once: of two reads of one path, one can be lost and the other hide it.
  const after = parse(rewritten)
  const moved = (path: string): string => (path === from || isWithin(path, from) ? `${to}${path.slice(from.length)}` : path)
  const intended = leavesOf(reads).map(moved).sort().join('\n')
  if (!after.ok || leavesOf(readsOf(after.ast, rewritten)).sort().join('\n') !== intended) return cannotFollow('what comes of it does not say the same.')
  return { ok: true, source: rewritten, changed: true }
}

/** What an expression reads by a path that does not stand there, each once and as the model writes it: `items[].qty`. Nothing for one that does not parse. */
export function pathsReadThrough(source: string): readonly string[] {
  const parsed = parse(source)
  if (!parsed.ok) return []
  const reads = readsOf(parsed.ast, source)
  return [...new Set(leavesOf(reads, ({ through }) => through))].sort()
}

/** The paths that are read and not only gone through. */
function leavesOf({ selections }: Reads, which: (selection: Selection) => boolean = () => true): string[] {
  const goneThrough = new Set(selections.map(({ before }) => before))
  return selections.filter((selection) => !goneThrough.has(selection) && which(selection)).map(({ path }) => path)
}

const isWithin = (path: string, place: string): boolean => path.startsWith(`${place}.`) || path.startsWith(`${place}[`)

function readsOf(ast: ExpressionAst, source: string): Reads {
  const reads: Reads = { selections: [], byAnyName: new Set(), ofItsOwn: new Set() }

  /** What a macro goes through: the rows of a list, and of a map its names. */
  const elementOf = (list: Origin): Origin => {
    if (typeof list !== 'object' || 'members' in list) return 'made'
    if ('among' in list) return among(list.among.map(elementOf))
    return 'of' in list ? list.of : { place: `${list.place}[]` }
  }

  /** What is taken out by a number or by a name that is worked out: a row, or any member of a map the expression wrote. */
  const oneOf = (of: Origin): Origin => {
    if (typeof of !== 'object' || !('members' in of || 'among' in of)) return elementOf(of)
    return orMade(among('among' in of ? of.among.map(oneOf) : [...of.members.values(), ...of.unnamed]))
  }

  const select = (of: Origin, key: string, named: Pick<Selection, 'start' | 'end' | 'how' | 'through'>): Origin => {
    if (typeof of !== 'object' || 'of' in of) return 'made'
    if ('among' in of) return among(of.among.map((one) => select(one, key, named)))
    if ('members' in of) {
      reads.ofItsOwn.add(named.end)
      return orMade(among([...(of.members.has(key) ? [of.members.get(key)!] : []), ...of.unnamed]))
    }
    const path = IDENTIFIER.test(key) ? `${of.place}.${key}` : `${of.place}[${JSON.stringify(key)}]`
    const selection: Selection = { ...named, path, from: of.place, through: named.through || of.place.includes('[]'), before: of.by }
    reads.selections.push(selection)
    return { place: path, by: selection }
  }

  /** A member is read of it by a name that does not stand there: the number of a row, as far as anybody can tell, or the name of an answer. */
  const byAnyName = (of: Origin): void => {
    if (typeof of !== 'object') return
    if ('among' in of) of.among.forEach(byAnyName)
    else if ('place' in of) reads.byAnyName.add(of.place)
  }

  /** Walks `node` once, notes what it reads and says where its value is from. */
  function read(node: CelNode, scope: Scope): Origin {
    switch (node.op) {
      case 'value':
        return node.args === null ? 'nothing' : 'made'
      case 'id': {
        const name = node.args as string
        return scope.get(name) ?? { place: name }
      }
      case '.': {
        const [of, key] = node.args as [CelNode, string]
        // The span of a selection ends with its key.
        return select(read(of, scope), key, { start: node.end - key.length, end: node.end, how: 'dot', through: !standsThere(of, scope) })
      }
      case '[]': {
        const [of, index] = node.args as [CelNode, CelNode]
        const origin = read(of, scope)
        if (index.op !== 'value') byAnyName(origin)
        else if (typeof index.args === 'string') {
          const start = source.lastIndexOf('[', index.start)
          return select(origin, index.args, { start, end: node.end, how: 'brackets', through: !standsThere(of, scope) })
        }
        read(index, scope)
        return oneOf(origin)
      }
      case 'in': {
        const [key, of] = node.args as [CelNode, CelNode]
        const origin = read(of, scope)
        if (key.op === 'value' && typeof key.args === 'string') select(origin, key.args, { start: key.start, end: key.end, how: 'word', through: true })
        else {
          byAnyName(origin)
          read(key, scope)
        }
        return 'made'
      }
      case '?:': {
        const [condition, yes, no] = node.args as [CelNode, CelNode, CelNode]
        read(condition, scope)
        return among([read(yes, scope), read(no, scope)])
      }
      case '+': {
        const [left, right] = node.args as [CelNode, CelNode]
        return among([read(left, scope), read(right, scope)])
      }
      case 'list': {
        const elements = childNodes(node).map((child) => read(child, scope))
        return elements.length === 0 ? 'nothing' : { of: among(elements) }
      }
      case 'map': {
        const [members, unnamed] = [new Map<string, Origin>(), [] as Origin[]]
        for (const [key, value] of node.args as Array<[CelNode, CelNode]>) {
          read(key, scope)
          const origin = apart(read(value, scope))
          if (key.op === 'value' && typeof key.args === 'string') members.set(key.args, origin)
          else unnamed.push(origin)
        }
        return { members, unnamed }
      }
      case 'call': {
        const [name, handed] = node.args as [string, CelNode[]]
        const origins = handed.map((child) => read(child, scope))
        // None of the others gives back what it was handed, nor a part of it.
        return name === 'dyn' ? apart(origins[0] ?? 'made') : 'made'
      }
      case 'rcall':
        return readMethod(node.args as [string, CelNode, CelNode[]], scope)
      default:
        for (const child of childNodes(node)) read(child, scope)
        return 'made'
    }
  }

  function readMethod([name, receiver, handed]: [string, CelNode, CelNode[]], scope: Scope): Origin {
    const named = handed[0]?.op === 'id' ? (handed[0].args as string) : undefined

    // No rule may call it (`kinds.ts`); an expression of another host may.
    if (name === 'bind' && handed.length === 3 && named !== undefined) {
      const value = apart(read(handed[1]!, scope))
      return apart(read(handed[2]!, new Map(scope).set(named, value)))
    }
    if (OVER_A_LIST.has(name) && handed.length >= 2 && named !== undefined) {
      const list = read(receiver, scope)
      // Of a group or a row it goes through the names of what is in it.
      byAnyName(list)
      const inner = new Map(scope).set(named, elementOf(list))
      const said = handed.slice(1).map((child) => read(child, inner))
      return name === 'filter' ? apart(list) : name === 'map' ? { of: apart(said.at(-1)!) } : 'made'
    }
    if (isCelNode(receiver)) read(receiver, scope)
    for (const child of handed) read(child, scope)
    return 'made'
  }

  read((ast as ParsedExpression).node, new Map())
  return reads
}

/** Whether the path of what is selected from a node stands there, as `chains.ts` reads one: names of the form, keys after a dot and what is written in brackets. */
function standsThere(node: CelNode, scope: Scope): boolean {
  if (node.op === 'id') return !scope.has(node.args as string)
  if (node.op !== '.' && node.op !== '[]') return false
  const [of, key] = node.args as [CelNode, CelNode | string]
  return (typeof key === 'string' || key.op === 'value') && standsThere(of, scope)
}

/** The value without where it stood: what is selected from it stands somewhere else, and nothing between the two may be touched. */
function apart(origin: Origin): Origin {
  if (typeof origin !== 'object' || 'of' in origin || 'members' in origin) return origin
  return 'among' in origin ? { among: origin.among.map(apart) } : { place: origin.place }
}

/** What one of several values is from: each place there is, once. */
function among(origins: readonly Origin[]): Origin {
  const all = origins
    .filter((origin) => origin !== 'nothing')
    .flatMap((origin) => (typeof origin === 'object' && 'among' in origin ? origin.among : [apart(origin)]))
  const each = all.filter((origin, index) => all.findIndex((other) => isSame(origin, other)) === index)
  return each.length > 1 ? { among: each } : (each[0] ?? 'nothing')
}

/** A value that is from nowhere is one the expression made. */
const orMade = (origin: Origin): Origin => (origin === 'nothing' ? 'made' : origin)

function isSame(a: Origin, b: Origin): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object') return false
  if ('place' in a && 'place' in b) return a.place === b.place
  return 'of' in a && 'of' in b && isSame(a.of, b.of)
}
