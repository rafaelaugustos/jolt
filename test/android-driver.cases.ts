import { Color, Utils } from '@nativescript/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { animate, sequence, set, stop, configure } from '../src/index.js'
import { setDriver } from '../src/driver/index.js'
import { createAndroidDriver } from '../src/driver/android.js'
import { createView, flush, state } from './helpers.js'
import { createTrack } from '../src/track.js'
import { resolveTransition } from '../src/transition.js'
import { createKeyframePlayback } from './shims/keyframe-playback.js'
import { fullEngine } from '../src/full-engine.js'

fullEngine()

let nativePlayback = false
/** Runs every case against KeyframePlayback, as an app binary built with it does. */
export function useNativePlayback() {
  nativePlayback = true
}

let createDescriptor: PropertyDescriptor | undefined
let time: number
let animators: NativeAnimator[]
let markers: NativeMarker[]
let durationScale: number
let sdk: number

class NativeView {
  scaleX = 1
  scaleY = 1
  translationX = 0
  translationY = 0
  getScaleX() {
    return this.scaleX
  }
  getScaleY() {
    return this.scaleY
  }
  setScaleX(value: number) {
    this.scaleX = value
  }
  setScaleY(value: number) {
    this.scaleY = value
  }
  getTranslationX() {
    return this.translationX
  }
  getTranslationY() {
    return this.translationY
  }
  setTranslationX(value: number) {
    this.translationX = value
  }
  setTranslationY(value: number) {
    this.translationY = value
  }
  cameraDistance = 8000
  rotationX = 0
  rotationY = 0
  rotation = 0
  alpha = 1
  layerType = 0
  hardwareAccelerated = true
  layerChanges: number[] = []
  width = 300
  height = 200
  getWidth() {
    return this.width
  }
  getHeight() {
    return this.height
  }
  getResources() {
    return { getDisplayMetrics: () => ({ widthPixels: 1080, heightPixels: 2400 }) }
  }
  isHardwareAccelerated() {
    return this.hardwareAccelerated
  }
  getLayerType() {
    return this.layerType
  }
  setLayerType(value: number, _paint: unknown) {
    this.layerType = value
    this.layerChanges.push(value)
  }
  setCameraDistance(value: number) {
    this.cameraDistance = value
  }
  setRotationX(value: number) {
    this.rotationX = value
  }
  setRotationY(value: number) {
    this.rotationY = value
  }
  setRotation(value: number) {
    this.rotation = value
  }
  setAlpha(value: number) {
    this.alpha = value
  }
  getRotationX() {
    return this.rotationX
  }
  getRotationY() {
    return this.rotationY
  }
  getRotation() {
    return this.rotation
  }
  getAlpha() {
    return this.alpha
  }
}

class ColorTarget extends NativeView {
  constructor(
    readonly native: NativeView,
    readonly property: number,
    private color: number,
  ) {
    super()
  }
  isSupported() {
    return true
  }
  setColor(color: number) {
    this.color = color
  }
  getColor() {
    return this.color
  }
}

class DecorationTarget extends NativeView {
  supported = true
  acquired = false
  constructor(
    readonly native: NativeView,
    readonly property: number,
    private value: number,
  ) {
    super()
  }
  getValue() {
    return this.value
  }
  setValue(value: number) {
    this.value = value
  }
  isSupported() {
    return this.supported
  }
  acquire() {
    this.acquired = true
  }
  release() {
    this.acquired = false
  }
}

class NativeGroup extends NativeView {
  children = 3
  clipChildren = true
  overlapping = true
  forced: boolean[] = []
  getChildCount() {
    return this.children
  }
  getClipChildren() {
    return this.clipChildren
  }
  getHasOverlappingRendering() {
    return this.overlapping
  }
  forceHasOverlappingRendering(value: boolean) {
    this.overlapping = value
    this.forced.push(value)
  }
  invalidated = 0
  invalidate() {
    this.invalidated++
  }
}

class KeyframeFactory {
  static createCompact = vi.fn((...args: Parameters<typeof KeyframeFactory.create>) => {
    const [view, property, times, values, unit] = args
    const animator = new NativeAnimator(view, [
      { property, frames: values.map((v, i) => ({ offset: times[i], value: v * unit })) },
    ])
    animator.interpolator = 'native sampled curve'
    return animator
  })
  static create = vi.fn(
    (
      view: NativeView,
      property: string,
      times: number[],
      values: number[],
      unit: number,
    ) =>
      new NativeAnimator(view, [
        {
          property,
          frames: values.map((v, i) => ({ offset: times[i], value: v * unit })),
        },
      ]),
  )
}

class NativeAnimator {
  cameraAtStart: number | undefined
  listener!: {
    onAnimationStart(): void
    onAnimationCancel(): void
    onAnimationEnd(): void
    onAnimationRepeat(): void
  }
  delay = 0
  duration = 0
  playTime = 0
  paused = false
  pause() {
    this.paused = true
  }
  resume() {
    this.paused = false
  }
  setCurrentPlayTime(value: number) {
    this.playTime = value
  }
  started = false
  constructor(
    readonly view: NativeView,
    readonly holders: { property?: string; frames: { value: number }[] }[] = [],
  ) {
    animators.push(this)
  }
  setDuration(duration: number) {
    this.duration = duration
  }
  getCurrentPlayTime() {
    return this.playTime
  }
  setStartDelay(delay: number) {
    this.delay = delay
  }
  interpolator: unknown
  setInterpolator(value: unknown) {
    this.interpolator = value
  }
  setRepeatCount() {}
  setRepeatMode() {}
  addListener(listener: NativeAnimator['listener']) {
    this.listener = listener
  }
  start() {
    this.cameraAtStart = this.view.cameraDistance
    if (this.delay === 0) this.begin()
    if (durationScale === 0) this.finish()
  }
  begin() {
    this.started = true
    this.listener.onAnimationStart()
  }
  cancel() {
    if (!this.started) this.begin()
    this.listener.onAnimationCancel()
    this.listener.onAnimationEnd()
  }
  finish() {
    this.listener.onAnimationEnd()
  }
}

class NativeMarker {
  repeatCount = 0
  playTime = 0
  setRepeatCount(value: number) {
    this.repeatCount = value
  }
  getCurrentPlayTime() {
    return this.playTime
  }
  pause() {
    this.active = false
  }
  resume() {
    this.active = true
  }
  duration = 0
  active = false
  listener!: NativeAnimator['listener']
  constructor() {
    markers.push(this)
  }
  setDuration(duration: number) {
    this.duration = duration
  }
  addListener(listener: NativeAnimator['listener']) {
    this.listener = listener
  }
  start() {
    this.active = true
    if (durationScale === 0) this.finish()
  }
  finish() {
    this.active = false
    this.listener?.onAnimationEnd()
  }
  cancel() {
    this.active = false
    this.listener?.onAnimationCancel()
    this.listener?.onAnimationEnd()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  time = 1000
  animators = []
  markers = []
  durationScale = 1
  sdk = 34
  KeyframeFactory.create.mockClear()
  KeyframeFactory.createCompact.mockClear()
  createDescriptor = Object.getOwnPropertyDescriptor(Array, 'create')
  Object.defineProperty(Array, 'create', {
    configurable: true,
    value: (_type: unknown, length: number) => Array.from({ length }),
  })
  vi.spyOn(Utils.layout, 'getDisplayDensity').mockReturnValue(3)
  vi.stubGlobal('android', {
    os: {
      SystemClock: { uptimeMillis: () => time },
      Build: { VERSION: { SDK_INT: sdk } },
    },
    provider: {
      Settings: {
        Global: {
          ANIMATOR_DURATION_SCALE: 'animator_duration_scale',
          getFloat: (_resolver: unknown, name: string, fallback: number) =>
            name === 'animator_duration_scale' ? durationScale : fallback,
        },
      },
    },
    view: {
      View: {
        SCALE_X: 'scaleX',
        SCALE_Y: 'scaleY',
        TRANSLATION_X: 'translationX',
        TRANSLATION_Y: 'translationY',
        ROTATION_X: 'rotationX',
        ROTATION_Y: 'rotationY',
        ROTATION: 'rotation',
        ALPHA: 'alpha',
        LAYER_TYPE_NONE: 0,
        LAYER_TYPE_SOFTWARE: 1,
        LAYER_TYPE_HARDWARE: 2,
      },
      ViewGroup: NativeGroup,
      animation: { LinearInterpolator: class {} },
    },
    widget: { TextView: class {} },
    animation: {
      ArgbEvaluator: class {},
      Keyframe: {
        ofFloat: (offset: number, value: number) => ({ offset, value }),
        ofInt: (offset: number, value: number) => ({ offset, value }),
      },
      PropertyValuesHolder: {
        ofKeyframe: (property: string, frames: unknown[]) => ({
          property,
          frames,
          setEvaluator() {},
        }),
      },
      ObjectAnimator: {
        ofPropertyValuesHolder: (view: NativeView, holders: NativeAnimator['holders']) =>
          new NativeAnimator(view, holders),
      },
      ValueAnimator: {
        INFINITE: -1,
        REVERSE: 2,
        RESTART: 1,
        ofFloat: () => new NativeMarker(),
        areAnimatorsEnabled: () => durationScale !== 0,
      },
      Animator: {
        AnimatorListener: class {
          constructor(listener: NativeAnimator['listener']) {
            return listener
          }
        },
      },
    },
  })
  vi.stubGlobal('org', {
    rafaelaugusto: {
      jolt: {
        ColorTarget,
        DecorationTarget,
        KeyframeFactory,
        ...(nativePlayback && {
          KeyframePlayback: createKeyframePlayback(
            () => org.rafaelaugusto.jolt.KeyframeFactory,
          ),
        }),
      },
    },
  })
  setDriver(createAndroidDriver())
})

function container() {
  const view = createView()
  const native = new NativeGroup()
  view.nativeViewProtected = native
  return { view, native }
}

it('preserves the native sampled interpolator and both older-binary fallbacks', () => {
  const { view } = container()
  const perSample = vi.spyOn(android.animation.Keyframe, 'ofFloat')
  const bulk = animate(view, { opacity: [1, 0.2, 0.6] }, { duration: 400 })
  expect(KeyframeFactory.createCompact).toHaveBeenCalledOnce()
  expect(KeyframeFactory.create).not.toHaveBeenCalled()
  expect(animators[0]!.interpolator).toBe('native sampled curve')
  expect(perSample).not.toHaveBeenCalled()
  const expected = animators[0]!.holders[0]!
  bulk.stop()
  class OlderFactory {
    static create = KeyframeFactory.create
  }
  vi.stubGlobal('org', {
    rafaelaugusto: {
      jolt: { ColorTarget, DecorationTarget, KeyframeFactory: OlderFactory },
    },
  })
  const older = animate(view, { opacity: [1, 0.2, 0.6] }, { duration: 400 })
  expect(KeyframeFactory.create).toHaveBeenCalledOnce()
  expect(animators[1]!.holders[0]).toMatchObject(expected)
  expect(animators[1]!.interpolator).not.toBe('native sampled curve')
  expect(perSample).not.toHaveBeenCalled()
  older.stop()
  vi.stubGlobal('org', { rafaelaugusto: { jolt: { ColorTarget, DecorationTarget } } })
  animate(view, { opacity: [1, 0.2, 0.6] }, { duration: 400 })
  expect(KeyframeFactory.create).toHaveBeenCalledOnce()
  expect(animators[2]!.holders[0]).toMatchObject(expected)
  expect(perSample).toHaveBeenCalled()
})

describe('Android fades of containers that let children overflow', () => {
  it('fades the children one by one so nothing outside the container is cut off', async () => {
    const { view, native } = container()
    native.clipChildren = false
    const animation = animate(view, { opacity: 0.15 }, { duration: 400 })
    expect(native.forced).toEqual([false])
    expect(native.invalidated).toBe(1)
    animators[0]!.finish()
    expect(await animation).toBe(true)
    expect(native.overlapping).toBe(false)
  })

  it('leaves clipping containers, opaque tracks, old Android and settled views alone', async () => {
    const clipped = container()
    const opaque = container()
    opaque.native.clipChildren = false
    const settled = container()
    settled.native.clipChildren = false
    settled.native.overlapping = false
    const animations = [
      animate(clipped.view, { opacity: 0.2 }),
      animate(opaque.view, { opacity: [1, 1] }, { duration: 400 }),
      animate(settled.view, { opacity: 0.2 }),
    ]
    ;(
      globalThis as unknown as { android: typeof android }
    ).android.os.Build.VERSION.SDK_INT = 23
    const old = container()
    old.native.clipChildren = false
    animations.push(animate(old.view, { opacity: 0.2 }))
    for (const animator of animators) animator.finish()
    await Promise.all(animations)
    for (const { native } of [clipped, opaque, settled, old])
      expect(native.forced).toEqual([])
  })
})

describe('Android fade layers', () => {
  it.each([
    [0, 200],
    [300, 0],
    [1081, 200],
    [300, 2401],
  ])('skips a %s by %s container outside the cache size limit', async (width, height) => {
    const { view, native } = container()
    native.width = width!
    native.height = height!
    const animation = animate(view, { opacity: 0.2 })
    animators[0]!.finish()
    expect(await animation).toBe(true)
    expect(native.layerChanges).toEqual([])
  })
  it('promotes a container during a fade and restores it before completing', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0.2 }, { duration: 400 })
    expect(native.layerType).toBe(2)
    expect(view.listenerCount('unloaded')).toBe(2)
    animators[0]!.finish()
    expect(await animation).toBe(true)
    expect(native.layerChanges).toEqual([2, 0])
    expect(view.listenerCount('unloaded')).toBe(0)
  })

  it('waits through the start delay and keeps the layer across repeats', async () => {
    const { view, native } = container()
    const animation = animate(
      view,
      { opacity: [1, 0.2] },
      { delay: 500, repeat: Infinity, repeatType: 'reverse' },
    )
    expect(native.layerChanges).toEqual([])
    animators[0]!.begin()
    animators[0]!.listener.onAnimationRepeat()
    expect(native.layerChanges).toEqual([2])
    animation.stop()
    expect(await animation).toBe(false)
    expect(native.layerChanges).toEqual([2, 0])
  })

  it('does not allocate a layer when a delayed fade is cancelled before starting', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0 }, { delay: 500 })
    animation.stop()
    expect(await animation).toBe(false)
    expect(native.layerChanges).toEqual([])
    expect(view.listenerCount('unloaded')).toBe(0)
  })

  it('does not promote a detached or replaced native view when its delay ends', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0 }, { delay: 500 })
    view.unload()
    view.load()
    view.nativeViewProtected = new NativeGroup()
    animators[0]!.begin()
    expect(native.layerChanges).toEqual([])
    animation.stop()
    expect(await animation).toBe(false)
  })

  it('restores on selected-property stopping while the other track continues', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0.2, rotateY: 45 }, { duration: 400 })
    native.alpha = 0.7
    stop(view, ['opacity'])
    expect(view.opacity).toBe(0.7)
    expect(native.layerChanges).toEqual([2, 0])
    animators[1]!.finish()
    expect(await animation).toBe(false)
  })

  it('restores a replaced fade once and ignores its late completion', async () => {
    const { view, native } = container()
    const first = animate(view, { opacity: 0.2 }, { duration: 400 })
    native.alpha = 0.6
    const second = animate(view, { opacity: 1 }, { duration: 400 })
    expect(await first).toBe(false)
    expect(native.layerChanges).toEqual([2, 0, 2])
    animators[0]!.finish()
    expect(native.layerType).toBe(2)
    animators[1]!.finish()
    expect(await second).toBe(true)
    expect(native.layerChanges).toEqual([2, 0, 2, 0])
  })

  it('restores on native cancellation even before the native end notification', () => {
    const { view, native } = container()
    animate(view, { opacity: 0.2 })
    animators[0]!.listener.onAnimationCancel()
    expect(native.layerChanges).toEqual([2, 0])
    animators[0]!.finish()
    expect(native.layerChanges).toEqual([2, 0])
  })

  it('releases the original native layer on unload and removes the listener', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0.2 }, { repeat: Infinity })
    view.notify({ eventName: 'unloaded', object: view })
    expect(native.layerChanges).toEqual([2, 0])
    expect(view.listenerCount('unloaded')).toBe(0)
    const replacement = new NativeGroup()
    view.nativeViewProtected = replacement
    animation.stop()
    expect(await animation).toBe(false)
    expect(native.layerChanges).toEqual([2, 0])
    expect(replacement.layerChanges).toEqual([])
  })

  it.each([1, 2])('keeps an app-owned layer type %s untouched', async (type) => {
    const { view, native } = container()
    native.layerType = type
    const animation = animate(view, { opacity: 0.2 })
    animators[0]!.finish()
    expect(await animation).toBe(true)
    expect(native.layerType).toBe(type)
    expect(native.layerChanges).toEqual([])
  })

  it('does not replace an app layer change made while fading', async () => {
    const { view, native } = container()
    const animation = animate(view, { opacity: 0.2 })
    native.setLayerType(1, null)
    animators[0]!.finish()
    expect(await animation).toBe(true)
    expect(native.layerChanges).toEqual([2, 1])
  })

  it('skips empty, overflowing and software-rendered groups, constant opacity and non-opacity tracks', async () => {
    const empty = container()
    empty.native.children = 0
    const software = container()
    software.native.hardwareAccelerated = false
    const overflowing = container()
    overflowing.native.clipChildren = false
    const constant = container()
    const rotating = container()
    const animations = [
      animate(empty.view, { opacity: 0.2 }),
      animate(software.view, { opacity: 0.2 }),
      animate(overflowing.view, { opacity: 0.2 }),
      animate(constant.view, { opacity: [1, 1] }, { duration: 400 }),
      animate(rotating.view, { rotateY: 45 }),
    ]
    for (const animator of animators) animator.finish()
    expect(await Promise.all(animations)).toEqual([true, true, true, true, true])
    for (const { native } of [empty, software, overflowing, constant, rotating])
      expect(native.layerChanges).toEqual([])
  })
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (createDescriptor) Object.defineProperty(Array, 'create', createDescriptor)
  else Reflect.deleteProperty(Array, 'create')
})

function target(perspective = 1000) {
  const view = createView()
  const native = new NativeView()
  view.perspective = perspective
  view.nativeViewProtected = native
  return { view, native }
}

describe('Android zero-duration replacement of a path', () => {
  const path = 'M 0 0 Q 36 -76 88 -12 C 128 36 172 -64 196 0'
  it.each(['running', 'paused'] as const)(
    'writes the settled translation natively when a %s path is replaced (#479)',
    (phase) => {
      const { view, native } = target()
      configure({ reducedMotion: 'never' })
      const handle = animate(view, { path, orient: true }, { duration: 1400 })
      // The path's own animators move the native view; its model stays at the endpoint.
      native.translationX = 67.2 * 3
      native.translationY = -32.4 * 3
      native.rotation = 35.8
      if (phase === 'paused') handle.pause()
      animate(view, { x: 0, y: 0, rotate: 0 }, { duration: 0 })
      expect([native.translationX, native.translationY, native.rotation]).toEqual([
        0, 0, 0,
      ])
      expect([view.translateX, view.translateY, view.rotate]).toEqual([0, 0, 0])
    },
  )

  it('settles only the named channels and leaves the path rotation running', () => {
    const { view, native } = target()
    configure({ reducedMotion: 'never' })
    const handle = animate(view, { path, orient: true }, { duration: 1400 })
    native.translationX = 91.7 * 3
    native.translationY = -8 * 3
    native.rotation = 44.3
    handle.pause()
    animate(view, { x: 0, y: 0 }, { duration: 0 })
    expect([native.translationX, native.translationY]).toEqual([0, 0])
    expect(native.rotation).toBe(44.3)
    handle.stop()
  })
})

describe('Android settled layer presentation', () => {
  it.each(['never', 'always', 'user'] as const)(
    'commits only the removed layer property after a release (%s)',
    async (policy) => {
      const { view, native } = target()
      configure({ reducedMotion: 'never' })
      set(view, { scaleX: 1.2, scaleY: 0.6 })
      animate(view, { scale: 0.96 }, { duration: 0, layer: 'feedback' })
      const release = animate(view, { scale: 1 }, { duration: 450, layer: 'feedback' })
      expect(view.scaleX).toBe(1.2)
      expect(view.scaleY).toBe(0.6)
      // An ObjectAnimator frame changes presentation independently of the model.
      native.scaleX = 1.16767
      native.scaleY = 0.58379
      const rotation = animate(view, { rotate: [0, 90] }, { duration: 1000 })
      native.rotation = 37
      if (policy === 'user') durationScale = 0 // platform preference changed during release
      configure({ reducedMotion: policy })
      stop(view, ['scale'], { layer: 'feedback' })
      expect(native.scaleX).toBe(1.2)
      expect(native.scaleY).toBe(0.6)
      expect(native.rotation).toBe(37)
      expect(await release.finished).toBe(false)
      rotation.stop()
    },
  )
})

describe('Android animation clock', () => {
  it.each([0.5, 2])(
    'uses native markers for overlapping and simultaneous steps at %sx',
    async (scale) => {
      durationScale = scale
      const animation = sequence([
        [target().view, { rotate: [0, 100] }, { duration: 1000, ease: 'linear' }],
        [target().view, 'fadeIn', { duration: 100, at: '-150' }],
        [target().view, 'fadeIn', { duration: 100, at: '<' }],
      ])
      const overlap = markers.find((marker) => marker.duration === 850)!
      expect(overlap.active).toBe(true)
      await vi.advanceTimersByTimeAsync(10000)
      expect(animators).toHaveLength(1)
      overlap.finish()
      await flush()
      expect(animators).toHaveLength(3)
      animation.stop()
      expect(await animation).toBe(false)
      expect(markers.every((marker) => !marker.active)).toBe(true)
    },
  )

  it('runs absolute offsets on animation time and releases them when stopped', async () => {
    durationScale = 2
    const animation = sequence([
      [target().view, 'fadeIn', { duration: 100, at: 200 }],
      [target().view, 'fadeIn', { duration: 100, at: 500 }],
    ])
    expect(markers.some((marker) => marker.duration === 200)).toBe(true)
    expect(markers.some((marker) => marker.duration === 500)).toBe(true)
    await vi.advanceTimersByTimeAsync(10000)
    expect(animators).toHaveLength(0)
    markers.find((marker) => marker.duration === 200)!.finish()
    expect(animators).toHaveLength(1)
    animation.stop()
    expect(await animation).toBe(false)
    expect(markers.every((marker) => !marker.active)).toBe(true)
    markers.find((marker) => marker.duration === 500)!.finish()
    expect(animators).toHaveLength(1)
  })

  it('advances positioned steps immediately with animations disabled', async () => {
    durationScale = 0
    const animation = sequence([
      [target().view, 'fadeIn', { duration: 1000, at: 500 }],
      [target().view, 'fadeIn', { duration: 100, at: '-150' }],
      [target().view, 'fadeIn', { duration: 100, at: '<' }],
      [target().view, 'fadeIn', { duration: 100, at: '+300' }],
    ])
    expect(await animation).toBe(true)
    expect(animators).toHaveLength(4)
    expect(markers.every((marker) => !marker.active)).toBe(true)
  })

  it.each([0.5, 1, 2])('inherits the velocity at native time at %sx', async (scale) => {
    durationScale = scale
    const { view, native } = target()
    const transition = resolveTransition({ duration: 1000, ease: 'easeIn' }, 'rotate', 2)
    const previous = createTrack('rotate', [0, 100], transition, 0)
    const first = animate(view, { rotate: 100 }, { duration: 1000, ease: 'easeIn' })
    animators[0]!.playTime = 250
    time += 250 * scale
    native.rotation = previous.valueAt(250)
    const second = animate(view, { rotate: 0 }, 'bouncy')
    const expected = createTrack(
      'rotate',
      [native.rotation, 0],
      resolveTransition({ type: 'spring', duration: 550, bounce: 0.4 }, 'rotate', 2),
      previous.velocityAt(250),
    )
    expect(animators[1]!.holders[0]!.frames.map((frame) => frame.value)).toEqual(
      expected.values,
    )
    expect(await first).toBe(false)
    second.stop()
    expect(await second).toBe(false)
  })

  it('includes delay and reverse iterations in native elapsed time', () => {
    const driver = createAndroidDriver()
    const { view } = target()
    const track = createTrack(
      'rotate',
      [0, 100],
      resolveTransition(
        { duration: 1000, delay: 200, repeat: 3, repeatType: 'reverse', ease: 'linear' },
        'rotate',
        2,
      ),
      0,
    )
    const handle = driver.play(view, track, time, () => {})
    expect(driver.elapsed!(handle)).toBe(0)
    animators[0]!.begin()
    animators[0]!.playTime = 1250
    expect(driver.elapsed!(handle)).toBe(1450)
    expect(track.velocityAt(driver.elapsed!(handle))).toBeCloseTo(-100)
    driver.stop(view, handle)
  })

  it('uses native elapsed time when no presentation value is available on stop', async () => {
    const driver = createAndroidDriver()
    driver.presented = () => undefined
    setDriver(driver)
    const { view } = target()
    const animation = animate(
      view,
      { rotate: 100 },
      { duration: 1000, delay: 100, ease: 'linear' },
    )
    time += 900
    animation.stop()
    expect(view.rotate).toBe(0)
    expect(await animation).toBe(false)
    const next = animate(
      view,
      { rotate: 100 },
      { duration: 1000, delay: 100, ease: 'linear' },
    )
    animators[1]!.begin()
    animators[1]!.playTime = 250
    time += 500
    next.stop()
    expect(view.rotate).toBeCloseTo(25)
  })

  it('waits for native spring arrival rather than an unscaled JS timer', async () => {
    const a = target().view
    const b = target().view
    const animation = sequence([
      [a, { rotate: 100 }, 'bouncy'],
      [b, { rotate: 90 }, { duration: 100 }],
    ])
    expect(markers).toHaveLength(2)
    expect(markers[1]!.duration).toBeLessThan(animators[0]!.duration)
    await vi.advanceTimersByTimeAsync(10000)
    expect(animators).toHaveLength(1)
    markers[1]!.finish()
    await flush()
    expect(animators).toHaveLength(2)
    animators.forEach((animator) => animator.finish())
    expect(await animation).toBe(true)
  })

  it('cancels arrival markers when stopped and ignores late native completion', async () => {
    const animation = sequence([
      [target().view, { rotate: 100 }, 'bouncy'],
      [target().view, 'fadeIn'],
    ])
    animation.stop()
    expect(markers[1]!.active).toBe(false)
    markers[1]!.finish()
    await flush()
    expect(animators).toHaveLength(1)
    expect(await animation).toBe(false)
  })

  it('finishes tweens on native completion without allocating arrival markers', async () => {
    const animation = animate(target().view, { rotate: 100 }, { duration: 400 })
    const done = state(animation.finished)
    await vi.advanceTimersByTimeAsync(4000)
    expect(done()).toBeUndefined()
    expect(markers.filter((marker) => marker.repeatCount !== -1)).toHaveLength(0)
    animators[0]!.finish()
    expect(await animation).toBe(true)
  })

  it('jumps transforms and finishes fades immediately when system animations are disabled', async () => {
    durationScale = 0
    const first = target()
    const second = target()
    const animation = sequence([
      [first.view, { rotate: 100, opacity: 0.2 }, 'bouncy'],
      [second.view, { rotate: 0 }, { duration: 400, delay: 500 }],
    ])
    expect(first.view.rotate).toBe(100)
    expect(await animation).toBe(true)
    expect(animators).toHaveLength(1)
    expect(animators[0]!.holders[0]!.property).toBe('alpha')
    expect(markers.filter((marker) => marker.repeatCount !== -1)).toHaveLength(0)
  })
})

describe('Android reduced motion', () => {
  it('reads the animator switch on Android 8 and the duration scale before it', () => {
    const driver = createAndroidDriver()
    expect(driver.reducedMotion!()).toBe(false)
    durationScale = 0
    expect(driver.reducedMotion!()).toBe(true)
    sdk = 25
    expect(driver.reducedMotion!()).toBe(true)
    durationScale = 0.5
    expect(driver.reducedMotion!()).toBe(false)
  })

  it('checks again whenever the app comes back to the foreground', async () => {
    const { Application } = await import('@nativescript/core')
    const callback = vi.fn()
    const off = createAndroidDriver().watchReducedMotion!(callback)

    Application.notify({ eventName: Application.resumeEvent, object: Application })
    expect(callback).toHaveBeenCalledTimes(1)
    off()
    Application.notify({ eventName: Application.resumeEvent, object: Application })
    expect(callback).toHaveBeenCalledTimes(1)
  })
})

describe('Android 3D perspective', () => {
  it.each(['rotateX', 'rotateY'] as const)(
    'sets the camera before %s starts, including flips ending at zero',
    async (property) => {
      const { view, native } = target()
      const animation = animate(view, { [property]: [-90, 0] }, { duration: 400 })

      expect(native.cameraDistance).toBe(3000)
      expect(animators[0]!.cameraAtStart).toBe(3000)
      expect(property === 'rotateX' ? native.rotationX : native.rotationY).toBe(-90)
      animators[0]!.finish()
      expect(await animation).toBe(true)
    },
  )

  it('uses the configured perspective and current screen density', () => {
    vi.mocked(Utils.layout.getDisplayDensity).mockReturnValue(2.625)
    const { view, native } = target(600)
    animate(view, { rotateY: 45 }, { duration: 400 })
    expect(native.cameraDistance).toBe(1575)
  })

  it('uses the same fallback as iOS when perspective is zero', () => {
    const { view, native } = target(0)
    animate(view, { rotateX: 45 }, { duration: 400 })
    expect(native.cameraDistance).toBe(900)
  })

  it.each(['rotate', 'opacity'] as const)(
    'keeps the camera distance for %s tracks',
    (property) => {
      const { view, native } = target()
      animate(view, { [property]: 0.5 }, { duration: 400 })
      expect(native.cameraDistance).toBe(8000)
      expect(animators[0]!.cameraAtStart).toBe(8000)
    },
  )

  it('keeps perspective after completion and stopping at a tilted position', async () => {
    const { view, native } = target(600)
    const first = animate(view, { rotateY: 45 }, { duration: 400 })
    native.rotationY = 45
    animators[0]!.finish()
    expect(await first).toBe(true)
    expect(native.cameraDistance).toBe(1800)

    const second = animate(view, { rotateY: 0 }, { duration: 400 })
    native.rotationY = 27
    stop(view, ['rotateY'])
    expect(await second).toBe(false)
    expect(view.rotateY).toBe(27)
    expect(native.cameraDistance).toBe(1800)
  })

  it('uses an updated perspective on an interrupted rotation and preserves the visible angle', async () => {
    const { view, native } = target()
    const first = animate(view, { rotateX: 60 }, { duration: 400 })
    native.rotationX = 28
    time += 100
    view.perspective = 700
    const second = animate(view, { rotateX: 0 }, { duration: 400 })

    expect(await first).toBe(false)
    expect(native.rotationX).toBe(28)
    expect(animators[1]!.cameraAtStart).toBe(2100)
    second.stop()
    expect(await second).toBe(false)
  })
})

describe('Android native color target', () => {
  it('uses int keyframes and a native setter, and reads the visible color on stop', async () => {
    const { view } = container()
    const animation = animate(
      view,
      { backgroundColor: ['red', 'blue'] },
      { duration: 1000, ease: 'linear' },
    )
    const native = animators[0]!
    const target = native.view as ColorTarget
    expect(target).toBeInstanceOf(ColorTarget)
    expect(native.holders[0]!.frames[0]!.value).toBe(0xffff0000 | 0)
    expect(native.holders[0]!.frames.at(-1)!.value).toBe(0xff0000ff | 0)
    target.setColor(0xff8c53a2 | 0)
    native.playTime = 500
    stop(view, ['backgroundColor'])
    expect(view.backgroundColor?.argb).toBe(0xff8c53a2)
    expect(await animation).toBe(false)
    expect(view.listenerCount('unloaded')).toBe(0)
    expect(view.style.listenerCount('backgroundColorChange')).toBe(0)
  })
  it('settles with the final model color if native code has not been installed', async () => {
    vi.stubGlobal('org', undefined)
    const { view } = container()
    const animation = animate(view, { backgroundColor: 'blue' })
    expect(await animation).toBe(false)
    expect(view.backgroundColor?.argb).toBe(0xff0000ff)
    expect(animators).toHaveLength(0)
    expect(view.listenerCount('unloaded')).toBe(0)
  })
  it('cancels only the changed color and preserves an external value', async () => {
    const { view } = container()
    const animation = animate(view, { borderColor: ['red', 'blue'] }, { duration: 1000 })
    view.borderTopColor = new Color('white')
    view.style.notify({ eventName: 'borderTopColorChange' })
    await flush()
    expect(await animation).toBe(false)
    expect(view.borderTopColor.argb).toBe(0xffffffff)
    expect(view.style.listenerCount('borderTopColorChange')).toBe(0)
  })
  it('settles an infinite color when its view unloads', async () => {
    const { view } = container()
    const animation = animate(
      view,
      { backgroundColor: ['red', 'blue'] },
      { repeat: Infinity, delay: 100 },
    )
    view.notify({ eventName: 'unloaded' })
    expect(await animation).toBe(false)
    expect(view.listenerCount('unloaded')).toBe(0)
  })
})

describe('Android decorations', () => {
  it('hands DIP samples to a native float target and freezes its actual value', async () => {
    const { view } = container()
    const animation = animate(
      view,
      { borderRadius: [8, 40], borderWidth: [2, 8] },
      { delay: 100, duration: 1000 },
    )
    const target = animators[0]!.view as DecorationTarget
    expect(target.property).toBe(0)
    expect(target.getValue()).toBe(24)
    expect(animators[0]!.holders[0]!.frames.at(-1)!.value).toBe(120)
    expect(animators[0]!.delay).toBe(100)
    target.setValue(60)
    stop(view, ['borderRadius'])
    expect(view.borderRadius).toBe(20)
    expect(target.acquired).toBe(false)
    expect((animators[1]!.view as DecorationTarget).acquired).toBe(true)
    animators[1]!.finish()
    expect(await animation).toBe(false)
  })
  it('balances Z ownership on unload and reports skipped native helpers', async () => {
    const { view } = container()
    const animation = animate(view, { elevation: [2, 24], translationZ: [0, 8] })
    const targets = animators.map((animator) => animator.view as DecorationTarget)
    expect(targets.map((target) => target.property)).toEqual([2, 3])
    view.notify({ eventName: 'unloaded', object: view })
    expect(await animation).toBe(false)
    expect(targets.every((target) => !target.acquired)).toBe(true)
    expect(view.listenerCount('unloaded')).toBe(0)
    vi.stubGlobal('org', undefined)
    expect(await animate(view, { borderRadius: 12 })).toBe(false)
    expect(view.borderRadius).toBe(12)
  })
  it('rejects iOS shadow fields and cached CSS shadow geometry on Android', () => {
    const { view } = container()
    expect(() => animate(view, { shadowRadius: 12 })).toThrow(/iOS/)
    view.boxShadow = [{ color: new Color('black'), offsetX: 0, offsetY: 4, inset: false }]
    expect(() => animate(view, { borderRadius: 24 })).toThrow(/elevation shadows/)
    expect(animators).toHaveLength(0)
  })
  it('reapplies other native presentations after committing a stopped border to Core', async () => {
    const { view } = container()
    const animation = animate(
      view,
      { borderRadius: [8, 40], borderWidth: [2, 8] },
      { duration: 1000 },
    )
    const radius = animators[0]!.view as DecorationTarget
    radius.setValue(60)
    const restore = vi.spyOn(radius, 'setValue')
    stop(view, ['borderWidth'])
    expect(restore).toHaveBeenLastCalledWith(60)
    animation.stop()
    expect(await animation).toBe(false)
  })
})

describe('Android playback controls', () => {
  it('pauses and resumes the native animator without restarting it', async () => {
    const { view } = container()
    const animation = animate(view, { opacity: [1, 0] }, { duration: 1000 })
    const native = animators[0]!
    markers[0]!.playTime = 400
    native.playTime = 400
    const cancel = vi.spyOn(native, 'cancel')
    animation.pause()
    expect(native.paused).toBe(true)
    expect(animation.progress).toBe(0.4)
    animation.play()
    expect(native.paused).toBe(false)
    expect(cancel).not.toHaveBeenCalled()
    native.finish()
    expect(await animation).toBe(true)
    expect(markers[0]!.active).toBe(false)
  })
  it('seeks through repeats while paused and can rewind into a delay', async () => {
    const { view } = container()
    const animation = animate(
      view,
      { opacity: [1, 0] },
      { duration: 1000, delay: 200, repeat: 1, repeatType: 'reverse' },
    )
    animation.pause()
    animation.progress = 0.75
    expect(animators[0]!.playTime).toBe(1450)
    expect(animators[0]!.delay).toBe(0)
    expect(animators[0]!.paused).toBe(true)
    animation.progress = 0
    expect(animators[0]!.delay).toBe(200)
    animation.stop()
    expect(await animation).toBe(false)
  })
  it('shares and releases one native clock across independent animations', async () => {
    const a = animate(container().view, { opacity: 0 }, { duration: 1000 })
    const b = animate(container().view, { opacity: 0 }, { duration: 2000 })
    expect(markers).toHaveLength(1)
    a.pause()
    expect(markers[0]!.active).toBe(true)
    b.pause()
    expect(markers[0]!.active).toBe(false)
    a.play()
    expect(markers).toHaveLength(2)
    expect(markers[0]!.active).toBe(false)
    expect(markers[1]!.active).toBe(true)
    a.stop()
    b.stop()
    expect(await a).toBe(false)
    expect(await b).toBe(false)
    expect(markers.every((marker) => !marker.active)).toBe(true)
  })
})

describe('Android frame rate picked from the motion', () => {
  afterEach(() => configure({ frameRate: 'maximum' }))

  function requesting(sdkInt = 35) {
    ;(android.os.Build.VERSION as { SDK_INT: number }).SDK_INT = sdkInt
    Object.assign(android.view.View, {
      REQUESTED_FRAME_RATE_CATEGORY_LOW: -2,
      REQUESTED_FRAME_RATE_CATEGORY_NORMAL: -3,
      REQUESTED_FRAME_RATE_CATEGORY_HIGH: -4,
    })
    const { view, native } = container()
    const requests: number[] = []
    let requested = Number.NaN
    Object.assign(native, {
      getRequestedFrameRate: () => requested,
      setRequestedFrameRate: (rate: number) => {
        requested = rate
        requests.push(rate)
      },
    })
    return { view, requests, requested: () => requested }
  }

  it('leaves the request alone under the maximum policy and before Android 15', () => {
    const first = requesting()
    animate(first.view, { y: [0, 12] }, { duration: 1600 }).stop()
    expect(first.requests).toEqual([])
    configure({ frameRate: 'motion' })
    const older = requesting(34)
    animate(older.view, { y: [0, 12] }, { duration: 1600 }).stop()
    expect(older.requests).toEqual([])
  })

  it('asks for the highest tier among playing tracks and restores the view request', async () => {
    configure({ frameRate: 'motion' })
    const { view, requests, requested } = requesting()
    const slow = animate(
      view,
      { y: [0, 12] },
      { duration: 1600, ease: 'linear', repeat: Infinity, repeatType: 'reverse' },
    )
    expect(requested()).toBe(-2)
    const fast = animate(view, { x: [0, 300] }, { duration: 300, ease: 'linear' })
    expect(requested()).toBe(-4)
    animators
      .find((animator) => animator.holders[0]!.property === 'translationX')!
      .finish()
    expect(await fast).toBe(true)
    expect(requested()).toBe(-2)
    slow.stop()
    expect(await slow).toBe(false)
    expect(requested()).toBeNaN()
    expect(requests).toEqual([-2, -4, -2, Number.NaN])
  })
})
