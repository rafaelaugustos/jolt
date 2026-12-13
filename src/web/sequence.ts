import { contextOf, type WebMotion } from './context.js'
import {
  composePrepared,
  type SequencePosition,
  type PlayableAnimation,
  type TimelineAnimation,
} from '../core/sequence.js'
import type { Animation } from '../core/playback.js'
import type { AnimateOptions, Keyframes, SpringName } from './types.js'
import type { WebMotionValue } from './value.js'
import type { WebValueAnimationOptions } from './value-playback.js'
import { sequenceSteps } from './sequence-steps.js'
export type { SequencePosition, PlayableAnimation, TimelineAnimation }
export type WebSequenceOptions = AnimateOptions & { at?: SequencePosition }
export type WebStep =
  | readonly [
      HTMLElement | readonly HTMLElement[],
      Keyframes | string,
      (WebSequenceOptions | SpringName)?,
    ]
  | (() => Animation)
export type WebTimelineStep =
  | Exclude<WebStep, () => Animation>
  | readonly [
      WebMotionValue,
      number | readonly (number | null)[],
      ((WebValueAnimationOptions & { at?: SequencePosition }) | SpringName)?,
    ]
  | (() => PlayableAnimation)
  | { readonly at?: SequencePosition; readonly run: () => PlayableAnimation }
/**
 * Play steps one after another, or at the positions they name. Runs on the core
 * until a feature attaches the full engine; a scope adopts the sequence.
 */
export function sequence(motion: WebMotion, steps: readonly WebStep[]): Animation {
  const { host, adopt } = contextOf(motion)
  const create = () => {
    if (host.engine) return host.engine.sequence(steps)
    const core = host.core!
    core.assert()
    const view = core.document.defaultView!
    const prepared = sequenceSteps(steps, false, (target, animation, options) => {
      core.check(target, animation, options)
      return () =>
        core.runtime.animate(target as never, animation as never, options as never)
    })
    return composePrepared(prepared, false, {
      driver: {
        now: core.player.now,
        after(ms, callback) {
          const id = view.setTimeout(callback, ms)
          return () => view.clearTimeout(id)
        },
      },
      slowdown: 1 / core.settings.timeScale,
      cancelled: core.disposed,
    })
  }
  return adopt ? adopt(create, false) : create()
}
