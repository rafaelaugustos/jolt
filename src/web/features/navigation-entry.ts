import {
  type WebNavigationEntryOptions,
  createNavigationEntry,
} from '../navigation-entry.js'
import type { WebRuntime } from '../runtime.js'
import { platformHost } from './hosts.js'
import { sharedLayout } from './shared-layout.js'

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
