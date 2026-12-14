import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { animate, createPreset, definePreset, sequence } from '../src/index.js'
import {
  curveTableUse,
  forgetCurveTables,
  registerCurveTables,
} from '../src/core/curve-tables.js'
import * as sampling from '../src/core/sampling.js'
import { forgetSharedMotions } from '../src/core/track.js'
import { curveTableModule, nativeCurveTables } from '../src/compiler/native.js'
import { scriptPresets, scriptStaticCalls } from '../src/compiler/scan.js'
import { createView, driver } from './helpers.js'

declare module '../src/presets.js' {
  interface Presets {
    compileRise: true
    compileGlow: true
  }
}

const calls = [
  { animation: 'fadeInUp', options: { stagger: 30 } },
  { animation: 'popIn' },
  { animation: { x: [0, 120], opacity: [0, 1] }, options: 'bouncy' },
  {
    animation: { y: [0, 40, 10] },
    options: { duration: 500, times: [0, 0.3, 1], ease: 'easeOut' },
  },
  { animation: { rotate: [0, 180] }, options: { stiffness: 200, damping: 14 } },
] as const

function play() {
  const tracks = []
  for (const call of calls) {
    driver.played.length = 0
    const rows = [createView(), createView(), createView()]
    animate(rows, call.animation as never, (call as { options?: never }).options)
    tracks.push(
      ...driver.played.map(({ track }) => ({
        property: track.property,
        delay: track.delay,
        duration: track.duration,
        times: [...track.times],
        values: [...track.values],
        sampling: track.sampling,
      })),
    )
  }
  return tracks
}

beforeEach(() => {
  forgetSharedMotions()
  forgetCurveTables()
})
afterEach(() => {
  vi.restoreAllMocks()
  forgetCurveTables()
})

describe('native curve tables', () => {
  it('plays the arrays sampled at build time without sampling at startup', () => {
    const sampled = play()
    const tables = calls.flatMap((call) =>
      nativeCurveTables({
        animation: call.animation,
        options: (call as { options?: never }).options,
      } as never),
    )
    expect(tables.length).toBeGreaterThanOrEqual(7)
    registerCurveTables(JSON.parse(JSON.stringify(tables)))
    forgetSharedMotions()
    const sample = vi.spyOn(sampling, 'sampleCurve')
    const tabled = play()
    expect(sample).not.toHaveBeenCalled()
    expect(curveTableUse.hits).toBeGreaterThanOrEqual(tables.length)
    expect(tabled.map(({ sampling: _, ...track }) => track)).toEqual(
      sampled.map(({ sampling: _, ...track }) => track),
    )
  })

  it('keys tables by their inputs, so a different curve samples as before', () => {
    registerCurveTables(
      nativeCurveTables({ animation: { x: [0, 100] }, options: 'bouncy' }),
    )
    const sample = vi.spyOn(sampling, 'sampleCurve')
    animate(createView(), { x: [0, 100] }, 'snappy')
    expect(sample).toHaveBeenCalled()
    expect(curveTableUse.hits).toBe(0)
  })

  it('leaves motion that depends on the view to the runtime', () => {
    expect(nativeCurveTables({ animation: { x: 100 } })).toEqual([])
    expect(
      nativeCurveTables({ animation: { backgroundColor: ['#000', '#fff'] } }),
    ).toEqual([])
    expect(
      nativeCurveTables({ animation: 'fadeInUp', options: { relative: true } }),
    ).toEqual([])
  })

  it('finds static calls in scripts and writes a registration module', () => {
    const found = scriptStaticCalls(`
      import { animate } from '@rafaelaugusto/jolt'
      animate(view, 'fadeIn')
      animate(rows, { opacity: [0, 1] }, { duration: 200 })
      animate(view, preset)
      animate(view, 'zoomIn', { duration: props.duration })
      // animate(view, 'popIn')
      const text = "animate(view, 'popIn')"
    `)
    expect(found).toEqual([
      { animation: 'fadeIn', options: undefined },
      { animation: { opacity: [0, 1] }, options: { duration: 200 } },
    ])
    const module = curveTableModule(found.flatMap((call) => nativeCurveTables(call)))
    expect(module).toMatch(
      /^import \{ registerCurveTables \} from "@rafaelaugusto\/jolt\/compiled"\n/,
    )
    const list = /registerCurveTables\((\[.*\])\)\n$/s.exec(module)![1]!
    expect(JSON.parse(list).length).toBeGreaterThan(1)
    expect(() => registerCurveTables(JSON.parse(list))).not.toThrow()
  })

  it('rejects malformed tables', () => {
    expect(() => registerCurveTables([['x', 1, 1, [0], [0]]])).toThrow(TypeError)
    expect(() => registerCurveTables('x' as never)).toThrow(TypeError)
  })

  it('samples sequence steps and presets the app defines', () => {
    const source = `
      import { createPreset, definePreset, sequence, timeline } from '@rafaelaugusto/jolt'
      definePreset('compileRise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
      definePreset('compileGlow', {
        keyframes: { opacity: [0.4, 1], scaleX: [0.9, 1] },
        transition: { type: 'spring', stiffness: 260, damping: 20 },
      })
      sequence([
        [logo, 'popIn'],
        [title, 'compileRise', { at: '<' }],
        [badge, { x: [0, 40] }, { duration: 200, at: '<' }],
      ])
      timeline([[card, 'compileGlow', { at: 0 }], () => animate(card, preset)])
    `
    const found = scriptStaticCalls(source)
    expect(found).toEqual([
      { animation: 'popIn' },
      { animation: 'compileRise', options: {} },
      { animation: { x: [0, 40] }, options: { duration: 200 } },
      { animation: 'compileGlow', options: {} },
    ])
    const custom = scriptPresets(source)
    expect([...custom.keys()]).toEqual(['compileRise', 'compileGlow'])
    const tables = found.flatMap((call) => nativeCurveTables(call, custom))
    expect(nativeCurveTables({ animation: 'compileRise' })).toEqual([])
    registerCurveTables(JSON.parse(JSON.stringify(tables)))
    definePreset('compileRise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
    definePreset('compileGlow', {
      keyframes: { opacity: [0.4, 1], scaleX: [0.9, 1] },
      transition: { type: 'spring', stiffness: 260, damping: 20 },
    })
    const sample = vi.spyOn(sampling, 'sampleCurve')
    driver.played.length = 0
    sequence([
      [createView(), 'popIn'],
      [createView(), 'compileRise', { at: '<' }],
      [createView(), { x: [0, 40] }, { duration: 200, at: '<' }],
      [createView(), 'compileGlow', { at: '<' }],
    ])
    expect(driver.played.length).toBeGreaterThanOrEqual(tables.length)
    expect(sample).not.toHaveBeenCalled()
    expect(curveTableUse.hits).toBeGreaterThanOrEqual(tables.length)
  })
})
