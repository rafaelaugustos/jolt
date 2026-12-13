import { type WebGradientOptions, createGradient } from '../gradient.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function gradient(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGradientOptions,
) {
  runtime.assert()
  return createGradient(target, options, effectHost(runtime))
}
