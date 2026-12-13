import type { Track } from './track.js'

export function limitRigTrack(
  original: Track,
  limits?: readonly [number, number],
): Track {
  if (!limits) return original
  const [min, max] = limits,
    clamp = (value: number) => Math.max(min, Math.min(max, value))
  return {
    ...original,
    values: original.values.map(clamp),
    to: clamp(original.to),
    valueAt: (time) => clamp(original.valueAt(time)),
    velocityAt: (time) =>
      original.valueAt(time) <= min || original.valueAt(time) >= max
        ? 0
        : original.velocityAt(time),
  }
}
