import { type WebLiquidOptions, createLiquid } from '../liquid.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function liquid(
  runtime: WebRuntime,
  target: HTMLImageElement,
  options: WebLiquidOptions = {},
) {
  runtime.assert()
  return createLiquid(target, options, effectHost(runtime))
}
