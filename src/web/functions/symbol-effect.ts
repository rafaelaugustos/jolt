import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { symbolEffect as symbolEffectInSymbolEffect } from '../features/symbol-effect.js'

export function symbolEffect(
  motion: WebMotion,
  target: HTMLElement,
  effect: import('../symbol-effect.js').WebSymbolEffectName,
  options?: import('../symbol-effect.js').WebSymbolEffectOptions,
): import('../symbol-effect.js').WebSymbolEffect
export function symbolEffect(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(symbolEffectInSymbolEffect, runtime, args))
}
