import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  motionValue as motionValueInValues,
  springValue as springValueInValues,
  bind as bindInValues,
  playbackProgress as playbackProgressInValues,
} from '../features/values.js'
import type { WebSpringOptions, WebSpringValue } from '../spring-value.js'
import type {
  WebMotionValue,
  WebReadableValue,
  WebBindings,
  WebBinding,
} from '../value.js'

export function motionValue(motion: WebMotion, initial: number): WebMotionValue
export function motionValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(motionValueInValues, runtime, args), true)
}

export function springValue(
  motion: WebMotion,
  source: WebReadableValue,
  options?: WebSpringOptions,
): WebSpringValue
export function springValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(springValueInValues, runtime, args))
}

export function bind(
  motion: WebMotion,
  target: HTMLElement,
  values: WebBindings,
): WebBinding
export function bind(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(bindInValues, runtime, args))
}

export function playbackProgress(
  motion: WebMotion,
  animation: import('../../core/playback.js').Animation,
): WebReadableValue
export function playbackProgress(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(playbackProgressInValues, runtime, args), true)
}
