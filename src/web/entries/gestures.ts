import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  gestures as gesturesInGestures,
  drag as dragInGestures,
  dropZones as dropZonesInGestures,
  pointerFollow as pointerFollowInGestures,
} from '../features/gestures.js'
import type { WebDragOptions, WebDrag } from '../drag.js'
import type { WebGesturesOptions, WebGestures } from '../gestures.js'
import type { WebPointerOptions, WebPointerFollow } from '../pointer.js'

export function gestures(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebGesturesOptions,
): WebGestures
export function gestures(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gesturesInGestures, runtime, args))
}

export function drag(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebDragOptions,
): WebDrag
export function drag(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(dragInGestures, runtime, args))
}

export function dropZones(
  motion: WebMotion,
  source: HTMLElement,
  options: import('../drop-zones.js').WebDropZoneOptions,
): import('../drop-zones.js').DropZones
export function dropZones(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(dropZonesInGestures, runtime, args))
}

export function pointerFollow(
  motion: WebMotion,
  region: HTMLElement,
  options?: WebPointerOptions,
): WebPointerFollow
export function pointerFollow(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(pointerFollowInGestures, runtime, args))
}
