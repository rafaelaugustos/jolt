import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { scrollValue as scrollValueInScrollValue } from '../features/scroll-value.js'
import type { WebScrollSource, WebScrollValueOptions, WebScrollValue } from '../scroll.js'

export function scrollValue(
  motion: WebMotion,
  source?: WebScrollSource,
  options?: WebScrollValueOptions,
): WebScrollValue
export function scrollValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollValueInScrollValue, runtime, args))
}
