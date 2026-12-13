import type { View } from '@nativescript/core'
import { frameRateHertz } from '../core/frame-rate.js'
import { trackFrameRate } from '../frame-rate.js'
import type { Track } from '../track.js'

/** The screen that shows the view; a view without a window uses the main screen. */
function screenMaximum(native: UIView | undefined) {
  const screen = native?.window?.screen ?? UIScreen.mainScreen
  return Math.min(120, screen.maximumFramesPerSecond)
}

/** Preferred Hz for the native keyframe playback: 0 asks for the screen's maximum. */
export function trackHertz(view: View, track: Track) {
  const tier = trackFrameRate(view, track)
  return tier && tier !== 'maximum'
    ? frameRateHertz(tier, screenMaximum(view.nativeViewProtected as UIView))
    : 0
}

/**
 * iOS 15+. The app must opt in through CADisableMinimumFrameDurationOnPhone.
 * The maximum keeps 80 Hz as its floor; a lower tier prefers its rate and lets the
 * system go down to half of it.
 */
export function applyFrameRate(animation: CAAnimation, view: View, track: Track) {
  if (!animation.respondsToSelector('setPreferredFrameRateRange:')) return
  const maximum = screenMaximum(view.nativeViewProtected as UIView)
  const hertz = trackHertz(view, track)
  animation.preferredFrameRateRange = hertz
    ? CAFrameRateRangeMake(hertz / 2, hertz, hertz)
    : CAFrameRateRangeMake(Math.min(80, maximum), maximum, maximum)
}
