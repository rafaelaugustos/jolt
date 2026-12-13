/**
 * A JavaScript copy of platforms/ios/src/JoltKeyframePlayback.m on the Core Animation
 * stubs a test installs, so driver tests can run against the native playback path.
 */
interface Animation {
  respondsToSelector?(selector: string): boolean
  [key: string]: unknown
}
interface Layer {
  convertTimeFromLayer(time: number, layer: null): number
  addAnimationForKey(animation: Animation, key: string): void
}
interface Screen {
  maximumFramesPerSecond: number
}

export function createJoltKeyframePlayback() {
  let handler: ((identifier: number) => void) | null = null
  const JoltKeyframeCurve = {
    curveWithValuesTimes: (values: unknown, times: unknown) => ({ values, times }),
  }
  const JoltKeyframePlayback = {
    setHandler(next: typeof handler) {
      handler = next
    },
    addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionCompletion(
      view: { window?: { screen?: Screen } },
      layer: Layer,
      shadow: Layer | null,
      key: string,
      keyPath: string,
      curve: { values: unknown; times: unknown },
      duration: number,
      repeatCount: number,
      autoreverses: boolean,
      beginTime: number,
      removedOnCompletion: boolean,
      identifier: number,
    ) {
      JoltKeyframePlayback.addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionFrameRateCompletion(
        view,
        layer,
        shadow,
        key,
        keyPath,
        curve,
        duration,
        repeatCount,
        autoreverses,
        beginTime,
        removedOnCompletion,
        0,
        identifier,
      )
    },
    addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionFrameRateCompletion(
      view: { window?: { screen?: Screen } },
      layer: Layer,
      shadow: Layer | null,
      key: string,
      keyPath: string,
      curve: { values: unknown; times: unknown },
      duration: number,
      repeatCount: number,
      autoreverses: boolean,
      beginTime: number,
      removedOnCompletion: boolean,
      frameRate: number,
      identifier: number,
    ) {
      const animation = CAKeyframeAnimation.animationWithKeyPath(
        keyPath,
      ) as unknown as Animation
      // The native class checks the OS version; the stub answers through the selector.
      if (animation.respondsToSelector?.('setPreferredFrameRateRange:')) {
        const screen = view.window?.screen ?? (UIScreen.mainScreen as unknown as Screen)
        const maximum = Math.min(120, screen.maximumFramesPerSecond)
        const fixed = Math.min(frameRate, maximum)
        animation.preferredFrameRateRange =
          fixed > 0
            ? CAFrameRateRangeMake(fixed / 2, fixed, fixed)
            : CAFrameRateRangeMake(Math.min(80, maximum), maximum, maximum)
      }
      animation.values = curve.values
      animation.keyTimes = curve.times
      animation.duration = duration
      if (repeatCount > 0) {
        animation.autoreverses = autoreverses
        animation.repeatCount = repeatCount
      }
      animation.speed = 1
      animation.timeOffset = 0
      animation.fillMode = kCAFillModeBackwards
      animation.removedOnCompletion = removedOnCompletion
      CATransaction.begin()
      if (identifier >= 0) CATransaction.setCompletionBlock(() => handler?.(identifier))
      for (const target of shadow ? [layer, shadow] : [layer]) {
        animation.beginTime = target.convertTimeFromLayer(beginTime, null)
        target.addAnimationForKey(animation, key)
      }
      CATransaction.commit()
    },
  }
  return { JoltKeyframeCurve, JoltKeyframePlayback }
}
