import { playbackSource, registerPlayback } from '../core/playback.js'
import type { CoreState } from './core.js'
import { contextOf, type Host, type WebMotion } from './context.js'
import type { Frame, Segment } from './interpreter/curve.js'
import type { Run } from './interpreter/player.js'
import type { WebAnimation } from './public.js'
import {
  createWebRuntime as createEngine,
  type WebRuntime as Runtime,
} from './runtime.js'
import type { AnimateOptions, Keyframes } from './types.js'

/** The full engine behind a runtime handle or scope, created on first use. */
export function engineOf(host: Host): Runtime {
  if (host.engine) return host.engine
  const core = host.core!
  const engine = createEngine(core.document, core.settings)
  for (const [name, preset] of core.presets) engine.definePreset(name, preset)
  host.engine = engine
  handoff(core, engine)
  return engine
}

/** The full engine for a runtime handle or scope, without adopting anything. */
export const engineFor = (motion: WebMotion) => engineOf(contextOf(motion).host)

export function use<T>(
  motion: WebMotion,
  create: (runtime: Runtime) => T,
  retain = false,
): T {
  const { host, adopt } = contextOf(motion)
  const runtime = engineOf(host)
  return adopt ? adopt(() => create(runtime), retain) : create(runtime)
}

export const call = (
  implementation: (runtime: Runtime, ...args: never[]) => unknown,
  runtime: Runtime,
  args: unknown[],
) =>
  (implementation as (runtime: Runtime, ...args: unknown[]) => unknown)(runtime, ...args)

function combine(animations: readonly WebAnimation[]): WebAnimation {
  const finished = Promise.all(animations.map((animation) => animation.finished)).then(
    (results) => results.length > 0 && results.every(Boolean),
  )
  return {
    finished,
    then: (fulfilled, rejected) => finished.then(fulfilled, rejected),
    ready: Promise.all(animations.map((animation) => animation.ready)).then(() => {}),
    get duration() {
      return Math.max(0, ...animations.map((animation) => animation.duration))
    },
    get paused() {
      return animations.some((animation) => animation.paused)
    },
    get progress() {
      return Math.min(1, ...animations.map((animation) => animation.progress))
    },
    set progress(value) {
      for (const animation of animations) animation.progress = value
    },
    pause: () => animations.forEach((animation) => animation.pause()),
    play: () => animations.forEach((animation) => animation.play()),
    stop: (properties, options) =>
      animations.forEach((animation) => animation.stop(properties, options)),
  }
}

/** The rest of a segment from `elapsed`, as keyframes and a transition for the engine. */
function remainder(
  segment: Segment,
  curve: Record<string, unknown>,
  elapsed: number,
  current: Frame,
  speed: number,
  timeScale: number,
): [Frame[], Record<string, unknown>] {
  const timing = Object.fromEntries(
    Object.entries(curve).filter(([key]) => !['delay', 'repeat'].includes(key)),
  )
  const repeat = curve.repeat === 'infinite' ? Infinity : curve.repeat
  if (elapsed < 0)
    return [
      [...segment.frames],
      { ...timing, ...(repeat !== undefined && { repeat }), delay: -elapsed * timeScale },
    ]
  if (segment.repeat)
    return [[...segment.frames], { ...timing, ...(repeat !== undefined && { repeat }) }]
  const remaining = Math.max(0, segment.duration - elapsed) * timeScale
  if (segment.spring)
    return [
      [current, segment.frames.at(-1)!],
      { type: 'spring', ...segment.spring, velocity: speed },
    ]
  const position = segment.progress(elapsed) * (segment.frames.length - 1)
  return [
    [current, ...segment.frames.slice(Math.floor(position) + 1)],
    { duration: remaining, ease: 'easeOut' },
  ]
}

/**
 * Elements still moving on the core move to the engine from their current value
 * and velocity, and each core handle then controls their continuation.
 */
function handoff(core: CoreState, engine: Runtime) {
  const { player, settings } = core
  const time = player.now()
  const continued = new Map<Run, WebAnimation[]>()
  const moved = new Set<Run>()
  for (const [element, surface] of [...player.surfaces]) {
    const values = new Map<string | undefined, Record<string, Frame>>()
    const moves = new Map<Run, Map<string | undefined, [Keyframes, AnimateOptions]>>()
    for (const { property, layer, lives } of surface.channels.values()) {
      const { value, speed } = player.valueAt(surface, property, time, layer)
      values.set(layer, { ...values.get(layer), [property]: value })
      for (const live of lives) {
        moved.add(live.run)
        const elapsed = player.runTime(live.run, time) - live.segment.start
        const [frames, transition] = remainder(
          live.segment,
          live.curve as Record<string, unknown>,
          elapsed,
          value,
          speed,
          settings.timeScale,
        )
        const layers = moves.get(live.run) ?? new Map()
        const [keyframes, options] = layers.get(layer) ?? [{}, {}]
        Object.assign(keyframes, { [property]: frames })
        Object.assign(options, { [property]: transition })
        moves.set(live.run, layers.set(layer, [keyframes, options]))
      }
    }
    player.release(element, true)
    try {
      for (const [layer, rest] of values)
        if (layer === undefined) engine.set(element, rest as never)
        else engine.play(element, rest as never, { duration: 0 }, layer)
      for (const [run, layers] of moves)
        for (const [layer, [keyframes, options]] of layers) {
          const animation =
            layer === undefined
              ? engine.animate(element, keyframes, options)
              : engine.play(element, keyframes, options, layer, undefined, true)
          if (run.held !== undefined) animation.pause()
          continued.set(run, [...(continued.get(run) ?? []), animation])
        }
    } catch (error) {
      queueMicrotask(() => {
        throw error
      })
    }
  }
  for (const lease of core.leases)
    if (lease.target.isConnected) lease.binding = engine.geometryLease(lease.target)
  for (const move of core.moves ?? []) move(engine)
  for (const run of moved) {
    const animations = continued.get(run) ?? []
    const handle = core.handles.get(run)?.(
      animations.length === 1 ? animations[0]! : combine(animations),
    )
    core.handles.delete(run)
    if (handle) follow(engine, handle, animations)
  }
}

/** Let engine features take a moved core handle, with the clock of its continuation. */
function follow(
  engine: Runtime,
  handle: WebAnimation,
  animations: readonly WebAnimation[],
) {
  const sources = animations.map(playbackSource)
  const changed = registerPlayback(handle, () => {
    const states = sources.map((source) => source.read())
    return {
      time: Math.max(0, ...states.map((state) => state.time)),
      duration: Math.max(0, ...states.map((state) => state.duration)),
      paused: states.some((state) => state.paused),
      ready: states.every((state) => state.ready),
      settled: states.every((state) => state.settled),
      completed: states.length > 0 && states.every((state) => state.completed),
    }
  })
  for (const source of sources) source.subscribe(changed)
  engine.playbacks.add(handle)
}
