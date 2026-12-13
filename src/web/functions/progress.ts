import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { playbackProgress as playbackProgressInProgress } from '../features/progress.js'
import type { WebReadableValue } from '../value.js'

export function playbackProgress(
  motion: WebMotion,
  animation: import('../../core/playback.js').Animation,
): WebReadableValue
export function playbackProgress(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(playbackProgressInProgress, runtime, args), true)
}
