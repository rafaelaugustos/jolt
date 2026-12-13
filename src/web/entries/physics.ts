import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  physicsWorld as physicsWorldInPhysics,
  decay as decayInPhysics,
} from '../features/physics.js'
import type { WebAnimation } from '../public.js'

export function physicsWorld(
  motion: WebMotion,
  container: HTMLElement,
  bodies: readonly import('../physics.js').WebCircleBody[],
  options?: import('../physics.js').WebPhysicsOptions,
): import('../physics.js').WebPhysicsWorld
export function physicsWorld(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(physicsWorldInPhysics, runtime, args))
}

export function decay(
  motion: WebMotion,
  target: HTMLElement | readonly HTMLElement[],
  velocity: import('../decay.js').WebDecayVelocity,
  options?: import('../decay.js').WebDecayOptions,
): WebAnimation
export function decay(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(decayInPhysics, runtime, args))
}
