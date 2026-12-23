import { describe, expect, it } from 'vitest'
import { createScene } from '../src/core/sampled-scene.js'
import { createRecorder } from '../src/core/scene-record.js'

const arc = (options?: Parameters<typeof createRecorder>[0]) => {
  const recorder = createRecorder(options)
  for (let frame = 0; frame <= 60; frame++) {
    const progress = frame / 60
    recorder.capture(5000 + (frame * 1000) / 60, {
      card: {
        x: progress < 0.5 ? progress * 200 : 100,
        y: 80 * Math.sin(progress * Math.PI),
        opacity: 1,
        scale: 1 + progress * 0.5,
      },
      dot: { x: 40, opacity: progress },
    })
  }
  return recorder
}

describe('motion recording', () => {
  it('keeps the samples a straight line cannot explain', () => {
    const recorder = arc()
    expect(recorder.samples).toBe(122)
    const document = recorder.finish()
    expect(document.motions!.dot).toEqual({
      keyframes: { x: [40, 40], opacity: [0, 1] },
      transition: { duration: 1000, ease: 'linear' },
    })
    const card = document.motions!.card!
    const times = (card.transition as { times: number[] }).times
    expect(times.length).toBeGreaterThan(8)
    expect(times.length).toBeLessThan(24)
    expect(times).toContain(0.5)
    expect(Object.keys(card.keyframes)).toEqual(['x', 'y', 'scale'])
    expect(Object.keys(document.motions!)).toEqual(['card', 'dot'])
    expect(document.sequences!.recording!.steps).toEqual([
      { target: 'card', motion: 'card', at: 0 },
      { target: 'dot', motion: 'dot', at: 0 },
    ])
  })

  it('replays through a scene within the tolerance', () => {
    const scene = createScene(arc().finish(), { sequence: 'recording' })
    expect(scene.duration).toBe(1000)
    for (let frame = 0; frame <= 60; frame++) {
      const progress = frame / 60
      const { card, dot } = scene.sampleAt(progress * 1000).nodes as Record<
        string,
        Record<string, number>
      >
      expect(Math.abs(card!.x! - (progress < 0.5 ? progress * 200 : 100))).toBeLessThan(
        0.51,
      )
      expect(Math.abs(card!.y! - 80 * Math.sin(progress * Math.PI))).toBeLessThan(0.51)
      expect(Math.abs(card!.scaleX! - (1 + progress * 0.5))).toBeLessThan(0.0051)
      expect(Math.abs(dot!.opacity! - progress)).toBeLessThan(0.011)
    }
  })

  it('trades precision for fewer keyframes', () => {
    const loose = arc({ tolerance: { y: 8 } }).finish().motions!.card!
    const tight = arc().finish().motions!.card!
    expect((loose.keyframes.y as number[]).length).toBeLessThan(
      (tight.keyframes.y as number[]).length,
    )
    expect(
      (arc({ tolerance: 200 }).finish().motions!.card!.keyframes.x as number[]).length,
    ).toBe(2)
  })

  it('places nodes that start later and names the sequence', () => {
    const recorder = createRecorder({ sequence: 'drag' })
    recorder.capture(100, { a: { x: 0 } })
    recorder.capture(350, { a: { x: 50 }, b: { rotate: 0 } })
    recorder.capture(600, { b: { rotate: 90 } })
    recorder.cue('drop', 350)
    recorder.cue('early', 20)
    expect(recorder.finish().sequences!.drag!.steps).toEqual([
      { target: 'a', motion: 'a', at: 0 },
      { target: 'b', motion: 'b', at: 250 },
      { cue: 'early', at: 0 },
      { cue: 'drop', at: 250 },
    ])
  })

  it('holds a property a later sample leaves out and replaces a repeated instant', () => {
    const recorder = createRecorder()
    recorder.capture(0, { a: { x: 0, y: 10 } })
    recorder.capture(100, { a: { x: 30 } })
    recorder.capture(100, { a: { x: 40 } })
    expect(recorder.samples).toBe(2)
    expect(recorder.finish().motions!.a!.keyframes).toEqual({ x: [0, 40], y: [10, 10] })
  })

  it('keeps a single sample as a pose', () => {
    const recorder = createRecorder()
    recorder.capture(0, { a: { x: 5 } })
    const document = recorder.finish()
    expect(document.motions!.a).toEqual({
      keyframes: { x: [5, 5] },
      transition: { duration: 0, ease: 'linear' },
    })
    expect(createScene(document, { sequence: 'recording' }).sampleAt(0).nodes).toEqual({
      a: { x: 5 },
    })
  })

  it('rejects what a document cannot hold', () => {
    expect(() => createRecorder({ tolerance: 0 })).toThrow(RangeError)
    expect(() => createRecorder({ tolerance: { x: -1 } })).toThrow(RangeError)
    expect(() => createRecorder().finish()).toThrow('Nothing was captured.')
    const recorder = createRecorder()
    expect(() => recorder.capture(NaN, {})).toThrow(RangeError)
    expect(() => recorder.capture(0, { a: { backgroundColor: 1 } })).toThrow(TypeError)
    recorder.capture(10, { a: { x: 0 } })
    expect(() => recorder.capture(5, { a: { x: 1 } })).toThrow(RangeError)
    expect(() => recorder.capture(20, { a: { y: 1 } })).toThrow('from its first sample')
    expect(() => recorder.capture(20, { a: { x: Infinity } })).toThrow(TypeError)
    expect(() => recorder.cue('x', NaN)).toThrow(RangeError)
    const still = createRecorder()
    still.capture(0, { a: { x: 0, opacity: 1 } })
    still.capture(100, { a: { x: 0, opacity: 1 } })
    expect(() => still.finish()).toThrow('Nothing moved while recording.')
  })
})
