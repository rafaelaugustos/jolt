import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  loader as loaderInLoading,
  shimmer as shimmerInLoading,
} from '../features/loading.js'
import type { WebShimmerOptions, WebLoadingEffect, WebLoaderOptions } from '../loading.js'

export function shimmer(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebShimmerOptions,
): WebLoadingEffect
export function shimmer(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(shimmerInLoading, runtime, args))
}

export function loader(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebLoaderOptions,
): WebLoadingEffect
export function loader(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(loaderInLoading, runtime, args))
}
