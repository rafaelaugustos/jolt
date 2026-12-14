import type { WebBottomSheet, WebBottomSheetOptions } from '../bottom-sheet.js'
import type { WebMotion } from '../context.js'
import { createScrollSheet } from '../scroll-sheet.js'
import { scrollSheetFeature } from '../scroll-sheet-host.js'
import { sheetSetup } from '../sheet-setup.js'

/**
 * The sheet on the browser's own scrolling alone, without the gesture engine. It runs on
 * the core unless another feature already attached the engine.
 */
export function bottomSheet(
  motion: WebMotion,
  target: HTMLElement,
  options: WebBottomSheetOptions & { execution?: 'scroll' },
): WebBottomSheet & { readonly execution: 'scroll' } {
  return scrollSheetFeature(motion, (host) => {
    const setup = sheetSetup(target, options, host)
    if (options.execution !== undefined && options.execution !== 'scroll')
      throw new TypeError(
        "This entry runs sheets on native scrolling; import bottomSheet from @rafaelaugusto/jolt/web/bottom-sheet for 'gestures' or 'auto'.",
      )
    return createScrollSheet(target, options, host, setup) as WebBottomSheet & {
      readonly execution: 'scroll'
    }
  })
}
