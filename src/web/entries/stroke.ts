import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { drawPath as drawPathInStroke } from '../features/stroke.js'

export function drawPath(
  motion: WebMotion,
  target: SVGGeometryElement,
  options?: import('../stroke.js').WebPathOptions,
): import('../stroke.js').WebPathDrawing
export function drawPath(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(drawPathInStroke, runtime, args))
}
