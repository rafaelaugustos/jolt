import { describe, expect, it } from 'vitest'
import type { MotionDocument, SequenceStepDescription } from '../src/core/description.js'
import { createScene, type SceneOptions } from '../src/core/sampled-scene.js'

const scene = (
  steps: readonly SequenceStepDescription[],
  options?: SceneOptions,
  rest: Partial<MotionDocument> = {},
) => createScene({ version: 1, sequences: { main: { steps } }, ...rest }, options)
const linear = (duration: number) => ({ duration, ease: 'linear' }) as const
const move = (x: number | (number | null)[], transition: object = linear(1000)) => ({
  keyframes: { x },
  transition,
})

describe('sampled scenes', () => {
  it('answers any instant in any order', () => {
    const intro = scene([{ target: 'card', motion: move([0, 100]) }])
    expect(intro.duration).toBe(1000)
    const backwards = [1000, 750, 250, 0].map((t) => intro.sampleAt(t).nodes.card!.x)
    expect(backwards).toEqual([100, 75, 25, 0])
    expect(intro.sampleAt(250)).toEqual({ time: 250, nodes: { card: { x: 25 } } })
  })

  it('clamps to the scene and rejects times that are not numbers', () => {
    const intro = scene([{ target: 'card', motion: move([0, 100]) }])
    expect(intro.sampleAt(-50).time).toBe(0)
    expect(intro.sampleAt(Infinity)).toEqual(intro.sampleAt(1000))
    expect(() => intro.sampleAt(NaN)).toThrow(RangeError)
  })

  it('places steps after, with and around the previous one', () => {
    const plan = scene([
      { target: 'a', motion: move([0, 1]) },
      { target: 'b', motion: move([0, 1], linear(500)) },
      { target: 'c', motion: move([0, 1], linear(100)), at: '<' },
      { cue: 'overlap', at: '-50' },
      { cue: 'later', at: '+200' },
      { cue: 'fixed', at: 300 },
    ])
    expect(plan.cues).toEqual([
      { name: 'fixed', at: 300 },
      { name: 'overlap', at: 1050 },
      { name: 'later', at: 1250 },
    ])
    expect(plan.sampleAt(1250).nodes.b!.x).toBe(0.5)
    expect(plan.duration).toBe(1500)
  })

  it('moves on when a spring arrives, before it settles', () => {
    const plan = scene([
      { target: 'card', motion: { keyframes: { x: [0, 100] }, transition: 'bouncy' } },
      { cue: 'arrived' },
    ])
    expect(plan.cues[0]!.at).toBeGreaterThan(0)
    expect(plan.cues[0]!.at).toBeLessThan(plan.duration)
  })

  it('continues from the value and velocity a later step interrupts', () => {
    const plan = scene([
      { target: 'card', motion: move([0, 1000]) },
      {
        target: 'card',
        motion: { keyframes: { x: 0 }, transition: { type: 'spring' } },
        at: 500,
      },
    ])
    const x = (t: number) => plan.sampleAt(t).nodes.card!.x as number
    expect(x(500)).toBeCloseTo(500, 6)
    expect(x(505)).toBeGreaterThan(503)
    expect(x(plan.duration)).toBeCloseTo(0, 6)
  })

  it('launches absolute steps in time order, whatever their place in the list', () => {
    const plan = scene([
      { target: 'card', motion: move([null, 200]), at: 1000 },
      { target: 'card', motion: move([0, 100]), at: 0 },
    ])
    expect(plan.sampleAt(1500).nodes.card!.x).toBe(150)
  })

  it('staggers the nodes behind a slot', () => {
    const plan = scene(
      [{ target: 'cards', motion: { ...move([0, 100]), stagger: 100 } }],
      { targets: { cards: ['one', 'two', 'three'] } },
    )
    const { nodes } = plan.sampleAt(500)
    expect([nodes.one!.x, nodes.two!.x, nodes.three!.x]).toEqual([50, 40, 30])
    expect(plan.duration).toBe(1200)
  })

  it('starts from the given nodes and keeps the ones nothing animates', () => {
    const plan = scene([{ target: 'card', motion: move(100) }], {
      nodes: { card: { x: 40, scale: 2 }, badge: { opacity: 0.5 } },
    })
    expect(plan.sampleAt(500).nodes).toEqual({
      card: { x: 70, scaleX: 2, scaleY: 2 },
      badge: { opacity: 0.5 },
    })
  })

  it('leaves a node alone until its step starts', () => {
    const plan = scene([{ target: 'card', motion: move([50, 100]), at: 400 }])
    expect(plan.sampleAt(399).nodes.card!.x).toBe(0)
    expect(plan.sampleAt(400).nodes.card!.x).toBe(50)
  })

  it('composes relative values and named layers', () => {
    const plan = scene(
      [
        { target: 'card', motion: { ...move([0, 10]), relative: true } },
        {
          target: 'card',
          motion: {
            keyframes: { x: [0, 5], scale: [1, 2] },
            transition: linear(1000),
            layer: 'pulse',
          },
          at: '<',
        },
      ],
      { nodes: { card: { x: 100, scale: 3 } } },
    )
    expect(plan.sampleAt(1000).nodes.card).toEqual({ x: 115, scaleX: 6, scaleY: 6 })
  })

  it('mixes colors and asks for a missing starting color', () => {
    const motion = { keyframes: { backgroundColor: '#fff' }, transition: linear(100) }
    const plan = scene([{ target: 'card', motion }], {
      nodes: { card: { backgroundColor: 'rgb(0 0 0 / 50%)' } },
    })
    expect(plan.sampleAt(0).nodes.card!.backgroundColor).toBe('rgba(0, 0, 0, 0.502)')
    expect(plan.sampleAt(100).nodes.card!.backgroundColor).toBe('rgba(255, 255, 255, 1)')
    expect(() => scene([{ target: 'card', motion }])).toThrow(/starting backgroundColor/)
  })

  it('follows and orients along a path', () => {
    const plan = scene([
      {
        target: 'dot',
        motion: {
          keyframes: {},
          path: 'M0 0 L0 100',
          orient: true,
          transition: linear(1000),
        },
      },
    ])
    const { x, y, rotate } = plan.sampleAt(500).nodes.dot as Record<string, number>
    expect([x, y, rotate].map((value) => +value!.toFixed(3))).toEqual([0, 50, 90])
  })

  it('resolves parameters, named curves and per-property curves', () => {
    const plan = scene(
      [{ target: 'card', motion: 'enter' }],
      { parameters: { distance: 80 } },
      {
        parameters: { distance: 10, unused: null },
        curves: { slow: linear(1000), quick: linear(200) },
        motions: {
          enter: {
            keyframes: { x: [0, { param: 'distance' }], opacity: [0, 1] },
            transition: 'slow',
            properties: { opacity: 'quick' },
          },
        },
      },
    )
    expect(plan.sampleAt(100).nodes.card).toEqual({ x: 8, opacity: 0.5 })
  })

  it('holds spatial motion at its end under reduced motion', () => {
    const plan = scene(
      [
        {
          target: 'card',
          motion: {
            keyframes: { x: [0, 100], opacity: [0, 1] },
            transition: linear(200),
          },
        },
      ],
      { reducedMotion: true },
    )
    expect(plan.sampleAt(100).nodes.card).toEqual({ x: 100, opacity: 0.5 })
  })

  it('draws the same random pauses for the same seed', () => {
    const steps = [
      {
        target: 'card',
        motion: move([0, 100], { ...linear(100), repeat: 6, repeatDelay: [10, 400] }),
      },
    ] as const
    expect(scene(steps, { seed: 0.3 }).duration).toBe(
      scene(steps, { seed: 0.3 }).duration,
    )
    expect(scene(steps, { seed: 0.3 }).duration).not.toBe(
      scene(steps, { seed: 0.7 }).duration,
    )
  })

  it('samples endless steps but refuses to list or follow them', () => {
    const motion = move([0, 100], { ...linear(100), repeat: 'infinite' })
    const plan = scene([{ target: 'card', motion }])
    expect(plan.duration).toBe(Infinity)
    expect(plan.sampleAt(100_050).nodes.card!.x).toBeCloseTo(50, 6)
    expect(() => [...plan.frames(60)]).toThrow(/repeats forever/)
    expect(() => scene([{ target: 'card', motion }, { cue: 'end' }])).toThrow(
      /never starts/,
    )
  })

  it('lists every frame at a fixed rate, ending settled', () => {
    const plan = scene([{ target: 'card', motion: move([0, 100]) }])
    const frames = [...plan.frames(30)]
    expect(frames).toHaveLength(31)
    expect(frames[15]!.nodes.card!.x).toBeCloseTo(50, 6)
    expect(frames.at(-1)).toEqual(plan.sampleAt(plan.duration))
    expect(() => [...plan.frames(0)]).toThrow(RangeError)
  })

  it('reports unknown sequences and values that need a layout', () => {
    const steps = [{ cue: 'x' }]
    const two: MotionDocument = {
      version: 1,
      sequences: { a: { steps }, b: { steps } },
    }
    expect(() => createScene(two)).toThrow(/Choose a sequence: a, b/)
    expect(() => createScene(two, { sequence: 'c' })).toThrow(/Unknown sequence/)
    expect(createScene(two, { sequence: 'b' }).cues).toHaveLength(1)
    expect(() =>
      scene([{ target: 'card', motion: { keyframes: { borderRadius: [0, '50%'] } } }]),
    ).toThrow(/no layout/)
  })
})
