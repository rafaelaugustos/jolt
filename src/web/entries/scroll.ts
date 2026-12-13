import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  scrollValue as scrollValueInScroll,
  scrollLinked as scrollLinkedInScroll,
  scrollHeader as scrollHeaderInScroll,
  viewportEnter as viewportEnterInScroll,
} from '../features/scroll.js'
import type { WebScrollHeaderOptions, WebScrollHeader } from '../scroll-header.js'
import type {
  WebScrollSource,
  WebScrollValueOptions,
  WebScrollValue,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from '../scroll.js'
import type { WebViewportOptions, WebViewportEntrance } from '../viewport.js'

export function scrollValue(
  motion: WebMotion,
  source?: WebScrollSource,
  options?: WebScrollValueOptions,
): WebScrollValue
export function scrollValue(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollValueInScroll, runtime, args))
}

export function scrollLinked(
  motion: WebMotion,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink
export function scrollLinked(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollLinkedInScroll, runtime, args))
}

export function scrollHeader(
  motion: WebMotion,
  source: HTMLElement,
  options: WebScrollHeaderOptions,
): WebScrollHeader
export function scrollHeader(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(scrollHeaderInScroll, runtime, args))
}

export function viewportEnter(
  motion: WebMotion,
  target: HTMLElement | readonly HTMLElement[],
  options?: WebViewportOptions,
): WebViewportEntrance
export function viewportEnter(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(viewportEnterInScroll, runtime, args))
}
