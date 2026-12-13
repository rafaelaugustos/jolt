import {
  type WebInteractiveNavigationOptions,
  createInteractiveNavigation,
} from '../interactive-navigation.js'
import type { WebRuntime } from '../runtime.js'
import { gestures } from './gestures.js'
import { platformHost } from './hosts.js'
import { bindInLayer } from './values.js'

export function interactiveNavigation(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebInteractiveNavigationOptions,
) {
  runtime.assert()
  return createInteractiveNavigation(target, options, {
    ...platformHost(runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    gestures: gestures.bind(undefined, runtime),
  })
}
