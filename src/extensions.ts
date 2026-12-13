import type { View } from '@nativescript/core'
import type { DecorationProperty } from './core/decoration.js'
import type { playHaptics } from './haptics.js'
import type { Mix } from './mixer.js'
import type { preparePath } from './path.js'
import type { Property } from './properties.js'
import type { Track } from './track.js'

export interface DecorationChannel {
  play(
    view: View,
    track: Track,
    startedAt: number,
    onEnd: (finished?: boolean) => void,
  ): unknown
  presented(view: View, property: DecorationProperty): number | undefined
  sync(view: View, excluding?: Property): void
}

export interface Decorations {
  read(view: View, property: DecorationProperty): number
  write(view: View, property: DecorationProperty, value: number): void
  validateTarget(view: View, property: DecorationProperty): void
  validateFrames(property: DecorationProperty, frames: readonly (number | null)[]): void
  ios?: DecorationChannel
  android?: DecorationChannel
}

/** What fullEngine() adds to the core animate(). */
export const extensions: {
  path?: typeof preparePath
  haptics?: typeof playHaptics
  mix?: (view: View, property: Property) => Mix
  decorations?: Decorations
  live?: (view: View) => void
} = {}

export function needsEngine(feature: string): never {
  throw new TypeError(
    `${feature} runs on the full engine. Call fullEngine() from @rafaelaugusto/jolt/engine first.`,
  )
}

export const decorations = (property: DecorationProperty): Decorations =>
  extensions.decorations ?? needsEngine(`Animating ${property}`)
