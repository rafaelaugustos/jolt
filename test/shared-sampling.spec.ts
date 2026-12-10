import { describe, expect, it } from 'vitest'
import { animate } from '../src/index.js'
import { cubicBezier, type EasingFunction } from '../src/core/easing.js'
import type { Property } from '../src/core/properties.js'
import { presets } from '../src/core/presets.js'
import { createTrack, forgetSharedMotions } from '../src/core/track.js'
import type { Curve, ResolvedTransition } from '../src/core/transition.js'
import type { PresetName } from '../src/presets.js'
import { createView, driver } from './helpers.js'

const settings = { timeScale: 1, reducedMotion: false }
const spring: Curve = {
  type: 'spring',
  physics: { stiffness: 300, damping: 20, mass: 1 },
  velocity: undefined,
}
const tween = (ease: EasingFunction, duration = 300): Curve => ({
  type: 'tween',
  duration,
  ease: [ease],
  times: undefined,
})
const transition = (curve: Curve, delay = 0): ResolvedTransition => ({
  curve,
  delay,
  repeat: 0,
  reverse: false,
})
const track = (
  property: Property,
  keyframes: number[],
  curve: Curve,
  velocity = 0,
  timeScale = 1,
) =>
  createTrack(property, keyframes, transition(curve), velocity, {
    ...settings,
    timeScale,
  })

describe('shared curve sampling', () => {
  it('samples each curve of a stagger once', () => {
    const rows = Array.from({ length: 200 }, () => createView())
    animate(rows, 'fadeInUp', { stagger: 30 })
    const tracks = driver.played.map(({ track }) => track)
    expect(tracks).toHaveLength(400)
    expect(new Set(tracks.map((track) => track.values)).size).toBe(2)
    expect(new Set(tracks.map((track) => track.times)).size).toBe(2)
    expect(new Set(tracks.map((track) => track.delay)).size).toBe(200)
  })

  it('samples rows that start from different values separately', () => {
    const rows = [0, 40, 80].map((x) => {
      const view = createView()
      view.translateX = x
      return view
    })
    animate(rows, { x: 200 }, { duration: 300 })
    const values = driver.played.map(({ track }) => track.values)
    expect(new Set(values).size).toBe(3)
    expect(values.map((curve) => curve[0])).toEqual([0, 40, 80])
  })

  it('reuses a trajectory across calls with the same inputs', () => {
    const first = track('x', [0, 120], spring, 0)
    const second = createTrack('x', [0, 120], transition(spring, 400), 0, settings)
    expect(second.values).toBe(first.values)
    expect(second.times).toBe(first.times)
    expect(second.delay).toBe(400)
    expect(second.arrival - second.delay).toBeCloseTo(first.arrival, 9)
  })

  it('keeps inputs that change the trajectory apart', () => {
    const base = track('x', [0, 100], spring)
    const variants = [
      track('x', [0, 101], spring),
      track('y', [0, 100], spring),
      track('x', [0, 100], spring, 500),
      track('x', [0, 100], spring, 0, 2),
      track('x', [0, 100], { ...spring, physics: { ...spring.physics, damping: 21 } }),
      track('x', [0, 100], { ...spring, velocity: 200 }),
    ]
    for (const variant of variants) expect(variant.values).not.toBe(base.values)
    expect(variants[2]!.values).not.toEqual(base.values)
    expect(variants[3]!.duration).toBeCloseTo(base.duration / 2)
  })

  it('shares Bézier curves by identity', () => {
    const ease = cubicBezier(0.2, 0.8, 0.2, 1)
    expect(track('x', [0, 50], tween(ease)).values).toBe(
      track('x', [0, 50], tween(ease)).values,
    )
    expect(track('x', [0, 50], tween(ease)).values).not.toBe(
      track('x', [0, 50], tween(cubicBezier(0.2, 0.8, 0.2, 1))).values,
    )
  })

  it('samples user easing functions on every track', () => {
    const ease = (progress: number) => progress * progress
    const first = track('x', [0, 60], tween(ease))
    const second = track('x', [0, 60], tween(ease))
    expect(second.values).not.toBe(first.values)
    expect(second.values).toEqual(first.values)
  })

  it('gives every preset the same tracks whether or not they were shared', () => {
    const play = (name: PresetName) => {
      driver.played = []
      animate(createView(), name)
      return driver.played.map(({ track }) => ({
        property: track.property,
        duration: track.duration,
        arrival: track.arrival,
        times: track.times,
        values: track.values,
        sampling: track.sampling,
      }))
    }
    for (const name of Object.keys(presets) as PresetName[]) {
      forgetSharedMotions()
      const fresh = play(name)
      const shared = play(name)
      forgetSharedMotions()
      expect(shared, name).toEqual(fresh)
      expect(play(name), name).toEqual(fresh)
    }
  })

  it('keeps a bounded number of trajectories, most recently used first', () => {
    const kept = track('x', [1000, 1100], spring)
    const evicted = track('x', [2000, 2100], spring)
    for (let i = 0; i < 63; i++) {
      track('x', [3000 + i, 3100], spring)
      if (i === 30) track('x', [1000, 1100], spring)
    }
    expect(track('x', [1000, 1100], spring).values).toBe(kept.values)
    const recomputed = track('x', [2000, 2100], spring)
    expect(recomputed.values).not.toBe(evicted.values)
    expect(recomputed.values).toEqual(evicted.values)
    expect(recomputed.times).toEqual(evicted.times)
  })
})
