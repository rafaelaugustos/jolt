import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  listChanges as listChangesInLists,
  animateItems as animateItemsInLists,
} from '../features/lists.js'
import type { ListChanges } from '../../core/list-changes.js'
import type { ReorderKey } from '../../core/reorder.js'
import type { WebItem, WebItemsOptions, WebItemsAnimation } from '../items.js'
import type { WebListChangesOptions } from '../list-changes.js'
import type { Keyframes, SpringName } from '../types.js'

export function listChanges<T, K extends ReorderKey = ReorderKey>(
  motion: WebMotion,
  container: HTMLElement,
  options: WebListChangesOptions<T, K>,
): ListChanges<T>
export function listChanges(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(listChangesInLists, runtime, args))
}

export function animateItems(
  motion: WebMotion,
  items: readonly WebItem[],
  animation?: Keyframes | string,
  options?: WebItemsOptions | SpringName,
): WebItemsAnimation
export function animateItems(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(animateItemsInLists, runtime, args))
}
