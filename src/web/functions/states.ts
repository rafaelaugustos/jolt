import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { motionStates as motionStatesInStates } from '../features/states.js'

export function motionStates<
  T extends Record<string, HTMLElement | null>,
  const S extends Record<string, import('../motion-states.js').WebMotionState<keyof T>>,
>(
  motion: WebMotion,
  targets: T,
  definitions: import('../motion-states.js').WebMotionDefinitions<T, S>,
  options?: import('../motion-states.js').WebMotionStatesOptions<
    Extract<keyof T, string>
  >,
): import('../motion-states.js').WebMotionStates<
  Extract<keyof S, string>,
  Extract<keyof T, string>
>
export function motionStates(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(motionStatesInStates, runtime, args))
}
