import type { WebRuntime } from '../runtime.js'
import { type WebShapeOptions, createShape } from '../shape.js'
import { effectHost } from './hosts.js'

export function shape(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebShapeOptions,
) {
  runtime.assert()
  return createShape(target, options, effectHost(runtime))
}
