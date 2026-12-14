import { isIOS, type View } from '@nativescript/core'

export interface Flight {
  prepareExit?(): void
  hideTarget?(view: View): boolean
  releaseTargets?(): void
  pixels(): number
  state(): string
  prepare(view: View, image: boolean, radius: number, budget: number): string | null
  holdPage?(page: View, budget: number): boolean
  fade?(duration: number, complete: (finished: boolean) => void): void
  freeze(budget: number): boolean
  play(tracks: string, complete: (finished: boolean) => void): void
  dispose(): void
}
export function capture(
  view: View,
  image: boolean,
  radius: number,
  budget: number,
): Flight | undefined {
  const Native = isIOS
    ? typeof JoltSharedLayoutFlight === 'undefined'
      ? undefined
      : JoltSharedLayoutFlight
    : org.rafaelaugusto.jolt.SharedLayoutFlight
  if (!Native) throw new Error('Rebuild the native app to use sharedLayout().')
  const flight = isIOS
    ? (Native as typeof JoltSharedLayoutFlight).captureImageRadiusMaxPixels(
        view.nativeViewProtected,
        image,
        radius,
        budget,
      )
    : (Native as typeof org.rafaelaugusto.jolt.SharedLayoutFlight).capture(
        view.nativeViewProtected,
        image,
        radius,
        budget,
      )
  if (!flight) return
  const ios = isIOS ? (flight as JoltSharedLayoutFlight) : undefined
  const android = isIOS
    ? undefined
    : (flight as org.rafaelaugusto.jolt.SharedLayoutFlight)
  const A = Native as typeof org.rafaelaugusto.jolt.SharedLayoutFlight
  const handle: Flight = {
    prepareExit: () => flight.prepareExit(),
    holdPage: (page, budget) =>
      ios
        ? ios.holdPageMaxPixels(page.nativeViewProtected, budget)
        : android!.holdPage(page.nativeViewProtected, budget),
    fade: (duration, done) =>
      ios
        ? ios.fadeOnEnd(duration, done)
        : android!.fade(duration, new A.Listener({ onEnd: done })),
    pixels: () => flight.pixels(),
    state: () => flight.state(),
    prepare: (target, image, radius, budget) =>
      ios
        ? ios.prepareImageRadiusMaxPixels(
            target.nativeViewProtected,
            image,
            radius,
            budget,
          )
        : android!.prepare(target.nativeViewProtected, image, radius, budget),
    freeze: (budget) => flight.freeze(budget),
    play: (json, done) =>
      ios
        ? ios.playOnEnd(json, done)
        : android!.play(json, new A.Listener({ onEnd: done })),
    dispose: () => flight.dispose(),
  }
  if (android) {
    handle.hideTarget = (target) => android.hideTarget(target.nativeViewProtected)
    handle.releaseTargets = () => android.releaseTargets()
  }
  return handle
}

/** Static decoded Image content; native crop coordinates animate with the moving clip. */
export function captureNavigationImage(
  view: View,
  radius: number,
  budget: number,
  clipped = false,
): Flight | undefined {
  const Native = isIOS
    ? typeof JoltSharedLayoutFlight === 'undefined'
      ? undefined
      : JoltSharedLayoutFlight
    : org.rafaelaugusto.jolt.SharedLayoutFlight
  let flight: JoltSharedLayoutFlight | org.rafaelaugusto.jolt.SharedLayoutFlight | null
  if (isIOS) {
    const IOS = Native as typeof JoltSharedLayoutFlight | undefined
    if (!IOS?.captureNavigationImageRadiusMaxPixels)
      throw new Error('Rebuild the native app to use sharedNavigation().')
    flight = (
      clipped
        ? IOS.captureClippedNavigationImageRadiusMaxPixels
        : IOS.captureNavigationImageRadiusMaxPixels
    ).call(IOS, view.nativeViewProtected, radius, budget)
  } else {
    const A = Native as typeof org.rafaelaugusto.jolt.SharedLayoutFlight | undefined
    if (!A?.captureNavigationImage)
      throw new Error('Rebuild the native app to use sharedNavigation().')
    flight = clipped
      ? A.captureClippedNavigationImage(view.nativeViewProtected, radius, budget)
      : A.captureNavigationImage(view.nativeViewProtected, radius, budget)
  }
  if (!flight) return
  const ios = isIOS ? (flight as JoltSharedLayoutFlight) : undefined
  const android = isIOS
    ? undefined
    : (flight as org.rafaelaugusto.jolt.SharedLayoutFlight)
  const A = Native as typeof org.rafaelaugusto.jolt.SharedLayoutFlight
  const handle: Flight = {
    holdPage: (page, budget) =>
      ios
        ? ios.holdPageMaxPixels(page.nativeViewProtected, budget)
        : android!.holdPage(page.nativeViewProtected, budget),
    fade: (duration, done) =>
      ios
        ? ios.fadeOnEnd(duration, done)
        : android!.fade(duration, new A.Listener({ onEnd: done })),
    pixels: () => flight.pixels(),
    state: () => flight.state(),
    prepare: (target, _image, radius, budget) =>
      ios
        ? ios.prepareNavigationImageRadiusMaxPixels(
            target.nativeViewProtected,
            radius,
            budget,
          )
        : android!.prepareNavigationImage(target.nativeViewProtected, radius, budget),
    freeze: () => false,
    play: (json, done) =>
      ios
        ? ios.playOnEnd(json, done)
        : android!.play(json, new A.Listener({ onEnd: done })),
    dispose: () => flight.dispose(),
  }
  if (android) {
    handle.hideTarget = (target) => android.hideTarget(target.nativeViewProtected)
    handle.releaseTargets = () => android.releaseTargets()
  }
  return handle
}
