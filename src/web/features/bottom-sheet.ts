import { type WebBottomSheetOptions, createBottomSheet } from '../bottom-sheet.js'
import type { WebRuntime } from '../runtime.js'
import { gestures } from './gestures.js'
import { platformHost } from './hosts.js'
import { motionValue } from './motion-value.js'
import { bindInLayer } from './values.js'

export function bottomSheet(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebBottomSheetOptions,
) {
  runtime.assert()
  return createBottomSheet(target, options, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    gestures: gestures.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
}
