import { describe, expect, it, vi } from 'vitest'
import { InteractionCore } from '../src/core/interaction-core.js'
import {
  interactionOwner,
  interactionSlots,
  type NativeInteraction,
} from '../packages/nitro/src/interaction.js'
import type { NitroMotionDocument } from '../packages/nitro/src/types.js'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'
import press from './fixtures/descriptions/press.json'

const doc = (value: unknown) => value as NitroMotionDocument

/** Stands in for the JoltInteraction hybrid object: the shared executor on a test clock. */
class FakeNative implements NativeInteraction<string> {
  core?: InteractionCore
  inputs: string[] = []
  views: string[] = []
  bindings: unknown[] = []
  reduced?: boolean
  enabled = true
  disposed = false
  delivered = 0
  onEvent?: (event: number, value: number) => void
  constructor(
    readonly system: { platform: string; reduced: boolean },
    readonly created: FakeNative[],
  ) {
    created.push(this)
  }
  platform() {
    return this.system.platform
  }
  reducedMotion() {
    return this.system.reduced
  }
  attach(
    program: number[],
    inputs: string[],
    bindings: string,
    views: string[],
    reduced: boolean,
    onEvent: (event: number, value: number) => void,
  ) {
    this.core = new InteractionCore(program)
    this.core.setReduced(reduced)
    this.inputs = inputs
    this.views = views
    this.bindings = JSON.parse(bindings)
    this.reduced = reduced
    this.onEvent = onEvent
  }
  input(run: (core: InteractionCore) => void) {
    if (!this.enabled || this.disposed) return
    run(this.core!)
    this.deliver()
  }
  settle(limit = 600) {
    for (let i = 0; i < limit && !this.disposed && this.core!.isMoving; i++) {
      this.core!.step(1 / 60)
      this.deliver()
    }
  }
  private deliver() {
    const drained = this.core!.drain()
    for (let i = 0; i < drained.length; i += 2) {
      this.delivered++
      this.onEvent!(drained[i]!, drained[i + 1]!)
    }
  }
  frames() {
    return this.core?.frames ?? 0
  }
  events() {
    return this.delivered
  }
  value(node: number) {
    return this.core!.value(node)
  }
  setReduced(reduced: boolean) {
    this.reduced = reduced
    this.core!.setReduced(reduced)
  }
  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) this.cancel()
  }
  cancel() {
    this.core?.cancel()
    if (this.core) this.deliver()
  }
  release() {
    this.disposed = true
  }
}

function setup(system = { platform: 'ios', reduced: false }) {
  const created: FakeNative[] = []
  return { created, create: () => new FakeNative(system, created) }
}

describe('nitroInteraction()', () => {
  it('compiles once and hands the native executor its program, views and bindings', () => {
    const { created, create } = setup({ platform: 'android', reduced: true })
    const control = interactionOwner(
      create,
      doc(swipeDismiss),
      'row',
      { row: 'row-view' },
      {
        parameters: { width: 300 },
      },
    )
    const native = created[0]!
    expect(created).toHaveLength(1)
    expect(native.inputs).toEqual(['row-view'])
    expect(native.views).toEqual(['row-view', 'row-view'])
    expect(native.bindings).toEqual([
      { node: 0, property: 'x', map: null },
      {
        node: 1,
        property: 'opacity',
        map: { input: [0, 300], output: [1, 0], clamp: true },
      },
    ])
    expect(native.reduced).toBe(true)
    expect(interactionSlots(doc(swipeDismiss), 'row', { width: 300 })).toEqual(['row'])
    control.dispose()
  })

  it('runs a drag with snap natively and calls JavaScript only for declared events', () => {
    const { created, create } = setup()
    const dismissed = vi.fn()
    const card = interactionOwner(
      create,
      doc(dragSnap),
      'card',
      { card: 'card' },
      {
        parameters: { width: 300 },
      },
    )
    const native = created[0]!
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
      for (let i = 0; i < 20; i++) core.move(0, 6, 0, 600, 0)
      core.end(0, 600, 0, false)
    })
    native.settle()
    expect(card.value('x')).toBe(300)
    expect(card.frames).toBeGreaterThan(10)
    expect(card.events).toBe(0)
    card.dispose()

    const row = interactionOwner(
      create,
      doc(swipeDismiss),
      'row',
      { row: 'row' },
      {
        parameters: { width: 300 },
        on: { dismiss: dismissed },
      },
    )
    const swipe = created[1]!
    swipe.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, -40, 0, -1200, 0)
      core.end(0, -1200, 0, false)
    })
    swipe.settle()
    expect(dismissed).toHaveBeenCalledTimes(1)
    expect(dismissed).toHaveBeenCalledWith(-300)
    expect(row.events).toBe(1)
    expect(row.frames).toBeGreaterThan(10)
    row.dispose()
  })

  it('rejects missing slots and undeclared events, releasing the native object', () => {
    const { created, create } = setup()
    expect(() =>
      interactionOwner(create, doc(dragSnap), 'card', {}, { parameters: { width: 300 } }),
    ).toThrow(/needs a view for its "card" slot/)
    expect(() =>
      interactionOwner(
        create,
        doc(dragSnap),
        'card',
        { card: 'card' },
        {
          parameters: { width: 300 },
          on: { settled: () => {} },
        },
      ),
    ).toThrow(/declares no "settled" event/)
    const photo = {
      version: 1,
      interactions: {
        photo: {
          inputs: { zoom: { kind: 'pinch', target: 'photo' } },
          values: { scale: { kind: 'drag', input: 'zoom', bounds: [1, 4] } },
          bindings: [{ target: 'photo', property: 'scale', value: 'scale' }],
        },
      },
    }
    expect(() =>
      interactionOwner(create, doc(photo), 'photo', { photo: 'photo' }, {}),
    ).toThrow(/runs pan and press inputs; "zoom" is a pinch/)
    const split = {
      version: 1,
      interactions: {
        split: {
          inputs: { pan: { kind: 'pan', target: 'frame', axis: 'x' } },
          values: {
            x: {
              kind: 'drag',
              input: 'pan',
              axis: 'x',
              start: 'pointer',
              bounds: [0, 300],
            },
          },
          bindings: [{ target: 'frame', property: 'x', value: 'x' }],
        },
      },
    }
    expect(() =>
      interactionOwner(create, doc(split), 'split', { frame: 'frame' }, {}),
    ).toThrow(/start at the pointer/)
    expect(created.every((native) => native.disposed)).toBe(true)
  })

  it('keeps a dragged value through an update and reattaches a new executor', () => {
    const { created, create } = setup()
    const card = interactionOwner(
      create,
      doc(dragSnap),
      'card',
      { card: 'card' },
      {
        parameters: { width: 300 },
      },
    )
    const first = created[0]!
    first.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, 150, 0, 0, 0)
      core.end(0, 0, 0, false)
    })
    first.settle()
    expect(card.value('x')).toBe(150)
    card.update({ width: 400 })
    expect(first.disposed).toBe(true)
    expect(created).toHaveLength(2)
    expect(card.value('x')).toBe(150)
    expect(card.frames).toBeGreaterThan(first.frames() - 1)
    card.dispose()
    expect(created[1]!.disposed).toBe(true)
    expect(card.value('x')).toBe(150)
  })

  it('pauses input and reads the system setting again on play', () => {
    const system = { platform: 'ios', reduced: false }
    const { created, create } = setup(system)
    const button = interactionOwner(create, doc(press), 'button', { button: 'button' })
    const native = created[0]!
    button.pause()
    expect(native.enabled).toBe(false)
    expect(button.paused).toBe(true)
    native.input((core) => core.press(0, true))
    native.settle()
    expect(button.value('pressed')).toBe(0)
    system.reduced = true
    button.play()
    expect(native.enabled).toBe(true)
    expect(native.reduced).toBe(true)
    const always = interactionOwner(
      create,
      doc(press),
      'button',
      { button: 'button' },
      {
        reducedMotion: 'never',
      },
    )
    expect(created[1]!.reduced).toBe(false)
    always.dispose()
    button.dispose()
  })
})
