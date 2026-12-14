import type { View } from '@nativescript/core'
import type { Property } from './properties.js'
import type { MotionValue, ValueAnimationOptions } from './motion-value.js'
import type { Animation } from './engine.js'
import type { PlaybackAnimation } from './playback.js'
import type { SpringName } from './core/transition.js'

export interface ValueHooks {
  is(target: unknown): target is MotionValue
  /** The class every motion value and mapping extends. */
  derived: Function
  animate(
    value: MotionValue,
    animation: number | readonly (number | null)[],
    options: ValueAnimationOptions | SpringName | undefined,
  ): PlaybackAnimation | Animation
  stop(value: MotionValue, layer: string | undefined): void
  set(value: MotionValue, next: number): void
  detach(view: View, properties: readonly Property[]): void
}

export const valueHooks: { current?: ValueHooks } = {}

/** Whether a value is a Jolt motion value or mapping; none exist until the value module loads. */
export const isValue = (value: unknown) => {
  const derived = valueHooks.current?.derived
  return !!derived && value instanceof derived
}
