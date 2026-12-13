import { type WebDrawingOptions as DrawingOptions, createDrawing } from '../drawing.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function drawBatch(
  runtime: WebRuntime,
  target: HTMLElement,
  options: DrawingOptions,
) {
  runtime.assert()
  return createDrawing(target, options, effectHost(runtime))
}
