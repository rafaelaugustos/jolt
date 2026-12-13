import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  conceal as concealInReveal,
  reveal as revealInReveal,
} from '../features/reveal.js'
import type { WebAnimation } from '../public.js'
import type { WebRevealOptions, WebConcealOptions } from '../reveal.js'

export function reveal(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebRevealOptions,
): WebAnimation
export function reveal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(revealInReveal, runtime, args))
}

export function conceal(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebConcealOptions,
): WebAnimation
export function conceal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(concealInReveal, runtime, args))
}
