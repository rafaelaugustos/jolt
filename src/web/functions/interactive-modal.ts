import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { interactiveModal as interactiveModalInInteractiveModal } from '../features/interactive-modal.js'

export function interactiveModal(
  motion: WebMotion,
  target: HTMLDialogElement,
  options?: import('../interactive-modal.js').WebInteractiveModalOptions,
): import('../interactive-modal.js').WebInteractiveModal
export function interactiveModal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(interactiveModalInInteractiveModal, runtime, args))
}
