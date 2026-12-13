import { gestures } from './gestures.js'
import { prepareArrival, delayPlans } from '../arrival.js'
import { type WebRuntime, clone } from '../runtime.js'
import { type WebScrollHeaderOptions, createScrollHeader } from '../scroll-header.js'
import { ElementScrollRange, type WebElementScrollRange } from '../scroll-range.js'
import {
  type WebScrollSource,
  ScrollValueNode,
  type WebScrollValueOptions,
  type WebScrollValue,
  scrollAxis,
  type WebScrollKeyframes,
  type WebScrollOptions,
  type WebScrollLink,
  scrollPlan,
  ScrollLinkedNode,
  nativeScrollBinding,
} from '../scroll.js'
import type { WebBinding, WebBindings } from '../value.js'
import {
  type WebViewportOptions,
  type WebViewportEntrance,
  createViewportEntrance,
} from '../viewport.js'
import { interactionHost } from './hosts.js'
import { valueHandle, bind, motionValue, bindInLayer } from './values.js'

export function viewportEnter(
  runtime: WebRuntime,
  target: HTMLElement | readonly HTMLElement[],
  options: WebViewportOptions = {},
): WebViewportEntrance {
  runtime.assert()
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected viewport options.')
  const targets = runtime.targets(target)
  const frames = options.keyframes ?? 'fadeInUp'
  const { plans, stagger } = prepareArrival(frames, options.transition, runtime.presets)
  let controller: WebViewportEntrance | undefined
  controller = createViewportEntrance(targets, options, {
    document: runtime.document,
    alive: () => !runtime.disposed,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    stagger,
    play: (index, delay) =>
      runtime.play(targets[index]!, frames, undefined, undefined, [
        delayPlans(plans, delay),
      ]),
    forget: () => {
      if (controller) runtime.viewportEntrances.delete(controller)
    },
  })
  runtime.viewportEntrances.add(controller)
  return controller
}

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

export function scrollValue(
  runtime: WebRuntime,
  source: WebScrollSource = runtime.document,
  options?: WebScrollValueOptions,
): WebScrollValue {
  runtime.assert()
  const node = scrollNode(runtime, source, scrollAxis(options))
  return valueHandle(
    runtime,
    node,
    Object.assign(node.readableHandle(), { refresh: () => node.refresh() }),
  )
}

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

export function scrollHeader(
  runtime: WebRuntime,
  source: HTMLElement,
  options: WebScrollHeaderOptions,
) {
  runtime.assert()
  runtime.targets(source)
  if (runtime.headerInputs.has(source) && !runtime.headerInputs.get(source)!.disposed)
    throw new Error('The scroll source already has a header controller.')
  const handle = createScrollHeader(source, options, {
    ...interactionHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    gestures: gestures.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
    scrollValue: scrollValue.bind(undefined, runtime),
  })
  runtime.headerInputs.set(source, handle)
  return handle
}
