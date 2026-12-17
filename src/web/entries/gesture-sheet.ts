import type { WebBottomSheet, WebBottomSheetOptions } from '../bottom-sheet.js'
import type { WebMotion } from '../context.js'
import { gestureSheet } from '../features/gesture-sheet.js'
import { lifecycleFeature } from '../scroll-sheet-host.js'
import { sheetSetup } from '../sheet-setup.js'

export function bottomSheet(
  motion: WebMotion,
  target: HTMLElement,
  options: WebBottomSheetOptions & { execution?: 'gestures' },
): WebBottomSheet & { readonly execution: 'gestures' } {
  return lifecycleFeature(motion, (host, owner) => {
    const setup = sheetSetup(target, options, host)
    if (options.execution !== undefined && options.execution !== 'gestures')
      throw new TypeError(
        "This entry runs sheets on pointer gestures; import bottomSheet from @rafaelaugusto/jolt/web/bottom-sheet for 'scroll' or 'auto'.",
      )
    return gestureSheet(target, options, host, owner, setup) as WebBottomSheet & {
      readonly execution: 'gestures'
    }
  })
}
