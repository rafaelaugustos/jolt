import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { motionValue as motionValueInMotionValue } from '../features/motion-value.js'
import { bind as bindInValues } from '../features/values.js'
import type { WebMotionValue, WebBindings, WebBinding } from '../value.js'

export function motionValue(motion: WebMotion, initial: number): WebMotionValue
export function motionValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(motionValueInMotionValue, runtime, args), true)
}

export function bind(
  motion: WebMotion,
  target: HTMLElement,
  values: WebBindings,
): WebBinding
export function bind(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(bindInValues, runtime, args))
}
