import { type WebGradientTextOptions, createGradientText } from '../gradient-text.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function gradientText(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGradientTextOptions,
) {
  runtime.assert()
  return createGradientText(target, options, effectHost(runtime))
}
