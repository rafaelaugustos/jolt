import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { sharedNavigationEntry as sharedNavigationEntryInNavigationEntry } from '../features/navigation-entry.js'

export function sharedNavigationEntry(
  motion: WebMotion,
  container: HTMLElement,
  options: import('../navigation-entry.js').WebNavigationEntryOptions,
): import('../navigation-entry.js').WebNavigationEntry
export function sharedNavigationEntry(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) =>
    call(sharedNavigationEntryInNavigationEntry, runtime, args),
  )
}
