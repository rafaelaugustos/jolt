import { createTrack } from '../core/track.js'
import { resolveTransition, type Transition } from '../core/transition.js'
import { numericMap, type NumericMapOptions } from '../core/numeric-map.js'
import { solveSpring, springPhysics, type SpringParams } from '../core/spring.js'
import { solveDecay, DEFAULT_FRICTION } from '../core/decay.js'
import {
  appKitTimeScale,
  onDisplayFrame,
  onReducedMotion,
  reducedMotion,
  watchWindow,
} from './appkit-clock.js'
import type { DesktopMotion, DesktopProperty } from './finite.js'
declare const performance: { now(): number }

interface Sample {
  get(): number
  getVelocity(): number
  subscribe(listener: (value: number) => void): () => void
}
interface AppKitValueOptions {
  view?: object
  reducedMotion?: 'user' | 'always' | 'never'
}
export interface DesktopValue extends Sample {
  to(
    input: readonly number[],
    output: readonly number[],
    options?: NumericMapOptions,
  ): DesktopValue
}
function derived(source: Sample): DesktopValue {
  return {
    ...source,
    to(input, output, options) {
      const map = numericMap(input, output, options)
      return derived({
        get: () => map.sample(source.get()).value,
        getVelocity: () => map.sample(source.get()).slope * source.getVelocity(),
        subscribe: (listener) => source.subscribe((v) => listener(map.sample(v).value)),
      })
    },
  }
}

export function motionValue(initial = 0, options: AppKitValueOptions = {}) {
  if (!Number.isFinite(initial)) throw new RangeError('Motion value must be finite.')
  const listeners = new Set<(v: number) => void>()
  let value = initial,
    velocity = 0,
    disposed = false,
    paused = false,
    activityHolds = 0,
    visible = true
  let releaseClock: (() => void) | undefined
  let active:
    | {
        curve: Pick<ReturnType<typeof solveSpring>, 'duration' | 'position' | 'velocity'>
        target: number
        start: number
        elapsed: number
        clamp: (x: number) => number
        resolve: (done: boolean) => void
      }
    | undefined
  const reduced = () =>
    options.reducedMotion === 'always' ||
    (options.reducedMotion !== 'never' && reducedMotion())
  function emit(next: number, speed: number) {
    value = next
    velocity = speed
    for (const notify of [...listeners]) notify(next)
  }
  function release() {
    releaseClock?.()
    releaseClock = undefined
  }
  function stop(done = false) {
    release()
    const previous = active
    active = undefined
    velocity = 0
    previous?.resolve(done)
  }
  function finish() {
    if (!active) return
    const target = active.target
    stop(true)
    emit(target, 0)
  }
  function frame() {
    const run = active
    if (!run) return
    const time = run.elapsed + performance.now() - run.start
    const raw = run.curve.position(time),
      next = run.clamp(raw)
    if (time >= run.curve.duration || next !== raw) finish()
    else emit(next, run.curve.velocity(time))
  }
  function sync() {
    if (!active) return
    if (reduced()) {
      finish()
      return
    }
    if (paused || activityHolds || !visible) {
      if (releaseClock) {
        active.elapsed += performance.now() - active.start
        release()
      }
    } else if (!releaseClock) {
      active.start = performance.now()
      releaseClock = onDisplayFrame(options.view, frame)
    }
  }
  const unwatch = options.view
    ? watchWindow(options.view, (next) => {
        visible = next
        sync()
      })
    : undefined
  const unreduce = onReducedMotion(sync)
  const assertLive = () => {
    if (disposed) throw new Error('Motion value was disposed.')
  }
  function start(
    curve: Pick<ReturnType<typeof solveSpring>, 'duration' | 'position' | 'velocity'>,
    target: number,
    clamp = (x: number) => x,
  ) {
    assertLive()
    stop()
    let resolve!: (done: boolean) => void
    const finished = new Promise<boolean>((r) => {
      resolve = r
    })
    const run = { curve, target, clamp, resolve, elapsed: 0, start: 0 }
    active = run
    try {
      if (curve.duration === 0) finish()
      else sync()
    } catch (error) {
      stop()
      throw error
    }
    return {
      finished,
      stop: () => {
        if (active === run) stop()
      },
    }
  }
  const sample = derived({
    get: () => value,
    getVelocity: () => velocity,
    subscribe(listener) {
      assertLive()
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  })
  return {
    ...sample,
    set(next: number) {
      assertLive()
      if (!Number.isFinite(next)) throw new RangeError('Expected a finite value.')
      stop()
      emit(next, 0)
    },
    animateTo(next: number, transition: Transition = {}) {
      assertLive()
      if (!Number.isFinite(next) || transition.repeat === Infinity)
        throw new RangeError('Expected a finite value animation.')
      if (active && releaseClock) frame()
      const track = createTrack(
        'x',
        [value, next],
        resolveTransition(transition, 'x', 2),
        velocity,
        { timeScale: appKitTimeScale(), reducedMotion: reduced() },
      )
      return start(
        { duration: track.end, position: track.valueAt, velocity: track.velocityAt },
        track.to,
      )
    },
    springTo(next: number, config: SpringParams = {}) {
      assertLive()
      const physics = springPhysics(config)
      if (
        ![next, physics.stiffness, physics.damping, physics.mass].every(
          Number.isFinite,
        ) ||
        physics.stiffness <= 0 ||
        physics.damping < 0 ||
        physics.mass <= 0
      )
        throw new RangeError('Invalid spring target or physics.')
      if (active && releaseClock) frame()
      const scale = appKitTimeScale()
      const curve = solveSpring(physics, value, next, velocity / scale, 0.001)
      return start(
        {
          duration: curve.duration / scale,
          position: (t) => curve.position(t * scale),
          velocity: (t) => scale * curve.velocity(t * scale),
        },
        next,
      )
    },
    decay(
      speed: number,
      {
        friction = DEFAULT_FRICTION,
        bounds = [-Infinity, Infinity],
      }: { friction?: number; bounds?: readonly [number, number] } = {},
    ) {
      assertLive()
      if (
        !Number.isFinite(speed) ||
        !(friction > 0 && friction < 1) ||
        !(bounds[0] <= value && value <= bounds[1])
      )
        throw new RangeError(
          'Expected finite velocity, friction in (0,1) and bounds containing the current value.',
        )
      const curve = solveDecay(value, speed, friction, 0.001)
      const clamp = (n: number) => Math.max(bounds[0], Math.min(bounds[1], n))
      const scale = appKitTimeScale()
      return start(
        {
          duration: curve.duration / scale,
          position: (t) => curve.position(t * scale),
          velocity: (t) => scale * curve.velocity(t * scale),
        },
        clamp(curve.to),
        clamp,
      )
    },
    holdActivity() {
      let held = true
      activityHolds++
      sync()
      return () => {
        if (held) {
          held = false
          activityHolds--
          sync()
        }
      }
    },
    stop: () => stop(),
    suspend() {
      paused = true
      sync()
    },
    resume() {
      paused = false
      sync()
    },
    dispose() {
      if (disposed) return
      disposed = true
      stop()
      unwatch?.()
      unreduce()
      listeners.clear()
    },
  }
}

export function springValue(
  source: DesktopValue,
  options: SpringParams & AppKitValueOptions = {},
) {
  const value = motionValue(source.get(), options)
  const off = source.subscribe((next) => {
    value.springTo(next, options)
  })
  return {
    ...value,
    dispose() {
      off()
      value.dispose()
    },
  }
}
export function bind(
  owner: DesktopMotion,
  bindings: Partial<Record<DesktopProperty | 'scale', DesktopValue>>,
) {
  return owner.bind(bindings)
}
