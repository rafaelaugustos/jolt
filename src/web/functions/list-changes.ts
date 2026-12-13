import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { listChanges as listChangesInListChanges } from '../features/list-changes.js'
import type { ListChanges } from '../../core/list-changes.js'
import type { ReorderKey } from '../../core/reorder.js'
import type { WebListChangesOptions } from '../list-changes.js'

export function listChanges<T, K extends ReorderKey = ReorderKey>(
  motion: WebMotion,
  container: HTMLElement,
  options: WebListChangesOptions<T, K>,
): ListChanges<T>
export function listChanges(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(listChangesInListChanges, runtime, args))
}
