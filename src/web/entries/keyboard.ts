import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  onKeyboard as onKeyboardInKeyboard,
  followKeyboard as followKeyboardInKeyboard,
} from '../features/keyboard.js'

export function onKeyboard(
  motion: WebMotion,
  callback: (state: import('../keyboard.js').WebKeyboardState) => void,
): import('../keyboard.js').WebKeyboardSubscription
export function onKeyboard(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(onKeyboardInKeyboard, runtime, args))
}

export function followKeyboard(
  motion: WebMotion,
  target: HTMLElement,
  options?: import('../keyboard.js').WebKeyboardOptions,
): import('../keyboard.js').WebKeyboardSubscription
export function followKeyboard(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(followKeyboardInKeyboard, runtime, args))
}
