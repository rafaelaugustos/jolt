import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { bottomSheet as bottomSheetInNavigation } from '../features/navigation.js'

export function bottomSheet(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../bottom-sheet.js').WebBottomSheetOptions,
): import('../bottom-sheet.js').WebBottomSheet
export function bottomSheet(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(bottomSheetInNavigation, runtime, args))
}
