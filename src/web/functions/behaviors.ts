import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { motionBehaviors as motionBehaviorsInBehaviors } from '../features/behaviors.js'
import type {
  WebMotionBehavior,
  MotionBehaviorsOptions,
  MotionBehaviors,
} from '../behaviors.js'

export function motionBehaviors<const D extends Record<string, WebMotionBehavior>>(
  motion: WebMotion,
  definitions: D,
  options?: MotionBehaviorsOptions<Extract<keyof D, string>>,
): MotionBehaviors<Extract<keyof D, string>>
export function motionBehaviors(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(motionBehaviorsInBehaviors, runtime, args))
}
