import {
  type WebInteractiveModalOptions,
  createInteractiveModal,
} from '../interactive-modal.js'
import type { WebRuntime } from '../runtime.js'
import { gestures } from './gestures.js'
import { platformHost } from './hosts.js'
import { bindInLayer } from './values.js'

export function interactiveModal(
  runtime: WebRuntime,
  target: HTMLDialogElement,
  options: WebInteractiveModalOptions = {},
) {
  runtime.assert()
  return createInteractiveModal(target, options, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    gestures: gestures.bind(undefined, runtime),
  })
}
