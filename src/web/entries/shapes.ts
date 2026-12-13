import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  shape as shapeInEffects,
  drawBatch as drawBatchInEffects,
} from '../features/effects.js'
import type { Drawing } from '../../core/drawing.js'
import type { WebDrawingOptions as DrawingOptions } from '../drawing.js'
import type { WebShapeOptions, WebShape } from '../shape.js'

export function shape(
  motion: WebMotion,
  target: HTMLElement,
  options: WebShapeOptions,
): WebShape
export function shape(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(shapeInEffects, runtime, args))
}

export function drawBatch(
  motion: WebMotion,
  target: HTMLElement,
  options: DrawingOptions,
): Drawing
export function drawBatch(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(drawBatchInEffects, runtime, args), true)
}
