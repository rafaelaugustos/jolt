import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  interactiveNavigation as interactiveNavigationInNavigation,
  interactiveModal as interactiveModalInNavigation,
} from '../features/navigation.js'

export function interactiveNavigation(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../interactive-navigation.js').WebInteractiveNavigationOptions,
): import('../interactive-navigation.js').WebInteractiveNavigation
export function interactiveNavigation(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(interactiveNavigationInNavigation, runtime, args))
}

export function interactiveModal(
  motion: WebMotion,
  target: HTMLDialogElement,
  options?: import('../interactive-modal.js').WebInteractiveModalOptions,
): import('../interactive-modal.js').WebInteractiveModal
export function interactiveModal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(interactiveModalInNavigation, runtime, args))
}
