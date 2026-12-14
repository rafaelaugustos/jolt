import { bindValues, checkTarget, type BoundValues } from '../bindings.js'
import type { Host } from '../context.js'
import type { CoreState } from '../core.js'
import type { WebRuntime } from '../runtime.js'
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
import type { WebBindings } from '../value.js'
import { engineValues, register, type ValueHost } from '../value-host.js'
import { scrollSource } from './scroll.js'
import { installValues } from '../value-system.js'

type Link = WebScrollLink & { owns(): boolean }

const registries = new WeakMap<CoreState, Map<HTMLElement, Set<Link>>>()

/** Links by target: the engine's once it attaches, the core's before. */
function linksOf(host: Host) {
  if (host.engine) return host.engine.scrollLinks
  const core = host.core!
  let links = registries.get(core)
  if (!links) {
    const created = (links = new Map<HTMLElement, Set<Link>>())
    registries.set(core, created)
    const release = (target: HTMLElement) => {
      for (const link of [...(created.get(target) ?? [])]) link.dispose()
    }
    core.releases.add(release)
    ;(core.moves ??= new Set()).add((engine) => {
      for (const [target, set] of created)
        engine.scrollLinks.set(
          target,
          new Set([...(engine.scrollLinks.get(target) ?? []), ...set]),
        )
      created.clear()
      core.releases.delete(release)
    })
  }
  return links
}

export function createScrollLinked(
  values: ValueHost,
  host: Host,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink {
  checkTarget(host, target)
  const elementRange =
    options?.range && !Array.isArray(options.range)
      ? new ElementScrollRange(
          values.document,
          source,
          scrollAxis({ axis: options.axis }),
          options.range as WebElementScrollRange,
          values.share.scheduler,
        )
      : undefined
  if (elementRange && target.contains((options.range as WebElementScrollRange).element))
    throw new TypeError(
      'Use a separate layout anchor for element scroll ranges; animate its child or a sibling.',
    )
  const plan = scrollPlan(frames, options, elementRange?.measure())
  const scroll = scrollSource(values, host, source, plan.axis)
  const nodes = new Set<ScrollLinkedNode>()
  let binding: BoundValues
  try {
    const bindings: WebBindings = {}
    for (const [property, entry] of plan.plans) {
      const node: ScrollLinkedNode = new ScrollLinkedNode(
        scroll,
        property,
        plan.range,
        entry.points,
        plan.native,
        entry.input,
        entry.output,
        () => values.reduced(),
        values.report,
        () => values.share.values.delete(node),
      )
      nodes.add(node)
      bindings[property] = register(values, node, node.readableHandle()) as never
    }
    binding = bindValues(host, target, bindings)
  } catch (error) {
    elementRange?.dispose()
    for (const node of nodes) node.dispose()
    scroll.dispose()
    throw error
  }
  let ended = false
  const link: Link = {
    owns: () => !ended && target.isConnected && binding.some(),
    get execution() {
      if (!link.owns()) {
        link.dispose()
        return 'released'
      }
      return binding.path() === 'scroll-timeline' ? 'scroll-timeline' : 'scheduler'
    },
    refresh: () => {
      if (ended) return
      scroll.refresh()
      if (ended || scroll.disposed) return
      const range = elementRange?.measure()
      if (range) for (const node of nodes) node.setRange(range)
      binding.rebuild()
    },
    dispose: () => {
      if (ended) return
      ended = true
      elementRange?.dispose()
      const links = linksOf(host)
      links.get(target)?.delete(link)
      if (!links.get(target)?.size) links.delete(target)
      binding.dispose()
      for (const node of nodes) node.dispose()
      scroll.dispose()
    },
  }
  const links = linksOf(host)
  links.set(target, (links.get(target) ?? new Set()).add(link))
  binding.watch(() => {
    if (!link.owns()) link.dispose()
  })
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
        binding.rebuild()
      },
      (error) => {
        link.dispose()
        values.report(error)
      },
    )
  } catch (error) {
    link.dispose()
    throw error
  }
  return link
}

export function scrollLinked(
  runtime: WebRuntime,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink {
  runtime.assert()
  installValues(runtime)
  return createScrollLinked(
    engineValues(runtime),
    { engine: runtime },
    source,
    target,
    frames,
    options,
  )
}
