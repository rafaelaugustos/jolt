import type { WebRuntime } from '../runtime.js'
import {
  type WebScrollSource,
  ScrollValueNode,
  ScrollLinkedNode,
  nativeScrollBinding,
} from '../scroll.js'

export const scrollSystem = {
  binding: nativeScrollBinding,
  linked: (source: object) => source instanceof ScrollLinkedNode,
}
export type ScrollSystem = typeof scrollSystem

export function scrollNode(
  runtime: WebRuntime,
  source: WebScrollSource,
  axis: 'x' | 'y' = 'y',
) {
  runtime.scrollOps ??= scrollSystem
  const node = new ScrollValueNode(
    runtime.document,
    source,
    axis,
    runtime.scheduler,
    runtime.report,
    () => {
      runtime.values.delete(node)
      runtime.scrollSources.delete(node)
      runtime.observe()
    },
  )
  runtime.scrollSources.add(node)
  runtime.values.add(node)
  runtime.observe()
  return node
}
