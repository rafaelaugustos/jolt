import { checkTarget, type WebMotion, type Host } from '../context.js'
import { createGestures, type WebGesturesOptions, type WebGestures } from '../gestures.js'
import { surfaceInputs } from '../input-registry.js'
import { createMotionValue } from '../motion-values.js'
import { wheelZoom } from '../wheel-zoom.js'
import { valueFeature, type ValueHost } from '../value-host.js'
import { createValuePlayer } from '../value-player.js'
import type { WebRuntime } from '../runtime.js'

/** Compose contacts on the core. The full engine can adopt the same live controller. */
export function gestures(
  motion: WebMotion,
  target: HTMLElement,
  options: WebGesturesOptions = {},
): WebGestures {
  return valueFeature(motion, (values, host) =>
    surfaceGestures(values, host, target, options),
  )
}

/** Shared by public gestures and sheet-owned input. Only the outer resource is scoped. */
export function surfaceGestures(
  values: ValueHost,
  host: Host,
  target: HTMLElement,
  options: WebGesturesOptions = {},
) {
  const { engine, core } = host
  checkTarget(host, target)
  const registry = engine ? undefined : surfaceInputs(core!)
  const other = engine?.gestureInputs.get(target)
  if (
    registry?.bindings.has(target) ||
    engine?.drags.has(target) ||
    (other && !other.disposed)
  )
    throw new Error('The surface already has gesture input.')
  const runtime = engine ?? core!.runtime
  const view = values.document.defaultView!
  if (!engine?.valueOps) values.share.valuePlayer ??= createValuePlayer(values)
  return createGestures(target, options, {
    wheelZoom,
    scheduler: values.share.scheduler,
    motionValue: (initial) => createMotionValue(values, initial),
    animate: runtime.animate.bind(runtime),
    error: values.report,
    after(ms, action) {
      const id = view.setTimeout(action, ms)
      return () => view.clearTimeout(id)
    },
    reduced: values.reduced,
    onReduced: (callback) => runtime.onReducedMotion(callback),
    register(element, resource, refresh) {
      const move = (owner: WebRuntime) => {
        owner.gestureInputs.set(element, resource)
        const entries = owner.interactions.get(element) ?? new Map()
        entries.set(resource, refresh)
        owner.interactions.set(element, entries)
      }
      if (engine) {
        move(engine)
        engine.observe()
      } else
        registry!.set(element, {
          handle: resource,
          refresh,
          detach: resource.dispose,
          move,
        })
      return () => {
        const owner = host.engine
        if (!owner) {
          registry!.set(element, null)
          return
        }
        if (owner.gestureInputs.get(element) === resource)
          owner.gestureInputs.delete(element)
        const entries = owner.interactions.get(element)
        entries?.delete(resource)
        if (!entries?.size) owner.interactions.delete(element)
        owner.observe()
      }
    },
  })
}
