import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  sharedNavigation as sharedNavigationInNavigation,
  sharedNavigationEntry as sharedNavigationEntryInNavigation,
} from '../features/navigation.js'

export function sharedNavigation(
  motion: WebMotion,
  container: HTMLElement,
  options?: import('../shared-navigation.js').WebSharedNavigationOptions,
): import('../shared-navigation.js').WebSharedNavigation
export function sharedNavigation(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sharedNavigationInNavigation, runtime, args))
}

export function sharedNavigationEntry(
  motion: WebMotion,
  container: HTMLElement,
  options: import('../navigation-entry.js').WebNavigationEntryOptions,
): import('../navigation-entry.js').WebNavigationEntry
export function sharedNavigationEntry(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sharedNavigationEntryInNavigation, runtime, args))
}
