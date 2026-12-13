import { valueHandle, bind } from './values.js'
import { type WebRuntime, clone } from '../runtime.js'
import { ElementScrollRange, type WebElementScrollRange } from '../scroll-range.js'
import {
  type WebScrollSource,
  scrollAxis,
  type WebScrollKeyframes,
  type WebScrollOptions,
  type WebScrollLink,
  scrollPlan,
  ScrollLinkedNode,
} from '../scroll.js'
import type { WebBinding, WebBindings } from '../value.js'
import { scrollNode } from './scroll.js'

export function scrollLinked(
  runtime: WebRuntime,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink {
  runtime.assert()
  runtime.targets(target)
  const elementRange =
    options?.range && !Array.isArray(options.range)
      ? new ElementScrollRange(
          runtime.document,
          source,
          scrollAxis({ axis: options.axis }),
          options.range as WebElementScrollRange,
          runtime.scheduler,
        )
      : undefined
  if (elementRange && target.contains((options.range as WebElementScrollRange).element))
    throw new TypeError(
      'Use a separate layout anchor for element scroll ranges; animate its child or a sibling.',
    )
  const plan = scrollPlan(frames, options, elementRange?.measure())
  const scroll = scrollNode(runtime, source, plan.axis)
  const nodes = new Set<ScrollLinkedNode>()
  let binding: WebBinding | undefined
  try {
    const values: WebBindings = {}
    for (const [property, entry] of plan.plans) {
      const node = new ScrollLinkedNode(
        scroll,
        property,
        plan.range,
        entry.points,
        plan.native,
        entry.input,
        entry.output,
        () => runtime.reduced(),
        runtime.report,
        () => runtime.values.delete(node),
      )
      nodes.add(node)
      values[property] = valueHandle(runtime, node, node.readableHandle())
    }
    binding = bind(runtime, target, values)
  } catch (error) {
    elementRange?.dispose()
    for (const node of nodes) node.dispose()
    scroll.dispose()
    throw error
  }
  const surface = runtime.surfaces.get(target)!
  let ended = false
  const link: WebScrollLink & { owns(): boolean } = {
    owns: () =>
      !ended &&
      !surface.disposed &&
      [...surface.state.bindings.values()].some((b) =>
        nodes.has(b.source as ScrollLinkedNode),
      ),
    get execution() {
      return link.owns()
        ? surface.path === 'scroll-timeline'
          ? 'scroll-timeline'
          : 'scheduler'
        : 'released'
    },
    refresh: () => {
      if (ended) return
      scroll.refresh()
      if (ended || scroll.disposed) return
      const range = elementRange?.measure()
      if (range) for (const node of nodes) node.setRange(range)
      surface.refreshGeometry()
      runtime.transaction(new Map([[surface, clone(surface.state)]]), runtime.now())
    },
    dispose: () => {
      if (ended) return
      ended = true
      elementRange?.dispose()
      const links = runtime.scrollLinks.get(target)
      links?.delete(link)
      if (!links?.size) runtime.scrollLinks.delete(target)
      binding?.dispose()
      for (const node of nodes) node.dispose()
      scroll.dispose()
    },
  }
  const links = runtime.scrollLinks.get(target) ?? new Set()
  links.add(link)
  runtime.scrollLinks.set(target, links)
  scroll.onDispose(link.dispose)
  try {
    elementRange?.observe(
      (range) => {
        if (ended) return
        if (!link.owns()) {
          link.dispose()
          return
        }
        if (
          [...nodes].every(
            (node) => node.range[0] === range[0] && node.range[1] === range[1],
          )
        )
          return
        scroll.refresh()
        for (const node of nodes) node.setRange(range)
        surface.refreshGeometry()
        runtime.transaction(new Map([[surface, clone(surface.state)]]), runtime.now())
      },
      (error) => {
        link.dispose()
        runtime.report(error)
      },
    )
  } catch (error) {
    link.dispose()
    throw error
  }
  return link
}
