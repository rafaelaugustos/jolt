import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { sharedLayout as sharedLayoutInSharedLayout } from '../features/shared-layout.js'
import type { WebSharedLayoutOptions, WebSharedLayout } from '../shared-layout.js'

export function sharedLayout(
  motion: WebMotion,
  container: HTMLElement,
  options?: WebSharedLayoutOptions,
): WebSharedLayout
export function sharedLayout(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sharedLayoutInSharedLayout, runtime, args))
}
