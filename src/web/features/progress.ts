import type { Animation as MotionAnimation } from '../../core/playback.js'
import { ProgressNode } from '../progress.js'
import type { WebRuntime } from '../runtime.js'
import type { WebReadableValue } from '../value.js'
import { valueHandle } from './values.js'

export function playbackProgress(
  runtime: WebRuntime,
  animation: MotionAnimation,
): WebReadableValue {
  runtime.assert()
  if (!runtime.playbacks.has(animation))
    throw new TypeError('Expected a playback handle from this runtime.')
  const node = new ProgressNode(animation, runtime.scheduler, runtime.report, () =>
    runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.readableHandle())
}
