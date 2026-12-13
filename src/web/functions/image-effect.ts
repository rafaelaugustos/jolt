import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { imageEffect as imageEffectInImageEffect } from '../features/image-effect.js'
import type {
  WebImageEffectName,
  WebImageEffectOptions,
  WebImageEffect,
} from '../image-effect.js'

export function imageEffect(
  motion: WebMotion,
  target: HTMLImageElement,
  effect: WebImageEffectName,
  options?: WebImageEffectOptions,
): WebImageEffect
export function imageEffect(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(imageEffectInImageEffect, runtime, args))
}
