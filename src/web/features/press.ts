import { resolveHaptic } from '../../core/haptic.js'
import type { Host } from '../context.js'
import { inputRegistry } from '../input-registry.js'
import { requestHaptic } from '../haptics.js'
import { type WebPressOptions, validatePressState, createPress } from '../press.js'
import type { WebRuntime } from '../runtime.js'
import type { Values } from '../types.js'

const registryOf = /* @__PURE__ */ inputRegistry<ReturnType<typeof createPress>>(
  (engine, element, entry) => engine.presses.set(element, entry),
)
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
  const registry = engine ? undefined : registryOf(core)
  if ((engine?.presses ?? registry!.bindings).has(target))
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
        registry!.set(target, null)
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
  else registry!.set(target, binding)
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

/** Press feedback on the engine. */
export const press = (
  runtime: WebRuntime,
  target: HTMLElement,
  values?: Values,
  options?: WebPressOptions,
) => pressOn({ engine: runtime }, target, values, options)
