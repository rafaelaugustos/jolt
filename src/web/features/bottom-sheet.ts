import { type WebBottomSheetOptions, createGestureSheet } from '../bottom-sheet.js'
import type { WebRuntime } from '../runtime.js'
import { createScrollSheet, scrollSheetAvailable } from '../scroll-sheet.js'
import { sheetSetup } from '../sheet-setup.js'
import { gestureSheetHost } from './gesture-sheet.js'

export function bottomSheet(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebBottomSheetOptions,
) {
  runtime.assert()
  const host = gestureSheetHost(runtime)
  const setup = sheetSetup(target, options, host)
  return options.execution === 'scroll' ||
    (options.execution === 'auto' && scrollSheetAvailable(target, options, setup.view))
    ? createScrollSheet(target, options, host, setup)
    : createGestureSheet(target, options, host, setup)
}
