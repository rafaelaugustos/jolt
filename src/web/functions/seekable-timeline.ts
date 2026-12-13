import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { seekableTimeline as seekableTimelineInSeekableTimeline } from '../features/seekable-timeline.js'
import type { WebAnimation } from '../public.js'
import type { WebSeekableStep, WebSceneOptions } from '../scene.js'

export function seekableTimeline(
  motion: WebMotion,
  steps: readonly WebSeekableStep[],
  options?: WebSceneOptions,
): WebAnimation
export function seekableTimeline(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(seekableTimelineInSeekableTimeline, runtime, args))
}
