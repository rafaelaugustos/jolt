import { arrivalOf, setArrival } from '../core/arrival.js'
import { playbackSource, registerPlayback } from '../core/playback.js'
import type { CurveDescription } from '../core/description.js'
import { compile } from './interpreter/compile.js'
import { isSpring, length, segment, type Segment } from './interpreter/curve.js'
import type { remainder } from './interpreter/remainder.js'
import type { WebAnimation } from './public.js'
import type { WebRuntime as Engine } from './runtime.js'
import type { FrameTask } from './scheduler.js'
import type { MotionInputNode } from './value.js'
import type { ValueHost } from './value-host.js'

type Frames = number | readonly (number | null)[]

/** Value playback before the engine installs its own; the same calls as the engine's. */
export interface ValuePlayer {
  animateValue(
    runtime: unknown,
    target: object,
    frames: Frames,
    options?: unknown,
  ): WebAnimation
  valueStep(
    runtime: unknown,
    target: object,
    frames: Frames,
    options?: unknown,
  ): () => WebAnimation
  resetValue(runtime: unknown, node: MotionInputNode, layer?: string): void
  set(target: object, value: unknown): void
  stop(target: object, selected?: unknown): void
  adopt(engine: Engine, rest: typeof remainder): void
}

interface Play {
  layer: string
  segment: Segment
  curve: CurveDescription
  base: number
  /** Scale from value units to the curve's, so springs settle at 0.002 of the range. */
  k: number
  origin: number
  held?: number
  end: number
  arrival: number
  timer?: ReturnType<typeof setTimeout>
  settled: boolean
  completed?: boolean
  delegate?: WebAnimation
  notify?: () => void
  done(completed: boolean): void
  arrived(): void
}

interface State {
  node: MotionInputNode
  target: object
  plays: Map<string, Play>
  rests: Map<string, number>
  cancel(): void
}

const timing = [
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
  'acceleration',
  'restitution',
  'layer',
]

/**
 * Motion values in `animate()` on the core, on the interpreter's curves. The
 * engine installs its own value playback with a feature that needs it, and the
 * values playing here move to it then.
 */
export function createValuePlayer(host: ValueHost): ValuePlayer {
  const { scheduler, nodes } = host.share
  const view = host.document.defaultView!
  const now = () => view.performance.now()
  const states = new Map<MotionInputNode, State>()
  const time = (play: Play, at = now()) => play.held ?? at - play.origin

  const sample = (play: Play, at?: number) => {
    const local = Math.max(0, time(play, at) - play.segment.start)
    return {
      value: play.base + play.segment.at!(local) / play.k,
      velocity:
        play.held === undefined && local < length(play.segment)
          ? play.segment.speed!(local) / play.k
          : 0,
    }
  }
  const read = (state: State, at = now()) => {
    let value = 0,
      velocity = 0,
      moving = false
    for (const [key, rest] of state.rests) if (!state.plays.has(key)) value += rest
    for (const play of state.plays.values()) {
      const current = sample(play, at)
      value += current.value
      velocity += current.velocity
      moving ||= play.held === undefined
    }
    return { value, velocity, moving }
  }
  const write = (state: State) => {
    const current = read(state)
    state.node.writeSample(current.value, current.velocity)
  }
  const task: FrameTask = {
    update: () => {
      for (const state of states.values()) write(state)
      return running()
    },
  }
  const running = () =>
    [...states.values()].some(
      (state) =>
        state.node.observed &&
        [...state.plays.values()].some((play) => play.held === undefined),
    )
  const schedule = () => (running() ? scheduler.add(task) : scheduler.remove(task))

  const mutable = (target: object) => {
    const node = nodes.get(target)
    if (!node || !('playback' in node) || node.disposed)
      throw new TypeError('Expected a live mutable motion value owned by this runtime.')
    return node as MotionInputNode
  }
  const plan = (options: unknown = {}) => {
    if (typeof options === 'string') return { curve: options }
    if (
      !options ||
      typeof options !== 'object' ||
      Array.isArray(options) ||
      Object.keys(options).some((key) => !timing.includes(key))
    )
      throw new TypeError('Motion value options describe one numeric track.')
    const { layer, ...curve } = options as { layer?: unknown }
    if (
      layer !== undefined &&
      (typeof layer !== 'string' || !layer || layer.startsWith('jolt:'))
    )
      throw new TypeError('A value layer requires a nonempty, nonreserved name.')
    return { layer: layer as string | undefined, curve }
  }
  const track = (frames: Frames, options: unknown, from: number, velocity: number) => {
    const { layer, curve: given } = plan(options)
    const curve = compile({ x: 0 }, given as never, new Map())
      .transition as CurveDescription
    if (typeof frames !== 'number' && !Array.isArray(frames))
      throw new TypeError('Expected numeric keyframes.')
    const values = (typeof frames === 'number' ? [null, frames] : [...frames]).map((v) =>
      v === null ? from : v,
    )
    if (values.length < 2) values.unshift(from)
    if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v)))
      throw new TypeError('Expected finite numeric keyframes.')
    const spring = isSpring(curve, 'x', values.length),
      explicit = curve.velocity as number | undefined
    const launch = spring ? (explicit ?? velocity) : 0
    const base = Math.min(...values),
      range = Math.max(...values) - base
    const k = 125 / (range || Math.max(1, Math.abs(launch)))
    const slowdown = 1 / host.timeScale()
    const instant = !range && !launch
    const result = segment(
      'x',
      instant
        ? { duration: 0 }
        : explicit === undefined
          ? curve
          : { ...curve, velocity: explicit * k },
      values.map((v) => (v - base) * k),
      instant ? 0 : ((curve.delay as number | undefined) ?? 0) * slowdown,
      spring && explicit === undefined ? velocity * k : 0,
      slowdown,
    )
    return { layer, curve, segment: result, base, k }
  }

  function stateOf(node: MotionInputNode, target: object) {
    let state = states.get(node)
    if (!state) {
      const created: State = {
        node,
        target,
        plays: new Map(),
        rests: new Map([['', node.get()]]),
        cancel: () => reset(node),
      }
      states.set(node, (state = created))
      node.claimWriter(created.cancel)
      node.playback(() => read(created), schedule)
    }
    return state
  }

  function finish(state: State, play: Play, completed: boolean) {
    if (play.settled) return
    const { value } = sample(play)
    play.held ??= time(play)
    play.settled = true
    play.completed = completed
    clearTimeout(play.timer)
    state.plays.delete(play.layer)
    if (completed || !play.layer) state.rests.set(play.layer, value)
    else state.rests.delete(play.layer)
    write(state)
    play.arrived()
    play.done(completed)
    play.notify?.()
  }

  function arm(state: State, play: Play) {
    clearTimeout(play.timer)
    if (play.settled || play.held !== undefined) return
    const at = time(play)
    if (at >= play.arrival) play.arrived()
    if (at >= play.end) return finish(state, play, true)
    if (Number.isFinite(play.end))
      play.timer = setTimeout(
        () => arm(state, play),
        (at < play.arrival ? play.arrival : play.end) - at + 1,
      )
  }

  function reset(node: MotionInputNode, layer?: string) {
    const state = states.get(node)
    if (!state) return
    const current = read(state)
    if (layer !== undefined) {
      if (!layer) throw new TypeError('A layer needs a nonempty name.')
      const play = state.plays.get(layer)
      if (play) finish(state, play, false)
      state.rests.delete(layer)
      write(state)
    } else {
      for (const play of [...state.plays.values()]) finish(state, play, false)
      states.delete(node)
      node.releaseWriter(state.cancel)
      node.playback()
      node.writeSample(current.value, 0)
    }
    schedule()
  }

  function handleOf(state: State, play: Play, finished: Promise<boolean>) {
    const finite = () => {
      if (!Number.isFinite(play.end))
        throw new RangeError('Progress requires a finite animation.')
    }
    const refresh = () => {
      arm(state, play)
      if (!play.settled) write(state)
      schedule()
      play.notify?.()
    }
    const handle: WebAnimation = {
      finished,
      then: (fulfilled, rejected) => finished.then(fulfilled, rejected),
      ready: Promise.resolve(),
      get duration() {
        return play.delegate ? play.delegate.duration : play.end
      },
      get paused() {
        return play.delegate
          ? play.delegate.paused
          : play.held !== undefined && !play.settled
      },
      get progress() {
        if (play.delegate) return play.delegate.progress
        finite()
        if (play.completed) return 1
        return play.end ? Math.min(1, Math.max(0, time(play) / play.end)) : 0
      },
      set progress(value) {
        if (play.delegate) {
          play.delegate.progress = value
          return
        }
        finite()
        if (!Number.isFinite(value) || value < 0 || value > 1)
          throw new RangeError('Progress must be between 0 and 1.')
        if (play.settled) return
        if (play.held !== undefined) play.held = value * play.end
        else play.origin = now() - value * play.end
        refresh()
      },
      pause() {
        if (play.delegate) return play.delegate.pause()
        if (play.settled || play.held !== undefined) return
        play.held = time(play)
        refresh()
      },
      play() {
        if (play.delegate) return play.delegate.play()
        if (play.settled || play.held === undefined) return
        play.origin = now() - play.held
        play.held = undefined
        refresh()
      },
      stop(properties, options) {
        if (play.delegate) return play.delegate.stop(properties, options)
        if (!play.settled) finish(state, play, false)
        schedule()
      },
    }
    play.notify = registerPlayback(handle as never, () =>
      play.delegate
        ? playbackSource(play.delegate as never).read()
        : {
            time: Math.min(time(play), play.end),
            duration: play.end,
            paused: handle.paused,
            ready: true,
            settled: play.settled,
            completed: !!play.completed,
          },
    )
    return handle
  }

  function animateValue(_: unknown, target: object, frames: Frames, options?: unknown) {
    host.assert()
    const node = mutable(target)
    const at = now(),
      existing = states.get(node),
      { layer } = plan(options),
      key = layer ?? ''
    const old = existing?.plays.get(key)
    const from = old
      ? sample(old, at)
      : { value: existing?.rests.get(key) ?? (key ? 0 : node.get()), velocity: 0 }
    const motion = track(frames, options, from.value, from.velocity)
    const state = stateOf(node, target)
    if (old) finish(state, old, false)
    state.rests.delete(key)
    let done!: (completed: boolean) => void, arrived!: () => void
    const finished = new Promise<boolean>((resolve) => (done = resolve))
    const play: Play = {
      layer: key,
      segment: motion.segment,
      curve: motion.curve,
      base: motion.base,
      k: motion.k,
      origin: at,
      end: motion.segment.start + length(motion.segment),
      arrival: motion.segment.start + motion.segment.arrival,
      settled: false,
      done,
      arrived: () => arrived(),
    }
    const handle = handleOf(state, play, finished)
    host.share.playbacks.add(handle)
    setArrival(handle, new Promise<void>((resolve) => (arrived = resolve)))
    state.plays.set(key, play)
    write(state)
    schedule()
    arm(state, play)
    return handle
  }

  return {
    animateValue,
    valueStep(_, target, frames, options) {
      track(frames, options, mutable(target).get(), 0)
      return () => animateValue(_, target, frames, options)
    },
    resetValue: (_, node, layer) => reset(node, layer),
    set(target, value) {
      const node = mutable(target)
      if (typeof value !== 'number')
        throw new TypeError('Expected a finite numeric value.')
      node.set(value)
    },
    stop(target, selected) {
      const node = mutable(target)
      if (Array.isArray(selected))
        throw new TypeError('Numeric values have named layers, not property keys.')
      reset(node, (selected as { layer?: string } | undefined)?.layer)
    },
    adopt(engine, rest) {
      scheduler.remove(task)
      for (const state of [...states.values()]) {
        const at = now(),
          { node, target } = state
        const moving = [...state.plays.values()]
        const base = state.plays.get('')
        states.delete(node)
        node.releaseWriter(state.cancel)
        node.playback()
        node.writeSample(
          base ? sample(base, at).value : state.rests.get('')!,
          base ? sample(base, at).velocity : 0,
        )
        for (const [layer, rest] of state.rests)
          if (layer) engine.animate(target as never, rest, { duration: 0, layer })
        for (const play of moving) {
          clearTimeout(play.timer)
          const current = sample(play, at)
          const [frames, transition] = rest(
            play.segment,
            play.curve as Record<string, unknown>,
            time(play, at) - play.segment.start,
            (current.value - play.base) * play.k,
            current.velocity,
            host.timeScale(),
          )
          const animation = engine.animate(
            target as never,
            frames.map((frame) => play.base + (frame as number) / play.k),
            { ...transition, ...(play.layer && { layer: play.layer }) } as never,
          )
          if (play.held !== undefined) animation.pause()
          play.settled = true
          play.delegate = animation
          playbackSource(animation as never).subscribe(play.notify!)
          void animation.finished.then(play.done)
          void arrivalOf(animation).then(play.arrived)
        }
      }
    },
  }
}
