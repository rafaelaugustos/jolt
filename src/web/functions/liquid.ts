import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { liquid as liquidInLiquid } from '../features/liquid.js'
import type { WebLiquidOptions, WebLiquid } from '../liquid.js'

export function liquid(
  motion: WebMotion,
  target: HTMLImageElement,
  options?: WebLiquidOptions,
): WebLiquid
export function liquid(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(liquidInLiquid, runtime, args))
}
