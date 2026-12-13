import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { animateSize as animateSizeInSize } from '../features/size.js'
import type { WebSizeValues, WebSizeOptions, WebSizeAnimation } from '../size.js'
import type { SpringName } from '../types.js'

export function animateSize(
  motion: WebMotion,
  target: HTMLElement,
  values: WebSizeValues,
  changeOrOptions?: (() => void) | WebSizeOptions | SpringName,
  options?: WebSizeOptions | SpringName,
): WebSizeAnimation
export function animateSize(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateSizeInSize, runtime, args))
}
