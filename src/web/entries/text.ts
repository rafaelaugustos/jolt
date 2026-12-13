import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  animateText as animateTextInText,
  rollTo as rollToInText,
} from '../features/text.js'
import type { WebAnimation } from '../public.js'
import type { WebTextOptions, WebRollOptions } from '../text-effect.js'

export function animateText(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebTextOptions,
): WebAnimation
export function animateText(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateTextInText, runtime, args))
}

export function rollTo(
  motion: WebMotion,
  target: HTMLElement,
  value: number | string,
  options?: WebRollOptions,
): WebAnimation
export function rollTo(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(rollToInText, runtime, args))
}
