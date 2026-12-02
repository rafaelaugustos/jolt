import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { configure, loader, motionScope, shimmer } from '../src/index.js'
import { currentAndroidLoop } from '../src/driver/android-loading.js'
import { createView, driver, flush } from './helpers.js'

vi.mock('@nativescript/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isAndroid: true,
  isIOS: false,
}))

const made: Native[] = []
const cleanups: (() => void)[] = []
class Native {
  animated: boolean | undefined
  held = false
  disposed = false
  args: any[]
  constructor(...args: any[]) {
    this.args = args
    made.push(this)
  }
  setAnimated(value: boolean) {
    this.animated = value
  }
  setHeld(value: boolean) {
    this.held = value
  }
  dispose() {
    this.disposed = true
  }
}
class ShimmerMask extends Native {}
class LoaderLayer extends Native {}

function target() {
  const view = createView()
  const state = { attached: true, width: 220, height: 100 }
  const native = () => ({
    isAttachedToWindow: () => state.attached,
    getWidth: () => state.width,
    getHeight: () => state.height,
  })
  view.nativeViewProtected = native()
  return { view, state, replace: () => (view.nativeViewProtected = native()) }
}
function keep<T extends () => void>(stop: T) {
  cleanups.push(stop)
  return stop
}

beforeEach(() => {
  made.length = 0
  vi.stubGlobal('org', { rafaelaugusto: { jolt: { ShimmerMask, LoaderLayer } } })
  Object.defineProperty(Array, 'create', {
    configurable: true,
    value: (_type: string, count: number) => new Array(count),
  })
})
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  expect(driver.watchers.size).toBe(0)
  expect(driver.frames.size).toBe(0)
  delete (Array as unknown as { create?: unknown }).create
  vi.unstubAllGlobals()
})

describe('Android shimmer', () => {
  it('sweeps the iOS band over the view with the default period and no JS frames', async () => {
    const { view } = target()
    keep(shimmer(view))
    await flush()
    expect(made).toHaveLength(1)
    expect(made[0]).toBeInstanceOf(ShimmerMask)
    const [native, ...settings] = made[0]!.args
    expect(native).toBe(view.nativeViewProtected)
    expect(settings).toEqual([1500, 0.35, -0.625, 1.625, 0.375])
    expect(made[0]!.animated).toBe(true)
    expect(currentAndroidLoop(view)).toBe(made[0])
    expect(driver.frames.size).toBe(0)
  })

  it('passes a custom period and removes the band on cleanup', async () => {
    const { view } = target()
    const stop = shimmer(view, { duration: 2000 })
    await flush()
    expect(made[0]!.args[1]).toBe(2000)
    stop()
    stop()
    expect(made[0]!.disposed).toBe(true)
    expect(stop.disposed).toBe(true)
    expect(currentAndroidLoop(view)).toBeUndefined()
    expect(view.listenerCount('loaded')).toBe(0)
    expect(view.listenerCount('layoutChanged')).toBe(0)
    expect(view.listenerCount('unloaded')).toBe(0)
  })

  it('replaces an earlier shimmer, whose cleanup can no longer stop the new one', async () => {
    const { view } = target()
    const old = shimmer(view)
    await flush()
    keep(shimmer(view))
    await flush()
    old()
    expect(made.map((native) => native.disposed)).toEqual([true, false])
    expect(currentAndroidLoop(view)).toBe(made[1])
  })
})

describe('Android loader', () => {
  it.each([
    ['dots', 0, false, 3, 0.2, 0.2, 5, [0.35, 1, 0.35, 0.35], [0, 0.3, 0.6, 1], 1],
    ['bars', 1, false, 5, 0.12, 0.75, 5, [0.35, 1, 0.35, 0.35], [0, 0.3, 0.6, 1], 1],
    ['ring', 2, true, 12, 0.16, 0.16, 12, [1, 0.2], [0, 1], 0.35],
  ] as const)(
    'draws %s from the shared geometry',
    async (style, property, ring, count, width, height, stagger, values, times, rest) => {
      const { view } = target()
      keep(loader(view, { style, color: '#ff0000', size: 32, duration: 900 }))
      await flush()
      expect(made[0]).toBeInstanceOf(LoaderLayer)
      expect(made[0]!.args.slice(1)).toEqual([
        900,
        0xffff0000 | 0,
        32,
        ring,
        count,
        width,
        height,
        stagger,
        property,
        values,
        times,
        rest,
      ])
    },
  )

  it('uses the iOS defaults', async () => {
    const { view } = target()
    keep(loader(view))
    await flush()
    expect(made[0]!.args.slice(1, 5)).toEqual([1200, 0xff71717a | 0, 48, false])
  })

  it('validates options before replacing a running loader', async () => {
    const { view } = target()
    keep(loader(view))
    await flush()
    expect(() => loader(view, { size: 0 })).toThrow(RangeError)
    expect(made[0]!.disposed).toBe(false)
  })
})

describe('Android loading lifecycle', () => {
  it('waits for load, a window and a size', async () => {
    const { view, state } = target()
    view.isLoaded = false
    state.attached = false
    state.width = 0
    keep(loader(view))
    await flush()
    expect(made).toHaveLength(0)
    view.isLoaded = true
    view.notify({ eventName: 'loaded' })
    await flush()
    state.attached = true
    view.notify({ eventName: 'layoutChanged' })
    await flush()
    expect(made).toHaveLength(0)
    state.width = 220
    view.notify({ eventName: 'layoutChanged' })
    await flush()
    expect(made).toHaveLength(1)
  })

  it('stops drawing while unloaded and draws again after loading', async () => {
    const { view } = target()
    const stop = keep(shimmer(view))
    await flush()
    view.isLoaded = false
    view.notify({ eventName: 'unloaded' })
    expect(made[0]!.disposed).toBe(true)
    expect(driver.watchers.size).toBe(0)
    expect(stop.disposed).toBe(false)
    view.isLoaded = true
    view.notify({ eventName: 'loaded' })
    await flush()
    expect(made).toHaveLength(2)
    expect(made[1]!.animated).toBe(true)
  })

  it('moves to a replaced native view', async () => {
    const { view, replace } = target()
    keep(loader(view))
    await flush()
    replace()
    view.notify({ eventName: 'layoutChanged' })
    await flush()
    expect(made[0]!.disposed).toBe(true)
    expect(made[1]!.args[0]).toBe(view.nativeViewProtected)
  })

  it('holds the cycle for pause and suspend, and plays only when neither holds it', async () => {
    const { view } = target()
    const busy = keep(loader(view))
    await flush()
    busy.pause()
    expect(made[0]!.held).toBe(true)
    busy.suspend()
    busy.play()
    expect(made[0]!.held).toBe(true)
    busy.resume()
    expect(made[0]!.held).toBe(false)
    expect(made[0]!.disposed).toBe(false)
  })

  it('applies a hold requested before loading and keeps it across a reload', async () => {
    const { view } = target()
    view.isLoaded = false
    const placeholder = keep(shimmer(view))
    placeholder.pause()
    view.isLoaded = true
    view.notify({ eventName: 'loaded' })
    await flush()
    expect(made[0]!.held).toBe(true)
    view.isLoaded = false
    view.notify({ eventName: 'unloaded' })
    view.isLoaded = true
    view.notify({ eventName: 'loaded' })
    await flush()
    expect(made[1]!.held).toBe(true)
  })

  it('suspends with a motion scope and removes the layer on disposal', async () => {
    const { view } = target()
    const scope = motionScope()
    scope.add(shimmer(view))
    await flush()
    scope.suspend()
    expect(made[0]!.held).toBe(true)
    scope.resume()
    expect(made[0]!.held).toBe(false)
    scope.dispose()
    expect(made[0]!.disposed).toBe(true)
  })

  it('keeps a static placeholder under Reduce Motion and follows the setting', async () => {
    const { view } = target()
    driver.setReduced(true)
    keep(loader(view, { style: 'ring' }))
    await flush()
    expect(made[0]!.animated).toBe(false)
    driver.setReduced(false)
    await flush()
    expect(made[0]!.animated).toBe(true)
    configure({ reducedMotion: 'always' })
    await flush()
    expect(made[0]!.animated).toBe(false)
    expect(made[0]!.disposed).toBe(false)
    configure({ reducedMotion: 'user' })
    await flush()
    expect(made).toHaveLength(1)
  })

  it('returns an inert handle without the native plugin', async () => {
    vi.stubGlobal('org', undefined)
    const { view } = target()
    const placeholder = shimmer(view)
    const busy = loader(view)
    await flush()
    expect(placeholder.disposed).toBe(true)
    expect(busy.disposed).toBe(true)
    expect(view.listenerCount('loaded')).toBe(0)
  })
})
