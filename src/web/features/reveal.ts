import { type WebRevealOptions, createReveal, type WebConcealOptions } from '../reveal.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function reveal(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebRevealOptions = {},
) {
  runtime.assert()
  return createReveal(target, true, options, effectHost(runtime))
}

export function conceal(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebConcealOptions = {},
) {
  runtime.assert()
  return createReveal(target, false, options, effectHost(runtime))
}
