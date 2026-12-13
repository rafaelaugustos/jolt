import { describe, expect, it } from 'vitest'
import { frameRateHertz, frameRateTier } from '../src/core/frame-rate.js'
import { createTrack } from '../src/core/track.js'
import { resolveTransition } from '../src/core/transition.js'
import { configure } from '../src/index.js'

const linear = (property: string, values: number[], duration: number) =>
  ({
    property,
    values,
    times: values.map((_, i) => i / (values.length - 1)),
    duration,
  }) as Parameters<typeof frameRateTier>[0]

describe('frame rate tiers', () => {
  it('splits movement by its fastest on-screen speed', () => {
    expect(frameRateTier(linear('y', [0, 30], 1000))).toBe('low')
    expect(frameRateTier(linear('y', [0, 31], 1000))).toBe('standard')
    expect(frameRateTier(linear('x', [0, 240], 1000))).toBe('standard')
    expect(frameRateTier(linear('x', [0, 241], 1000))).toBe('maximum')
    expect(frameRateTier(linear('x', [0, 10, 10, 200], 1000))).toBe('maximum')
  })

  it('measures scale and rotation at the edge of the view', () => {
    const card = { width: 200, height: 100 }
    expect(frameRateTier(linear('scaleX', [1, 1.5], 1000), card)).toBe('standard')
    expect(frameRateTier(linear('scaleY', [1, 1.5], 1000), card)).toBe('low')
    expect(
      frameRateTier(linear('rotate', [0, 360], 1000), { width: 72, height: 72 }),
    ).toBe('maximum')
    expect(
      frameRateTier(linear('rotate', [0, 45], 1000), { width: 40, height: 40 }),
    ).toBe('low')
    expect(frameRateTier(linear('scaleX', [1, 1.01], 1000))).toBe('maximum')
  })

  it('keeps fades and colors at 60 Hz or below', () => {
    expect(frameRateTier(linear('opacity', [0, 1], 150))).toBe('standard')
    expect(frameRateTier(linear('opacity', [1, 0.4], 800))).toBe('low')
    expect(frameRateTier(linear('backgroundColor', [0xff000000, 0xffffffff], 2000))).toBe(
      'low',
    )
    expect(frameRateTier(linear('backgroundColor', [0xff000000, 0xff0000ff], 200))).toBe(
      'standard',
    )
  })

  it('reads sampled springs, steps and still tracks', () => {
    const spring = createTrack(
      'x',
      [0, 300],
      resolveTransition({ type: 'spring', duration: 500, bounce: 0.2 }, 'x', 2),
      0,
      { timeScale: 1, reducedMotion: false },
    )
    expect(frameRateTier(spring)).toBe('maximum')
    expect(frameRateTier({ ...linear('y', [0, 10], 1000), times: [0, 0] })).toBe(
      'maximum',
    )
    expect(frameRateTier(linear('y', [5, 5], 1000))).toBe('low')
  })

  it('maps tiers to the screen', () => {
    expect(frameRateHertz('maximum', 120)).toBe(120)
    expect(frameRateHertz('standard', 120)).toBe(60)
    expect(frameRateHertz('low', 120)).toBe(30)
    expect(frameRateHertz('standard', 50)).toBe(50)
  })

  it('validates the configuration', () => {
    expect(() => configure({ frameRate: 'fast' as 'motion' })).toThrow(
      "Frame rate must be 'maximum' or 'motion'",
    )
    configure({ frameRate: 'motion' })
    configure({ frameRate: 'maximum' })
  })
})
