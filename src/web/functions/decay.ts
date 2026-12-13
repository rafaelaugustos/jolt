import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { decay as decayInDecay } from '../features/decay.js'
import type { WebAnimation } from '../public.js'

export function decay(
  motion: WebMotion,
  target: HTMLElement | readonly HTMLElement[],
  velocity: import('../decay.js').WebDecayVelocity,
  options?: import('../decay.js').WebDecayOptions,
): WebAnimation
export function decay(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(decayInDecay, runtime, args))
}
