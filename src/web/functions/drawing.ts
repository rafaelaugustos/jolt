import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { drawBatch as drawBatchInDrawing } from '../features/drawing.js'
import type { Drawing } from '../../core/drawing.js'
import type { WebDrawingOptions as DrawingOptions } from '../drawing.js'

export function drawBatch(
  motion: WebMotion,
  target: HTMLElement,
  options: DrawingOptions,
): Drawing
export function drawBatch(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(drawBatchInDrawing, runtime, args), true)
}
