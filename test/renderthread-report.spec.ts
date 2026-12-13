import { describe, expect, it } from 'vitest'
import { summarizeTrial } from '../benchmarks/android-renderthread-report.mjs'

const box = { left: 0, top: 0, right: 100, bottom: 100, area: 10000 }
const times = Array.from({ length: 101 }, (_, index) => index * 0.02)
const intervals = (moving: (index: number) => boolean) =>
  Array.from({ length: 100 }, (_, index) => (moving(index) ? 900 : 0))
const measurement = () => ({
  times,
  boxes: { jolt: box, surface: box, texture: box },
  changes: {
    jolt: intervals((index) => index >= 10 && index < 90 && (index < 31 || index > 45)),
    surface: intervals((index) => index >= 10 && index < 90),
    texture: intervals(
      (index) => index >= 10 && index < 90 && (index < 31 || index > 45),
    ),
  },
})

describe('RenderThread research recordings', () => {
  it('finds the blocked window from the main-thread reference', () => {
    const result = summarizeTrial(measurement(), 'main')
    if ('error' in result) throw Error(result.error)
    expect(result.startMs).toBe(220)
    expect(result.window).toEqual({ fromMs: 620, toMs: 940, durationMs: 320 })
    expect(result.duringWork.surface).toMatchObject({
      longestStillMs: 20,
      updating: true,
    })
    expect(result.duringWork.texture).toMatchObject({
      changed: 1,
      longestStillMs: 320,
      updating: false,
    })
  })
  it('uses the scheduled window when nothing blocks', () => {
    const result = summarizeTrial(measurement(), 'idle')
    if ('error' in result) throw Error(result.error)
    expect(result.window).toEqual({ fromMs: 620, toMs: 920, durationMs: 300 })
  })
  it('ignores isolated recording noise before the trial starts', () => {
    const noisy = measurement()
    noisy.changes.jolt[0] = 900
    const result = summarizeTrial(noisy, 'main')
    if ('error' in result) throw Error(result.error)
    expect(result.startMs).toBe(220)
  })
  it('reports a reference that never moves', () => {
    const still = measurement()
    still.changes.jolt = intervals(() => false)
    expect(summarizeTrial(still, 'main')).toEqual({ error: 'The reference never moved.' })
  })
})
