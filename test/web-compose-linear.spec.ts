import { describe, expect, it } from 'vitest'
import { createTrack } from '../src/core/track.js'
import { resolveTransition } from '../src/core/transition.js'
import { flatten, sampled } from '../src/web/curve.js'
import { sharedProgress, type Contribution } from '../src/web/linear-easing.js'
import type { Property } from '../src/web/types.js'

const spring = { type: 'spring', stiffness: 300, damping: 18 } as const
const tolerance = { x: 0.05, y: 0.05, scaleX: 0.0002, scaleY: 0.0002, opacity: 0.0002 }

function contribution(
  property: Property,
  keyframes: number[],
  transition: object = spring,
): Contribution {
  const track = createTrack(
    property as never,
    keyframes,
    resolveTransition(transition as never, property as never, keyframes.length),
    0,
    { timeScale: 1, reducedMotion: false },
  )
  return { property, points: flatten(track, 6001), time: 0, paused: false }
}

const end = (entries: Contribution[]) =>
  Math.max(...entries.map((entry) => entry.points.at(-1)!.time))
const easingOf = (entries: Contribution[]) =>
  sharedProgress(entries, end(entries), tolerance)

/** Evaluates a CSS `linear()` easing the way the specification describes. */
function evaluate(easing: string, progress: number) {
  const stops = easing
    .slice('linear('.length, -1)
    .split(', ')
    .map((stop) => {
      const [output, input] = stop.split(' ')
      return { output: Number(output), input: Number(input!.slice(0, -1)) / 100 }
    })
  let right = stops.findIndex((stop) => stop.input > progress)
  if (right <= 0) right = right === 0 ? 1 : stops.length - 1
  const a = stops[right - 1]!,
    b = stops[right]!
  return a.output + ((b.output - a.output) * (progress - a.input)) / (b.input - a.input)
}

describe('Web springs as CSS linear() easing', () => {
  it('follows the sampled spring within the composition tolerance', () => {
    const x = contribution('x', [0, 240])
    const duration = end([x])
    const easing = easingOf([x])!
    expect(easing).toMatch(/^linear\(0 0%, .* 1 100%\)$/)
    for (let t = 0; t <= duration; t += duration / 97) {
      const played = 240 * evaluate(easing, t / duration)
      expect(Math.abs(played - sampled(x.points, t))).toBeLessThanOrEqual(tolerance.x)
    }
  })

  it('shares one easing between properties on the same normalized curve', () => {
    expect(
      easingOf([
        contribution('scaleX', [1, 1.2]),
        contribution('scaleY', [1, 1.2]),
        contribution('x', [0, 50]),
      ]),
    ).toBeDefined()
  })

  it('needs sampled keyframes when the curves differ', () => {
    expect(
      easingOf([
        contribution('y', [24, 0]),
        contribution('opacity', [0, 1], { duration: 200 }),
      ]),
    ).toBeUndefined()
  })

  it('needs sampled keyframes for resumed, paused, painted and multiplied contributions', () => {
    const x = contribution('x', [0, 100])
    const cases: Contribution[][] = [
      [{ ...x, time: 10 }],
      [{ ...x, paused: true }],
      [{ ...x, property: 'backgroundColor' as Property }],
      [contribution('scaleX', [1, 2]), contribution('scaleX', [1, 0.5])],
      [contribution('opacity', [0, 1.5])],
    ]
    for (const entries of cases) expect(easingOf(entries)).toBeUndefined()
  })

  it('ignores contributions that hold one value', () => {
    expect(
      easingOf([contribution('y', [10, 10]), contribution('x', [0, 80])]),
    ).toBeDefined()
  })
})
