import { afterEach, expect, it, vi } from 'vitest'
import { createTrack, resolveTransition } from '../src/core/index.js'
import { appKitMotion } from '../src/desktop/appkit.js'
import { finiteMotion, type DesktopProperty } from '../src/desktop/finite.js'
import { windowsMotion } from '../src/desktop/windows.js'

type Segment = { duration: number; to: number; times: number[]; values: number[] }
function surface(
  reduced = () => false,
  options = {},
  initial: Record<string, number> = {},
) {
  let time = 0
  vi.stubGlobal('performance', { now: () => time })
  const values: Record<string, number> = {
    opacity: 1,
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
    ...initial,
  }
  const plays: { property: DesktopProperty; segment: Segment; done: () => void }[] = []
  const writes: [DesktopProperty, number][] = []
  const stops: DesktopProperty[] = []
  let changed = () => {}
  const unwatch = vi.fn()
  const pivots: { x: number; y: number }[] = []
  const owner = finiteMotion(
    {},
    (property) => ({
      read: () => values[property]!,
      write: (value) => {
        values[property] = value
        writes.push([property, value])
      },
      play: (segment, done) => {
        plays.push({ property, segment: segment as Segment, done })
        return () => stops.push(property)
      },
    }),
    reduced,
    options,
    (callback) => {
      changed = callback
      return unwatch
    },
    (origin) => pivots.push(origin),
  )
  return {
    owner,
    values,
    plays,
    writes,
    stops,
    pivots,
    unwatch,
    changed: () => changed(),
    at(ms: number) {
      time = ms
    },
    last: (property: DesktopProperty) =>
      plays.findLast((play) => play.property === property)!,
  }
}
afterEach(() => vi.unstubAllGlobals())

it('isolates channels and ignores late native completion after cancellation, disposal and reuse', async () => {
  const surface = {},
    stop = vi.fn(),
    write = vi.fn(),
    callbacks: (() => void)[] = []
  const channel = () => ({
    read: () => 0,
    write,
    play: (_track: unknown, done: () => void) => {
      callbacks.push(done)
      return stop
    },
  })
  const owner = finiteMotion(surface, channel, () => false)
  expect(() => finiteMotion(surface, channel, () => false)).toThrow(/owner/)
  const x = owner.animate('x', 40),
    y = owner.animate('y', 60)
  const replacement = owner.animate('x', 20)
  callbacks[0]!()
  expect(await x.finished).toBe(false)
  callbacks[2]!()
  expect(await replacement.finished).toBe(true)
  owner.dispose()
  expect(await y.finished).toBe(false)
  const next = finiteMotion(surface, channel, () => true)
  owner.dispose()
  callbacks[1]!()
  expect(await next.animate('x', 30).finished).toBe(true)
  expect(write).toHaveBeenCalledWith(30)
  const fade = next.animate('opacity', 1)
  expect(callbacks).toHaveLength(4)
  callbacks[3]!()
  expect(await fade.finished).toBe(true)
  expect(await next.animate('opacity', 0.5, { reducedMotion: true }).finished).toBe(true)
  expect(write).toHaveBeenCalledWith(0.5)
  expect(stop).toHaveBeenCalledTimes(2)
  next.dispose()
})

it('retains the sampled scale and original remaining duration across two pauses', async () => {
  let time = 0,
    value = 1
  vi.stubGlobal('performance', { now: () => time })
  const segments: { duration: number; values: readonly number[] }[] = []
  const callbacks: (() => void)[] = []
  const owner = finiteMotion(
    {},
    () => ({
      read: () => value,
      write: (next) => {
        value = next
      },
      play: (segment, done) => {
        segments.push(segment)
        callbacks.push(done)
        return () => {}
      },
    }),
    () => false,
  )
  try {
    const handle = owner.animate('scaleX', 2, { duration: 1000, ease: 'easeIn' })
    time = 300
    value = 1.12
    handle.pause()
    handle.pause()
    expect(handle.paused).toBe(true)
    callbacks[0]!()
    time = 2000
    handle.resume()
    expect(handle.paused).toBe(false)
    expect(segments[1]?.duration).toBe(700)
    expect(segments[1]?.values[0]).toBe(1.12)
    time = 2200
    value = 1.4
    handle.pause()
    time = 4500
    handle.play()
    expect(segments[2]?.duration).toBe(500)
    callbacks[2]!()
    expect(await handle.finished).toBe(true)
    expect(() => owner.animate('scaleY', 0)).toThrow(RangeError)
    const rotation = owner.animate('rotate', -25)
    rotation.pause()
    owner.suspend()
    rotation.resume()
    expect(segments).toHaveLength(4)
    owner.resume()
    expect(segments).toHaveLength(5)
    rotation.stop()
    expect(await rotation.finished).toBe(false)
  } finally {
    owner.dispose()
  }
})

it('moves several properties under one handle and expands scale', async () => {
  const s = surface(undefined, undefined, { opacity: 0, y: 24 })
  const reveal = s.owner.animate({ opacity: 1, y: 0 }, { duration: 300 })
  expect(s.plays.map((play) => play.property)).toEqual(['opacity', 'y'])
  expect(s.plays.map((play) => play.segment.duration)).toEqual([300, 300])
  let settled: boolean | undefined
  void reveal.finished.then((value) => (settled = value))
  s.plays[0]!.done()
  await Promise.resolve()
  expect(settled).toBeUndefined()
  s.plays[1]!.done()
  expect(await reveal.finished).toBe(true)

  const grow = s.owner.animate({ scale: 1.2, scaleY: [null, 2], rotate: [0, 10, -5] })
  expect(s.plays.slice(2).map((play) => [play.property, play.segment.to])).toEqual([
    ['scaleX', 1.2],
    ['scaleY', 2],
    ['rotate', -5],
  ])
  grow.pause()
  expect(s.stops).toEqual(['scaleX', 'scaleY', 'rotate'])
  expect(grow.paused).toBe(true)
  const turn = s.owner.animate({ rotate: 90 }, { duration: 100 })
  grow.play()
  expect(s.plays.slice(5).map((play) => play.property)).toEqual([
    'rotate',
    'scaleX',
    'scaleY',
  ])
  s.last('scaleX').done()
  s.last('scaleY').done()
  expect(await grow.finished).toBe(false)
  turn.cancel()
  expect(await turn.finished).toBe(false)
  for (const invalid of [{}, { z: 1 }, { opacity: 2 }, { scale: 0 }, { x: [] }])
    expect(() => s.owner.animate(invalid as never)).toThrow()
  expect(() => s.owner.animate(null as never)).toThrow(TypeError)
  s.owner.dispose()
  expect(s.unwatch).toHaveBeenCalledTimes(1)
})

it('plays named and timed springs from the presented value and velocity', () => {
  const s = surface()
  s.owner.animate({ x: 200 }, 'bouncy')
  const bouncy = s.last('x').segment
  expect(Math.max(...bouncy.values)).toBeGreaterThan(200)
  s.owner.animate({ y: 100 }, { duration: 400, bounce: 0 })
  const smooth = s.last('y').segment
  expect(Math.max(...smooth.values)).toBeLessThanOrEqual(100)
  expect(smooth.duration).not.toBe(bouncy.duration)
  s.owner.animate({ rotate: 30 })
  const implied = createTrack('rotate', [0, 30], resolveTransition({}, 'rotate', 2), 0, {
    timeScale: 1,
    reducedMotion: false,
  })
  expect(s.last('rotate').segment.duration).toBe(implied.end)
  s.owner.animate({ opacity: 0 })
  expect(s.last('opacity').segment.duration).toBe(300)
  s.owner.stop()

  s.owner.animate({ x: [0, 100] }, { duration: 1000, ease: 'linear' })
  s.at(500)
  s.values.x = 50
  s.owner.animate({ x: 0 }, 'smooth')
  const carried = s.last('x').segment
  expect(carried.values[0]).toBe(50)
  expect(carried.values[1]).toBeGreaterThan(50)
  expect(carried.to).toBe(0)
  s.owner.animate({ x: 0 }, 'smooth').pause()
  s.owner.animate({ x: 100 }, 'smooth')
  const rested = s.last('x').segment
  expect(rested.values[1]).toBeGreaterThanOrEqual(rested.values[0]!)
  expect(() => s.owner.animate({ x: 1 }, 'wobbly' as never)).toThrow(/Unknown spring/)
  s.owner.dispose()
})

it('accepts delay, bezier easing, finite repeats and rejects what it cannot play', () => {
  const s = surface()
  const transition = { duration: 200, delay: 100, ease: [0.2, 0, 0, 1] as const }
  s.owner.animate({ x: 90 }, transition)
  const delayed = s.last('x').segment
  const reference = createTrack('x', [0, 90], resolveTransition(transition, 'x', 2), 0, {
    timeScale: 1,
    reducedMotion: false,
  })
  expect(delayed.duration).toBe(300)
  expect(delayed.times[1]).toBeCloseTo(1 / 3, 10)
  expect(delayed.values.slice(0, 2)).toEqual([0, 0])
  expect(delayed.values.slice(1)).toEqual([...reference.values])
  expect(delayed.to).toBe(90)

  s.owner.animate(
    { y: [0, 10] },
    { duration: 100, ease: 'linear', repeat: 1, repeatType: 'reverse', repeatDelay: 50 },
  )
  const repeated = s.last('y').segment
  expect(repeated.duration).toBe(250)
  expect(repeated.values).toEqual([0, 10, 10, 0])
  expect(repeated.to).toBe(0)
  s.owner.animate('opacity', 0.2, { delay: 60 })
  expect(s.last('opacity').segment.duration).toBe(300)
  s.owner.animate({ opacity: 1 }, 'bouncy')
  expect(Math.max(...s.last('opacity').segment.values)).toBe(1)

  const before = s.plays.length
  for (const invalid of [
    { repeat: 1001 },
    { repeat: 0.5 },
    { delay: Infinity },
    { duration: Infinity },
    { type: 'gravity' },
    { layer: 'press' },
    'fast',
    42,
  ])
    expect(() => s.owner.animate({ x: 5 }, invalid as never)).toThrow()
  expect(s.plays).toHaveLength(before)
  expect(s.stops).not.toContain('x')
  s.owner.dispose()
})

it('jumps spatial properties under reduced motion while opacity keeps its timing', async () => {
  let reduce = true
  const s = surface(() => reduce)
  const all = s.owner.animate(
    { opacity: 0.5, x: 40, scale: 2, rotate: 10 },
    { duration: 300 },
  )
  expect(s.writes).toEqual([
    ['x', 40],
    ['scaleX', 2],
    ['scaleY', 2],
    ['rotate', 10],
  ])
  expect(s.plays.map((play) => [play.property, play.segment.duration])).toEqual([
    ['opacity', 300],
  ])
  s.plays[0]!.done()
  expect(await all.finished).toBe(true)

  reduce = false
  const move = s.owner.animate({ x: 0, opacity: 1 }, { duration: 500 })
  expect(s.plays.slice(1).map((play) => play.property)).toEqual(['x', 'opacity'])
  reduce = true
  s.changed()
  expect(s.writes.at(-1)).toEqual(['x', 0])
  expect(s.stops).toEqual(['x'])
  s.last('opacity').done()
  expect(await move.finished).toBe(true)

  reduce = false
  s.changed()
  const lazy = s.owner.animate({ y: 80 }, { duration: 500 })
  reduce = true
  s.owner.animate({ rotate: 0 }, { duration: 500 })
  expect(s.writes.slice(-2)).toEqual([
    ['y', 80],
    ['rotate', 0],
  ])
  expect(await lazy.finished).toBe(true)

  reduce = false
  s.owner.configure({ reducedMotion: 'always' })
  s.owner.animate({ y: 0 })
  expect(s.writes.at(-1)).toEqual(['y', 0])
  s.owner.configure({ reducedMotion: 'never' })
  reduce = true
  s.changed()
  s.owner.animate({ y: 50 }, { duration: 100 })
  expect(s.last('y').segment.duration).toBe(100)
  s.owner.configure({ reducedMotion: 'user' })
  expect(s.writes.at(-1)).toEqual(['y', 50])
  s.owner.dispose()
  s.changed()
})

it('applies the owner time scale to later tracks', () => {
  const s = surface(undefined, { timeScale: 0.5 })
  s.owner.animate({ x: 10 }, { duration: 200, delay: 100 })
  expect(s.last('x').segment.duration).toBe(600)
  s.owner.configure({ timeScale: 2 })
  s.owner.animate({ y: 10 }, { duration: 200 })
  expect(s.last('y').segment.duration).toBe(100)
  expect(s.last('x').segment.duration).toBe(600)
  for (const invalid of [{ timeScale: 0 }, { timeScale: NaN }, { reducedMotion: 'off' }])
    expect(() => s.owner.configure(invalid as never)).toThrow()
  expect(() =>
    finiteMotion(
      {},
      () => ({}) as never,
      () => false,
      null as never,
    ),
  ).toThrow(TypeError)
  s.owner.dispose()
  expect(() => s.owner.configure({})).toThrow(/disposed/)
})

it('suspends running tracks and resumes them along their remaining time', async () => {
  const s = surface()
  const move = s.owner.animate({ x: 100, opacity: 0 }, { duration: 1000, ease: 'linear' })
  const turn = s.owner.animate({ rotate: 90 }, { duration: 400, ease: 'linear' })
  s.at(100)
  s.values.rotate = 22.5
  turn.pause()
  s.at(300)
  s.values.x = 30
  s.values.opacity = 0.7
  s.owner.suspend()
  s.owner.suspend()
  expect(s.owner.suspended).toBe(true)
  expect(s.stops).toEqual(['rotate', 'x', 'opacity'])
  s.plays[0]!.done()
  const late = s.owner.animate({ y: 40 }, { duration: 200, ease: 'linear' })
  const placed = s.owner.animate({ scale: 2 }, { reducedMotion: true })
  expect(await placed.finished).toBe(true)
  expect(s.plays).toHaveLength(3)
  let settled = false
  void move.finished.then(() => (settled = true))
  await Promise.resolve()
  expect(settled).toBe(false)

  s.at(5000)
  s.owner.resume()
  s.owner.resume()
  expect(s.owner.suspended).toBe(false)
  expect(s.plays.slice(3).map((play) => [play.property, play.segment.duration])).toEqual([
    ['x', 700],
    ['opacity', 700],
    ['y', 200],
  ])
  expect(s.last('x').segment.values).toEqual([30, 100])
  expect(s.last('opacity').segment.values[0]).toBe(0.7)
  expect(turn.paused).toBe(true)
  turn.play()
  expect(s.last('rotate').segment).toMatchObject({ duration: 300, values: [22.5, 90] })
  for (const play of s.plays.slice(3)) play.done()
  expect(await move.finished).toBe(true)
  expect(await late.finished).toBe(true)
  expect(await turn.finished).toBe(true)

  const scale = s.owner.animate({ scale: 3, x: 0 }, { duration: 300 })
  s.owner.stop(['scale'])
  expect(s.stops.slice(-2)).toEqual(['scaleX', 'scaleY'])
  s.last('x').done()
  expect(await scale.finished).toBe(false)
  s.owner.dispose()
  s.owner.suspend()
  expect(s.owner.suspended).toBe(false)
})

it('pivots on the centre by default and takes a unit origin', () => {
  const s = surface()
  expect(s.pivots).toEqual([{ x: 0.5, y: 0.5 }])
  s.owner.configure({ timeScale: 2 })
  s.owner.configure({ origin: 'center' })
  expect(s.pivots).toHaveLength(1)
  s.owner.configure({ origin: { x: 0, y: 1 } })
  s.owner.configure({ origin: { x: 0, y: 1 } })
  expect(s.pivots).toEqual([
    { x: 0.5, y: 0.5 },
    { x: 0, y: 1 },
  ])
  for (const origin of ['top', { x: 0 }, { x: NaN, y: 0 }, { x: 0, y: Infinity }])
    expect(() => s.owner.configure({ origin: origin as never })).toThrow(TypeError)
  expect(s.pivots).toHaveLength(2)
  expect(surface(undefined, { origin: { x: 1, y: 0.25 } }).pivots).toEqual([
    { x: 1, y: 0.25 },
  ])
  expect(() => surface(undefined, { origin: { x: 0 } })).toThrow(TypeError)
})

function appKit(flipped = false) {
  const state = { reduce: false }
  const frame = { x: 100, y: 100, width: 200, height: 80 }
  const observers: { name: string; object: unknown; block: () => void }[] = []
  const removed: unknown[] = []
  const values: Record<string, number> = {}
  const animations: { key: string; duration: number; values: number[] }[] = []
  const attached = new Map<string, unknown>()
  let committed: Record<string, number> | undefined
  const layer = {
    anchorPoint: { x: 0, y: 0 },
    position: { x: frame.x, y: frame.y },
    bounds: { size: { width: frame.width, height: frame.height } },
    valueForKeyPath: (key: string) =>
      values[key] ?? (key === 'opacity' || key.includes('scale') ? 1 : 0),
    setValueForKeyPath: (value: number, key: string) => {
      values[key] = value
    },
    presentationLayer: () =>
      committed
        ? ({
            valueForKeyPath: (key: string) =>
              committed![key] ?? (key === 'opacity' || key.includes('scale') ? 1 : 0),
          } as never)
        : null,
    addAnimationForKey: (animation: never, key: string) => {
      animations.push(animation)
      attached.set(key, animation)
    },
    removeAnimationForKey: (key: string) => attached.delete(key),
    animationKeys: () =>
      attached.size
        ? { count: attached.size, objectAtIndex: (i: number) => [...attached.keys()][i] }
        : null,
  }
  const center = {
    addObserverForNameObjectQueueUsingBlock(
      name: string,
      object: unknown,
      _queue: null,
      block: () => void,
    ) {
      observers.push({ name, object, block })
      return observers.length
    },
    removeObserver: (observer: unknown) => removed.push(observer),
  }
  vi.stubGlobal('CAKeyframeAnimation', {
    animationWithKeyPath: (key: string) => ({ key }),
  })
  vi.stubGlobal('CATransaction', {
    begin() {},
    setDisableActions() {},
    setCompletionBlock() {},
    commit() {},
  })
  vi.stubGlobal('NSArray', { arrayWithArray: (list: number[]) => list })
  vi.stubGlobal('NSNotificationCenter', { defaultCenter: center })
  vi.stubGlobal('NSWorkspace', {
    sharedWorkspace: {
      get accessibilityDisplayShouldReduceMotion() {
        return state.reduce
      },
      notificationCenter: center,
    },
  })
  vi.stubGlobal('performance', { now: () => 0 })
  const view = {
    wantsLayer: false,
    layer,
    postsFrameChangedNotifications: false,
    superview: { flipped },
  }
  return {
    state,
    view,
    layer,
    values,
    animations,
    removed,
    observers,
    attached,
    notify: (name: string) =>
      observers.find((observer) => observer.name === name)!.block(),
    // Core Animation shows model changes on the presentation layer only after the run loop flushes.
    commit(presented: Record<string, number> = {}) {
      committed = { ...values, ...presented }
    },
    // What AppKit does to the layer of a layer-backed view when its frame changes.
    setFrame(x: number, y: number, width: number, height: number) {
      Object.assign(frame, { x, y, width, height })
      layer.anchorPoint = { x: 0, y: 0 }
      layer.position = { x, y }
      layer.bounds = { size: { width, height } }
      for (const key of Object.keys(values))
        if (key.startsWith('transform.')) delete values[key]
      if (view.postsFrameChangedNotifications)
        for (const observer of observers)
          if (observer.name === 'NSViewFrameDidChangeNotification') observer.block()
    },
    // The untransformed frame the anchor and position describe.
    frame: () => [
      layer.position.x - layer.anchorPoint.x * layer.bounds.size.width,
      layer.position.y - layer.anchorPoint.y * layer.bounds.size.height,
      layer.bounds.size.width,
      layer.bounds.size.height,
    ],
  }
}

it('observes the AppKit reduce-motion notification until disposal', () => {
  const kit = appKit()
  const { values, animations } = kit
  const owner = appKitMotion(kit.view, { timeScale: 2 })
  expect(kit.observers.map((observer) => observer.name)).toEqual([
    'NSViewFrameDidChangeNotification',
    'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
  ])
  owner.animate({ x: 120, opacity: 0.4 }, { duration: 600, delay: 200 })
  expect(animations.map((animation) => animation.duration)).toEqual([0.4, 0.4])
  expect(values['transform.translation.x']).toBe(120)
  values['transform.translation.x'] = 60
  kit.state.reduce = true
  kit.notify('NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification')
  expect(values['transform.translation.x']).toBe(120)
  owner.animate({ x: 0 }, 'bouncy')
  expect(animations).toHaveLength(2)
  expect(values['transform.translation.x']).toBe(0)
  owner.dispose()
  expect(kit.removed).toEqual([1, 2])
})

it('moves the AppKit anchor to the origin and restores it after a frame change', () => {
  const kit = appKit()
  const { layer, values } = kit
  const owner = appKitMotion(kit.view, { reducedMotion: 'always' })
  expect(kit.view.postsFrameChangedNotifications).toBe(true)
  expect(kit.observers[0]!.object).toBe(kit.view)
  expect(layer.anchorPoint).toEqual({ x: 0.5, y: 0.5 })
  expect(layer.position).toEqual({ x: 200, y: 140 })
  expect(kit.frame()).toEqual([100, 100, 200, 80])

  owner.animate({ scale: 0.5, rotate: 90, x: 12 })
  expect(values['transform.scale.x']).toBe(0.5)
  kit.setFrame(100, 100, 300, 120)
  expect(layer.anchorPoint).toEqual({ x: 0.5, y: 0.5 })
  expect(layer.position).toEqual({ x: 250, y: 160 })
  expect(kit.frame()).toEqual([100, 100, 300, 120])
  expect(values).toMatchObject({
    'transform.scale.x': 0.5,
    'transform.scale.y': 0.5,
    'transform.translation.x': 12,
  })
  expect(values['transform.rotation.z']).toBeCloseTo(Math.PI / 2, 12)

  owner.configure({ origin: { x: 0, y: 0 } })
  expect(layer.anchorPoint).toEqual({ x: 0, y: 1 })
  expect(kit.frame()).toEqual([100, 100, 300, 120])
  kit.view.superview.flipped = true
  owner.animate({ scale: 1 })
  expect(layer.anchorPoint).toEqual({ x: 0, y: 0 })
  expect(kit.frame()).toEqual([100, 100, 300, 120])
  owner.configure({ origin: { x: 1, y: 0.25 } })
  expect(layer.anchorPoint).toEqual({ x: 1, y: 0.25 })
  expect(kit.frame()).toEqual([100, 100, 300, 120])

  kit.view.postsFrameChangedNotifications = false
  kit.setFrame(40, 20, 200, 80)
  expect(layer.anchorPoint).toEqual({ x: 0, y: 0 })
  owner.animate({ opacity: 0.5 })
  expect(layer.anchorPoint).toEqual({ x: 1, y: 0.25 })
  expect(kit.frame()).toEqual([40, 20, 200, 80])
  expect(values['transform.translation.x']).toBe(12)

  owner.dispose()
  expect(kit.removed).toEqual([1, 2])
})

it('starts an AppKit animation from an instant pose made in the same turn', async () => {
  const kit = appKit()
  const owner = appKitMotion(kit.view, { reducedMotion: 'never' })
  kit.commit()
  const x = 'transform.translation.x'
  const pose = owner.animate('x', 40, { reducedMotion: true })
  owner.animate('x', 0, { duration: 400 })
  expect(await pose.finished).toBe(true)
  expect(kit.animations.at(-1)!.values[0]).toBe(40)
  expect(kit.values[x]).toBe(0)

  owner.animate({ opacity: 0.2 }, { duration: 200 })
  kit.commit({ [x]: 25, opacity: 0.6 })
  owner.animate({ x: 80 }, { duration: 300, bounce: 0 })
  expect(kit.animations.at(-1)!.values[0]).toBe(25)

  owner.stop()
  expect(kit.values[x]).toBe(25)
  expect(kit.values.opacity).toBe(0.6)
  expect(kit.attached.size).toBe(0)
  owner.animate({ opacity: 0 }, { reducedMotion: true })
  owner.animate({ opacity: 1 }, { duration: 200 })
  expect(kit.animations.at(-1)!.values[0]).toBe(0)

  kit.attached.set('host', {})
  kit.commit({ opacity: 0.3 })
  owner.animate({ opacity: 0.8 }, { duration: 200 })
  expect(kit.animations.at(-1)!.values[0]).toBe(0.3)
  owner.dispose()
})

it('compiles delayed XAML keyframes and follows the Windows animation setting', async () => {
  const stories: { xaml: string; begun: number; Completed: (() => void) | null }[] = []
  class CompositeTransform {
    TranslateX = 0
    TranslateY = 0
    ScaleX = 1
    ScaleY = 1
    Rotation = 0
    CenterX = 0
    CenterY = 0
  }
  class TranslateTransform {}
  class TransformGroup {}
  let settings!: { AnimationsEnabled: boolean; AnimationsEnabledChanged?: unknown }
  const initial = { X: 0, Y: 0 }
  const element = {
    Opacity: 0,
    RenderTransform: undefined as unknown,
    RenderTransformOrigin: initial,
  }
  vi.stubGlobal('performance', { now: () => 0 })
  const owner = windowsMotion(element, {
    UI: {
      Xaml: {
        Markup: {
          XamlReader: {
            Load(xaml: string) {
              const story = {
                xaml,
                begun: 0,
                Completed: null as (() => void) | null,
                Children: { GetAt: () => ({}) },
                Begin: () => story.begun++,
                Stop() {},
              }
              stories.push(story)
              return story
            },
          },
        },
        Media: {
          TranslateTransform,
          CompositeTransform,
          TransformGroup,
          Animation: { Storyboard: { SetTarget() {} } },
        },
      },
      ViewManagement: {
        UISettings: class {
          AnimationsEnabled = true
          constructor() {
            settings = this
          }
        },
      },
    },
  } as never)
  const reveal = owner.animate(
    { opacity: 1, y: [12, 0] },
    { duration: 100, delay: 50, ease: 'linear' },
  )
  expect(stories).toHaveLength(2)
  expect(stories[0]!.xaml).toContain('Storyboard.TargetProperty="Opacity"')
  expect(stories[0]!.xaml).toContain(
    '<LinearDoubleKeyFrame KeyTime="00:00:00.0000000" Value="0"/>' +
      '<LinearDoubleKeyFrame KeyTime="00:00:00.0500000" Value="0"/>' +
      '<LinearDoubleKeyFrame KeyTime="00:00:00.1500000" Value="1"/>',
  )
  expect(stories[1]!.xaml).toContain('Storyboard.TargetProperty="TranslateY"')
  expect(stories[1]!.xaml).toContain('KeyTime="00:00:00.0500000" Value="12"')
  const transform = element.RenderTransform as CompositeTransform
  expect(typeof settings.AnimationsEnabledChanged).toBe('function')
  settings.AnimationsEnabled = false
  ;(settings.AnimationsEnabledChanged as () => void)()
  expect(transform.TranslateY).toBe(0)
  expect(stories[1]!.Completed).toBeNull()
  stories[0]!.Completed!()
  expect(element.Opacity).toBe(1)
  expect(await reveal.finished).toBe(true)
  owner.animate({ scale: 1.5 }, 'snappy')
  expect(stories).toHaveLength(2)
  expect([transform.ScaleX, transform.ScaleY]).toEqual([1.5, 1.5])
  expect(element.RenderTransformOrigin).toEqual({ X: 0.5, Y: 0.5 })
  expect([transform.CenterX, transform.CenterY]).toEqual([0, 0])
  owner.configure({ origin: { x: 0, y: 1 } })
  expect(element.RenderTransformOrigin).toEqual({ X: 0, Y: 1 })
  owner.animate({ rotate: 90 })
  expect([transform.CenterX, transform.CenterY]).toEqual([0, 0])
  expect(transform.TranslateY).toBe(0)
  expect(initial).toEqual({ X: 0, Y: 0 })
  settings.AnimationsEnabled = true
  owner.animate({ x: 40 }, { reducedMotion: true })
  owner.animate({ x: 0 }, { duration: 100, ease: 'linear' })
  expect(stories.at(-1)!.xaml).toContain('Storyboard.TargetProperty="TranslateX"')
  expect(stories.at(-1)!.xaml).toContain('KeyTime="00:00:00.0000000" Value="40"')
  owner.dispose()
  expect(settings.AnimationsEnabledChanged).toBeNull()
  expect(element.RenderTransformOrigin).toEqual({ X: 0, Y: 0 })
  expect(Object.keys(element)).toEqual([
    'Opacity',
    'RenderTransform',
    'RenderTransformOrigin',
  ])
})

it('leaves XAML composite centres alone and restores the host origin', () => {
  class CompositeTransform {
    CenterX = 0
    CenterY = 0
    ScaleX = 1
    ScaleY = 1
    Rotation = 0
  }
  class TranslateTransform {
    X = 24
    Y = 0
  }
  class TransformGroup {
    Children = {
      list: [] as unknown[],
      Append(child: unknown) {
        this.list.push(child)
      },
    }
  }
  const translation = new TranslateTransform()
  const element = {
    Opacity: 1,
    RenderTransform: translation as unknown,
    RenderTransformOrigin: { X: 0.25, Y: 0.75 },
  }
  vi.stubGlobal('performance', { now: () => 0 })
  const runtime = {
    UI: {
      Xaml: {
        Markup: { XamlReader: { Load: () => ({}) } },
        Media: {
          TranslateTransform,
          CompositeTransform,
          TransformGroup,
          Animation: { Storyboard: { SetTarget() {} } },
        },
      },
      ViewManagement: {
        UISettings: class {
          AnimationsEnabled = false
        },
      },
    },
  } as never
  const owner = windowsMotion(element, runtime, { origin: { x: 1, y: 0.5 } })
  expect(element.RenderTransformOrigin).toEqual({ X: 1, Y: 0.5 })
  owner.animate({ x: 60 })
  expect(element.RenderTransform).toBe(translation)
  owner.animate({ scale: 0.5 })
  const group = element.RenderTransform as TransformGroup
  const composite = group.Children.list[0] as CompositeTransform
  expect(group.Children.list[1]).toBe(translation)
  expect([composite.ScaleX, composite.CenterX, composite.CenterY]).toEqual([0.5, 0, 0])
  expect(translation.X).toBe(60)
  owner.dispose()
  expect(element.RenderTransformOrigin).toEqual({ X: 0.25, Y: 0.75 })

  const own = new CompositeTransform()
  own.CenterX = 7
  own.CenterY = 9
  const hosted = { Opacity: 1, RenderTransform: own as unknown }
  const second = windowsMotion(hosted, runtime)
  second.animate({ rotate: 30, scale: 2 })
  expect([own.Rotation, own.ScaleX, own.CenterX, own.CenterY]).toEqual([30, 2, 7, 9])
  expect(hosted).toMatchObject({ RenderTransformOrigin: { X: 0.5, Y: 0.5 } })
  second.dispose()
  expect(hosted).toMatchObject({ RenderTransformOrigin: { X: 0, Y: 0 } })
})

it('keeps an endless reverse lap native, resumes a partial lap once and settles at rest under reduction', async () => {
  const s = surface()
  const handle = s.owner.animate(
    { opacity: [0.2, 0.9] },
    {
      duration: 100,
      ease: 'linear',
      delay: 40,
      repeat: Infinity,
      repeatType: 'reverse',
      repeatDelay: 20,
    },
  )
  const intro = s.last('opacity')
  expect(intro.segment.duration).toBe(280)
  s.at(280)
  intro.done()
  const loop = s.last('opacity')
  expect(loop.segment).toMatchObject({ duration: 240, loop: true })
  s.at(280 + 240 * 2 + 70)
  s.values.opacity = 0.65
  handle.pause()
  handle.resume()
  const rest = s.last('opacity')
  expect(rest.segment.duration).toBe(170)
  expect(rest.segment.values[0]).toBe(0.65)
  rest.done()
  expect(s.last('opacity').segment).toMatchObject({ loop: true, duration: 240 })
  s.owner.configure({ reducedMotion: 'always' })
  expect(await handle.finished).toBe(true)
  expect(s.values.opacity).toBe(0.2)
  s.owner.dispose()
})
