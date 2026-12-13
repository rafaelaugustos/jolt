import { describe, expect, it } from 'vitest'
import type { MotionDocument } from '../src/core/description.js'
import { compileInteraction, interactionLimit } from '../src/core/interaction-graph.js'
import { InteractionCore } from '../src/core/interaction-core.js'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'

const frame = 1 / 60
const doc = (value: unknown) => value as MotionDocument

function run(core: InteractionCore, frames = 600) {
  const events: number[][] = []
  let count = 0
  for (let i = 0; i < frames; i++) {
    const moving = core.step(frame)
    const drained = core.drain()
    for (let e = 0; e < drained.length; e += 2)
      events.push([drained[e]!, drained[e + 1]!])
    count++
    if (!moving) break
  }
  return { events, frames: count }
}

function drag(
  core: InteractionCore,
  input: number,
  steps: [number, number][],
  speed = 0,
) {
  core.contact(input, true)
  core.begin(input)
  const events: number[][] = []
  for (const [dx, dy] of steps) {
    core.move(input, dx, dy, speed * Math.sign(dx || dy), 0)
    core.step(frame)
    const drained = core.drain()
    for (let e = 0; e < drained.length; e += 2)
      events.push([drained[e]!, drained[e + 1]!])
  }
  return events
}

describe('compileInteraction', () => {
  it('compiles the four acceptance graphs to finite programs', () => {
    const cases: [MotionDocument, string, Record<string, number>][] = [
      [doc(dragSnap), 'card', { width: 300 }],
      [doc(press), 'button', {}],
      [doc(bottomSheet), 'sheet', { height: 600 }],
      [doc(swipeDismiss), 'row', { width: 320 }],
    ]
    for (const [document, name, parameters] of cases) {
      const compiled = compileInteraction(document, name, { parameters })
      expect(compiled.packed.every(Number.isFinite)).toBe(true)
      expect(() => new InteractionCore(compiled.packed)).not.toThrow()
      expect(JSON.parse(JSON.stringify(compiled))).toEqual(compiled)
    }
  })

  it('names slots, events and values', () => {
    const sheet = compileInteraction(doc(bottomSheet), 'sheet', {
      parameters: { height: 600 },
    })
    expect(sheet.slots).toEqual(['panel', 'handle', 'backdrop'])
    expect(sheet.inputs).toEqual([{ kind: 'pan', slot: 1, axis: 'y' }])
    expect(sheet.events).toEqual(['dismiss', 'expanded'])
    expect(sheet.bindings.map(({ slot, property }) => [slot, property])).toEqual([
      [0, 'y'],
      [2, 'opacity'],
    ])
    expect(sheet.bindings[1]!.map).toEqual({
      input: [0, 600],
      output: [0.4, 0],
      clamp: true,
    })
    const button = compileInteraction(doc(press), 'button')
    expect(button.bindings.map((binding) => binding.property)).toEqual([
      'scaleX',
      'scaleY',
    ])
    expect(button.values).toEqual({ 'touch.pressed': 0, pressed: 1 })
  })

  it('applies slow motion to every spring', () => {
    const normal = compileInteraction(doc(press), 'button')
    const slow = compileInteraction(doc(press), 'button', { timeScale: 5 })
    const at = normal.packed.indexOf(2, 9)
    expect(slow.packed[at + 4]).toBeCloseTo(normal.packed[at + 4]! / 25)
    expect(slow.packed[at + 5]).toBeCloseTo(normal.packed[at + 5]! / 5)
  })

  it('refuses what the executors do not run', () => {
    const document = {
      version: 1,
      interactions: {
        zoom: {
          inputs: { pinch: { kind: 'pinch', target: 'photo' } },
          values: {},
          bindings: [{ target: 'photo', property: 'scale', value: 'pinch.scale' }],
        },
        tint: {
          inputs: { touch: { kind: 'press', target: 'button' } },
          bindings: [
            { target: 'button', property: 'backgroundColor', value: 'touch.pressed' },
          ],
        },
      },
    } as unknown as MotionDocument
    expect(() => compileInteraction(document, 'zoom')).toThrow(/pinch/)
    expect(() => compileInteraction(document, 'tint')).toThrow(/transforms and opacity/)
    expect(() => compileInteraction(document, 'missing')).toThrow(/no interaction/)
    expect(() => compileInteraction(doc(dragSnap), 'card', { parameters: {} })).toThrow(
      /width/,
    )
  })
})

describe('InteractionCore', () => {
  const card = () => {
    const compiled = compileInteraction(doc(dragSnap), 'card', {
      parameters: { width: 300 },
    })
    return { core: new InteractionCore(compiled.packed), x: compiled.values.x! }
  }

  it('settles a released drag on the stop its velocity projects to, carrying that velocity', () => {
    const { core, x } = card()
    drag(
      core,
      0,
      [
        [40, 0],
        [40, 0],
      ],
      600,
    )
    expect(core.value(x)).toBe(80)
    core.end(0, 600, 0, false)
    expect(core.velocity(x)).toBe(600)
    const { events, frames } = run(core)
    expect(core.value(x)).toBe(300)
    expect(events).toEqual([])
    expect(frames).toBeGreaterThan(10)
  })

  it('keeps the nearest stop for a slow release', () => {
    const { core, x } = card()
    drag(core, 0, [[100, 0]])
    core.end(0, 0, 0, false)
    run(core)
    expect(core.value(x)).toBe(150)
  })

  it('resists past its bounds and grabs a resisted pose without a jump', () => {
    const { core, x } = card()
    drag(core, 0, [[-60, 0]])
    const resisted = core.value(x)
    expect(resisted).toBeLessThan(0)
    expect(resisted).toBeGreaterThan(-60 * 0.55)
    core.end(0, 0, 0, false)
    core.step(frame)
    const caught = core.value(x)
    core.contact(0, true)
    core.begin(0)
    expect(core.value(x)).toBe(caught)
    core.move(0, 0.001, 0, 0, 0)
    expect(core.value(x)).toBeCloseTo(caught, 2)
  })

  it('stops a moving value at contact, as native surfaces do, and resumes after a tap', () => {
    const { core, x } = card()
    drag(core, 0, [[100, 0]])
    core.end(0, 2000, 0, false)
    core.step(frame)
    core.step(frame)
    const caught = core.value(x)
    core.contact(0, true)
    expect(core.velocity(x)).toBe(0)
    core.step(frame)
    expect(core.value(x)).toBe(caught)
    core.contact(0, false)
    run(core)
    expect(core.value(x)).toBe(300)
  })

  it('returns a cancelled drag to the stop it started from without velocity', () => {
    const { core, x } = card()
    drag(core, 0, [[120, 0]], 900)
    core.end(0, 900, 0, true)
    expect(core.velocity(x)).toBe(0)
    run(core)
    expect(core.value(x)).toBe(0)
    core.contact(0, true)
    core.begin(0)
    core.move(0, 10, 0, 0, 0)
    core.cancel()
    run(core)
    expect(core.value(x)).toBe(0)
  })

  it('springs a press value toward the contact and back', () => {
    const compiled = compileInteraction(doc(press), 'button')
    const core = new InteractionCore(compiled.packed)
    const pressed = compiled.values.pressed!
    core.press(0, true)
    expect(core.isMoving).toBe(true)
    core.step(frame)
    expect(core.value(pressed)).toBeGreaterThan(0)
    run(core)
    expect(core.value(pressed)).toBe(1)
    core.press(0, false)
    const { events } = run(core)
    expect(core.value(pressed)).toBe(0)
    expect(events).toEqual([])
  })

  it('reports the sheet crossing and dismissal once each', () => {
    const compiled = compileInteraction(doc(bottomSheet), 'sheet', {
      parameters: { height: 600 },
    })
    const core = new InteractionCore(compiled.packed)
    const y = compiled.values.y!
    expect(core.value(y)).toBe(360)
    const moves = drag(
      core,
      0,
      Array.from({ length: 11 }, () => [0, -30] as [number, number]),
    )
    expect(moves).toEqual([])
    core.end(0, 0, -1500, false)
    const opened = run(core)
    expect(core.value(y)).toBe(0)
    expect(opened.events).toEqual([
      [compiled.events.indexOf('expanded'), expect.any(Number)],
    ])
    drag(core, 0, [
      [0, 300],
      [0, 250],
    ])
    core.end(0, 0, 100, false)
    expect(core.drain()).toEqual([compiled.events.indexOf('dismiss'), 600])
    run(core)
    expect(core.value(y)).toBe(600)
  })

  it('dismisses a fast swipe toward its side and keeps a slow one', () => {
    const compiled = compileInteraction(doc(swipeDismiss), 'row', {
      parameters: { width: 320 },
    })
    const x = compiled.values.x!,
      distance = compiled.values.distance!
    const slow = new InteractionCore(compiled.packed)
    drag(slow, 0, [[-50, 0]])
    slow.end(0, -300, 0, false)
    expect(slow.drain()).toEqual([])
    run(slow)
    expect(slow.value(x)).toBe(0)
    const fast = new InteractionCore(compiled.packed)
    drag(fast, 0, [[-30, 0]])
    expect(fast.value(distance)).toBe(30)
    fast.end(0, -1200, 0, false)
    expect(fast.drain()).toEqual([0, -320])
    run(fast)
    expect(fast.value(x)).toBe(-320)
    expect(fast.value(distance)).toBe(320)
  })

  it('counts no event per frame through a long drag', () => {
    const { core, x } = card()
    const events = drag(
      core,
      0,
      Array.from({ length: 240 }, (_, i) => [i < 120 ? 1 : -1, 0] as [number, number]),
      60,
    )
    core.end(0, 0, 0, false)
    const settled = run(core)
    expect(core.frames).toBe(240 + settled.frames)
    expect(events.length + settled.events.length).toBe(0)
    expect(core.value(x)).toBe(0)
  })

  it('applies reduced motion as an immediate settle', () => {
    const { core, x } = card()
    core.setReduced(true)
    drag(core, 0, [[200, 0]])
    core.end(0, 0, 0, false)
    core.step(frame)
    expect(core.value(x)).toBe(150)
  })

  it('rejects malformed programs', () => {
    const { packed } = compileInteraction(doc(dragSnap), 'card', {
      parameters: { width: 300 },
    })
    expect(() => new InteractionCore([2, ...packed.slice(1)])).toThrow(/format/)
    expect(() => new InteractionCore(packed.slice(0, -1))).toThrow(/truncated/)
    expect(() => new InteractionCore([...packed, 0])).toThrow(/extra/)
    expect(() => new InteractionCore(packed.map((n) => (n === 300 ? NaN : n)))).toThrow(
      /finite/,
    )
    expect(interactionLimit).toBe(1e9)
  })
})
