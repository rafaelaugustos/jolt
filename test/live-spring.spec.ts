import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Application, Color, type View } from '@nativescript/core'
import {
  animate,
  bind,
  configure,
  motionScope,
  motionValue,
  set,
  springValue,
  type SpringValue,
} from '../src/index.js'
import {
  setLiveSpringDriver,
  type LiveBinding,
  type LiveInput,
  type LiveMapping,
  type LiveNode,
  type LiveSpringPhysics,
} from '../src/live-spring-driver.js'
import { createView, driver } from './helpers.js'
import { asRoot } from '../src/motion-value.js'
import { colorMixer } from '../src/core/color.js'
import { fullEngine } from '../src/full-engine.js'

fullEngine()

class Node implements LiveNode {
  value: number
  speed = 0
  active = false
  stopped = false
  updates: LiveInput[] = []
  composed: { rest: number; inputs: readonly LiveInput[] }[] = []
  parent: LiveNode | undefined
  maps: readonly LiveMapping[] = []
  bindings: {
    view: View
    property: string
    maps: readonly LiveMapping[]
    handle: LiveBinding
  }[] = []
  constructor(
    value: number,
    readonly physics: LiveSpringPhysics,
    public reduce: boolean,
  ) {
    this.value = value
  }
  position() {
    return this.value
  }
  velocity() {
    return this.speed
  }
  moving() {
    return this.active
  }
  follow(source: LiveNode, maps: readonly LiveMapping[]) {
    this.parent = source
    this.maps = maps
  }
  update(input: LiveInput) {
    this.updates.push(input)
    this.active = input.running || input.value !== this.value
    if (this.reduce) {
      this.value = input.value
      this.speed = 0
    }
  }
  inputs(rest: number, inputs: readonly LiveInput[]) {
    this.composed.push({ rest, inputs })
    this.active = inputs.some((input) => input.running)
    if (this.reduce) {
      this.value = inputs.reduce((sum, input) => sum + input.value, rest)
      this.speed = 0
    }
  }
  reduced(value: boolean) {
    this.reduce = value
    const target = this.updates.at(-1)
    if (!value || !target) return
    this.value = target.value
    this.speed = 0
    this.active = false
  }
  paused = vi.fn()
  rest = vi.fn(() => {
    this.speed = 0
  })
  bind(
    view: View,
    property: Parameters<LiveNode['bind']>[1],
    maps: readonly LiveMapping[],
  ) {
    const handle = {
      value: () =>
        maps.reduce((value, map) => {
          if (map.clamp && value <= map.input[0]!) return map.output[0]!
          if (map.clamp && value >= map.input.at(-1)!) return map.output.at(-1)!
          let i = 0
          while (i < map.input.length - 2 && value > map.input[i + 1]!) i++
          const span = map.input[i + 1]! - map.input[i]!
          const fraction =
            span > 0 ? (value - map.input[i]!) / span : value < map.input[i]! ? 0 : 1
          return map.color
            ? colorMixer(map.output[i]!, map.output[i + 1]!)(fraction)
            : map.output[i]! + (map.output[i + 1]! - map.output[i]!) * fraction
        }, this.value),
      layers: vi.fn(),
      cancel: vi.fn(),
    }
    this.bindings.push({ view, property, maps, handle })
    return handle
  }
  dispose() {
    this.stopped = true
    this.active = false
  }
}
let nodes: Node[]
let owned: SpringValue[]
const follower = (...args: Parameters<typeof springValue>) => {
  const value = springValue(...args)
  owned.push(value)
  return value
}
beforeEach(() => {
  nodes = []
  owned = []
  setLiveSpringDriver({
    create(value, physics, reduced) {
      const node = new Node(value, physics, reduced)
      nodes.push(node)
      return node
    },
    sync() {},
  })
})
afterEach(() => {
  owned.reverse().forEach((value) => value.dispose())
  setLiveSpringDriver(undefined)
})

describe('live spring control plane', () => {
  it('retargets the retained native node without rebuilding view tracks or bindings', () => {
    const target = motionValue(0)
    const plan = vi.spyOn(asRoot(target), 'plan')
    const value = follower(target, { stiffness: 260, damping: 24 })
    const view = createView()
    const release = bind(view, { x: value })
    const node = nodes[0]!
    node.value = 28
    node.speed = 130
    for (const next of [100, -80, 50]) set(target, next)
    expect(nodes).toHaveLength(1)
    expect(node.bindings).toHaveLength(1)
    expect(node.updates.at(-1)?.value).toBe(50)
    expect(value.get()).toBe(28)
    expect(value.getVelocity()).toBe(130)
    expect(driver.frames.size).toBe(0)
    expect(driver.played).toHaveLength(0)
    expect(plan).not.toHaveBeenCalled()
    release()
    expect(view.translateX).toBe(28)
    expect(node.bindings[0]!.handle.cancel).toHaveBeenCalledOnce()
  })

  it('links three followers in native code and preserves chained numeric mappings', () => {
    const target = motionValue(0)
    const a = follower(target)
    const b = follower(a.to([0, 100], [0, 200]).to([0, 200], [10, 40], { clamp: false }))
    const c = follower(b)
    expect(nodes[1]!.parent).toBe(nodes[0])
    expect(nodes[2]!.parent).toBe(nodes[1])
    expect(nodes[1]!.maps).toHaveLength(2)
    expect(nodes[1]!.maps[1]!.clamp).toBe(false)
    set(target, 100)
    expect(nodes[1]!.updates).toHaveLength(0)
    expect(nodes[2]!.updates).toHaveLength(0)
    expect(driver.frames.size).toBe(0)
    expect(c.disposed).toBe(false)
  })

  it('sends sampled source playback only at start, seek and pause boundaries', () => {
    const target = motionValue(0)
    follower(target)
    const animation = animate(target, 100, { duration: 1000, ease: 'linear' })
    const count = nodes[0]!.updates.length
    driver.advance(200)
    expect(nodes[0]!.updates).toHaveLength(count)
    expect(nodes[0]!.updates.at(-1)!.values.at(-1)).toBe(100)
    animation.pause()
    expect(nodes[0]!.updates.at(-1)!.running).toBe(false)
    animation.progress = 0.5
    expect(nodes[0]!.updates.at(-1)!.value).toBeCloseTo(50)
    animation.stop()
  })

  it('keeps ownership after rest and disposes all native work with the scope', () => {
    const scope = motionScope()
    const target = motionValue(0)
    const value = scope.add(follower(target))
    bind(createView(), { x: value })
    nodes[0]!.active = false
    expect(scope.size).toBe(1)
    set(target, 200)
    expect(value.moving).toBe(true)
    scope.dispose()
    const count = nodes[0]!.updates.length
    set(target, 50)
    expect(nodes[0]!.updates).toHaveLength(count)
    expect(nodes[0]!.stopped).toBe(true)
    expect(value.disposed).toBe(true)
    expect(nodes[0]!.bindings[0]!.handle.cancel).toHaveBeenCalledOnce()
    expect(() => bind(createView(), { x: value })).toThrow(/disposed/)
  })

  it('detaches on unload and recreates only the native binding on reload', () => {
    const value = follower(motionValue(0))
    const view = createView()
    const release = bind(view, { x: value })
    nodes[0]!.value = 42
    view.notify({ eventName: 'unloaded', object: view })
    view.unload()
    expect(nodes[0]!.bindings[0]!.handle.cancel).toHaveBeenCalledOnce()
    view.load()
    expect(nodes).toHaveLength(1)
    expect(nodes[0]!.bindings).toHaveLength(2)
    release()
    view.unload()
    view.load()
    expect(nodes[0]!.bindings).toHaveLength(2)
  })

  it('composes named layers natively and returns to the normal mixer on unbind', () => {
    const value = follower(motionValue(0))
    const view = createView()
    const release = bind(view, { x: value })
    const layer = animate(
      view,
      { x: [0, 20, 0] },
      { duration: 800, layer: 'shake', ease: 'linear' },
    )
    const handle = nodes[0]!.bindings[0]!.handle
    const layers = vi.mocked(handle.layers).mock.calls.at(-1)![0]
    expect(layers).toHaveLength(1)
    expect(layers[0]!.running).toBe(true)
    expect(layers[0]!.values).toContain(20)
    expect(driver.played).toHaveLength(0)
    nodes[0]!.value = 70
    release()
    expect(driver.played.length).toBeGreaterThan(0)
    layer.stop()
  })

  it('applies reduced motion, zero duration and suspension at native boundaries', () => {
    const target = motionValue(10)
    follower(target, { duration: 0, initial: 0 })
    expect(nodes[0]!.reduce).toBe(true)
    set(target, 30)
    expect(nodes[0]!.value).toBe(30)
    follower(target)
    configure({ reducedMotion: 'always' })
    expect(nodes[1]!.reduce).toBe(true)
    configure({ reducedMotion: 'never' })
    expect(nodes[0]!.reduce).toBe(true)
    expect(nodes[1]!.reduce).toBe(false)
    Application.notify({ eventName: Application.suspendEvent })
    Application.notify({ eventName: Application.resumeEvent })
    expect(nodes[1]!.paused.mock.calls).toEqual([[true], [false]])
  })

  it('stops opted-in JS observation when the native spring rests', () => {
    const value = follower(motionValue(100), { initial: 0 })
    const callback = vi.fn()
    const off = value.subscribe(callback)
    nodes[0]!.value = 100
    nodes[0]!.active = false
    driver.advance(16)
    expect(callback).toHaveBeenLastCalledWith(100, expect.any(Number))
    expect(driver.frames.size).toBe(0)
    off()
  })

  it('preserves a scoped subscription through suspension and does not override manual pause on app resume', () => {
    const scope = motionScope()
    const value = scope.add(follower(motionValue(0)))
    nodes[0]!.value = 45
    nodes[0]!.speed = 120
    scope.suspend()
    expect(value.paused).toBe(true)
    expect(value.disposed).toBe(false)
    scope.resume()
    expect(value.paused).toBe(false)
    expect(value.get()).toBe(45)
    expect(value.getVelocity()).toBe(120)
    value.pause()
    Application.notify({ eventName: Application.suspendEvent })
    Application.notify({ eventName: Application.resumeEvent })
    expect(nodes[0]!.paused).toHaveBeenLastCalledWith(true)
    value.play()
    expect(nodes[0]!.paused).toHaveBeenLastCalledWith(false)
    scope.dispose()
  })

  it('rejects invalid physics and unsupported binding types before touching views', () => {
    for (const options of [
      { stiffness: -1 },
      { mass: 0 },
      { damping: -1 },
      { restDelta: 0 },
      { restSpeed: Infinity },
      { initial: NaN },
      { duration: -1 },
    ])
      expect(() => follower(motionValue(0), options)).toThrow()
    expect(nodes).toHaveLength(0)
    const value = follower(motionValue(0))
    expect(() => bind(createView(), { shadowRadius: value })).toThrow(/Live springs/)
    expect(() => bind(createView(), { elevation: value })).toThrow(/Live springs/)
  })

  it('keeps native paint bindings through an unrelated root border write', async () => {
    const view = createView(),
      input = motionValue(0),
      live = follower(input)
    const release = bind(view, {
      backgroundColor: live.to([0, 1], ['red', 'blue']),
      borderRadius: live.to([0, 1], [4, 28]),
      scale: live.to([0, 1], [1, 1.1]),
    })
    const rootBorder = bind(view, { borderColor: input.to([0, 1], ['black', 'white']) })
    for (const eventName of [
      'borderTopColorChange',
      'borderRightColorChange',
      'backgroundInternalChange',
    ])
      view.style.notify({ eventName, object: view.style })
    await Promise.resolve()
    set(input, 1)
    expect(nodes[0]!.bindings).toHaveLength(4)
    for (const binding of nodes[0]!.bindings)
      expect(binding.handle.cancel).not.toHaveBeenCalled()
    rootBorder()
    release()
  })

  it('binds independent edge channels and old cleanup preserves their replacements', () => {
    const view = createView(),
      live = follower(motionValue(0))
    const old = bind(view, {
      borderColor: live.to([0, 1], ['red', 'blue']),
      borderTopWidth: live.to([0, 1], [1, 8]),
      borderBottomWidth: live.to([0, 1], [2, 6]),
      borderTopLeftRadius: live.to([0, 1], [4, 32]),
    })
    const latest = bind(view, { borderTopWidth: live.to([0, 1], [3, 12]) })
    nodes[0]!.value = 1
    old()
    expect(view.borderBottomWidth).toBe(6)
    expect(view.borderTopLeftRadius).toBe(32)
    expect(nodes[0]!.bindings.at(-1)!.handle.cancel).not.toHaveBeenCalled()
    latest()
    expect(view.borderTopWidth).toBe(12)
  })

  it('rejects ambiguous shorthand/edge batches atomically and supports later takeover', () => {
    const view = createView(),
      live = follower(motionValue(0))
    const old = bind(view, { borderRadius: live.to([0, 1], [4, 28]) })
    expect(() => bind(view, { borderRadius: live, borderTopLeftRadius: live })).toThrow(
      /uniform/,
    )
    expect(nodes[0]!.bindings[0]!.handle.cancel).not.toHaveBeenCalled()
    const latest = bind(view, { borderTopLeftRadius: live.to([0, 1], [8, 30]) })
    expect(nodes[0]!.bindings[0]!.handle.cancel).toHaveBeenCalledOnce()
    old()
    expect(nodes[0]!.bindings[1]!.handle.cancel).not.toHaveBeenCalled()
    latest()
  })

  it('retains chained color and radius mappings natively through rapid retargets', () => {
    const input = motionValue(0),
      value = follower(input),
      view = createView()
    const release = bind(view, {
      backgroundColor: value.to([0, 1], [1, 0]).to([0, 1], ['#00ff0000', '#ff0000ff']),
      borderRadius: value.to([0, 1], [0, 36]),
    })
    const node = nodes[0]!
    expect(node.bindings[0]!.maps).toHaveLength(2)
    expect(node.bindings[0]!.maps[1]).toMatchObject({ color: true, clamp: true })
    for (const target of [1, 0.2, 0.8, 0]) set(input, target)
    expect(node.bindings).toHaveLength(2)
    expect(driver.frames.size).toBe(0)
    node.value = 0.5
    const expected = value.to([0, 1], [1, 0]).to([0, 1], ['#00ff0000', '#ff0000ff']).get()
    release()
    expect(view.backgroundColor!.argb >>> 0).toBe(expected.argb >>> 0)
    expect(view.borderRadius).toBe(18)
    expect(
      node.bindings.every((b) => vi.mocked(b.handle.cancel).mock.calls.length === 1),
    ).toBe(true)
  })

  it('validates live paint targets before replacing existing bindings', () => {
    const value = follower(motionValue(0)),
      view = createView()
    const old = bind(view, { x: value })
    Object.assign(view, { backgroundImage: 'example.png' })
    expect(() =>
      bind(view, { x: value, backgroundColor: value.to([0, 1], ['red', 'blue']) }),
    ).toThrow(/solid background/)
    expect(nodes[0]!.bindings[0]!.handle.cancel).not.toHaveBeenCalled()
    old()
  })

  it('preserves external color ownership and removes style hooks', () => {
    const value = follower(motionValue(0)),
      view = createView()
    const release = bind(view, { backgroundColor: value.to([0, 1], ['red', 'blue']) })
    view.backgroundColor = new Color('green')
    view.style.notify({ eventName: 'backgroundColorChange', object: view.style })
    expect(nodes[0]!.bindings[0]!.handle.cancel).toHaveBeenCalledOnce()
    expect(view.backgroundColor.argb).toBe(new Color('green').argb)
    release()
    value.dispose()
    expect(view.backgroundColor.argb).toBe(new Color('green').argb)
    expect(
      (view.style as unknown as { listenerCount(event: string): number }).listenerCount(
        'backgroundColorChange',
      ),
    ).toBe(0)
  })

  it('reattaches live paint on load and leaves a replacement binding intact', () => {
    const value = follower(motionValue(0)),
      view = createView()
    const old = bind(view, { borderRadius: value.to([0, 1], [4, 28]) })
    view.notify({ eventName: 'unloaded', object: view })
    view.notify({ eventName: 'loaded', object: view })
    expect(nodes[0]!.bindings).toHaveLength(2)
    const latest = bind(view, { borderRadius: value.to([0, 1], [8, 40]) })
    old()
    expect(nodes[0]!.bindings.at(-1)!.handle.cancel).not.toHaveBeenCalled()
    latest()
  })
})

describe('spring value stop and jump', () => {
  it('holds the current position with zero velocity until play', () => {
    const target = motionValue(0)
    const spring = follower(target)
    set(target, 100)
    const [node] = nodes
    node!.value = 40
    node!.speed = 300
    spring.stop()
    expect(node!.paused).toHaveBeenLastCalledWith(true)
    expect(node!.rest).toHaveBeenCalledOnce()
    expect(spring.paused).toBe(true)
    expect(spring.get()).toBe(40)
    expect(spring.getVelocity()).toBe(0)
    spring.play()
    expect(node!.paused).toHaveBeenLastCalledWith(false)
    expect(spring.paused).toBe(false)
    expect(node!.updates.at(-1)!.value).toBe(100)
  })
  it('settles at the source value at once and keeps following afterwards', () => {
    const target = motionValue(0)
    const spring = follower(target)
    set(target, 100)
    const [node] = nodes
    node!.value = 40
    node!.speed = 300
    spring.jump()
    expect(spring.get()).toBe(100)
    expect(spring.getVelocity()).toBe(0)
    expect(node!.reduce).toBe(false)
    set(target, 20)
    expect(node!.updates.at(-1)!.value).toBe(20)
    expect(spring.get()).toBe(100)
  })
  it('keeps a held follower held through a jump', () => {
    const target = motionValue(0)
    const spring = follower(target)
    set(target, 60)
    const [node] = nodes
    spring.pause()
    node!.paused.mockClear()
    spring.jump()
    expect(node!.paused.mock.calls).toEqual([[false], [true]])
    expect(spring.paused).toBe(true)
    expect(spring.get()).toBe(60)
  })
  it('keeps the reduced and zero-duration modes after a jump', () => {
    const target = motionValue(0)
    const instant = follower(target, { duration: 0 })
    const reduced = follower(target)
    configure({ reducedMotion: 'always' })
    instant.jump()
    reduced.jump()
    expect(nodes.map((node) => node.reduce)).toEqual([true, true])
    configure({ reducedMotion: 'never' })
    reduced.jump()
    expect(nodes.map((node) => node.reduce)).toEqual([true, false])
  })
  it('ignores both calls after dispose', () => {
    const target = motionValue(0)
    const spring = follower(target)
    spring.dispose()
    const [node] = nodes
    node!.paused.mockClear()
    node!.rest.mockClear()
    spring.stop()
    spring.jump()
    expect(node!.paused).not.toHaveBeenCalled()
    expect(node!.rest).not.toHaveBeenCalled()
  })
})
