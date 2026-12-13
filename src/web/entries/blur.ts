import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { blur as blurInBlur } from '../features/blur.js'
import type { WebBlurOptions, WebBlur } from '../blur.js'

export function blur(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebBlurOptions,
): WebBlur
export function blur(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(blurInBlur, runtime, args))
}
