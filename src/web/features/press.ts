import { resolveHaptic } from '../../core/haptic.js'
import { prepare } from '../plan.js'
import { type WebPressOptions, validatePressState, createPress } from '../press.js'
import { type WebRuntime, clone } from '../runtime.js'
import { type Values, properties, keyOf } from '../types.js'
import { haptic } from './platform.js'

export function press(
  runtime: WebRuntime,
  target: HTMLElement,
  values: Values = { scale: 0.96 },
  options: WebPressOptions = {},
) {
  runtime.assert()
  runtime.targets(target)
  if (runtime.presses.has(target))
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
  prepare(copied, transition, runtime.presets, 1)
  const layer = `jolt:press:${++runtime.nextPress}`
  const neutral = Object.fromEntries(
    Object.keys(copied).map((p) => [p, p === 'opacity' || p.startsWith('scale') ? 1 : 0]),
  )
  runtime.play(target, neutral, { duration: 0 }, layer)
  const binding = createPress(
    target,
    copied,
    options,
    (next) => runtime.play(target, next, transition, layer),
    () => {
      if (!target.isConnected || target.ownerDocument !== runtime.document) {
        runtime.release(target)
        return
      }
      const surface = runtime.surfaces.get(target)
      if (surface) {
        const state = clone(surface.state)
        for (const property of properties) {
          state.entries.delete(keyOf(property, layer))
          state.rest.delete(keyOf(property, layer))
        }
        runtime.transaction(new Map([[surface, state]]), runtime.now())
      }
      runtime.presses.delete(target)
    },
    () => {
      const h = resolveHaptic(options.haptic)
      if (h) haptic(runtime, h.style)
    },
  )
  runtime.presses.set(target, binding)
  return binding.handle
}
