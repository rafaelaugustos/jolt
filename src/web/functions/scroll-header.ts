import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { scrollHeader as scrollHeaderInScrollHeader } from '../features/scroll-header.js'
import type { WebScrollHeaderOptions, WebScrollHeader } from '../scroll-header.js'

export function scrollHeader(
  motion: WebMotion,
  source: HTMLElement,
  options: WebScrollHeaderOptions,
): WebScrollHeader
export function scrollHeader(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollHeaderInScrollHeader, runtime, args))
}
