import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { glass as glassInGlass } from '../features/glass.js'

export function glass(
  motion: WebMotion,
  target: HTMLElement,
  options?: import('../glass.js').WebGlassOptions,
): import('../glass.js').WebGlass
export function glass(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(glassInGlass, runtime, args))
}
