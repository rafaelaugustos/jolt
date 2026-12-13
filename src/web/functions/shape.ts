import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { shape as shapeInShape } from '../features/shape.js'
import type { WebShapeOptions, WebShape } from '../shape.js'

export function shape(
  motion: WebMotion,
  target: HTMLElement,
  options: WebShapeOptions,
): WebShape
export function shape(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(shapeInShape, runtime, args))
}
