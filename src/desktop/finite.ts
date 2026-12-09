import { resolveHaptic, type HapticStyle } from '../core/haptic.js'
import type { Property } from '../core/properties.js'
import { isColorProperty } from '../core/color.js'
import { createTrack, type Track } from '../core/track.js'
import {
  hasCurve,
  resolveTransition,
  springs,
  type Spring,
  type SpringName,
  type Transition,
  type Tween,
} from '../core/transition.js'

const properties = ['opacity', 'x', 'y', 'scaleX', 'scaleY', 'rotate'] as const
export type DesktopProperty = (typeof properties)[number]
/** A target, or keyframes where `null` stands for the presented value. */
export type DesktopKeyframes = number | readonly (number | null)[]
export type DesktopValues<Extra extends Property = never> = Partial<
  Record<DesktopProperty | Extra | 'scale', DesktopKeyframes>
>
export type DesktopTransition = (Tween | Spring) & {
  /** Place every property of this call at its end value without playback. */
  reducedMotion?: boolean
}
export type DesktopOptions = DesktopTransition
/** Fractions of the width and height from the top-left corner; `center` is `{ x: 0.5, y: 0.5 }`. */
export type DesktopOrigin = 'center' | { readonly x: number; readonly y: number }
export interface DesktopMotionOptions {
  /** Playback speed of tracks created afterwards. Default 1. */
  timeScale?: number
  /** `user` follows the system setting. Default `user`. */
  reducedMotion?: 'user' | 'always' | 'never'
  /** The point scale and rotation pivot on. Default `center`. */
  origin?: DesktopOrigin
}
export interface DesktopAnimation {
  /** True when every property reached its end, false when any was interrupted. */
  readonly finished: Promise<boolean>
  readonly paused: boolean
  pause(): void
  play(): void
  stop(): void
  resume(): void
  cancel(): void
}
type Segment = Pick<Track, 'duration' | 'times' | 'values' | 'to'> & { loop?: boolean }
export interface NativeChannel {
  read(): number
  write(value: number): void
  /** Elapsed animation time for the current segment if the host scales its native clock. */
  elapsed?(): number
  play(track: Segment, done: () => void): () => void
}
interface Run<P extends Property> {
  readonly property: P
  readonly looping: boolean
  user: boolean
  parked: boolean
  cancel(): void
  jump(): void
  hold(): void
  release(): void
  position(): number
  velocity(): number
}

declare const performance: { now(): number }
const owners = new WeakSet<object>()
const preferences = ['user', 'always', 'never']
const timing = new Set([
  'type',
  'duration',
  'ease',
  'times',
  'easeTrack',
  'stiffness',
  'damping',
  'mass',
  'bounce',
  'velocity',
  'delay',
  'repeat',
  'repeatType',
  'repeatDelay',
])

// Keep the original sample times and easing for the rest of the track.
function remainder(track: Segment, elapsed: number, held: number): Segment {
  const duration = track.duration - elapsed
  const first = track.times.findIndex((time) => time * track.duration > elapsed)
  const times = first < 0 ? [] : track.times.slice(first)
  return {
    duration,
    to: track.to,
    times: [0, ...times.map((time) => (time * track.duration - elapsed) / duration)],
    values: [held, ...(first < 0 ? [] : track.values.slice(first))],
  }
}

/** The delay and every repeat as one native keyframe list. */
function segmentOf(track: Track): Segment {
  const fit = (value: number) =>
    track.property === 'opacity' ? Math.min(1, Math.max(0, value)) : value
  const to = fit(track.to)
  if (track.end === 0 || (track.repeat === Infinity && track.duration === 0))
    return { duration: 0, to, times: [0, 1], values: [to, to] }
  const times = [0],
    values = [fit(track.values[0]!)]
  for (let cycle = 0; cycle <= track.repeat; cycle++) {
    const backward = track.reverse && cycle % 2 === 1
    for (let i = 0; i < track.times.length; i++) {
      const index = backward ? track.times.length - 1 - i : i
      const offset = backward ? 1 - track.times[index]! : track.times[index]!
      const time = Math.min(
        1,
        (track.delay + track.duration * (cycle + offset)) / track.end,
      )
      const value = fit(track.values[index]!)
      if (time === times.at(-1) && value === values.at(-1)) continue
      times.push(time)
      values.push(value)
    }
  }
  return { duration: track.end, to, times, values }
}

function configured(
  options: DesktopMotionOptions,
  current: Required<DesktopMotionOptions>,
): Required<DesktopMotionOptions> {
  if (options === null || typeof options !== 'object')
    throw new TypeError('Desktop motion options must be an object.')
  const timeScale = options.timeScale ?? current.timeScale,
    reducedMotion = options.reducedMotion ?? current.reducedMotion,
    origin = options.origin ?? current.origin
  if (!Number.isFinite(timeScale) || timeScale <= 0)
    throw new RangeError('timeScale must be positive and finite.')
  if (!preferences.includes(reducedMotion))
    throw new TypeError("reducedMotion must be 'user', 'always' or 'never'.")
  if (
    origin !== 'center' &&
    (origin === null ||
      typeof origin !== 'object' ||
      !Number.isFinite(origin.x) ||
      !Number.isFinite(origin.y))
  )
    throw new TypeError("origin must be 'center' or a point with finite x and y.")
  return { timeScale, reducedMotion, origin }
}
const pointOf = (origin: DesktopOrigin) =>
  origin === 'center' ? { x: 0.5, y: 0.5 } : { x: origin.x, y: origin.y }

function curveOf(
  transition: DesktopTransition | SpringName | undefined,
  positional: boolean,
): { config: Transition; immediate: boolean } {
  if (typeof transition === 'string') {
    if (!Object.hasOwn(springs, transition))
      throw new TypeError(`Unknown spring "${transition}".`)
    return { config: { ...springs[transition] }, immediate: false }
  }
  if (transition != null && (typeof transition !== 'object' || Array.isArray(transition)))
    throw new TypeError('A desktop transition is an object or a spring name.')
  const { reducedMotion, ...config } = transition ?? {}
  if ((config as { type?: string }).type === 'gravity')
    throw new TypeError('Desktop motion plays tweens and springs.')
  for (const key of Object.keys(config))
    if (!timing.has(key))
      throw new TypeError(`Unsupported desktop transition option "${key}".`)
  return {
    config:
      positional && !hasCurve(config)
        ? { duration: 240, ease: 'easeOut', ...config }
        : config,
    immediate: !!reducedMotion,
  }
}

/** One explicit owner per surface. Call dispose when its native window or view is removed. */
export function finiteMotion<T extends object, Extra extends Property = never>(
  target: T,
  channel: (property: DesktopProperty | Extra) => NativeChannel,
  reduced: () => boolean,
  options: DesktopMotionOptions = {},
  watch?: (
    changed: () => void,
    visibility: (visible: boolean) => void,
  ) => (() => void) | void,
  pivot?: (origin: { x: number; y: number }) => void,
  extras: readonly Extra[] = [],
  feedback?: (
    style: HapticStyle,
    ms: number,
  ) => { update(held: boolean): void; stop(): void; finish(): void },
  defaultSpeed: () => number = () => 1,
  hiddenTracks: 'loops' | 'all' = 'loops',
) {
  type Key = DesktopProperty | Extra
  const supported = new Set<string>([...properties, ...extras])
  type ValueSource = { get(): number; subscribe(cb: (v: number) => void): () => void }
  if (owners.has(target))
    throw new Error('This desktop target already has a motion owner.')
  let ownSpeed = options.timeScale
  const signals = new Set<{ update(): void; cancel(): void }>()
  let settings = configured(options, {
    timeScale: 1,
    reducedMotion: 'user',
    origin: 'center',
  })
  pivot?.(pointOf(settings.origin))
  owners.add(target)
  const active = new Map<Key, Run<Key>>()
  const bindings = new Map<Key, { release(): void; sync(): void }>()
  let disposed = false,
    suspended = false,
    hidden = false,
    activityHolds = 0
  const reduce = () =>
    settings.reducedMotion === 'always' ||
    (settings.reducedMotion === 'user' && reduced())
  let reducing = reduce()
  const parked = (looping: boolean) =>
    suspended || activityHolds > 0 || (hidden && (looping || hiddenTracks === 'all'))
  function preference() {
    if (disposed) return
    const next = reduce()
    if (next === reducing) return
    reducing = next
    if (next) for (const signal of signals) signal.cancel()
    if (next)
      for (const run of [...active.values()])
        if (run.looping || (run.property !== 'opacity' && !isColorProperty(run.property)))
          run.jump()
  }
  function activity() {
    for (const signal of signals) signal.update()
    if (!suspended && !activityHolds && !hidden)
      for (const binding of bindings.values()) binding.sync()
    for (const run of [...active.values()]) {
      run.parked = parked(run.looping)
      if (run.parked) run.hold()
      else run.release()
    }
  }
  const unwatch = watch?.(preference, (visible) => {
    if (disposed || hidden === !visible) return
    hidden = !visible
    activity()
  })

  function frames(
    property: DesktopProperty | Extra,
    value: DesktopKeyframes,
    from: number,
  ) {
    const list: unknown[] =
      typeof value === 'number'
        ? [from, value]
        : Array.isArray(value)
          ? value.map((frame) => (frame === null ? from : frame))
          : []
    if (list.length === 1) list.unshift(from)
    if (
      list.length < 2 ||
      list.some(
        (frame) =>
          typeof frame !== 'number' ||
          !Number.isFinite(frame) ||
          (property === 'opacity' && (frame < 0 || frame > 1)) ||
          ((property === 'scaleX' || property === 'scaleY') && frame <= 0),
      )
    )
      throw new RangeError(
        'Expected a finite target, positive scale and opacity between zero and one.',
      )
    return list as number[]
  }

  function start(
    property: DesktopProperty | Extra,
    port: NativeChannel,
    track: Track,
    immediate: boolean,
    done: (completed: boolean) => void,
  ) {
    const looping = track.repeat === Infinity && track.duration > 0
    // Compile at most one forward/reverse pair. The native clock repeats it
    // without JS callbacks. Initial delay and a resumed partial lap play once.
    const lap = (delay: number) =>
      segmentOf({
        ...track,
        delay,
        repeat: track.reverse ? 1 : 0,
        end: delay + track.duration * (track.reverse ? 2 : 1),
      })
    const cycle = looping ? { ...lap(0), loop: true } : undefined
    let whole = cycle ? (track.delay ? lap(track.delay) : cycle) : segmentOf(track)
    let stop: (() => void) | undefined,
      elapsed = 0,
      started = 0,
      generation = 0,
      held: number | undefined
    const segmentElapsed = () =>
      port.elapsed?.() ?? Math.max(0, performance.now() - started)
    const current = () => active.get(property) === run
    function finish(completed: boolean) {
      if (!current()) return
      generation++
      active.delete(property)
      done(completed)
    }
    function play(segment: Segment, instant: boolean) {
      const ticket = ++generation
      try {
        if (instant || segment.duration <= 0) {
          port.write(track.to)
          finish(true)
        } else {
          started = performance.now()
          stop = port.play(segment, () => {
            if (ticket !== generation) return
            if (cycle && !segment.loop) {
              elapsed = 0
              whole = cycle
              play(cycle, false)
            } else finish(true)
          })
        }
      } catch (error) {
        finish(false)
        throw error
      }
    }
    const run: Run<Key> = {
      property,
      looping,
      user: false,
      parked: parked(looping),
      cancel() {
        if (!current()) return
        finish(false)
        stop?.()
        stop = undefined
      },
      jump() {
        if (!current()) return
        generation++
        stop?.()
        stop = undefined
        play(whole, true)
      },
      hold() {
        if (!current() || held !== undefined) return
        held = port.read()
        const time = elapsed + segmentElapsed()
        elapsed = whole.loop ? time % whole.duration : Math.min(whole.duration, time)
        generation++
        stop?.()
        stop = undefined
      },
      release() {
        if (!current() || held === undefined || run.user || run.parked) return
        const value = held
        held = undefined
        if (
          reducing &&
          (looping || (property !== 'opacity' && !isColorProperty(property)))
        )
          play(whole, true)
        else if (cycle && elapsed >= whole.duration) {
          elapsed = 0
          whole = cycle
          play(cycle, false)
        } else if (elapsed >= whole.duration) play(whole, true)
        else play(remainder(whole, elapsed, value), false)
      },
      position: () => held ?? port.read(),
      velocity: () =>
        held !== undefined || !stop ? 0 : track.velocityAt(elapsed + segmentElapsed()),
    }
    active.set(property, run)
    if (run.parked && !immediate && whole.duration > 0) held = port.read()
    else play(whole, immediate)
    return run
  }

  function animate(
    property: DesktopProperty | Extra,
    to: number,
    options?: DesktopTransition | SpringName,
  ): DesktopAnimation
  function animate(
    values: DesktopValues<Extra>,
    transition?: DesktopTransition | SpringName,
  ): DesktopAnimation
  function animate(
    input: Key | DesktopValues<Extra>,
    second?: number | DesktopTransition | SpringName,
    third?: DesktopTransition | SpringName,
  ): DesktopAnimation {
    if (disposed) throw new Error('Desktop motion owner was disposed.')
    const positional = typeof input === 'string'
    if (!positional && (input === null || typeof input !== 'object'))
      throw new TypeError('Expected a desktop property or an object of properties.')
    const requested = new Map<Key, DesktopKeyframes>()
    if (positional) {
      if (!supported.has(input))
        throw new TypeError('Unsupported desktop property: ' + input)
      requested.set(input, second as number)
    } else {
      for (const [key, value] of Object.entries(input) as [
        string,
        DesktopKeyframes | undefined,
      ][]) {
        if (value === undefined) continue
        if (key === 'scale') {
          for (const axis of ['scaleX', 'scaleY'] as const)
            if (input[axis] === undefined) requested.set(axis, value)
        } else if (supported.has(key as Key)) requested.set(key as Key, value)
        else throw new TypeError('Unsupported desktop property: ' + key)
      }
      if (!requested.size) throw new TypeError('Expected at least one desktop property.')
    }
    let inputTiming = (positional ? third : second) as
      (DesktopTransition & { haptic?: HapticStyle | false }) | SpringName | undefined
    let impact: HapticStyle | undefined
    if (
      feedback &&
      inputTiming &&
      typeof inputTiming === 'object' &&
      'haptic' in inputTiming
    ) {
      const { haptic, ...timing } = inputTiming
      if (typeof haptic === 'object')
        throw new TypeError('Desktop arrival feedback takes a haptic style.')
      impact = resolveHaptic(haptic)?.style
      inputTiming = timing
    }
    const { config, immediate } = curveOf(inputTiming, positional)
    preference()
    const compiled = [...requested].map(([property, value]) => {
      const port = channel(property),
        previous = active.get(property)
      const keyframes = frames(property, value, previous?.position() ?? port.read())
      const transition = resolveTransition(config, property, keyframes.length)
      if (
        !Number.isFinite(transition.delay) ||
        (transition.repeat !== Infinity &&
          (!Number.isSafeInteger(transition.repeat) || transition.repeat > 1000)) ||
        (transition.curve.type === 'tween' && !Number.isFinite(transition.curve.duration))
      )
        throw new RangeError(
          'Desktop motion requires a finite duration and delay and 0–1000 integer repeats or Infinity.',
        )
      return {
        property,
        port,
        previous,
        settleLoop: reducing && transition.repeat === Infinity,
        track: createTrack(property, keyframes, transition, previous?.velocity() ?? 0, {
          timeScale: ownSpeed ?? defaultSpeed(),
          reducedMotion: reducing,
        }),
      }
    })
    let remaining = compiled.length,
      complete = true,
      settle!: (finished: boolean) => void
    const finished = new Promise<boolean>((resolve) => {
      settle = resolve
    })
    const arrival = Math.max(...compiled.map((item) => item.track.arrival))
    const signal =
      feedback &&
      impact &&
      !immediate &&
      !reducing &&
      arrival > 0 &&
      Number.isFinite(arrival)
        ? feedback(impact, arrival)
        : undefined
    let handleHeld = false
    const scheduled = {
      update: () => signal?.update(handleHeld || suspended || !!activityHolds || hidden),
      cancel: () => {
        signals.delete(scheduled)
        signal?.stop()
      },
    }
    if (signal) signals.add(scheduled)
    const done = (completed: boolean) => {
      if (!completed) scheduled.cancel()
      complete &&= completed
      if (--remaining === 0) {
        if (
          signals.delete(scheduled) &&
          complete &&
          !reducing &&
          !hidden &&
          !suspended &&
          !activityHolds
        )
          signal?.finish()
        else signal?.stop()
        settle(complete)
      }
    }
    for (const { previous, property } of compiled) {
      bindings.get(property)?.release()
      previous?.cancel()
    }
    const runs: Run<Key>[] = []
    let failure: { error: unknown } | undefined
    for (const { property, port, track, settleLoop } of compiled) {
      if (failure) {
        done(false)
        continue
      }
      try {
        runs.push(start(property, port, track, immediate || settleLoop, done))
      } catch (error) {
        failure = { error }
        for (const run of runs) run.cancel()
      }
    }
    if (failure) throw failure.error
    scheduled.update()
    const live = () => runs.filter((run) => active.get(run.property) === run)
    const pause = () => {
      handleHeld = true
      scheduled.update()
      for (const run of live()) {
        run.user = true
        run.hold()
      }
    }
    const play = () => {
      handleHeld = false
      scheduled.update()
      preference()
      for (const run of live()) {
        run.user = false
        run.release()
      }
    }
    const stop = () => {
      for (const run of live()) run.cancel()
    }
    return {
      finished,
      get paused() {
        return live().some((run) => run.user)
      },
      pause,
      play,
      stop,
      resume: play,
      cancel: stop,
    }
  }

  return {
    target,
    animate,
    read(property: DesktopProperty | Extra) {
      if (disposed) throw new Error('Desktop motion owner was disposed.')
      if (!supported.has(property))
        throw new TypeError('Unsupported desktop property: ' + property)
      return active.get(property)?.position() ?? channel(property).read()
    },
    bind(
      inputs: Partial<
        Record<
          Key | 'scale',
          { get(): number; subscribe(cb: (value: number) => void): () => void }
        >
      >,
    ) {
      if (disposed) throw new Error('Desktop motion owner was disposed.')
      const selected = new Map<Key, ValueSource>()
      for (const [key, input] of Object.entries(inputs) as [
        string,
        ValueSource | undefined,
      ][]) {
        if (!input) continue
        if (key === 'scale') {
          for (const axis of ['scaleX', 'scaleY'] as const)
            if (!inputs[axis]) selected.set(axis, input)
        } else if (supported.has(key as Key)) selected.set(key as Key, input)
        else throw new TypeError('Unsupported desktop binding: ' + key)
      }
      const planned = [...selected].map(([key, input]) => {
        const port = channel(key)
        frames(key, input.get(), input.get())
        return { key, input, port }
      })
      const installed: (() => void)[] = []
      try {
        for (const { key, input, port } of planned) {
          active.get(key)?.cancel()
          bindings.get(key)?.release()
          const sync = () => {
            if (!disposed && !suspended && !hidden && !activityHolds)
              port.write(frames(key, input.get(), input.get())[1]!)
          }
          const off = input.subscribe(sync)
          const binding = {
            sync,
            release() {
              if (bindings.get(key) !== binding) return
              bindings.delete(key)
              off()
            },
          }
          bindings.set(key, binding)
          installed.push(binding.release)
          sync()
        }
      } catch (error) {
        for (const off of installed) off()
        throw error
      }
      return () => {
        for (const off of installed) off()
      }
    },
    get reducedMotion() {
      return reduce()
    },
    get suspended() {
      return suspended || activityHolds > 0
    },
    configure(next: DesktopMotionOptions) {
      if (disposed) throw new Error('Desktop motion owner was disposed.')
      const before = pointOf(settings.origin)
      settings = configured(next, settings)
      if (next.timeScale !== undefined) ownSpeed = next.timeScale
      const origin = pointOf(settings.origin)
      if (origin.x !== before.x || origin.y !== before.y) pivot?.(origin)
      preference()
    },
    holdActivity() {
      let held = true
      activityHolds++
      activity()
      return () => {
        if (held) {
          held = false
          activityHolds--
          if (!disposed) activity()
        }
      }
    },
    /** Hold every running track at its presented value until resume(). */
    suspend() {
      if (disposed || suspended) return
      suspended = true
      activity()
    },
    resume() {
      if (disposed || !suspended) return
      suspended = false
      preference()
      activity()
    },
    /** Cancel all tracks, or those of the listed properties, at their presented values. */
    stop(selected?: readonly (Key | 'scale')[]) {
      for (const run of [...active.values()])
        if (
          !selected ||
          selected.includes(run.property) ||
          (selected.includes('scale') && run.property.startsWith('scale'))
        )
          run.cancel()
    },
    dispose() {
      if (disposed) return
      disposed = true
      try {
        unwatch?.()
        for (const binding of bindings.values()) binding.release()
        for (const run of [...active.values()]) run.cancel()
      } finally {
        owners.delete(target)
      }
    },
  }
}
export type DesktopMotion = ReturnType<typeof finiteMotion<object, never>>
