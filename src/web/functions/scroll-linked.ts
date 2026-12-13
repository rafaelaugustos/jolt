import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { scrollLinked as scrollLinkedInScrollLinked } from '../features/scroll-linked.js'
import type {
  WebScrollSource,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from '../scroll.js'

export function scrollLinked(
  motion: WebMotion,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink
export function scrollLinked(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollLinkedInScrollLinked, runtime, args))
}
