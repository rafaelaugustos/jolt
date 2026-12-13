import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { zoomable as zoomableInZoom } from '../features/zoom.js'
import type { WebZoomableOptions, WebZoomable } from '../zoomable.js'

export function zoomable(
  motion: WebMotion,
  image: HTMLImageElement,
  options?: WebZoomableOptions,
): WebZoomable
export function zoomable(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(zoomableInZoom, runtime, args))
}
