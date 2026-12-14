import {
  isIOS,
  type PanGestureEventData,
  type TouchGestureEventData,
  type View,
} from '@nativescript/core'
import { layout } from '@nativescript/core/utils/layout-helper'

export interface TouchPrediction {
  /** Feeds a contact event; Android needs the down before any move. */
  touch(event: TouchGestureEventData): void
  /** How far the platform predicts the finger ahead of this event, in DIPs. */
  offset(event: PanGestureEventData): { x: number; y: number }
  dispose(): void
}

const none = { x: 0, y: 0 }

const predicts = () => isIOS || android.os.Build.VERSION.SDK_INT >= 23

/** Throws when the app binary cannot predict touches; call it before attaching anything. */
export function checkTouchPrediction() {
  if (isIOS) {
    if (typeof JoltTouchPrediction === 'undefined')
      throw new Error('Rebuild the iOS app to use touch prediction.')
    return
  }
  if (!predicts()) return
  if (
    typeof androidx === 'undefined' ||
    !(androidx as unknown as { input?: { motionprediction?: unknown } }).input
      ?.motionprediction
  )
    throw new Error(
      "Touch prediction on Android needs the androidx.input:input-motionprediction dependency in the app's app.gradle.",
    )
  if (typeof org.rafaelaugusto?.jolt?.TouchPrediction !== 'function')
    throw new Error('Rebuild the Android app to use touch prediction.')
}

/**
 * Predicted touch positions from UIKit (`predictedTouches(for:)`) or androidx.input
 * (`MotionEventPredictor`). Android before 6.0 has no predictor and reports zero.
 */
export function touchPrediction(view: View): TouchPrediction {
  const native = view.nativeViewProtected
  if (isIOS) {
    const prediction = JoltTouchPrediction.attachToView(native as UIView)
    return {
      touch() {},
      offset: () => ({ x: prediction.offsetX, y: prediction.offsetY }),
      dispose: () => prediction.detach(),
    }
  }
  if (!predicts()) return { touch() {}, offset: () => none, dispose() {} }
  const prediction = new org.rafaelaugusto.jolt.TouchPrediction(
    native as android.view.View,
  )
  const density = layout.getDisplayDensity()
  return {
    touch(event) {
      const motion = event.android as android.view.MotionEvent | undefined
      if (motion?.getActionMasked() === android.view.MotionEvent.ACTION_DOWN)
        prediction.record(motion)
    },
    offset(event) {
      const motion = event.android?.current as android.view.MotionEvent | undefined
      if (!motion) return none
      const offset = prediction.offset(motion)
      return { x: offset[0]! / density, y: offset[1]! / density }
    },
    dispose() {},
  }
}
