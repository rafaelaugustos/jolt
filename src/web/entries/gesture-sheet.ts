import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { bottomSheet as bottomSheetInGestureSheet } from '../features/gesture-sheet.js'

export function bottomSheet(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../bottom-sheet.js').WebBottomSheetOptions & {
    execution?: 'gestures'
  },
): import('../bottom-sheet.js').WebBottomSheet & { readonly execution: 'gestures' }
export function bottomSheet(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(bottomSheetInGestureSheet, runtime, args))
}
