import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { gradient as gradientInGradient } from '../features/gradient.js'
import type { WebGradientOptions, WebGradient } from '../gradient.js'

export function gradient(
  motion: WebMotion,
  target: HTMLElement,
  options: WebGradientOptions,
): WebGradient
export function gradient(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gradientInGradient, runtime, args))
}
