import type { View } from '@nativescript/core'
import type { FrameRateTier } from '../core/frame-rate.js'
import { trackFrameRate } from '../frame-rate.js'
import type { Track } from '../track.js'
import type { Driver } from './index.js'

type NativeView = android.view.View & {
  getRequestedFrameRate(): number
  setRequestedFrameRate(rate: number): void
}

const ranks: Record<FrameRateTier, number> = { low: 0, standard: 1, maximum: 2 }
const categories: Record<FrameRateTier, string> = {
  low: 'REQUESTED_FRAME_RATE_CATEGORY_LOW',
  standard: 'REQUESTED_FRAME_RATE_CATEGORY_NORMAL',
  maximum: 'REQUESTED_FRAME_RATE_CATEGORY_HIGH',
}
const requests = new WeakMap<
  NativeView,
  { original: number; applied: number; tiers: Map<object, FrameRateTier> }
>()

function apply(native: NativeView) {
  const entry = requests.get(native)!
  let top: FrameRateTier | undefined
  for (const tier of entry.tiers.values())
    if (!top || ranks[tier] > ranks[top]) top = tier
  const rate = top
    ? ((android.view.View as unknown as Record<string, number>)[categories[top]] ??
      entry.original)
    : entry.original
  if (!Object.is(rate, entry.applied)) native.setRequestedFrameRate(rate)
  entry.applied = rate
  if (!top) requests.delete(native)
}

/**
 * Android 15+: a view asks for the highest tier among its playing tracks, and gets its
 * own request back when the last one ends. Returns the release, or undefined when the
 * policy or the platform leaves the frame rate alone.
 */
export function requestFrameRate(view: View, track: Track): (() => void) | undefined {
  if (android.os.Build.VERSION.SDK_INT < 35) return undefined
  const native = view.nativeViewProtected as NativeView | undefined
  if (!native || typeof native.setRequestedFrameRate !== 'function') return undefined
  const tier = trackFrameRate(view, track)
  if (!tier) return undefined
  let entry = requests.get(native)
  if (!entry) {
    const original = native.getRequestedFrameRate()
    requests.set(native, (entry = { original, applied: original, tiers: new Map() }))
  }
  const key = {}
  entry.tiers.set(key, tier)
  apply(native)
  return () => {
    const current = requests.get(native)
    if (current?.tiers.delete(key)) apply(native)
  }
}

/** Wraps `play` so each animation holds its frame-rate request until it ends or stops. */
export function withFrameRates(driver: Driver): Driver {
  const play = driver.play
  driver.play = (view, track, startedAt, onEnd) => {
    const release = requestFrameRate(view, track)
    if (!release) return play.call(driver, view, track, startedAt, onEnd)
    const handle = play.call(driver, view, track, startedAt, (finished) => {
      release()
      onEnd(finished)
    }) as { cancel(): void }
    const cancel = handle.cancel
    handle.cancel = () => {
      release()
      cancel.call(handle)
    }
    return handle
  }
  return driver
}
