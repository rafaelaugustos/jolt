import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { gestures as gesturesInGestures } from '../features/gestures.js'
import type { WebGesturesOptions, WebGestures } from '../gestures.js'

export function gestures(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebGesturesOptions,
): WebGestures
export function gestures(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gesturesInGestures, runtime, args))
}
