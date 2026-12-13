import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { press as pressInPress } from '../features/press.js'
import type { WebPressOptions, WebPress } from '../press.js'
import type { Values } from '../types.js'

export function press(
  motion: WebMotion,
  target: HTMLElement,
  values?: Values,
  options?: WebPressOptions,
): WebPress
export function press(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(pressInPress, runtime, args))
}
