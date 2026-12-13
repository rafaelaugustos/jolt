import {
  type TimelineCue,
  type TimelineCueOptions,
  createTimelineCues,
} from '../../core/timeline-cues.js'
import type { WebRuntime } from '../runtime.js'

export function withTimelineCues(
  runtime: WebRuntime,
  animation: import('../../core/sequence.js').PlayableAnimation,
  cues: readonly TimelineCue[],
  options: TimelineCueOptions = {},
) {
  runtime.assert()
  if (!runtime.playbacks.has(animation))
    throw new TypeError('Expected a playback handle from this runtime.')
  const controller = createTimelineCues(animation, cues, options, {
    timeScale: runtime.settings.timeScale,
    reduced: () => runtime.reduced(),
    after: (ms, callback) => runtime.timers.after(ms, callback),
    scope: () => runtime.scope(),
  })
  runtime.groups.add(controller)
  let held = false
  const visibility = () => {
    if (runtime.document.hidden && !controller.paused) {
      held = true
      controller.pause()
    } else if (!runtime.document.hidden && held) {
      held = false
      controller.play()
    }
  }
  runtime.groupVisibility.add(visibility)
  visibility()
  const done = () => {
    runtime.groups.delete(controller)
    runtime.groupVisibility.delete(visibility)
  }
  void controller.finished.then(done, done)
  return controller
}
