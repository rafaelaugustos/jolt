import { type WebGlassOptions, createGlass } from '../glass.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function glass(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGlassOptions = {},
) {
  runtime.assert()
  return createGlass(target, options, effectHost(runtime))
}
