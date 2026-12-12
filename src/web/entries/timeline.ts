import { call, use, type WebMotion } from '../context.js'
import {
  seekableTimeline as seekableTimelineInTimeline,
  withTimelineCues as withTimelineCuesInTimeline,
} from '../features/timeline.js'
import type {
  TimelineCue,
  TimelineCueOptions,
  CuedTimeline,
} from '../../core/timeline-cues.js'
import type { WebAnimation } from '../public.js'
import type { WebSeekableStep, WebSceneOptions } from '../scene.js'

export function seekableTimeline(
  motion: WebMotion,
  steps: readonly WebSeekableStep[],
  options?: WebSceneOptions,
): WebAnimation
export function seekableTimeline(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(seekableTimelineInTimeline, runtime, args))
}

export function withTimelineCues(
  motion: WebMotion,
  animation: import('../../core/sequence.js').PlayableAnimation,
  cues: readonly TimelineCue[],
  options?: TimelineCueOptions,
): CuedTimeline
export function withTimelineCues(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(withTimelineCuesInTimeline, runtime, args))
}
