import type { WebBottomSheet, WebBottomSheetOptions } from '../bottom-sheet.js'
import type { WebMotion } from '../context.js'
import { lifecycleFeature } from '../scroll-sheet-host.js'
import { createScrollSheet, scrollSheetAvailable } from '../scroll-sheet.js'
import { sheetSetup } from '../sheet-setup.js'
import { gestureSheet } from './gesture-sheet.js'

export function bottomSheet(
  motion: WebMotion,
  target: HTMLElement,
  options: WebBottomSheetOptions,
): WebBottomSheet {
  return lifecycleFeature(motion, (host, owner) => {
    const setup = sheetSetup(target, options, host)
    return options.execution === 'scroll' ||
      (options.execution === 'auto' && scrollSheetAvailable(target, options, setup.view))
      ? createScrollSheet(target, options, host, setup)
      : gestureSheet(target, options, host, owner, setup)
  })
}
