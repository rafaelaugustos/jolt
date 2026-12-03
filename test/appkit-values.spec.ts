import { afterEach, expect, it, vi } from 'vitest'
import { motionValue, springValue, bind } from '../src/desktop/appkit-values.js'
import { finiteMotion } from '../src/desktop/finite.js'
import { layerProperties } from '../src/desktop/appkit-layer.js'
import { presetPlayback, presence } from '../src/desktop/appkit-presence.js'
import { motionScope } from '../src/desktop/appkit-scope.js'
const clock = vi.hoisted(() => ({
  frames: new Set<() => void>(),
  preferences: new Set<() => void>(),
  reduced: false,
  now: 0,
  visibility: undefined as ((visible: boolean) => void) | undefined,
}))
vi.mock('../src/desktop/appkit-clock.js', () => ({
  appKitTimeScale: () => 1,
  reducedMotion: () => clock.reduced,
  onReducedMotion: (fn: () => void) => {
    clock.preferences.add(fn)
    return () => clock.preferences.delete(fn)
  },
  onDisplayFrame: (_view: object, fn: () => void) => {
    clock.frames.add(fn)
    return () => clock.frames.delete(fn)
  },
  watchWindow: (_view: object, fn: (v: boolean) => void) => {
    clock.visibility = fn
    return () => {
      clock.visibility = undefined
    }
  },
}))
function step(ms: number) {
  clock.now += ms
  for (const fn of [...clock.frames]) fn()
}
afterEach(() => {
  clock.frames.clear()
  clock.preferences.clear()
  clock.now = 0
  clock.reduced = false
  vi.unstubAllGlobals()
})
it('retargets a follower with velocity, sleeps while hidden, then settles and releases its display callback', async () => {
  vi.stubGlobal('performance', { now: () => clock.now })
  const v = motionValue(0),
    f = springValue(v, { view: {} })
  v.set(100)
  step(50)
  expect(f.get()).toBeGreaterThan(0)
  expect(f.getVelocity()).toBeGreaterThan(0)
  const position = f.get()
  v.set(position - 1)
  step(5)
  expect(f.get()).toBeGreaterThan(position)
  clock.visibility?.(false)
  expect(clock.frames.size).toBe(0)
  const held = f.get()
  step(2000)
  expect(f.get()).toBe(held)
  f.suspend()
  clock.visibility?.(true)
  expect(clock.frames.size).toBe(0)
  f.resume()
  step(2000)
  expect(f.get()).toBeCloseTo(position - 1)
  expect(clock.frames.size).toBe(0)
  f.dispose()
  v.dispose()
  expect(clock.preferences.size).toBe(0)
})
it('binds and unbinds independent channels when a track or another binding supersedes them', async () => {
  let value = 0
  const owner = finiteMotion(
    {},
    () => ({
      read: () => value,
      write: (n) => {
        value = n
      },
      play: () => () => {},
    }),
    () => false,
  )
  const source = motionValue(1)
  const track = owner.animate('x', 20)
  const off = bind(owner, { x: source.to([0, 5], [0, 50]) })
  expect(await track.finished).toBe(false)
  expect(value).toBe(10)
  owner.suspend()
  source.set(3)
  expect(value).toBe(10)
  owner.resume()
  expect(value).toBe(30)
  owner.animate({ x: 45 }, { reducedMotion: true })
  source.set(1)
  expect(value).toBe(45)
  off()
  owner.dispose()
  source.dispose()
})
it('keeps decay in its bounds and jumps to rest when Reduce Motion changes', async () => {
  vi.stubGlobal('performance', { now: () => clock.now })
  const value = motionValue(5)
  const decay = value.decay(500, { bounds: [0, 50] })
  step(500)
  expect(await decay.finished).toBe(true)
  expect(value.get()).toBe(50)
  const spring = value.springTo(-20)
  clock.reduced = true
  for (const fn of clock.preferences) fn()
  expect(await spring.finished).toBe(true)
  expect(value.get()).toBe(-20)
  value.dispose()
})
it('rejects a preset with unsupported properties before touching active channels', () => {
  let x = 0
  const owner = finiteMotion(
    {},
    () => ({
      read: () => x,
      write: (n) => {
        x = n
      },
      play: () => () => {},
    }),
    () => false,
    {},
    undefined,
    undefined,
    layerProperties,
  )
  const play = presetPlayback(owner)
  const recipe = { keyframes: { x: [0, 1], elevation: [2, 5] }, transition: {} }
  expect(() => play(recipe)).toThrow(/elevation/)
  expect(x).toBe(0)
  owner.dispose()
})
it('releases scope holds independently from manual suspension and disposes its owners', async () => {
  const scope = motionScope({})
  const owner = scope.own(
    finiteMotion(
      {},
      () => ({ read: () => 0, write() {}, play: () => () => {} }),
      () => false,
    ),
  )
  const handle = owner.animate({ x: 100 })
  owner.suspend()
  clock.visibility?.(false)
  clock.visibility?.(true)
  expect(owner.suspended).toBe(true)
  scope.dispose()
  expect(await handle.finished).toBe(false)
})

it('seeks both timeline owners, suppresses cues crossed by a seek and releases the clock on disposal', async () => {
  vi.stubGlobal('performance', { now: () => clock.now })
  const { seekableTimeline, withTimelineCues } =
    await import('../src/desktop/appkit-timeline.js')
  function target() {
    let position = 0
    return finiteMotion(
      {},
      () => ({
        read: () => position,
        write: (v) => {
          position = v
        },
        play: () => () => {},
      }),
      () => false,
    )
  }
  const a = target(),
    b = target(),
    progress = vi.fn()
  const scene = seekableTimeline(
    [
      {
        owner: a,
        keyframes: { x: [0, 100] },
        transition: { duration: 1000, ease: 'linear' },
      },
      {
        owner: b,
        keyframes: { y: [5, 25] },
        transition: { duration: 1000, ease: 'linear' },
      },
    ],
    { paused: true, onProgress: progress },
  )
  const effect = vi.fn(),
    cues = withTimelineCues(scene, [{ name: 'pulse', at: 140, effect }])
  cues.progress = 0.5
  expect(a.read('x')).toBe(50)
  expect(b.read('y')).toBe(15)
  expect(effect).not.toHaveBeenCalled()
  clock.visibility?.(true)
  cues.play()
  step(100)
  expect(a.read('x')).toBeCloseTo(60)
  cues.dispose()
  expect(await scene.finished).toBe(false)
  const calls = progress.mock.calls.length
  step(1500)
  expect(progress).toHaveBeenCalledTimes(calls)
  expect(effect).not.toHaveBeenCalled()
  a.dispose()
  b.dispose()
})
it('validates every property before a group write, cancels all group members on replacement and retains borrowed sinks', async () => {
  vi.stubGlobal('performance', { now: () => clock.now })
  const { propertyGroup, registerNativeProperty } =
    await import('../src/desktop/appkit-properties.js')
  const property = registerNativeProperty<number>({
    name: 'test.appkit/score',
    units: ['points'],
    encode: (v) => [v],
    decode: (v) => v[0]!,
    create() {
      let n = 0
      return {
        read: () => n,
        write: (v) => {
          n = v
        },
      }
    },
  })
  const a = property({}),
    b = property({}),
    g = propertyGroup({ a, b })
  g.set({ a: 10, b: 20 })
  expect(() => g.set({ a: 90, b: NaN })).toThrow()
  expect(g.get()).toEqual({ a: 10, b: 20 })
  expect(() => g.set({ a: 1, c: 2 } as unknown as { a: number; b: number })).toThrow(
    /exactly/,
  )
  const h = g.animate({ a: 20, b: 60 }, { duration: 1000, ease: 'linear' })
  step(500)
  expect(g.get()).toEqual({ a: 15, b: 40 })
  a.set(4)
  expect(await h.finished).toBe(false)
  step(500)
  expect(b.get()).toBe(40)
  g.dispose()
  b.set(3)
  expect(b.get()).toBe(3)
  a.dispose()
  b.dispose()
})
it('accepts layer colors and 3D recipes on AppKit and rejects unsupported Windows keys by name', async () => {
  const values = new Map<string, number>()
  const owner = finiteMotion(
    {},
    (key) => ({
      read: () => values.get(key) ?? 0,
      write: (v) => {
        values.set(key, v)
      },
      play: () => () => {},
    }),
    () => false,
    {},
    undefined,
    undefined,
    layerProperties,
  )
  const h = presetPlayback(owner)('flipInX', { reducedMotion: true })
  expect(await h.finished).toBe(true)
  expect(owner.read('rotateX')).toBe(0)
  const base = finiteMotion(
    {},
    () => ({ read: () => 0, write() {}, play: () => () => {} }),
    () => false,
  )
  expect(() => base.animate({ rotateY: 40 } as never)).toThrow(/rotateY/)
  base.dispose()
  owner.dispose()
})
it('gates arrival feedback on reduction, cancellation and scope holds', async () => {
  let value = 0,
    complete = () => {}
  let system = false,
    changed = () => {}
  const signal = { update: vi.fn(), stop: vi.fn(), finish: vi.fn() },
    arrival = vi.fn(() => signal)
  const owner = finiteMotion(
    {},
    () => ({
      read: () => value,
      write: (v) => {
        value = v
      },
      play(_t, done) {
        complete = done
        return () => {}
      },
    }),
    () => system,
    {},
    (notify) => {
      changed = notify
    },
    undefined,
    [],
    arrival,
  )
  const timing = { duration: 100, ease: 'linear', haptic: 'light' } as const
  const h = owner.animate({ x: 50 }, timing)
  expect(arrival).toHaveBeenCalledWith('light', 100)
  h.pause()
  expect(signal.update).toHaveBeenLastCalledWith(true)
  h.play()
  owner.suspend()
  owner.resume()
  complete()
  expect(await h.finished).toBe(true)
  expect(signal.finish).toHaveBeenCalledOnce()
  const next = owner.animate({ x: 9 }, timing)
  next.stop()
  expect(await next.finished).toBe(false)
  expect(signal.finish).toHaveBeenCalledOnce()
  system = true
  changed()
  await owner.animate({ x: 0 }, timing).finished
  expect(arrival).toHaveBeenCalledTimes(2)
  owner.dispose()
})

it('interrupts blur from its current radius and removes only its own filter', async () => {
  const { blur } = await import('../src/desktop/appkit-surfaces.js')
  vi.stubGlobal('performance', { now: () => clock.now })
  vi.stubGlobal('CATransaction', { begin() {}, setDisableActions() {}, commit() {} })
  vi.stubGlobal('CIFilter', { filterWithName: () => ({ setDefaults() {} }) })
  const prior = { name: 'callerFilter' }
  let filters = [prior],
    radius = 0
  const layer = {
    get filters() {
      return { count: filters.length, objectAtIndex: (i: number) => filters[i] }
    },
    set filters(value: unknown) {
      filters = value as typeof filters
    },
    setValueForKeyPath(value: number) {
      radius = value
    },
  }
  const soft = blur({ layer })
  const first = soft.to(10, { duration: 1000, ease: 'linear' })
  step(450)
  const interrupted = radius
  expect(interrupted).toBeCloseTo(4.5)
  const next = soft.to(0, { duration: 200 })
  expect(await first.finished).toBe(false)
  expect(radius).toBe(interrupted)
  step(250)
  expect(await next.finished).toBe(true)
  expect(radius).toBe(0)
  soft.dispose()
  expect(filters).toEqual([prior])
})

it('keeps the full accessible string while a word entrance is held, interrupted and replayed', async () => {
  const { animateText } = await import('../src/desktop/appkit-text.js')
  vi.stubGlobal('performance', { now: () => clock.now })
  vi.stubGlobal('NSAppearance', { currentAppearance: {} })
  vi.stubGlobal('NSColorSpace', { sRGBColorSpace: {} })
  const original = { string: 'Read the next chapter' }
  const attribute = vi.fn()
  vi.stubGlobal('NSMutableAttributedString', {
    alloc: () => ({
      initWithAttributedString: (s: typeof original) => ({
        string: s.string,
        addAttributeValueRange: attribute,
      }),
    }),
  })
  const field = {
    attributedStringValue: original,
    textColor: { colorUsingColorSpace: () => ({ colorWithAlphaComponent: () => ({}) }) },
  }
  const entrance = animateText(field, { by: 'word', duration: 100, stagger: 20 })
  step(50)
  expect(field.attributedStringValue.string).toBe(original.string)
  entrance.pause()
  const draws = attribute.mock.calls.length
  step(150)
  expect(attribute).toHaveBeenCalledTimes(draws)
  const replay = entrance.replay()
  expect(await entrance.finished).toBe(false)
  step(300)
  expect(await replay.finished).toBe(true)
  expect(field.attributedStringValue).toBe(original)
})
