import { playScrollBinding } from '../scroll-binding.js'
import type { Host } from '../context.js'
import type { CoreState } from '../core.js'
import type { WebRuntime } from '../runtime.js'
import {
  type WebScrollSource,
  ScrollValueNode,
  ScrollLinkedNode,
  nativeScrollBinding,
} from '../scroll.js'
import type { ValueHost } from '../value-host.js'

export const scrollSystem = {
  binding: nativeScrollBinding,
  play: playScrollBinding,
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

const sources = new WeakMap<CoreState, Set<ScrollValueNode>>()

function sourcesOf(core: CoreState) {
  let set = sources.get(core)
  if (!set) {
    const created = (set = new Set())
    sources.set(core, created)
    ;(core.moves ??= new Set()).add((engine) => {
      for (const node of created) engine.scrollSources.add(node)
      created.clear()
      engine.observe()
    })
  }
  return set
}

/** A scroll offset value on the core, or on the engine once a feature brought it in. */
export function scrollSource(
  values: ValueHost,
  host: Host,
  source: WebScrollSource,
  axis: 'x' | 'y' = 'y',
) {
  if (host.engine) return scrollNode(host.engine, source, axis)
  const core = host.core!
  core.scrollOps ??= scrollSystem
  const { share } = values
  const created = sourcesOf(core)
  const node: ScrollValueNode = new ScrollValueNode(
    core.document,
    source,
    axis,
    share.scheduler,
    values.report,
    () => {
      share.values.delete(node)
      created.delete(node)
      if (host.engine) {
        host.engine.scrollSources.delete(node)
        host.engine.observe()
      }
    },
  )
  created.add(node)
  share.values.add(node)
  return node
}
