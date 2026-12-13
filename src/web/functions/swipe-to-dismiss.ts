import type { WebMotion } from '../context.js'
import { scrollFeature } from '../scroll-host.js'
import {
  createSwipeToDismiss,
  type WebSwipeToDismiss,
  type WebSwipeToDismissOptions,
} from '../swipe-dismiss.js'

/** A row that leaves sideways on native scrolling. Its parent becomes the scroller. */
export function swipeToDismiss(
  motion: WebMotion,
  row: HTMLElement,
  options: WebSwipeToDismissOptions = {},
): WebSwipeToDismiss {
  return scrollFeature(motion, (host) => createSwipeToDismiss(row, options, host))
}
