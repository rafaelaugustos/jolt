import type { WebRuntime } from '../runtime.js'
import {
  type WebSymbolEffectName,
  type WebSymbolEffectOptions,
  createSymbolEffect,
} from '../symbol-effect.js'
import { platformHost } from './hosts.js'

export function symbolEffect(
  runtime: WebRuntime,
  target: HTMLElement,
  effect: WebSymbolEffectName,
  options: WebSymbolEffectOptions = {},
) {
  runtime.assert()
  return createSymbolEffect(target, effect, options, platformHost(runtime))
}
