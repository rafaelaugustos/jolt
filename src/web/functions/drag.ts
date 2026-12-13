import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { drag as dragInDrag } from '../features/drag.js'
import type { WebDragOptions, WebDrag } from '../drag.js'

export function drag(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebDragOptions,
): WebDrag
export function drag(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(dragInDrag, runtime, args))
}
