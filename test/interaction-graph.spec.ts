import { describe, expect, it } from 'vitest'
import type { MotionDocument } from '../src/core/description.js'
import { compileInteraction, interactionLimit } from '../src/core/interaction-graph.js'
import { InteractionCore } from '../src/core/interaction-core.js'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'
import tabs from './fixtures/descriptions/tabs.json'
import cropper from './fixtures/descriptions/cropper.json'
import divider from './fixtures/descriptions/divider.json'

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
    expect(sheet.inputs).toEqual([{ name: 'drag', kind: 'pan', slot: 1, axis: 'y' }])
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
          inputs: { wheel: { kind: 'scroll', source: 'list' } },
          values: {},
          bindings: [{ target: 'photo', property: 'scale', value: 'wheel.offset' }],
        },
        tint: {
          inputs: { touch: { kind: 'press', target: 'button' } },
          bindings: [
            { target: 'button', property: 'backgroundColor', value: 'touch.pressed' },
          ],
        },
      },
    } as unknown as MotionDocument
    expect(() => compileInteraction(document, 'zoom')).toThrow(/scroll/)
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

  const pager = () => {
    const compiled = compileInteraction(doc(tabs), 'tabs', {
      parameters: { width: 300, tabWidth: 80 },
    })
    return { core: new InteractionCore(compiled.packed), compiled, x: compiled.values.x! }
  }

  it('compiles release and settle events apart from crossings, and pinch and rotate inputs', () => {
    const { compiled } = pager()
    expect(compiled.packed.slice(0, 6)).toEqual([2, 1, 1, 0, 2, 2])
    expect(compiled.packed.slice(-6)).toEqual([0, 0, 0, 1, 0, 1])
    expect(compiled.drags).toEqual({
      0: { input: 0, min: -900, max: 0, stops: [0, -300, -600, -900] },
    })
    const crop = compileInteraction(doc(cropper), 'cropper', {
      parameters: { width: 300, height: 400 },
    })
    expect(crop.inputs.map(({ name, kind }) => [name, kind])).toEqual([
      ['pan', 'pan'],
      ['pinch', 'pinch'],
      ['turn', 'rotate'],
    ])
    expect(crop.packed.slice(6, 12)).toEqual([0, 2, 2, 2, 3, 2])
    const scale = crop.values.scale!
    expect(crop.packed[crop.initials[scale]!]).toBe(1)
    const broken = (values: unknown, events?: unknown) =>
      compileInteraction(
        doc({
          version: 1,
          interactions: {
            g: {
              inputs: {
                pan: { kind: 'pan', target: 'a' },
                pinch: { kind: 'pinch', target: 'a' },
              },
              values,
              bindings: [{ target: 'a', property: 'x', value: 'v' }],
              events,
            },
          },
        }),
        'g',
      )
    expect(() => broken({ v: { kind: 'drag', input: 'pan' } })).toThrow(/axis/)
    expect(() => broken({ v: { kind: 'drag', input: 'pinch', axis: 'x' } })).toThrow()
    expect(() =>
      broken({ v: { kind: 'drag', input: 'pinch', start: 'pointer' } }),
    ).toThrow()
    expect(() =>
      broken(
        { v: { kind: 'drag', input: 'pan', axis: 'x' } },
        { e: { value: 'pan.x', on: 'settle' } },
      ),
    ).toThrow(/drag value/)
    expect(() =>
      broken(
        { v: { kind: 'drag', input: 'pan', axis: 'x' } },
        { e: { value: 'v', on: 'settle', crosses: 3 } },
      ),
    ).toThrow(/crossing/)
    expect(() =>
      broken(
        { v: { kind: 'drag', input: 'pan', axis: 'x' } },
        { a: { value: 'v', on: 'settle' }, b: { value: 'v', on: 'settle' } },
      ),
    ).toThrow(/already has a settle event/)
  })

  it('reports the chosen stop once at release and once more where it settles', () => {
    const { core, x } = pager()
    const during = drag(
      core,
      0,
      Array.from({ length: 10 }, () => [-20, 0] as [number, number]),
      -700,
    )
    expect(during).toEqual([])
    core.end(0, -700, 0, false)
    expect(core.drain()).toEqual([0, -300])
    const { events } = run(core)
    expect(events).toEqual([[1, -300]])
    expect(core.value(x)).toBe(-300)
    core.cancel()
    expect(run(core).events).toEqual([])
  })

  it('moves to an app-set target with the value spring and settles once', () => {
    const { core, x } = pager()
    expect(core.to(x, -600)).toBe(true)
    expect(core.drain()).toEqual([])
    const { events, frames } = run(core)
    expect(frames).toBeGreaterThan(10)
    expect(events).toEqual([[1, -600]])
    expect(core.to(x, 5000)).toBe(true)
    run(core)
    expect(core.value(x)).toBe(0)
    core.to(x, -900, Number.NaN, false)
    expect(core.value(x)).toBe(-900)
    expect(core.velocity(x)).toBe(0)
    expect(core.to(5, 0)).toBe(false)
    expect(core.to(x, Number.POSITIVE_INFINITY)).toBe(false)
  })

  it('keeps velocity when a target interrupts a moving spring', () => {
    const { core, x } = pager()
    core.to(x, -900)
    for (let i = 0; i < 5; i++) core.step(frame)
    const position = core.value(x),
      speed = core.velocity(x)
    expect(speed).toBeLessThan(-1000)
    core.to(x, 0)
    expect(core.value(x)).toBe(position)
    expect(core.velocity(x)).toBe(speed)
    core.step(frame)
    expect(core.value(x)).toBeLessThan(position)
    core.to(x, -300, 0)
    expect(core.velocity(x)).toBe(0)
  })

  it('takes a held value away from the finger without ending the contact', () => {
    const { core, x } = pager()
    drag(core, 0, [[-40, 0]])
    core.to(x, -600)
    core.move(0, -40, 0, 0, 0)
    expect(core.value(x)).toBe(-40)
    const { events } = run(core, 30)
    expect(events).toEqual([])
    core.end(0, 0, 0, false)
    expect(core.drain()).toEqual([])
    expect(run(core).events).toEqual([[1, -600]])
  })

  it('follows a pinch multiplicatively and a rotation additively', () => {
    const compiled = compileInteraction(doc(cropper), 'cropper', {
      parameters: { width: 300, height: 400 },
    })
    const core = new InteractionCore(compiled.packed)
    const scale = compiled.values.scale!,
      angle = compiled.values.angle!
    expect(core.value(scale)).toBe(1)
    expect(core.value(compiled.values['pinch.scale'] ?? scale)).toBe(1)
    core.begin(1)
    core.begin(2)
    for (let i = 0; i < 10; i++) {
      core.pinch(1, 1.1, 2)
      core.rotate(2, 5, 300)
      core.step(frame)
    }
    expect(core.value(scale)).toBeCloseTo(1.1 ** 10)
    expect(core.value(angle)).toBe(50)
    core.end(1, 0, 0, false)
    core.end(2, 300, 0, false)
    const { events } = run(core)
    expect(core.value(scale)).toBeCloseTo(1.1 ** 10)
    expect(core.value(angle)).toBe(180)
    expect(events).toEqual([
      [1, 180],
      [0, expect.closeTo(1.1 ** 10)],
    ])
  })

  it('starts a value at the pointer, follows it and returns it on cancel', () => {
    const compiled = compileInteraction(doc(divider), 'compare', {
      parameters: { width: 300 },
    })
    const core = new InteractionCore(compiled.packed)
    const split = compiled.values.split!
    expect(core.value(split)).toBe(150)
    core.locate(0, 40, 12)
    core.contact(0, true)
    expect(core.value(split)).toBe(40)
    core.contact(0, false)
    expect(core.drain()).toEqual([0, 40])
    expect(run(core).events).toEqual([[1, 40]])
    core.locate(0, 220, 12)
    core.contact(0, true)
    core.locate(0, 240, 12)
    core.begin(0)
    core.locate(0, 260, 12)
    core.move(0, 20, 0, 0, 0)
    expect(core.value(split)).toBe(260)
    core.end(0, 0, 0, true)
    expect(run(core).events).toEqual([[1, 40]])
    expect(core.value(split)).toBe(40)
    core.locate(0, 90, 12)
    core.contact(0, true)
    core.contact(0, false, true)
    expect(core.drain()).toEqual([])
    run(core)
    expect(core.value(split)).toBe(40)
  })

  it('rejects malformed programs', () => {
    const { packed } = compileInteraction(doc(dragSnap), 'card', {
      parameters: { width: 300 },
    })
    expect(() => new InteractionCore([1, ...packed.slice(1)])).toThrow(/format/)
    expect(() => new InteractionCore(packed.slice(0, -1))).toThrow(/truncated/)
    expect(() => new InteractionCore([...packed, 0])).toThrow(/extra/)
    expect(() => new InteractionCore(packed.map((n) => (n === 300 ? NaN : n)))).toThrow(
      /finite/,
    )
    expect(interactionLimit).toBe(1e9)
  })
})
