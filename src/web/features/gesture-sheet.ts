import {
  type WebBottomSheet,
  type WebBottomSheetOptions,
  createGestureSheet,
} from '../bottom-sheet.js'
import type { WebRuntime } from '../runtime.js'
import { sheetSetup } from '../sheet-setup.js'
import { gestures } from './gestures.js'
import { platformHost } from './hosts.js'
import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'

export const gestureSheetHost = (runtime: WebRuntime) => ({
  ...platformHost(runtime),
  bindLayer: bindInLayer.bind(undefined, runtime),
  gestures: gestures.bind(undefined, runtime),
  motionValue: motionValue.bind(undefined, runtime),
})

/** The sheet on pointer gestures alone, without the native-scrolling execution. */
export function bottomSheet(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebBottomSheetOptions,
): WebBottomSheet {
  runtime.assert()
  const host = gestureSheetHost(runtime)
  const setup = sheetSetup(target, options, host)
  if (options.execution !== undefined && options.execution !== 'gestures')
    throw new TypeError(
      "This entry runs sheets on pointer gestures; import bottomSheet from @rafaelaugusto/jolt/web/bottom-sheet for 'scroll' or 'auto'.",
    )
  return createGestureSheet(target, options, host, setup)
}
