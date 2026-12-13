import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { animateItems as animateItemsInItems } from '../features/items.js'
import type { WebItem, WebItemsOptions, WebItemsAnimation } from '../items.js'
import type { Keyframes, SpringName } from '../types.js'

export function animateItems(
  motion: WebMotion,
  items: readonly WebItem[],
  animation?: Keyframes | string,
  options?: WebItemsOptions | SpringName,
): WebItemsAnimation
export function animateItems(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateItemsInItems, runtime, args))
}
