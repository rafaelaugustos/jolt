import { contextOf, type WebMotion } from '../context.js'
import { press as pressOn } from '../features/press.js'
import type { WebPressOptions, WebPress } from '../press.js'
import type { Values } from '../types.js'

/**
 * Feedback while a pointer or key holds the target. It runs on the core and
 * continues on the full engine once a feature brings it in.
 */
export function press(
  motion: WebMotion,
  target: HTMLElement,
  values?: Values,
  options?: WebPressOptions,
): WebPress
export function press(motion: WebMotion, ...args: unknown[]) {
  const { host, adopt } = contextOf(motion)
  const create = () =>
    (pressOn as (host: unknown, ...args: unknown[]) => WebPress)(host, ...args)
  return adopt ? adopt(create, false) : create()
}
