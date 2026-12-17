import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Application } from '@nativescript/core'
import {
  interaction,
  packedInteraction,
  type MotionDocument,
} from '../src/interaction/index.js'
import { compileInteraction } from '../src/core/interaction-graph.js'
import { InteractionCore } from '../src/core/interaction-core.js'
import { gestureRelations } from '../src/core/gesture-relations.js'
import { nativeGestureRecognizer } from '../src/gesture-relations-native.js'
import { configure } from '../src/config.js'
import { createView } from './helpers.js'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'
import tabs from './fixtures/descriptions/tabs.json'
import cropper from './fixtures/descriptions/cropper.json'

const doc = (value: unknown) => value as MotionDocument

/** Stands in for JoltInteractionGraph: the shared executor, stepped by a test clock. */
class FakeGraph {
  static created: FakeGraph[] = []
  core: InteractionCore
  calls = 0
  enabled = true
  disposed = false
  cancelled = 0
  targets: [number, number, number, boolean][] = []
  replaced = 0
  recognizers: FakeRecognizer[] = []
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
  velocity(node: number) {
    return this.core.velocity(node)
  }
  toTargetVelocityAnimated(
    node: number,
    target: number,
    velocity: number,
    animated: boolean,
  ) {
    this.targets.push([node, target, velocity, animated])
    const moved = this.core.to(node, target, velocity, animated)
    this.deliver()
    return moved
  }
  recognizer(input: number) {
    return (this.recognizers[input] ??= new FakeRecognizer())
  }
  replaceBindings(packed: string, bindings: string) {
    this.cancel()
    this.core = new InteractionCore(JSON.parse(packed))
    ;(this as { bindings: unknown }).bindings = JSON.parse(bindings)
    this.replaced++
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

class FakeRecognizer {
  numberOfTouches = 0
}
const links: [unknown, unknown, string][] = []
const graph = () => FakeGraph.created.at(-1)!
let controls: Pick<ReturnType<typeof interaction>, 'dispose'>[] = []
const create = (...args: Parameters<typeof interaction>) => {
  const control = interaction(...args)
  controls.push(control)
  return control
}

beforeEach(() => {
  FakeGraph.created = []
  links.length = 0
  vi.stubGlobal('NSArray', { arrayWithArray: (items: unknown[]) => items })
  vi.stubGlobal('UIGestureRecognizer', FakeRecognizer)
  vi.stubGlobal('JoltGestureLink', {
    connectOtherRelation: (first: unknown, second: unknown, relation: string) => {
      const link: [unknown, unknown, string] = [first, second, relation]
      links.push(link)
      return { dispose: () => links.splice(links.indexOf(link), 1) }
    },
    detach() {},
  })
  vi.stubGlobal('UIAccessibilityCustomAction', {
    alloc: () => ({
      initWithNameActionHandler: (name: string, run: () => boolean) => ({ name, run }),
    }),
  })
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
    const reloaded = graph()
    control.update({ width: 400 })
    expect(graph()).toBe(reloaded)
    expect(reloaded.replaced).toBe(1)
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

  it('moves a drag value with to() in one native call and reports release and settle once', () => {
    const pager = createView(),
      track = createView(),
      indicator = createView()
    const change = vi.fn(),
      settle = vi.fn()
    const control = create(
      doc(tabs),
      'tabs',
      { pager, track, indicator },
      { parameters: { width: 300, tabWidth: 80 }, on: { change, settle } },
    )
    const native = graph()
    control.to('x', -600)
    expect(native.targets).toEqual([[0, -600, NaN, true]])
    let frames = 0
    while (native.frame()) frames++
    expect(frames).toBeGreaterThan(20)
    expect(control.value('x')).toBe(-600)
    expect(settle).toHaveBeenCalledExactlyOnceWith(-600)
    expect(change).not.toHaveBeenCalled()
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, -120, 0, -900, 0)
      core.end(0, -900, 0, false)
    })
    expect(change).toHaveBeenCalledExactlyOnceWith(-900)
    native.settle()
    expect(settle).toHaveBeenLastCalledWith(-900)
    expect(settle).toHaveBeenCalledTimes(2)
    expect(control.events).toBe(3)
    expect(native.targets).toHaveLength(1)
    expect(() => control.to('nothing', 0)).toThrow(/not a drag value/)
    expect(() => control.to('x', Number.NaN)).toThrow(/finite/)
    control.to('x', 0, { animated: false })
    expect(control.value('x')).toBe(0)
  })

  it('keeps the velocity of a moving value that to() retargets', () => {
    const pager = createView(),
      track = createView(),
      indicator = createView()
    const control = create(
      doc(tabs),
      'tabs',
      { pager, track, indicator },
      { parameters: { width: 300, tabWidth: 80 } },
    )
    const native = graph()
    control.to('x', -900)
    for (let i = 0; i < 6; i++) native.frame()
    const before = control.velocity('x')
    expect(before).toBeLessThan(-500)
    control.to('x', 0)
    expect(control.velocity('x')).toBe(before)
    control.to('x', -300, { velocity: 200 })
    expect(control.velocity('x')).toBe(200)
  })

  it('relates one input by name, or the interaction for its only input of a kind', () => {
    const frame = createView(),
      photo = createView(),
      dot = createView()
    const control = create(
      doc(cropper),
      'cropper',
      { frame, photo, dot },
      { parameters: { width: 300, height: 400 } },
    )
    const native = graph()
    const other = nativeGestureRecognizer(new FakeRecognizer(), 'pan')
    const relations = gestureRelations([
      { gesture: control.input('pinch'), other, relation: 'waitFor' },
      { gesture: control, kind: 'rotate', other, relation: 'simultaneous' },
    ])
    expect(links).toEqual([
      [native.recognizer(1), expect.any(FakeRecognizer), 'waitFor'],
      [native.recognizer(2), expect.any(FakeRecognizer), 'simultaneous'],
    ])
    expect(control.input('pinch')).toBe(control.input('pinch'))
    expect(control.input('pinch').kind).toBe('pinch')
    expect(() =>
      gestureRelations([{ gesture: control, other, relation: 'block' }]),
    ).toThrow()
    expect(() => control.input('missing')).toThrow(/no input/)
    control.update({ width: 320 })
    expect(links).toHaveLength(2)
    relations.dispose()
    expect(links).toHaveLength(0)
    other.dispose()
  })

  it('makes a slot an adjustable control that moves between stops', () => {
    const pager = createView(),
      track = createView(),
      indicator = createView()
    const change = vi.fn()
    const control = create(
      doc(tabs),
      'tabs',
      { pager, track, indicator },
      {
        parameters: { width: 300, tabWidth: 80 },
        on: { change },
        accessibility: {
          pager: {
            value: 'x',
            label: 'Month',
            describe: (_, index) => ['May', 'June', 'July', 'August'][index]!,
          },
        },
      },
    )
    const native = graph()
    const view = pager as unknown as {
      accessible: boolean
      accessibilityLabel: string
      accessibilityValue: string
      accessibilityRole: string
      nativeViewProtected: { accessibilityCustomActions: { name: string; run(): void }[] }
    }
    expect(view.accessible).toBe(true)
    expect(view.accessibilityRole).toBe('adjustable')
    expect(view.accessibilityLabel).toBe('Month')
    expect(view.accessibilityValue).toBe('May')
    const actions = view.nativeViewProtected.accessibilityCustomActions
    expect(actions.map((action) => action.name)).toEqual(['Next', 'Previous'])
    actions[0]!.run()
    expect(native.targets).toEqual([[0, -300, NaN, true]])
    expect(change).toHaveBeenCalledExactlyOnceWith(-300)
    expect(view.accessibilityValue).toBe('June')
    native.settle()
    expect(control.value('x')).toBe(-300)
    actions[1]!.run()
    actions[1]!.run()
    expect(change).toHaveBeenLastCalledWith(0)
    native.settle()
    native.input((core) => {
      core.contact(0, true)
      core.begin(0)
      core.move(0, -620, 0, 0, 0)
      core.end(0, 0, 0, false)
    })
    native.settle()
    expect(view.accessibilityValue).toBe('July')
    expect(() =>
      interaction(
        doc(tabs),
        'tabs',
        { pager, track, indicator },
        {
          parameters: { width: 300, tabWidth: 80 },
          accessibility: { pager: { value: 'missing' } },
        },
      ),
    ).toThrow(/drag value/)
    control.dispose()
    expect(view.accessibilityRole).toBeUndefined()
    expect(view.nativeViewProtected.accessibilityCustomActions).toBeNull()
    const named = create(
      doc(tabs),
      'tabs',
      { pager, track, indicator },
      {
        parameters: { width: 300, tabWidth: 80 },
        accessibility: {
          pager: {
            value: 'x',
            activate: -600,
            actions: { next: 'Próximo', previous: 'Anterior', activate: 'Abrir' },
          },
        },
      },
    )
    expect(
      view.nativeViewProtected.accessibilityCustomActions.map((action) => action.name),
    ).toEqual(['Próximo', 'Anterior', 'Abrir'])
    expect(view.accessibilityValue).toBe('1 of 4')
    named.dispose()
    expect(() =>
      interaction(
        doc(tabs),
        'tabs',
        { pager, track, indicator },
        {
          parameters: { width: 300, tabWidth: 80 },
          accessibility: {
            pager: { value: 'x', actions: { next: 1 as unknown as string } },
          },
        },
      ),
    ).toThrow(/actions/)
  })

  it('runs a program the build packed as interaction() runs its own', () => {
    const parameters = { width: 300 }
    const springs: number[] = []
    const compiled = compileInteraction(doc(dragSnap), 'card', { parameters }, springs)
    for (const timeScale of [1, 2]) {
      configure({ timeScale })
      const runtime = create(
        doc(dragSnap),
        'card',
        { card: createView() },
        { parameters },
      )
      const expected = graph().packed
      const packed = packedInteraction(
        { compiled, springs },
        { card: createView() },
        { parameters },
      )
      controls.push(packed)
      expect(graph().packed).toEqual(expected)
      for (const control of [runtime, packed]) control.to('x', 300, { velocity: -400 })
      const [left, right] = FakeGraph.created.slice(-2)
      for (let frame = 0; frame < 90; frame++) {
        left!.frame()
        right!.frame()
        expect(packed.value('x')).toBe(runtime.value('x'))
      }
    }
    configure({ timeScale: 1 })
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
