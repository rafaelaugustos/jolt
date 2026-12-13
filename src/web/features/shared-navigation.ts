import type { WebRuntime } from '../runtime.js'
import {
  type WebSharedNavigationOptions,
  createSharedNavigation,
} from '../shared-navigation.js'
import { platformHost } from './hosts.js'
import { sharedLayout } from './shared-layout.js'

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
