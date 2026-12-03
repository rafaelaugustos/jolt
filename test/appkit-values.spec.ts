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
