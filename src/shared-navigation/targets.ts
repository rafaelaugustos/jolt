import { Image, type Page, type View } from '@nativescript/core'

export function find(page: Page | undefined, tag: string, attachedOnly = false): View[] {
  const matches: View[] = []
  const visit = (view: View) => {
    // Nested Frames own their own identities and navigation.
    if (view !== page && (view.typeName === 'Frame' || view.typeName === 'Page')) return
    if (
      view.sharedTransitionTag === tag &&
      !view.sharedTransitionIgnore &&
      (!attachedOnly ||
        (!!view.nativeViewProtected &&
          (typeof view.getLocationInWindow === 'function'
            ? view.getLocationInWindow() !== undefined
            : view.isLoaded)))
    )
      matches.push(view)
    view.eachChildView((child) => (visit(child), true))
  }
  if (page) visit(page)
  return matches
}
export const radius = (view: View) =>
  typeof view.borderRadius === 'number' ? view.borderRadius : 0
export function supportedImage(view: View): view is Image {
  return (
    view instanceof Image &&
    !!view.imageSource &&
    !view.isLoading &&
    (view.stretch === 'aspectFill' || view.stretch === 'aspectFit') &&
    !view.tintColor
  )
}
export function assertTag(tag: unknown) {
  if (typeof tag !== 'string' || !tag.trim())
    throw new TypeError('A nonempty sharedTransitionTag is required.')
}
export function assertNavigate(fn: unknown) {
  if (typeof fn !== 'function') throw new TypeError('A navigation callback is required.')
}
export function assertBudget(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 32_000_000)
    throw new RangeError('maxSnapshotPixels must be a positive integer at most 32000000.')
}
export function assertVelocity(velocity: Readonly<{ x: number; y: number }> | undefined) {
  if (velocity && (!Number.isFinite(velocity.x) || !Number.isFinite(velocity.y)))
    throw new RangeError('Navigation velocity must contain finite x and y values.')
}
