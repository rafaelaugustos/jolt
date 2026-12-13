import {
  type MotionBehaviorsOptions,
  type MotionBehaviors,
  createMotionBehaviors,
} from '../../core/motion-behaviors.js'
import type { WebMotionBehavior } from '../behaviors.js'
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
