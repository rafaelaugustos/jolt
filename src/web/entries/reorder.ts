import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { reorder as reorderInReorder } from '../features/reorder.js'
import type { ReorderKey } from '../../core/reorder.js'
import type { WebReorderOptions, WebReorder } from '../reorder.js'

export function reorder<K extends ReorderKey>(
  motion: WebMotion,
  container: HTMLElement,
  options: WebReorderOptions<K>,
): WebReorder<K>
export function reorder(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(reorderInReorder, runtime, args))
}
