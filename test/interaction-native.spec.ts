import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Application } from '@nativescript/core'
import { interaction, type MotionDocument } from '../src/interaction/index.js'
import { InteractionCore } from '../src/core/interaction-core.js'
import { configure } from '../src/config.js'
import { createView } from './helpers.js'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'

const doc = (value: unknown) => value as MotionDocument

/** Stands in for JoltInteractionGraph: the shared executor, stepped by a test clock. */
class FakeGraph {
  static created: FakeGraph[] = []
  core: InteractionCore
  calls = 0
  enabled = true
  disposed = false
  cancelled = 0
  constructor(
    readonly packed: number[],
    readonly inputs: unknown[],
    readonly bindings: { node: number; property: string; map: unknown }[],
    readonly views: unknown[],
    reduced: boolean,
    readonly onEvent: (event: number, value: number) => void,
  ) {
    this.core = new InteractionCore(packed)
    this.core.setReduced(reduced)
    FakeGraph.created.push(this)
  }
  get frames() {
    return this.core.frames
  }
  get events() {
    return this.calls
  }
  private deliver() {
    const drained = this.core.drain()
    for (let i = 0; i < drained.length; i += 2) {
      this.calls++
      this.onEvent(drained[i]!, drained[i + 1]!)
    }
  }
  input(run: (core: InteractionCore) => void) {
    if (!this.enabled || this.disposed) return
    run(this.core)
    this.deliver()
  }
  frame(seconds = 1 / 60) {
    if (this.disposed || !this.core.isMoving) return false
    const moving = this.core.step(seconds)
    this.deliver()
    return moving
  }
  settle(limit = 600) {
    for (let i = 0; i < limit && this.frame(); i++);
  }
  value(node: number) {
    return this.core.value(node)
  }
  setReduced(value: boolean) {
    this.core.setReduced(value)
  }
  setEnabled(value: boolean) {
    this.enabled = value
    if (!value) this.cancel()
  }
  cancel() {
    this.cancelled++
    this.core.cancel()
    this.deliver()
  }
  dispose() {
    this.disposed = true
  }
}

const graph = () => FakeGraph.created.at(-1)!
let controls: ReturnType<typeof interaction>[] = []
const create = (...args: Parameters<typeof interaction>) => {
  const control = interaction(...args)
  controls.push(control)
  return control
}

beforeEach(() => {
  FakeGraph.created = []
  vi.stubGlobal('NSArray', { arrayWithArray: (items: unknown[]) => items })
  vi.stubGlobal('JoltInteractionGraph', {
    attachInputsBindingsViewsReducedOnEvent: (
      packed: string,
      inputs: unknown[],
      bindings: string,
      views: unknown[],
      reduced: boolean,
      onEvent: (event: number, value: number) => void,
    ) =>
      new FakeGraph(
        JSON.parse(packed),
        inputs,
        JSON.parse(bindings),
        views,
        reduced,
        onEvent,
      ),
  })
})
afterEach(() => {
  controls.forEach((control) => control.dispose())
  controls = []
  configure({ reducedMotion: 'user' })
  vi.unstubAllGlobals()
})

describe('interaction() on native views', () => {
  it('hands the executor its program, input views and bindings', () => {
    const card = createView()
    const control = create(
      doc(dragSnap),
      'card',
      { card },
      { parameters: { width: 300 } },
    )
    const native = graph()
    expect(native.inputs).toEqual([card.nativeViewProtected])
    expect(native.bindings).toEqual([{ node: 0, property: 'x', map: null }])
    expect(native.views).toEqual([card.nativeViewProtected])
    expect(control.value('x')).toBe(0)
  })

  it('runs a whole drag with snap without calling into JavaScript', () => {
    const card = createView()
    const control = create(
      doc(dragSnap),
      'card',
      { card },
      { parameters: { width: 300 } },
    )
    const native = graph()
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
    })
    for (let i = 0; i < 90; i++) {
      native.input((core) => core.move(0, 2, 0, 120, 0))
      native.frame()
    }
    native.input((core) => core.end(0, 800, 0, false))
    native.settle()
    expect(control.value('x')).toBe(300)
    expect(control.frames).toBeGreaterThan(120)
    expect(native.calls).toBe(0)
    expect(control.events).toBe(0)
  })

  it('calls only the declared sheet events, by name', () => {
    const panel = createView(),
      handle = createView(),
      backdrop = createView()
    const dismiss = vi.fn(),
      expanded = vi.fn()
    const control = create(
      doc(bottomSheet),
      'sheet',
      { panel, handle, backdrop },
      { parameters: { height: 600 }, on: { dismiss, expanded } },
    )
    const native = graph()
    expect(native.inputs).toEqual([handle.nativeViewProtected])
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
    })
    for (let i = 0; i < 11; i++) {
      native.input((core) => core.move(0, 0, -30, 0, -1500))
      native.frame()
    }
    native.input((core) => core.end(0, 0, -1500, false))
    native.settle()
    expect(expanded).toHaveBeenCalledOnce()
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, 0, 520, 0, 0)
      core.end(0, 0, 200, false)
    })
    native.settle()
    expect(dismiss).toHaveBeenCalledExactlyOnceWith(600)
    expect(control.events).toBe(2)
    expect(control.frames).toBeGreaterThan(60)
  })

  it('springs a press and dismisses a swipe with no per-frame call', () => {
    const button = createView()
    const pressed = create(doc(press), 'button', { button })
    const presses = graph()
    presses.input((core) => core.press(0, true))
    presses.settle()
    expect(pressed.value('pressed')).toBe(1)
    presses.input((core) => core.press(0, false))
    presses.settle()
    expect(presses.calls).toBe(0)
    const row = createView(),
      removed = vi.fn()
    create(
      doc(swipeDismiss),
      'row',
      { row },
      {
        parameters: { width: 320 },
        on: { dismiss: removed },
      },
    )
    const swipe = graph()
    swipe.input((core) => {
      core.contact(0, true)
      core.begin(0)
    })
    for (let i = 0; i < 20; i++) {
      swipe.input((core) => core.move(0, 3, 0, 1300, 0))
      swipe.frame()
    }
    swipe.input((core) => core.end(0, 1300, 0, false))
    swipe.settle()
    expect(removed).toHaveBeenCalledExactlyOnceWith(320)
    expect(swipe.calls).toBe(1)
  })

  it('keeps a dragged value across unload and parameter updates', () => {
    const card = createView()
    const control = create(
      doc(dragSnap),
      'card',
      { card },
      { parameters: { width: 300 } },
    )
    const first = graph()
    first.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, 140, 0, 0, 0)
      core.end(0, 0, 0, false)
    })
    first.settle()
    expect(control.value('x')).toBe(150)
    card.notify({ eventName: 'unloaded', object: card })
    expect(first.disposed).toBe(true)
    expect(control.value('x')).toBe(150)
    card.notify({ eventName: 'loaded', object: card })
    expect(graph()).not.toBe(first)
    expect(control.value('x')).toBe(150)
    control.update({ width: 400 })
    expect(graph().value(0)).toBe(150)
    graph().input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.end(0, 0, 0, false)
    })
    graph().settle()
    expect(control.value('x')).toBe(200)
  })

  it('pauses, cancels on suspend and follows reduced motion', () => {
    const card = createView()
    const control = create(
      doc(dragSnap),
      'card',
      { card },
      { parameters: { width: 300 } },
    )
    const native = graph()
    control.pause()
    expect(native.enabled).toBe(false)
    control.play()
    expect(native.enabled).toBe(true)
    const cancelled = native.cancelled
    Application.notify({ eventName: Application.suspendEvent, object: Application })
    expect(native.enabled).toBe(false)
    expect(native.cancelled).toBe(cancelled + 1)
    Application.notify({ eventName: Application.resumeEvent, object: Application })
    expect(native.enabled).toBe(true)
    configure({ reducedMotion: 'always' })
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, 200, 0, 0, 0)
      core.end(0, 0, 0, false)
    })
    native.frame()
    expect(control.value('x')).toBe(150)
    control.dispose()
    expect(native.disposed).toBe(true)
    expect(control.disposed).toBe(true)
  })

  it('validates slots, handlers and the native build', () => {
    expect(() =>
      interaction(doc(dragSnap), 'card', {}, { parameters: { width: 300 } }),
    ).toThrow(/card/)
    expect(() =>
      interaction(doc(press), 'button', { button: createView() }, { on: { gone() {} } }),
    ).toThrow(/no "gone" event/)
    vi.stubGlobal('JoltInteractionGraph', undefined)
    expect(() => interaction(doc(press), 'button', { button: createView() })).toThrow(
      /Rebuild/,
    )
  })

  it('waits for every slot to load before attaching', () => {
    const panel = createView(),
      handle = createView().unload(),
      backdrop = createView()
    create(
      doc(bottomSheet),
      'sheet',
      { panel, handle, backdrop },
      {
        parameters: { height: 600 },
      },
    )
    expect(FakeGraph.created).toHaveLength(0)
    handle.load()
    expect(FakeGraph.created).toHaveLength(1)
  })
})
