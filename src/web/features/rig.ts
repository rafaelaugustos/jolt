import type { RigDefinition, RigChannel } from '../../core/rig.js'
import { sampled } from '../curve.js'
import { prepare } from '../plan.js'
import { type WebRig, createRig } from '../rig.js'
import { type WebRuntime, Surface } from '../runtime.js'
import { readProperty } from '../style.js'
import { keyOf } from '../types.js'

export function rig2d(
  runtime: WebRuntime,
  definition: RigDefinition,
  targets: Record<string, HTMLElement | null> = {},
): WebRig {
  runtime.assert()
  const read = (target: HTMLElement, property: RigChannel, model = false): number => {
    const surface = runtime.surfaces.get(target),
      key = keyOf(property),
      entry = surface?.state.entries.get(key)
    return entry
      ? model
        ? entry.track.to
        : sampled(entry.points, entry.owner.time(runtime.now()))
      : (surface?.state.bindings.get(key)?.source.get() ??
          surface?.state.rest.get(key)?.value ??
          readProperty(target, property))
  }
  let rig: WebRig | undefined
  rig = createRig(definition, targets, {
    document: runtime.document,
    scope: () => runtime.scope(),
    validate: (target) => {
      runtime.targets(target)
      ;(runtime.surfaces.get(target) ?? new Surface(runtime, target)).assert()
    },
    read,
    revision: (target, property) => runtime.ownership.get(target, keyOf(property)),
    set: (target, values) => {
      runtime.set(target, values)
    },
    refresh: (target) => {
      if (runtime.surfaces.has(target)) runtime.refresh(target)
    },
    animate: (batch, transition) => {
      const elements = batch.map((item) => item.target)
      const plans = batch.map((item) =>
        prepare(item.values, transition, runtime.presets, 1)[0]!.map((plan) => ({
          ...plan,
          range: plan.property === 'rotate' ? item.rotation : undefined,
        })),
      )
      return runtime.play(elements, {}, undefined, undefined, plans)
    },
    forget: () => {
      if (rig) runtime.rigControllers.delete(rig)
    },
  })
  runtime.rigControllers.add(rig)
  return rig
}
