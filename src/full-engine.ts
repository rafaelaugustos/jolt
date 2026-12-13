import {
  readDecoration,
  validateDecorationFrames,
  validateDecorationTarget,
  writeDecoration,
} from './decoration.js'
import {
  playAndroidDecoration,
  presentedAndroidDecoration,
  syncAndroidDecoration,
} from './driver/android-decoration.js'
import {
  playIOSDecoration,
  presentedIOSDecoration,
  syncIOSDecoration,
} from './driver/ios-decoration.js'
import { extensions } from './extensions.js'
import { playHaptics } from './haptics.js'
import { createMix } from './mixer.js'
import { preparePath } from './path.js'

/**
 * Adds layers, motion paths, haptic feedback and decorations (border radius and
 * width, shadows, elevation) to animate(), set() and sequences. Call it once.
 *
 * ```ts
 * import { fullEngine } from '@rafaelaugusto/jolt/engine'
 *
 * fullEngine()
 * ```
 */
export function fullEngine(): void {
  extensions.path = preparePath
  extensions.haptics = playHaptics
  extensions.mix = createMix
  extensions.decorations = {
    read: readDecoration,
    write: writeDecoration,
    validateTarget: validateDecorationTarget,
    validateFrames: validateDecorationFrames,
    ios:
      typeof __ANDROID__ !== 'boolean' || !__ANDROID__
        ? {
            play: playIOSDecoration,
            presented: presentedIOSDecoration,
            sync: syncIOSDecoration,
          }
        : undefined,
    android:
      typeof __ANDROID__ !== 'boolean' || __ANDROID__
        ? {
            play: (view, track, _startedAt, onEnd) =>
              playAndroidDecoration(view, track, onEnd),
            presented: presentedAndroidDecoration,
            sync: syncAndroidDecoration,
          }
        : undefined,
  }
}
