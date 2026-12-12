import {
  type MotionBehaviorsOptions,
  type MotionBehaviors,
  createMotionBehaviors,
} from '../../core/motion-behaviors.js'
import type { WebMotionBehavior } from '../behaviors.js'
import {
  type WebMotionState,
  type WebMotionDefinitions,
  type WebMotionStatesOptions,
  type WebMotionStates,
  createMotionStates,
} from '../motion-states.js'
import { prepare } from '../plan.js'
import { cssName } from '../properties.js'
import type { WebRuntime } from '../runtime.js'

export function motionBehaviors<const D extends Record<string, WebMotionBehavior>>(
  runtime: WebRuntime,
  definitions: D,
  options: MotionBehaviorsOptions<Extract<keyof D, string>> = {},
): MotionBehaviors<Extract<keyof D, string>> {
  runtime.assert()
  const controller: MotionBehaviors<Extract<keyof D, string>> = createMotionBehaviors(
    definitions,
    options,
    {
      scope: () => runtime.scope(),
      hidden: () => runtime.document.hidden,
      visibility: (callback) => {
        runtime.groupVisibility.add(callback)
        return () => runtime.groupVisibility.delete(callback)
      },
      disposed: () => runtime.behaviorControllers.delete(controller),
    },
  )
  runtime.behaviorControllers.add(controller)
  return controller
}

export function motionStates<
  T extends Record<string, HTMLElement | null>,
  const S extends Record<string, WebMotionState<keyof T>>,
>(
  runtime: WebRuntime,
  targets: T,
  definitions: WebMotionDefinitions<T, S>,
  options: WebMotionStatesOptions<Extract<keyof T, string>> = {},
): WebMotionStates<Extract<keyof S, string>, Extract<keyof T, string>> {
  runtime.assert()
  let controller: WebMotionStates | undefined
  const result = createMotionStates(targets, definitions, options, {
    assert: () => runtime.assert(),
    validateTarget: (target) => {
      runtime.targets(target)
    },
    prepare: (target, frames, transition) => {
      const plans = prepare(frames, transition, runtime.presets, 1)
      if (target) runtime.compileElements([target], plans, runtime.now())
      else
        for (const plan of plans[0]!)
          for (const value of plan.frames) {
            if (value === null || typeof value === 'number') continue
            const property =
              plan.source.endsWith('RadiusX') || plan.source.endsWith('RadiusY')
                ? plan.source.slice(0, -1)
                : plan.source
            if (
              !runtime.view.CSS.supports(
                property === 'shadowColor' ? 'color' : cssName(property),
                value,
              )
            )
              throw new TypeError(`Invalid ${property}: ${value}`)
          }
      return () => {
        if (!target) throw new Error('Attach a target before playing.')
        return runtime.play(target, {}, undefined, undefined, plans)
      }
    },
    set: (target, frames) => {
      runtime.set(target, frames)
    },
    forget: () => {
      if (controller) runtime.stateControllers.delete(controller)
    },
  })
  controller = result
  runtime.stateControllers.add(result)
  return result
}
