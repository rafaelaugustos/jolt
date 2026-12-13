import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  onKeyboard as onKeyboardInPlatform,
  followKeyboard as followKeyboardInPlatform,
} from '../features/platform.js'

export function onKeyboard(
  motion: WebMotion,
  callback: (state: import('../keyboard.js').WebKeyboardState) => void,
): import('../keyboard.js').WebKeyboardSubscription
export function onKeyboard(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(onKeyboardInPlatform, runtime, args))
}

export function followKeyboard(
  motion: WebMotion,
  target: HTMLElement,
  options?: import('../keyboard.js').WebKeyboardOptions,
): import('../keyboard.js').WebKeyboardSubscription
export function followKeyboard(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(followKeyboardInPlatform, runtime, args))
}
