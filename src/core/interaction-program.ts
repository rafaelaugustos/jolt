import type { CompiledInteraction } from './interaction-graph.js'

/** Output of a static interaction call. Only native slow motion needs spring offsets. */
export interface PackedGraph {
  compiled: CompiledInteraction
  springs?: readonly number[]
}

/** Metadata is read-only. A native clock change only needs its own numeric buffer. */
export function scaledProgram({ compiled, springs }: PackedGraph, scale: number) {
  if (scale === 1 || !springs?.length) return compiled
  const packed = compiled.packed.slice()
  for (const i of springs) {
    packed[i] = packed[i]! / (scale * scale)
    packed[i + 1] = packed[i + 1]! / scale
  }
  return { ...compiled, packed }
}
