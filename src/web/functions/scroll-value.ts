import type { WebMotion } from '../context.js'
import { createScrollValue } from '../features/scroll-value.js'
import type { WebScrollSource, WebScrollValueOptions, WebScrollValue } from '../scroll.js'
import { valueFeature } from '../value-host.js'

export function scrollValue(
  motion: WebMotion,
  source?: WebScrollSource,
  options?: WebScrollValueOptions,
): WebScrollValue
export function scrollValue(motion: WebMotion, ...args: unknown[]) {
  return valueFeature(motion, (values, host) =>
    createScrollValue(
      values,
      host,
      args[0] as WebScrollSource | undefined,
      args[1] as WebScrollValueOptions | undefined,
    ),
  )
}
