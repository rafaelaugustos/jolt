import {
  type WebImageEffectName,
  type WebImageEffectOptions,
  createImageEffect,
} from '../image-effect.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function imageEffect(
  runtime: WebRuntime,
  target: HTMLImageElement,
  effect: WebImageEffectName,
  options: WebImageEffectOptions = {},
) {
  runtime.assert()
  return createImageEffect(target, effect, options, effectHost(runtime))
}
