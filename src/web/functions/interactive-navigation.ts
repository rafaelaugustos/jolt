import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { interactiveNavigation as interactiveNavigationInInteractiveNavigation } from '../features/interactive-navigation.js'

export function interactiveNavigation(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../interactive-navigation.js').WebInteractiveNavigationOptions,
): import('../interactive-navigation.js').WebInteractiveNavigation
export function interactiveNavigation(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) =>
    call(interactiveNavigationInInteractiveNavigation, runtime, args),
  )
}
