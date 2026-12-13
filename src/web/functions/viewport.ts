import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { viewportEnter as viewportEnterInViewport } from '../features/viewport.js'
import type { WebViewportOptions, WebViewportEntrance } from '../viewport.js'

export function viewportEnter(
  motion: WebMotion,
  target: HTMLElement | readonly HTMLElement[],
  options?: WebViewportOptions,
): WebViewportEntrance
export function viewportEnter(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(viewportEnterInViewport, runtime, args))
}
