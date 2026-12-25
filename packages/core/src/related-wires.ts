/*
 * Which wires a write reaches. Its own module rather than `path.ts`, which every entry of the package
 * loads in a chunk they share: this is the engine's alone, and compressed beside the engine it costs
 * nothing, where in the shared chunk it measured 0.065 kB more.
 */
/**
 * The wires among `nodes` whose value a write at `written` may change: the wire written, everything
 * under it and everything above it, each named once. A separator must follow a shared start, so a
 * write to `stay` reaches `stay.board` and not `stayed`; the root's wire, `''`, reaches every node.
 *
 * By looking each up, and not by comparing each of the one with each of the other: a list's rules write
 * in every row of it, and the comparisons grow with the square of the rows.
 */
export function relatedWires(nodes: Iterable<{ readonly wire: string }>, written: ReadonlySet<string>): string[] {
  const above = new Set([...written].flatMap(lineage))
  return Array.from(nodes, ({ wire }) => wire).filter((wire) => written.has('') || above.has(wire) || lineage(wire).some((each) => written.has(each)))
}

/** A wire and each it lies in: `rows[0].a`, `rows` and `rows[0]`. */
const lineage = (wire: string): string[] => [wire, ...Array.from(wire.matchAll(/[.[]/g), ({ index }) => wire.slice(0, index))]
