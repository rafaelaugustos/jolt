import type { WebMotion } from '../context.js'
import { createScrollLinked } from '../features/scroll-linked.js'
import type {
  WebScrollSource,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from '../scroll.js'
import { valueFeature } from '../value-host.js'

export function scrollLinked(
  motion: WebMotion,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink
export function scrollLinked(motion: WebMotion, ...args: unknown[]) {
  return valueFeature(motion, (values, host) =>
    createScrollLinked(
      values,
      host,
      args[0] as WebScrollSource,
      args[1] as HTMLElement,
      args[2] as WebScrollKeyframes,
      args[3] as WebScrollOptions,
    ),
  )
}
