import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { pointerFollow as pointerFollowInPointer } from '../features/pointer.js'
import type { WebPointerOptions, WebPointerFollow } from '../pointer.js'

export function pointerFollow(
  motion: WebMotion,
  region: HTMLElement,
  options?: WebPointerOptions,
): WebPointerFollow
export function pointerFollow(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(pointerFollowInPointer, runtime, args))
}
