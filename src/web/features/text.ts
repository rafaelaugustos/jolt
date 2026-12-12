import type { WebRuntime } from '../runtime.js'
import {
  type WebTextOptions,
  createTextAnimation,
  type WebRollOptions,
  createRoll,
} from '../text-effect.js'
import { effectHost } from './hosts.js'

export function animateText(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebTextOptions = {},
) {
  runtime.assert()
  return createTextAnimation(target, options, effectHost(runtime))
}

export function rollTo(
  runtime: WebRuntime,
  target: HTMLElement,
  value: number | string,
  options: WebRollOptions = {},
) {
  runtime.assert()
  return createRoll(target, value, options, effectHost(runtime))
}
