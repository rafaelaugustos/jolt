import { sharedLayout } from './layout.js'
import { gestures } from './gestures.js'
import { bindInLayer, motionValue } from './values.js'
import { type WebBottomSheetOptions, createBottomSheet } from '../bottom-sheet.js'
import {
  type WebInteractiveModalOptions,
  createInteractiveModal,
} from '../interactive-modal.js'
import {
  type WebInteractiveNavigationOptions,
  createInteractiveNavigation,
} from '../interactive-navigation.js'
import {
  type WebNavigationEntryOptions,
  createNavigationEntry,
} from '../navigation-entry.js'
import type { WebRuntime } from '../runtime.js'
import {
  type WebSharedNavigationOptions,
  createSharedNavigation,
} from '../shared-navigation.js'
import { platformHost } from './hosts.js'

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

export function sharedNavigationEntry(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebNavigationEntryOptions,
) {
  runtime.assert()
  return createNavigationEntry(container, options, {
    ...platformHost(runtime),
    sharedLayout: sharedLayout.bind(undefined, runtime),
  })
}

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

export function sharedNavigation(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebSharedNavigationOptions = {},
) {
  runtime.assert()
  return createSharedNavigation(container, options, {
    ...platformHost(runtime),
    sharedLayout: sharedLayout.bind(undefined, runtime),
  })
}
