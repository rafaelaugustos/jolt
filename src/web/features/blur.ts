import { type WebBlurOptions, createBlur } from '../blur.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function blur(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebBlurOptions = {},
) {
  runtime.assert()
  return createBlur(target, options, effectHost(runtime))
}
