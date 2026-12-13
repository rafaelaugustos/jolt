import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { sharedNavigation as sharedNavigationInSharedNavigation } from '../features/shared-navigation.js'

export function sharedNavigation(
  motion: WebMotion,
  container: HTMLElement,
  options?: import('../shared-navigation.js').WebSharedNavigationOptions,
): import('../shared-navigation.js').WebSharedNavigation
export function sharedNavigation(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sharedNavigationInSharedNavigation, runtime, args))
}
