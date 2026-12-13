import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { withTimelineCues as withTimelineCuesInTimelineCues } from '../features/timeline-cues.js'
import type {
  TimelineCue,
  TimelineCueOptions,
  CuedTimeline,
} from '../../core/timeline-cues.js'

export function withTimelineCues(
  motion: WebMotion,
  animation: import('../../core/sequence.js').PlayableAnimation,
  cues: readonly TimelineCue[],
  options?: TimelineCueOptions,
): CuedTimeline
export function withTimelineCues(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(withTimelineCuesInTimelineCues, runtime, args))
}
