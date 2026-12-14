import { resolveHaptic } from '../../core/haptic.js'
import type { Host } from '../context.js'
import type { CoreState } from '../core.js'
import { requestHaptic } from '../haptics.js'
import { type WebPressOptions, validatePressState, createPress } from '../press.js'
import type { WebRuntime } from '../runtime.js'
import type { Values } from '../types.js'

type Binding = ReturnType<typeof createPress>

/** Feedback that runs on the core, until a feature brings in the engine. */
interface Registry {
  bindings: Map<HTMLElement, Binding>
  add(target: HTMLElement, binding: Binding): void
}
const registries = new WeakMap<CoreState, Registry>()
let layers = 0

/**
 * Press feedback is a private layer over the element's other motion. It plays on
 * the core until a feature brings in the full engine, then on the engine.
 */
export function pressOn(
  host: Host,
  target: HTMLElement,
  values: Values = { scale: 0.96 },
  options: WebPressOptions = {},
) {
  const engine = host.engine
  const core = host.core!
  if (engine) {
    engine.assert()
    engine.targets(target)
  } else core.assert()
  if ((engine ? engine.presses : registryOf(core).bindings).has(target))
    throw new Error('The surface already has press feedback.')
  validatePressState(options)
  resolveHaptic(options.haptic)
  if (options.haptic && typeof options.haptic !== 'string')
    throw new TypeError('Press haptic must be light, medium, heavy or false.')
  if (
    !values ||
    !Object.keys(values).length ||
    Object.values(values).some((v) => typeof v !== 'number')
  )
    throw new TypeError('Press requires numeric contributions.')
  const copied = { ...values }
  const transition =
    typeof options.transition === 'object'
      ? { ...options.transition }
      : (options.transition ?? 'snappy')
  if (engine) engine.check(copied, transition)
  else core.check(target, copied, transition)
  const layer = `jolt:press:${++layers}`
  const neutral = Object.fromEntries(
    Object.keys(copied).map((p) => [p, p === 'opacity' || p.startsWith('scale') ? 1 : 0]),
  )
  if (engine) engine.play(target, neutral, { duration: 0 }, layer)
  else core.play(target, neutral, { duration: 0 }, 0, layer)
  const document = target.ownerDocument
  const binding = createPress(
    target,
    copied,
    options,
    (next) =>
      host.engine
        ? host.engine.play(target, next, transition, layer)
        : core.play(target, next, transition, 0, layer),
    () => {
      if (host.engine) removeLayer(host.engine, target, layer)
      else {
        registryOf(core).bindings.delete(target)
        if (!target.isConnected || target.ownerDocument !== core.document)
          core.runtime.release(target)
        else core.play(target, neutral, { duration: 0 }, 0, layer)
      }
    },
    () => {
      const h = resolveHaptic(options.haptic)
      if (h)
        requestHaptic(h.style, {
          document,
          reduced: () =>
            host.engine ? host.engine.reduced() : core.runtime.reducedMotion(),
        })
    },
  )
  if (engine) engine.presses.set(target, binding)
  else registryOf(core).add(target, binding)
  return binding.handle
}

function removeLayer(runtime: WebRuntime, target: HTMLElement, layer: string) {
  if (!target.isConnected || target.ownerDocument !== runtime.document) {
    runtime.release(target)
    return
  }
  const surface = runtime.surfaces.get(target)
  if (surface) {
    const state = {
      bindings: new Map(surface.state.bindings),
      entries: new Map(surface.state.entries),
      rest: new Map(surface.state.rest),
    }
    for (const map of [state.entries, state.rest])
      for (const key of map.keys()) if (JSON.parse(key)[1] === layer) map.delete(key)
    runtime.transaction(new Map([[surface, state]]), runtime.now())
  }
  runtime.presses.delete(target)
}

/**
 * The core's feedback bindings, with an observer of their roots: detached targets
 * lose their input and blocking ancestors cancel feedback, as on the engine. The
 * bindings move to the engine when it attaches.
 */
function registryOf(core: CoreState): Registry {
  let registry = registries.get(core)
  if (registry) return registry
  const bindings = new Map<HTMLElement, Binding>()
  const view = core.document.defaultView!
  const observed = new Set<Node>()
  const observer = new view.MutationObserver(() => {
    for (const [element, entry] of [...bindings])
      if (!element.isConnected || element.ownerDocument !== core.document) {
        bindings.delete(element)
        entry.detach()
      } else entry.refresh()
    observe()
  })
  const observe = () => {
    const roots = new Set<Node>()
    for (const element of bindings.keys()) roots.add(element.getRootNode())
    if (roots.size) roots.add(core.document)
    if (roots.size === observed.size && [...roots].every((root) => observed.has(root)))
      return
    observer.disconnect()
    observed.clear()
    for (const root of roots) {
      observed.add(root)
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'disabled',
          'aria-disabled',
          'aria-busy',
          'inert',
          'open',
          'hidden',
        ],
      })
    }
  }
  const detach = (element: HTMLElement) => {
    bindings.get(element)?.detach()
    bindings.delete(element)
    observe()
  }
  const end = () => {
    for (const element of [...bindings.keys()]) detach(element)
  }
  core.cleanups.add(end)
  core.releases.add(detach)
  ;(core.moves ??= new Set()).add((engine) => {
    for (const [element, entry] of bindings) engine.presses.set(element, entry)
    bindings.clear()
    observe()
    core.cleanups.delete(end)
    core.releases.delete(detach)
    engine.observe()
  })
  registry = {
    bindings,
    add(target, binding) {
      bindings.set(target, binding)
      observe()
    },
  }
  registries.set(core, registry)
  return registry
}

/** Press feedback on the engine. */
export const press = (
  runtime: WebRuntime,
  target: HTMLElement,
  values?: Values,
  options?: WebPressOptions,
) => pressOn({ engine: runtime }, target, values, options)
