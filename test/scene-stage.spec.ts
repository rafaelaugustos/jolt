import { describe, expect, it } from 'vitest'
import type { SequenceStepDescription } from '../src/core/description.js'
import { createScene } from '../src/core/sampled-scene.js'
import {
  amplitudeEnvelope,
  detectBeats,
  pausesBetween,
  stageScene,
  type SceneStaging,
} from '../src/core/scene-stage.js'

const linear = (duration: number) => ({ duration, ease: 'linear' }) as const
const slide = (
  target: string,
  x: number[],
  duration = 1000,
  at?: number,
): SequenceStepDescription => ({
  target,
  motion: { keyframes: { x }, transition: linear(duration) },
  ...(at === undefined ? {} : { at }),
})
const scene = (...steps: SequenceStepDescription[]) =>
  createScene({ version: 1, sequences: { main: { steps } } }, { sequence: 'main' })
const stage = (staging: SceneStaging, ...steps: SequenceStepDescription[]) =>
  stageScene(scene(...(steps.length ? steps : [slide('a', [0, 200])])), staging)
const box = (x: number, y: number, z = 0) => ({ x, y, width: 40, height: 40, z })
const view = { width: 400, height: 300 }
const at = (
  staged: ReturnType<typeof stage>,
  time: number,
  node: string,
  property: string,
) => staged.sampleAt(time).nodes[node]![property] as number

describe('audio', () => {
  const audio = {
    envelope: { interval: 100, values: [0, 1, 0.5, 0] },
    marks: [
      { time: 0, type: 'beat' },
      { time: 500, type: 'beat', value: 0.5 },
      { time: 100, type: 'word', value: 'hi', duration: 200 },
      { time: 100, type: 'phoneme', value: 'AA', duration: 100 },
      { time: 200, type: 'phoneme', value: 'M', duration: 100 },
    ],
  }
  const drive = (extra: object) =>
    stage({
      audio: {
        ...audio,
        drive: [{ node: 'a', property: 'scale', source: 'envelope', ...extra }],
      },
    })

  it('follows loudness', () => {
    const loud = drive({ amount: 0.5 })
    expect(at(loud, 100, 'a', 'scaleX')).toBe(1.5)
    expect(at(loud, 150, 'a', 'scaleY')).toBe(1.375)
    expect(at(loud, 900, 'a', 'scaleX')).toBe(1)
    const smooth = drive({ smooth: 70, mode: 'set', property: 'y' })
    expect(at(smooth, 100, 'a', 'y')).toBeCloseTo(0.65, 9)
  })

  it('pulses on beats, opens on words and maps phonemes', () => {
    const pulse = drive({
      source: 'beat',
      shape: 'pulse',
      decay: 100,
      property: 'y',
      amount: 10,
    })
    expect(at(pulse, 0, 'a', 'y')).toBe(10)
    expect(at(pulse, 100, 'a', 'y')).toBeCloseTo(10 / Math.E, 9)
    expect(at(pulse, 500, 'a', 'y')).toBeCloseTo(5, 1)
    const gate = drive({ source: 'word', property: 'opacity', mode: 'set' })
    expect(
      [50, 120, 200, 340, 400].map((time) => at(gate, time, 'a', 'opacity')),
    ).toEqual([0, 0.5, 1, 0.5, 0])
    const mouth = drive({
      source: 'phoneme',
      property: 'scaleY',
      mode: 'set',
      values: { AA: 1, M: 0.1 },
      rest: 0.2,
      blend: 50,
    })
    const open = [0, 125, 150, 225, 250, 325, 400].map((time) =>
      at(mouth, time, 'a', 'scaleY'),
    )
    ;[0.2, 0.6, 1, 0.55, 0.1, 0.15, 0.2].forEach((value, index) =>
      expect(open[index]).toBeCloseTo(value, 9),
    )
  })

  it('extends the scene to the end of the audio', () => {
    expect(drive({}).duration).toBe(1000)
    expect(
      stage({
        audio: { marks: [{ time: 1500, type: 'word', duration: 400 }], drive: [] },
      }).duration,
    ).toBe(1900)
  })

  it('measures loudness, beats and pauses', () => {
    const samples = new Float32Array(8000)
    for (let index = 0; index < samples.length; index++)
      samples[index] = (index % 2000 < 200 ? 1 : 0.05) * Math.sin(index / 3)
    const envelope = amplitudeEnvelope(samples, 8000, 10)
    expect(envelope.interval).toBe(10)
    expect(envelope.values).toHaveLength(100)
    expect(Math.max(...envelope.values)).toBe(1)
    expect(detectBeats(envelope).map((beat) => beat.time)).toEqual([0, 250, 500, 750])
    expect(
      pausesBetween([
        { time: 600, type: 'word', duration: 100 },
        { time: 0, type: 'word', duration: 300 },
        { time: 720, type: 'word' },
      ]),
    ).toEqual([{ time: 300, type: 'pause', duration: 300 }])
    expect(() => amplitudeEnvelope(samples, 0)).toThrow(RangeError)
  })
})

describe('secondary motion', () => {
  it('follows late and scaled', () => {
    const staged = stage({
      secondary: [{ type: 'follow', node: 'b', target: 'a', delay: 200, amount: 0.5 }],
    })
    expect(staged.duration).toBe(1200)
    expect(at(staged, 100, 'b', 'x')).toBe(0)
    expect(at(staged, 700, 'b', 'x')).toBeCloseTo(50, 6)
    expect(at(staged, 1200, 'b', 'x')).toBeCloseTo(100, 6)
    expect(at(staged, 700, 'b', 'y')).toBe(0)
  })

  it('springs past the leader and settles on it in any order', () => {
    const staged = stage({
      secondary: [{ type: 'follow', node: 'b', target: 'a', stiffness: 200 }],
    })
    const times = [0, 250, 1000, 1200, staged.duration]
    const forward = times.map((time) => at(staged, time, 'b', 'x'))
    expect(forward[1]).toBeLessThan(50)
    expect(forward[3]).toBeGreaterThan(200)
    expect(forward[4]).toBeCloseTo(200, 1)
    const fresh = stage({
      secondary: [{ type: 'follow', node: 'b', target: 'a', stiffness: 200 }],
    })
    expect([...times].reverse().map((time) => at(fresh, time, 'b', 'x'))).toEqual(
      [...forward].reverse(),
    )
  })

  it('anticipates, sways and breathes', () => {
    const windup = stage(
      {
        secondary: [
          { type: 'follow', node: 'b', target: 'a', anticipate: 0.5, lead: 100 },
        ],
      },
      slide('a', [0, 0], 300),
      slide('a', [0, 200], 1000),
    )
    expect(at(windup, 100, 'b', 'x')).toBe(0)
    expect(at(windup, 250, 'b', 'x')).toBeCloseTo(-5, 6)
    expect(at(windup, 1300, 'b', 'x')).toBeCloseTo(200, 6)
    const sway = stage({
      secondary: [{ type: 'sway', node: 'a', target: 'a', amount: 0.05 }],
    })
    expect(at(sway, 0, 'a', 'rotate')).toBe(0)
    expect(at(sway, 600, 'a', 'rotate')).toBeCloseTo(-10, 0)
    expect(at(sway, sway.duration, 'a', 'rotate')).toBeCloseTo(0, 1)
    const breath = stage({
      secondary: [
        { type: 'breathe', node: 'a', property: 'scale', amount: 0.1, period: 1000 },
      ],
    })
    expect(at(breath, 250, 'a', 'scaleX')).toBeCloseTo(1.1, 9)
    expect(at(breath, 750, 'a', 'scaleY')).toBeCloseTo(0.9, 9)
    expect(breath.duration).toBe(1000)
  })
})

describe('constraints', () => {
  const nodes = { a: box(0, 100), b: box(300, 100), c: box(100, 100) }

  it('keeps a node inside and away from others', () => {
    const inside = stage(
      {
        viewport: view,
        nodes,
        constraints: [{ type: 'inside', node: 'a', padding: 10 }],
      },
      slide('a', [-100, 500]),
    )
    expect(at(inside, 0, 'a', 'x')).toBe(10)
    expect(at(inside, 500, 'a', 'x')).toBe(200)
    expect(at(inside, 1000, 'a', 'x')).toBe(350)
    const avoid = stage({
      viewport: view,
      nodes,
      constraints: [{ type: 'avoid', node: 'a', others: ['c'], gap: 10 }],
    })
    expect(at(avoid, 0, 'a', 'x')).toBe(0)
    expect(at(avoid, 300, 'a', 'x')).toBe(50)
    expect(at(avoid, 600, 'a', 'x')).toBe(150)
    expect(at(avoid, 1000, 'a', 'x')).toBe(200)
  })

  it('holds a distance and points at a target', () => {
    const leash = stage({
      nodes,
      constraints: [
        { type: 'distance', node: 'c', target: 'a', min: 60, max: 120 },
        { type: 'lookAt', node: 'c', target: 'b' },
        { type: 'lookAt', node: 'b', target: 'a', offset: 90 },
      ],
    })
    expect(at(leash, 0, 'c', 'x')).toBe(0)
    expect(at(leash, 250, 'c', 'x')).toBe(10)
    expect(at(leash, 600, 'c', 'x')).toBe(-40)
    expect(at(leash, 1000, 'c', 'x')).toBe(0)
    const short = stage({
      nodes,
      constraints: [{ type: 'distance', node: 'c', target: 'a', max: 50 }],
    })
    expect(at(short, 0, 'c', 'x')).toBe(-50)
    expect(at(leash, 0, 'c', 'rotate')).toBe(0)
    expect(at(leash, 0, 'b', 'rotate')).toBe(270)
  })

  it('reflows when the space changes', () => {
    const flow = (width: number) =>
      stage({
        viewport: { width, height: 300 },
        nodes: { a: box(0, 0), b: box(0, 0), c: box(0, 0) },
        constraints: [{ type: 'flow', nodes: ['a', 'b', 'c'], gap: 10 }],
      }).resolve({ time: 0, nodes: {} }).nodes
    expect(flow(200)).toEqual({
      a: { x: 0, y: 0 },
      b: { x: 50, y: 0 },
      c: { x: 100, y: 0 },
    })
    expect(flow(100)).toEqual({
      a: { x: 0, y: 0 },
      b: { x: 50, y: 0 },
      c: { x: 0, y: 50 },
    })
    const centered = stage({
      viewport: view,
      nodes: { a: box(0, 0), b: box(0, 0) },
      constraints: [
        {
          type: 'flow',
          nodes: ['a', 'b'],
          gap: 20,
          align: 'center',
          bounds: { x: 100, y: 50, width: 200, height: 100 },
        },
      ],
    }).resolve({ time: 0, nodes: {} }).nodes
    expect(centered).toEqual({ a: { x: 150, y: 50 }, b: { x: 210, y: 50 } })
  })

  it('resolves values supplied from outside, such as a drag', () => {
    const staged = stage({
      viewport: view,
      nodes,
      constraints: [{ type: 'inside', node: 'a' }],
    })
    expect(
      staged.resolve({ time: 0, nodes: { a: { x: 900, y: -900, opacity: 0.5 } } }),
    ).toEqual({
      time: 0,
      nodes: { a: { x: 360, y: -100, opacity: 0.5 } },
    })
  })
})

describe('camera', () => {
  const nodes = { a: box(0, 130), b: box(360, 130), far: box(180, 130, 300) }

  it('frames subjects for the viewport it is given', () => {
    const wide = stage({
      viewport: view,
      nodes,
      camera: { frame: { nodes: ['a', 'b'], padding: 20 } },
    })
    const frame = wide.sampleAt(0)
    expect(frame.camera).toEqual({
      x: 200,
      y: 150,
      zoom: 0.9,
      rotate: 0,
      orbit: 0,
      dolly: 0,
    })
    expect(frame.nodes.a).toMatchObject({ x: 18, y: 0, scaleX: 0.9, scaleY: 0.9 })
    const tall = stage({
      viewport: { width: 200, height: 300 },
      nodes,
      camera: { frame: { nodes: ['a', 'b'], padding: 20 } },
    })
    expect(tall.sampleAt(0).camera!.zoom).toBeCloseTo(0.4, 9)
    expect(wide.sampleAt(1000).camera!.x).toBe(300)
  })

  it('follows a subject, rigidly or with a spring', () => {
    const rigid = stage({ viewport: view, nodes, camera: { follow: { node: 'a' } } })
    expect(rigid.sampleAt(500).camera).toMatchObject({ x: 120, y: 150 })
    expect(at(rigid, 500, 'a', 'x')).toBe(180)
    expect(at(rigid, 500, 'b', 'x')).toBe(80)
    const sprung = stage({
      viewport: view,
      nodes,
      camera: { follow: { node: 'a', stiffness: 60 } },
    })
    expect(sprung.sampleAt(500).camera!.x).toBeLessThan(120)
    expect(sprung.sampleAt(sprung.duration).camera!.x).toBeCloseTo(220, 0)
    expect(sprung.resolve({ time: 0, nodes: { a: { x: 50 } } }).camera!.x).toBe(70)
  })

  it('moves through depth with a perspective', () => {
    const rig: SequenceStepDescription = {
      target: 'rig',
      motion: {
        keyframes: {
          x: [0, 100],
          scale: [1, 2],
          rotate: [0, 90],
          rotateY: [0, 90],
          y: [0, 300],
        },
        transition: linear(1000),
      },
    }
    const still = stage(
      { viewport: view, nodes, camera: { perspective: 600, dolly: 150 } },
      rig,
    )
    expect(at(still, 0, 'far', 'scaleX')).toBeCloseTo(0.8, 9)
    expect(at(still, 0, 'a', 'scaleX')).toBeCloseTo(4 / 3, 9)
    expect(at(still, 0, 'a', 'x')).toBeCloseTo(-60, 9)
    expect(still.sampleAt(0).nodes.far!.zIndex).toBe(-150)
    const moving = stage(
      {
        viewport: view,
        nodes,
        camera: { node: 'rig', perspective: 600, dolly: { node: 'rig', property: 'y' } },
      },
      rig,
    )
    const end = moving.sampleAt(1000)
    expect(end.camera).toEqual({
      x: 300,
      y: 450,
      zoom: 2,
      rotate: 90,
      orbit: 90,
      dolly: 300,
    })
    expect(end.nodes.rig).toEqual({
      x: 100,
      y: 300,
      scaleX: 2,
      scaleY: 2,
      rotate: 90,
      rotateY: 90,
    })
    expect(at(moving, 1000, 'far', 'rotate')).toBe(-90)
    const behind = stage({
      viewport: view,
      nodes,
      camera: { perspective: 100, dolly: 250 },
    })
    expect(at(behind, 0, 'a', 'opacity')).toBe(0)
  })

  it('orbits around a pivot and blurs what is out of focus', () => {
    const orbit = stage({
      viewport: view,
      nodes,
      camera: {
        orbit: 90,
        pivot: 300,
        perspective: 600,
        focus: { node: 'far', aperture: 2, max: 5 },
      },
    })
    const frame = orbit.sampleAt(0).nodes as Record<string, Record<string, number>>
    expect(frame.far!.blur).toBe(0)
    expect(frame.far!.x).toBeCloseTo(0, 9)
    expect(frame.a!.blur).toBeCloseTo(3.6, 9)
    expect(frame.b!.blur).toBeCloseTo(3.6, 9)
    expect(frame.a!.zIndex).toBeGreaterThan(frame.b!.zIndex!)
    expect(frame.a!.x).toBeCloseTo(180 + 300 * (600 / 720) - 0, 9)
    const flat = stage({
      viewport: view,
      nodes,
      camera: { focus: { depth: 0, aperture: 10 } },
    })
    expect((flat.sampleAt(0).nodes.far as Record<string, number>).blur).toBe(24)
  })
})

describe('staging', () => {
  it('layers audio, secondary motion, constraints and the camera in that order', () => {
    const staged = stage({
      viewport: view,
      nodes: { a: box(0, 130), b: box(0, 130) },
      audio: {
        marks: [{ time: 0, type: 'beat' }],
        drive: [
          {
            node: 'a',
            property: 'x',
            source: 'beat',
            shape: 'pulse',
            amount: 100,
            decay: 1e9,
          },
        ],
      },
      secondary: [{ type: 'follow', node: 'b', target: 'a', properties: ['x'] }],
      constraints: [
        { type: 'inside', node: 'b', bounds: { x: 0, y: 0, width: 240, height: 300 } },
      ],
      camera: { zoom: 2 },
    })
    const frame = staged.sampleAt(1000).nodes
    expect(frame.a!.x).toBeCloseTo(420, 2)
    expect(frame.b!.x).toBe(220)
    expect(staged.cues).toEqual([])
    expect([...staged.frames(2)].map((item) => item.time)).toEqual([0, 500, 1000])
    expect(staged.sampleAt(-5).time).toBe(0)
    expect(() => staged.sampleAt(NaN)).toThrow(RangeError)
  })

  it('directs an interface without a scene', () => {
    const idle = stageScene(null, {
      viewport: view,
      nodes: { a: box(380, 0) },
      secondary: [{ type: 'breathe', node: 'a', property: 'y', amount: 4, period: 1000 }],
      constraints: [{ type: 'inside', node: 'a' }],
    })
    expect(idle.duration).toBe(0)
    expect(idle.cues).toEqual([])
    expect(idle.sampleAt(0).nodes).toEqual({ a: { y: 0, x: -20 } })
    expect(idle.resolve({ time: 0, nodes: { a: { x: -900 } } }).nodes.a).toEqual({
      x: -380,
      y: 0,
    })
  })

  it('rejects staging it cannot solve', () => {
    const bad = (staging: object) => () => stage(staging as SceneStaging)
    expect(bad({ viewport: { width: 0, height: 10 } })).toThrow('positive width')
    expect(bad({ nodes: { a: { x: 0, y: 0, width: -1, height: 1 } } })).toThrow(
      'finite box',
    )
    expect(bad({ constraints: [{ type: 'inside', node: 'a' }] })).toThrow('needs a box')
    expect(
      bad({ nodes: { a: box(0, 0) }, constraints: [{ type: 'inside', node: 'a' }] }),
    ).toThrow('needs a viewport')
    expect(bad({ constraints: [{ type: 'orbit' }] })).toThrow('Unknown constraint')
    expect(bad({ secondary: [{ type: 'wobble', node: 'a', target: 'a' }] })).toThrow(
      'Unknown secondary',
    )
    expect(
      bad({ secondary: [{ type: 'follow', node: 'a', target: 'b', stiffness: -1 }] }),
    ).toThrow('stiffness')
    expect(
      bad({
        secondary: [{ type: 'follow', node: 'a', target: 'b', properties: ['color'] }],
      }),
    ).toThrow('numbers')
    expect(
      bad({
        secondary: [{ type: 'breathe', node: 'a', property: 'x', amount: 1, period: 0 }],
      }),
    ).toThrow('period')
    expect(
      bad({ audio: { drive: [{ node: 'a', property: 'x', source: 'envelope' }] } }),
    ).toThrow('envelope')
    expect(bad({ camera: {} })).toThrow('needs a viewport')
    expect(
      bad({
        viewport: view,
        nodes: { a: box(0, 0) },
        camera: { frame: { nodes: ['a'] }, follow: { node: 'a' } },
      }),
    ).toThrow('not both')
    expect(bad({ viewport: view, camera: { zoom: -1 } })).toThrow('zoom')
  })
})
