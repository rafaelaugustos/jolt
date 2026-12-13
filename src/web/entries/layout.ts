import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  animateLayout as animateLayoutInLayout,
  animateSize as animateSizeInLayout,
} from '../features/layout.js'
import type { WebLayoutOptions } from '../layout.js'
import type { WebSizeValues, WebSizeOptions, WebSizeAnimation } from '../size.js'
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

export function animateSize(
  motion: WebMotion,
  target: HTMLElement,
  values: WebSizeValues,
  changeOrOptions?: (() => void) | WebSizeOptions | SpringName,
  options?: WebSizeOptions | SpringName,
): WebSizeAnimation
export function animateSize(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateSizeInLayout, runtime, args))
}
