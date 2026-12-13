import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { gradientText as gradientTextInGradientText } from '../features/gradient-text.js'

export function gradientText(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../gradient-text.js').WebGradientTextOptions,
): import('../gradient-text.js').WebGradientText
export function gradientText(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gradientTextInGradientText, runtime, args))
}
