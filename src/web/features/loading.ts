import {
  type WebShimmerOptions,
  createShimmer,
  type WebLoaderOptions,
  createLoader,
} from '../loading.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function shimmer(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebShimmerOptions = {},
) {
  runtime.assert()
  return createShimmer(target, options, effectHost(runtime))
}

export function loader(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebLoaderOptions = {},
) {
  runtime.assert()
  return createLoader(target, options, effectHost(runtime))
}
