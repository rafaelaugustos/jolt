import type { WebMotion } from '../context.js'
import { createCarousel, type WebCarousel, type WebCarouselOptions } from '../carousel.js'
import { scrollFeature } from '../scroll-host.js'

/**
 * A carousel on the browser's own scrolling and snap points. Slide effects run on a
 * scroll timeline where the browser has one. Runs on the core, without the engine.
 */
export function carousel(
  motion: WebMotion,
  scroller: HTMLElement,
  options: WebCarouselOptions = {},
): WebCarousel {
  return scrollFeature(motion, (host) => createCarousel(scroller, options, host))
}
