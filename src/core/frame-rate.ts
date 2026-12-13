import { isColorProperty } from './color.js'
import type { Property } from './properties.js'

/**
 * How often a motion needs a new frame. `maximum` is the screen's top rate, `standard`
 * 60 Hz and `low` 30 Hz.
 */
export type FrameRateTier = 'maximum' | 'standard' | 'low'

export interface FrameRateSize {
  width: number
  height: number
}

/**
 * Peak on-screen speeds, in DIPs per second, that each tier still draws in steps of at
 * most `step` DIPs. Faster motion moves up a tier.
 */
export const frameRateSpeeds = {
  low: { hertz: 30, step: 1 },
  standard: { hertz: 60, step: 4 },
} as const

/** Changes without movement (opacity, colors): fraction of the full range per second. */
export const frameRateChanges = { low: 1 } as const

const degrees = Math.PI / 180

/** DIPs one unit of the property moves on screen, or 0 when it changes without moving. */
function reach(property: Property, size: FrameRateSize | undefined) {
  const width = Math.max(0, size?.width ?? 0),
    height = Math.max(0, size?.height ?? 0)
  switch (property) {
    case 'x':
    case 'y':
    case 'borderRadius':
    case 'borderWidth':
    case 'shadowRadius':
    case 'shadowOffsetX':
    case 'shadowOffsetY':
    case 'elevation':
    case 'translationZ':
      return 1
    case 'scaleX':
      return width / 2
    case 'scaleY':
      return height / 2
    case 'rotate':
      return Math.hypot(width, height) * 0.5 * degrees
    case 'rotateX':
      return (height / 2) * degrees
    case 'rotateY':
      return (width / 2) * degrees
    default:
      return 0
  }
}

/** Largest fraction of the full range a packed ARGB color moves between two samples. */
function colorChange(from: number, to: number) {
  let largest = 0
  for (let shift = 0; shift < 32; shift += 8)
    largest = Math.max(
      largest,
      Math.abs(((from >>> shift) & 255) - ((to >>> shift) & 255)) / 255,
    )
  return largest
}

/** Fastest rate between two consecutive samples, in units per second. */
function peakRate(
  times: readonly number[],
  values: readonly number[],
  duration: number,
  distance: (from: number, to: number) => number,
) {
  const seconds = Math.max(duration, 1) / 1000
  let peak = 0
  for (let i = 1; i < values.length; i++) {
    const change = distance(values[i - 1]!, values[i]!)
    if (change === 0) continue
    const span = (times[i]! - times[i - 1]!) * seconds
    if (span <= 0) return Infinity
    peak = Math.max(peak, change / span)
  }
  return peak
}

/**
 * The lowest tier that still draws this motion without visible steps. Movement uses the
 * fastest on-screen speed between samples; a scale or rotation needs the view size, and
 * without it the motion keeps the maximum. Opacity and colors never need more than
 * `standard`.
 */
export function frameRateTier(
  track: {
    readonly property: Property
    readonly duration: number
    readonly times: readonly number[]
    readonly values: readonly number[]
  },
  size?: FrameRateSize,
): FrameRateTier {
  const { property, duration, times, values } = track
  if (
    property === 'opacity' ||
    property === 'shadowOpacity' ||
    isColorProperty(property)
  ) {
    const change = peakRate(
      times,
      values,
      duration,
      isColorProperty(property) ? colorChange : (from, to) => Math.abs(to - from),
    )
    return change <= frameRateChanges.low ? 'low' : 'standard'
  }
  const scale = reach(property, size)
  if (scale <= 0) return 'maximum'
  const speed =
    peakRate(times, values, duration, (from, to) => Math.abs(to - from)) * scale
  const { low, standard } = frameRateSpeeds
  if (speed <= low.hertz * low.step) return 'low'
  if (speed <= standard.hertz * standard.step) return 'standard'
  return 'maximum'
}

/** Preferred frames per second for a tier on a screen that tops out at `maximum`. */
export function frameRateHertz(tier: FrameRateTier, maximum: number) {
  const top = Math.max(1, maximum)
  return tier === 'maximum'
    ? top
    : Math.min(top, frameRateSpeeds[tier === 'low' ? 'low' : 'standard'].hertz)
}
