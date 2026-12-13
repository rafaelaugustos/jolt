import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { rig2d as rig2dInRig } from '../features/rig.js'

export function rig2d(
  motion: WebMotion,
  definition: import('../rig.js').RigDefinition,
  targets?: Record<string, HTMLElement | null>,
): import('../rig.js').WebRig
export function rig2d(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(rig2dInRig, runtime, args))
}
