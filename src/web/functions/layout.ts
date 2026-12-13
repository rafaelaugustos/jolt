import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { animateLayout as animateLayoutInLayout } from '../features/layout.js'
import type { WebLayoutOptions } from '../layout.js'
import type { SpringName } from '../types.js'

export function animateLayout(
  motion: WebMotion,
  container: HTMLElement,
  changeOrOptions?: (() => void) | WebLayoutOptions | SpringName,
  options?: WebLayoutOptions | SpringName,
): import('../../core/playback.js').Animation
export function animateLayout(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateLayoutInLayout, runtime, args))
}
