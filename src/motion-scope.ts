import { renderActivity } from './render-activity.js'
import { pointerFollow } from './pointer.js'
import { animate, decay } from './animate.js'
import { press } from './press.js'
import { drag, type DragOptions, type DragValueOptions } from './drag.js'
import { dropZones } from './drop-zones.js'
import { gradient } from './gradient.js'
import { haptic, hapticBackend } from './haptics.js'
import { viewportEnter } from './viewport.js'
import { animateLayout, type LayoutOptions } from './layout.js'
import { animateSize, type SizeDimensions, type SizeOptions } from './size.js'
import type { SpringName } from './transition.js'
import { sequence, timeline } from './sequence.js'
import {
  motionStates,
  type MotionState,
  type MotionDefinitions,
  type MotionStates,
  type MotionStatesOptions,
} from './motion-states.js'
import type { PresetName } from './presets.js'
import type { AnimateOptions, Keyframes, Target } from './types.js'
import {
  scopeOwnership,
  type MotionResource,
  type OwnershipScope,
} from './scope-ownership.js'

export type { MotionResource, OwnershipScope } from './scope-ownership.js'

export interface MotionScope extends OwnershipScope {
  renderActivity: typeof renderActivity
  pointerFollow: typeof pointerFollow
  /** Observes until reset or disposal; suspension settles running entrances. */
  viewportEnter: typeof viewportEnter
  /** Requests nothing and reports `blocked` while the scope is suspended. */
  haptic: typeof haptic
  animateLayout: typeof animateLayout
  animateSize: typeof animateSize
  animate: typeof animate
  decay: typeof decay
  sequence: typeof sequence
  timeline: typeof timeline
  press: typeof press
  drag: typeof drag
  dropZones: typeof dropZones
  /** Removed with the scope; suspension holds bindings until resume and stops concrete playback. */
  gradient: typeof gradient
  states<
    T extends Record<string, Target | null>,
    const S extends Record<string, MotionState<keyof T>>,
  >(
    targets: T,
    definitions: MotionDefinitions<T, S>,
    options?: Omit<MotionStatesOptions<Extract<keyof T, string>>, 'scope'>,
  ): MotionStates<Extract<keyof S, string>, Extract<keyof T, string>>
}

/** Framework-independent ownership with automatic app background suspension. */
export function motionScope(): MotionScope {
  const [owned, startOwned, assertAlive, assertActive] = scopeOwnership()
  const features: Omit<MotionScope, keyof OwnershipScope> = {
    renderActivity: (adapter) => scope.resource(() => renderActivity(adapter)),
    pointerFollow: (target, options) =>
      scope.resource(() => pointerFollow(target, options)),
    viewportEnter: (targets, animation, options) =>
      scope.resource(() => viewportEnter(targets, animation, options)),
    haptic(style, options) {
      assertAlive()
      return scope.suspended
        ? { backend: hapticBackend(), status: 'blocked' }
        : haptic(style, options)
    },
    animateLayout(
      container: Target,
      changeOrOptions?: (() => void) | LayoutOptions | SpringName,
      options?: LayoutOptions | SpringName,
    ) {
      return startOwned(() =>
        typeof changeOrOptions === 'function'
          ? animateLayout(container, changeOrOptions, options)
          : animateLayout(container, changeOrOptions),
      )
    },
    animate: ((
      target: Target | readonly Target[],
      animation: Keyframes | PresetName,
      options?: AnimateOptions | SpringName,
    ) => startOwned(() => animate(target, animation, options))) as typeof animate,
    animateSize(
      target: Target,
      dimensions: SizeDimensions,
      changeOrOptions?: (() => void) | SizeOptions | SpringName,
      options?: SizeOptions | SpringName,
    ) {
      return startOwned(() =>
        typeof changeOrOptions === 'function'
          ? animateSize(target, dimensions, changeOrOptions, options)
          : animateSize(target, dimensions, changeOrOptions),
      )
    },
    decay(target, velocity, options) {
      return startOwned(() => decay(target, velocity, options))
    },
    timeline(steps) {
      return startOwned(() => timeline(steps))
    },
    sequence(steps) {
      return startOwned(() => sequence(steps))
    },
    press(target, pressed, options) {
      return scope.use(() => press(target, pressed, options))
    },
    drag(target: Target, options?: DragOptions | DragValueOptions) {
      return startOwned(() => drag(target, options as DragOptions))
    },
    dropZones(target, options) {
      return startOwned(() => dropZones(target, options))
    },
    gradient(target, options) {
      assertActive()
      const made = gradient(target, options)
      scope.add({
        get paused() {
          return made.suspended
        },
        pause: () => made.suspend(),
        play: () => made.resume(),
        dispose: () => made.remove(),
      })
      return made
    },
    states(targets, definitions, options) {
      return startOwned(() => motionStates(targets, definitions, options))
    },
  }
  const scope: MotionScope = Object.assign(owned, features)
  return scope
}
