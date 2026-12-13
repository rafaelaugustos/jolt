import { describe, expect, it } from 'vitest'
import { LINEAR_TOLERANCE, simplifyLinear } from '../src/compiler/linear.js'
import { solveSpring, springPhysics } from '../src/core/spring.js'

const stopsOf = (easing: string) =>
  /^linear\((.*)\)$/
    .exec(easing)![1]!
    .split(',')
    .map((stop) => {
      const [value, time] = stop.trim().split(/\s+/)
      return { value: Number(value), time: parseFloat(time!) }
    })

const at = (stops: { value: number; time: number }[], time: number) => {
  const after = stops.findIndex((stop) => stop.time >= time)
  if (after <= 0) return stops[Math.max(0, after)]!.value
  const a = stops[after - 1]!,
    b = stops[after]!
  return a.value + ((b.value - a.value) * (time - a.time)) / (b.time - a.time)
}

function springEasing(bounce: number) {
  const motion = solveSpring(springPhysics({ duration: 500, bounce }), 0, 1, 0, 0.001)
  const stops: string[] = []
  for (let time = 0; ; time = Math.min(motion.duration, time + 1000 / 60)) {
    stops.push(
      `${+motion.position(time).toFixed(4)} ${+((time / motion.duration) * 100).toFixed(3)}%`,
    )
    if (time >= motion.duration) break
  }
  return `linear(${stops})`
}

describe('simplifyLinear', () => {
  for (const bounce of [0, 0.15, 0.4])
    it(`keeps a spring with bounce ${bounce} within the tolerance of every stop`, () => {
      const original = springEasing(bounce)
      const simplified = simplifyLinear(original)
      const before = stopsOf(original),
        after = stopsOf(simplified)
      expect(after.length).toBeLessThan(before.length * 0.75)
      expect(after[0]).toEqual(before[0])
      expect(after.at(-1)).toEqual(before.at(-1))
      for (const stop of before)
        expect(Math.abs(at(after, stop.time) - stop.value)).toBeLessThanOrEqual(
          LINEAR_TOLERANCE + 1e-9,
        )
    })

  it('returns other easings unchanged', () => {
    for (const easing of [
      'linear',
      'ease-out',
      'cubic-bezier(0.2, 0, 0, 1)',
      'linear(0, 1)',
      'linear(0, 0.5 50%, 1)',
    ])
      expect(simplifyLinear(easing)).toBe(easing)
  })
})
