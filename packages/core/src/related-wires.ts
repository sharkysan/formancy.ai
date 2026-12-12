/*
 * Which wires a write reaches. Its own module rather than `path.ts`, which every entry of the package
 * loads in a chunk they share: this is the engine's alone, and compressed beside the engine it costs
 * nothing, where in the shared chunk it measured 0.065 kB more.
 */
/**
 * The wires among `nodes` whose value a write at `written` may change: the wire written, everything
 * under it and everything above it, each named once. A separator must follow a shared start, so a
 * write to `stay` reaches `stay.board` and not `stayed`; the root's wire, `''`, reaches every node.
 */
export function relatedWires(nodes: Iterable<{ readonly wire: string }>, written: ReadonlySet<string>): string[] {
  const related: string[] = []
  for (const { wire: node } of nodes) {
    for (const wire of written) {
      if (
        wire === '' ||
        node === wire ||
        node.startsWith(`${wire}.`) ||
        node.startsWith(`${wire}[`) ||
        wire.startsWith(`${node}.`) ||
        wire.startsWith(`${node}[`)
      ) {
        related.push(node)
        break
      }
    }
  }
  return related
}
