import type { WebMotion } from '../context.js'
import { use } from '../engine.js'
import type { WebTimelineStep } from '../sequence.js'

/** A sequence you can pause, resume and seek, with motion-value tuples and playable factories. */
export function timeline(
  motion: WebMotion,
  steps: readonly WebTimelineStep[],
): import('../../core/sequence.js').TimelineAnimation {
  return use(motion, (runtime) => runtime.timeline(steps))
}
