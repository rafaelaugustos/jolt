import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { blur as blurInEffects } from '../features/effects.js'
import type { WebBlurOptions, WebBlur } from '../blur.js'

export function blur(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebBlurOptions,
): WebBlur
export function blur(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(blurInEffects, runtime, args))
}
