import type { View } from '@nativescript/core'
import type { Property } from './properties.js'
import type { MotionValue, ValueAnimationOptions } from './motion-value.js'
import type { Animation } from './engine.js'
import type { PlaybackAnimation } from './playback.js'
import type { SpringName } from './core/transition.js'

export interface ValueHooks {
  is(target: unknown): target is MotionValue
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
