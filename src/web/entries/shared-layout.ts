import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { sharedLayout as sharedLayoutInLayout } from '../features/layout.js'
import type { WebSharedLayoutOptions, WebSharedLayout } from '../shared-layout.js'

export function sharedLayout(
  motion: WebMotion,
  container: HTMLElement,
  options?: WebSharedLayoutOptions,
): WebSharedLayout
export function sharedLayout(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(sharedLayoutInLayout, runtime, args))
}
