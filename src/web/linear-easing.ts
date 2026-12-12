import type { Point } from './curve.js'
import { isTransform } from './properties.js'
import { multiplicative, type Property } from './types.js'

export interface Contribution {
  property: Property
  points: readonly Point[]
  time: number
  paused: boolean
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const percent = (value: number) => `${+(value * 100).toFixed(4)}%`

/**
 * The CSS `linear()` easing that plays every contribution between its first and last
 * pose, when they all follow one normalized curve from the start. Each transform
 * argument and the opacity are then affine in that curve's progress, which is how
 * browsers interpolate two keyframes with matching transform functions.
 */
export function sharedProgress(
  entries: readonly Contribution[],
  duration: number,
  tolerance: Partial<Record<Property, number>>,
) {
  let reference: readonly Point[] | undefined
  let progress: number[] | undefined
  const varying = new Set<Property>()
  for (const entry of entries) {
    const { property, points } = entry
    if (entry.paused || entry.time !== 0) return undefined
    if (property !== 'opacity' && !isTransform(property)) return undefined
    const from = points[0]!.value,
      to = points.at(-1)!.value
    if (points.every((point) => point.value === from)) continue
    if (from === to) return undefined
    // The browser clamps opacity after interpolating, which matches only inside [0, 1].
    if (property === 'opacity' && (clamp(from) !== from || clamp(to) !== to))
      return undefined
    for (let i = 1; i < points.length; i++)
      if (points[i]!.time <= points[i - 1]!.time) return undefined
    if (multiplicative(property) && varying.has(property)) return undefined
    varying.add(property)
    const normalized = points.map((point) => (point.value - from) / (to - from))
    if (!reference) {
      reference = points
      progress = normalized
      continue
    }
    if (points.length !== reference.length) return undefined
    const limit = tolerance[property]! / Math.abs(to - from)
    for (let i = 0; i < points.length; i++)
      if (
        points[i]!.time !== reference[i]!.time ||
        Math.abs(normalized[i]! - progress![i]!) > limit
      )
        return undefined
  }
  if (!reference || reference.at(-1)!.time !== duration) return undefined
  return `linear(${reference
    .map((point, i) => `${+progress![i]!.toFixed(6)} ${percent(point.time / duration)}`)
    .join(', ')})`
}
