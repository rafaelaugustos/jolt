import type { View } from '@nativescript/core'
import { frameRateTier, type FrameRateTier } from './core/frame-rate.js'
import type { Track } from './track.js'

export type FrameRatePolicy = 'maximum' | 'motion'

let policy: FrameRatePolicy = 'maximum'

export const frameRatePolicy = () => policy

export function setFrameRatePolicy(next: FrameRatePolicy) {
  policy = next
}

/** The tier a native driver requests for one track, or undefined under the `maximum` policy. */
export function trackFrameRate(view: View, track: Track): FrameRateTier | undefined {
  if (policy === 'maximum') return undefined
  const sized = track.property.startsWith('scale') || track.property.startsWith('rotate')
  return frameRateTier(track, sized ? view.getActualSize() : undefined)
}
