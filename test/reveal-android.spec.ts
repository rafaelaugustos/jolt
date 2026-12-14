import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conceal, reveal, type Animation } from '../src/index.js'
import { createView, driver, flush, state } from './helpers.js'

vi.mock('@nativescript/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('./shims/core.js')>()
  const layout = { ...core.layout, toDevicePixels: (value: number) => value * 2 }
  return {
    ...core,
    isIOS: false,
    isAndroid: true,
    layout,
    Utils: { ...core.Utils, layout },
  }
})

class Animator {
  duration = 0
  interpolator: unknown
  running = false
  listener: any
  constructor(
    readonly native: Native,
    readonly x: number,
    readonly y: number,
    readonly from: number,
    readonly to: number,
  ) {}
  setDuration(value: number) {
    this.duration = value
  }
  setInterpolator(value: unknown) {
    this.interpolator = value
  }
  addListener(listener: unknown) {
    this.listener = listener
  }
  start() {
    this.running = true
    this.native.clipped = true
  }
  isRunning() {
    return this.running
  }
  cancel() {
    if (!this.running) return
    this.listener.onAnimationCancel(this)
    this.complete()
  }
  complete() {
    this.running = false
    this.native.clipped = false
    this.listener.onAnimationEnd(this)
  }
}
class Native {
  attached = true
  clipped = false
  constructor(
    public width = 400,
    public height = 200,
  ) {}
  isAttachedToWindow() {
    return this.attached
  }
  getWidth() {
    return this.width
  }
  getHeight() {
    return this.height
  }
}
let reduced = false
let now = 1000
let scale = 1
let animators: Animator[]
let motion: Set<(value: boolean) => void>
let watch: typeof driver.watchReducedMotion
const handles: Animation[] = []
function target(visibility: 'visible' | 'hidden' | 'collapse' = 'visible') {
  const view = createView()
  view.visibility = visibility
  const native = new Native()
  view.nativeViewProtected = native
  return { view, native }
}
const keep = <T extends Animation>(handle: T) => (handles.push(handle), handle)

beforeEach(() => {
  reduced = false
  now = 1000
  scale = 1
  animators = []
  motion = new Set()
  vi.spyOn(driver, 'reducedMotion').mockImplementation(() => reduced)
  watch = driver.watchReducedMotion
  driver.watchReducedMotion = (callback) => {
    const listener = () => callback()
    motion.add(listener)
    return () => motion.delete(listener)
  }
  vi.stubGlobal('android', {
    os: {
      Build: { VERSION: { SDK_INT: 36 } },
      SystemClock: { uptimeMillis: () => now },
    },
    animation: {
      ValueAnimator: { getDurationScale: () => scale },
      Animator: {
        AnimatorListener: class {
          constructor(implementation: object) {
            Object.assign(this, implementation)
          }
        },
      },
    },
    view: {
      ViewAnimationUtils: {
        createCircularReveal: (
          native: Native,
          x: number,
          y: number,
          from: number,
          to: number,
        ) => {
          const animator = new Animator(native, x, y, from, to)
          animators.push(animator)
          return animator
        },
      },
      animation: {
        PathInterpolator: class {
          points: number[]
          constructor(...points: number[]) {
            this.points = points
          }
        },
      },
    },
  })
})
afterEach(() => {
  handles.splice(0).forEach((handle) => handle.stop())
  expect(motion.size).toBe(0)
  driver.watchReducedMotion = watch
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('circular reveal on Android', () => {
  it('grows a platform reveal from the point in pixels and resolves true', async () => {
    const { view, native } = target('hidden')
    const handle = keep(reveal(view, { from: { x: 20, y: 30 }, duration: 700 }))
    const result = state(handle.finished)
    await flush()
    const [animator] = animators
    expect(view.visibility).toBe('visible')
    expect([animator!.x, animator!.y, animator!.from]).toEqual([40, 60, 0])
    expect(animator!.to).toBeCloseTo(Math.hypot(360, 140) + 1)
    expect(animator!.duration).toBe(700)
    expect((animator!.interpolator as { points: number[] }).points).toEqual([
      0.42, 0, 0.58, 1,
    ])
    expect(native.clipped).toBe(true)
    expect(result()).toBeUndefined()
    animator!.complete()
    expect(await handle).toBe(true)
    expect(view.visibility).toBe('visible')
    expect(native.clipped).toBe(false)
  })

  it('shrinks to the point and ends hidden, keeping layout', async () => {
    const { view, native } = target()
    const handle = keep(conceal(view, { to: { x: 0, y: 0 } }))
    await flush()
    const [animator] = animators
    expect(animator!.from).toBeCloseTo(Math.hypot(400, 200) + 1)
    expect(animator!.to).toBe(0)
    expect(animator!.duration).toBe(400)
    animator!.complete()
    expect(await handle).toBe(true)
    expect(view.visibility).toBe('hidden')
    expect(native.clipped).toBe(false)
  })

  it('a second call cancels the first and continues from the circle on screen', async () => {
    const { view, native } = target('hidden')
    const opening = keep(reveal(view, { from: { x: 0, y: 0 }, duration: 1000 }))
    await flush()
    const full = animators[0]!.to
    now += 500
    const closing = keep(conceal(view))
    expect(await opening).toBe(false)
    expect(animators[0]!.running).toBe(false)
    await flush()
    const next = animators[1]!
    expect([next.x, next.y]).toEqual([0, 0])
    expect(next.from).toBeCloseTo(full / 2)
    expect(next.to).toBe(0)
    expect(view.visibility).toBe('visible')
    next.complete()
    expect(await closing).toBe(true)
    expect(view.visibility).toBe('hidden')
    expect(native.clipped).toBe(false)
  })

  it('reads the animator duration scale when continuing an interrupted circle', async () => {
    scale = 2
    const { view } = target('hidden')
    keep(reveal(view, { from: { x: 0, y: 0 }, duration: 1000 }))
    await flush()
    now += 1000
    keep(conceal(view))
    await flush()
    expect(animators[1]!.from).toBeCloseTo(animators[0]!.to / 2)
  })

  it('cancels on a bounds change, on unload and on stop without leaving a clip', async () => {
    for (const interrupt of [
      (view: ReturnType<typeof createView>, native: Native) => {
        native.width = 320
        view.notify({ eventName: 'layoutChanged', object: view })
      },
      (view: ReturnType<typeof createView>) =>
        view.notify({ eventName: 'unloaded', object: view }),
      (_view: unknown, _native: Native, handle: Animation) => handle.stop(),
    ]) {
      const { view, native } = target('hidden')
      const handle = keep(reveal(view, { duration: 600 }))
      await flush()
      expect(native.clipped).toBe(true)
      interrupt(view, native, handle)
      expect(await handle).toBe(false)
      expect(native.clipped).toBe(false)
      expect(view.visibility).toBe('hidden')
      expect(animators.at(-1)!.running).toBe(false)
    }
  })

  it('jumps to the end state under reduced motion, a zero animator scale or zero duration', async () => {
    reduced = true
    const hidden = target('hidden')
    expect(await keep(reveal(hidden.view))).toBe(true)
    expect(hidden.view.visibility).toBe('visible')
    const shown = target()
    expect(await keep(conceal(shown.view))).toBe(true)
    expect(shown.view.visibility).toBe('hidden')
    reduced = false
    const instant = target('hidden')
    expect(await keep(reveal(instant.view, { duration: 0 }))).toBe(true)
    expect(instant.view.visibility).toBe('visible')
    expect(animators).toHaveLength(0)
  })

  it('finishes at once when motion is reduced during playback', async () => {
    const { view, native } = target()
    const handle = keep(conceal(view, { duration: 900 }))
    await flush()
    reduced = true
    for (const listener of [...motion]) listener(true)
    expect(await handle).toBe(true)
    expect(view.visibility).toBe('hidden')
    expect(native.clipped).toBe(false)
  })

  it('waits for attachment and size, and keeps an external visibility change', async () => {
    const { view, native } = target('collapse')
    native.attached = false
    native.width = 0
    const handle = keep(reveal(view))
    await flush()
    expect(view.visibility).toBe('hidden')
    expect(animators).toHaveLength(0)
    native.attached = true
    native.width = 400
    view.notify({ eventName: 'layoutChanged', object: view })
    await flush()
    expect(animators).toHaveLength(1)
    view.visibility = 'collapse'
    expect(await handle).toBe(false)
    expect(view.visibility).toBe('collapse')
    expect(native.clipped).toBe(false)
  })
})
