import { setArrival, setArrivalTiming } from '../core/arrival.js'
import { presets as builtins } from '../core/presets.js'
import { attach, type Host } from './context.js'
import { compile, expand, needsEngine } from './interpreter/compile.js'
import { createPlayer, type Player, type Run } from './interpreter/player.js'
import type { WebAnimation, WebRuntime } from './public.js'
import { createWebScope, type WebMotionResource, type WebMotionScope } from './scope.js'
import type {
  AnimateOptions,
  Keyframes,
  Preset,
  RuntimeOptions,
  SpringName,
  Values,
  WebConfig,
} from './types.js'
import type { WebBinding } from './value.js'
import type { WebRuntime as Engine } from './runtime.js'
import type { ValueShare } from './value-host.js'
import type { ScrollOps } from './bindings.js'

/** What the full engine takes over when a feature first needs it. */
export interface CoreState {
  document: Document
  settings: Required<WebConfig> & { maxKeyframes?: number }
  /** Presets defined through this runtime. */
  presets: Map<string, Preset>
  player: Player
  /** Handles of the runs still playing on the core, which hand them to the engine. */
  handles: Map<Run, (delegate: WebAnimation) => WebAnimation>
  /** Interactions that run without the engine, released with the runtime. */
  cleanups: Set<() => void>
  /** Called with each target that `release()` frees. */
  releases: Set<(target: HTMLElement) => void>
  /** Features running on the core move onto the engine once it attaches. */
  moves?: Set<(engine: Engine) => void>
  /** Values created on the core, which the engine shares once it attaches. */
  share?: ValueShare
  /** How scroll mappings play, once a scroll function ran on the core. */
  scrollOps?: ScrollOps
  runtime: WebRuntime
  /** Play on the core, as a private layer when `layer` is set. */
  play(
    target: unknown,
    animation: Keyframes | string,
    options: AnimateOptions | SpringName | undefined,
    delay?: number,
    layer?: string,
  ): WebAnimation
  assert(): void
  disposed(): boolean
  /** Validate a call the way `animate()` would, without playing it. */
  check(target: unknown, animation: unknown, options: unknown): void
}

function validate(options: WebConfig, current: Required<WebConfig>): Required<WebConfig> {
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected runtime options.')
  const timeScale = options.timeScale ?? current.timeScale,
    reducedMotion = options.reducedMotion ?? current.reducedMotion
  if (!Number.isFinite(timeScale) || timeScale <= 0)
    throw new RangeError('timeScale must be positive and finite.')
  if (!['user', 'always', 'never'].includes(reducedMotion))
    throw new TypeError('Invalid reduced-motion policy.')
  return { timeScale, reducedMotion }
}

/**
 * The Web core: finite playback, springs, interruption with velocity, stagger,
 * sequences and ownership, interpreted from #630 motion descriptions. A feature
 * entry attaches the full engine the first time it needs one.
 */
export function createCoreRuntime(
  document: Document,
  options: RuntimeOptions = {},
): WebRuntime {
  const view = document?.defaultView
  if (!view) throw new TypeError('A live document is required to create the Web runtime.')
  if (!view.Animation || !document.timeline)
    throw new Error('Web Animations API is required.')
  const player = createPlayer(document, (element) => runtime.release(element))
  const state = {
    document,
    settings: { ...validate(options, { timeScale: 1, reducedMotion: 'user' }) },
    presets: new Map(),
    player,
    handles: new Map(),
    cleanups: new Set(),
    releases: new Set(),
    play,
    assert: () => {
      if (disposed) throw new Error('The Web runtime is disposed.')
    },
    disposed: () => disposed,
    check(target, animation, options) {
      if (isValue(target)) needsEngine('A motion value step')
      targets(target)
      compile(animation as Keyframes | string, options as AnimateOptions, presets)
    },
  } as CoreState
  if (options.maxKeyframes !== undefined) {
    if (
      !Number.isSafeInteger(options.maxKeyframes) ||
      options.maxKeyframes < 2 ||
      options.maxKeyframes > 60001
    )
      throw new RangeError('maxKeyframes must be an integer from 2 to 60001.')
    state.settings.maxKeyframes = options.maxKeyframes
  }
  const host: Host = { core: state }
  const presets = new Map<string, Preset>(Object.entries(builtins) as [string, Preset][])
  const query = view.matchMedia('(prefers-reduced-motion: reduce)')
  const listeners = new Map<(reduced: boolean) => void, boolean>()
  const owners = new WeakMap<WebMotionResource, object>()
  const scopes = new Set<WebMotionScope>()
  let disposed = false
  const effective = () =>
    state.settings.reducedMotion === 'always' ||
    (state.settings.reducedMotion === 'user' && query.matches)
  let reported = effective(),
    frame = 0
  const reduced = () => {
    const value = effective()
    if (value !== reported && !frame) frame = view.requestAnimationFrame(changed)
    return value
  }
  const changed = () => {
    view.cancelAnimationFrame(frame)
    frame = 0
    const next = (reported = effective())
    for (const [listener] of [...listeners])
      if (listeners.get(listener) === !next) {
        listeners.set(listener, next)
        listener(next)
      }
  }
  query.addEventListener('change', changed)
  const assert = state.assert
  const targets = (target: unknown) => {
    const list = (Array.isArray(target) ? [...target] : [target]) as HTMLElement[]
    if (new Set(list).size !== list.length)
      throw new TypeError('Duplicate animation targets are unsupported.')
    for (const element of list)
      if (
        !(element instanceof view.HTMLElement) ||
        element.ownerDocument !== document ||
        !element.isConnected
      )
        throw new TypeError(
          'Targets must be mounted HTML elements in this runtime document.',
        )
    return list
  }

  function handle(run: Run, finished: Promise<boolean>): WebAnimation {
    let delegate: WebAnimation | undefined
    let arrived!: () => void
    const arrival = new Promise<void>((resolve) => (arrived = resolve))
    const subscribers = new Set<() => void>()
    const notify = () => subscribers.forEach((callback) => callback())
    const finite = () => {
      if (!Number.isFinite(run.length))
        throw new RangeError('Progress requires a finite animation.')
    }
    run.arrive = arrived
    const animation: WebAnimation = {
      finished,
      then: (fulfilled, rejected) => finished.then(fulfilled, rejected),
      ready: Promise.resolve(),
      get duration() {
        return delegate ? delegate.duration : run.length
      },
      get paused() {
        return delegate ? delegate.paused : run.held !== undefined && !run.settled
      },
      get progress() {
        if (delegate) return delegate.progress
        finite()
        if (run.settled && !run.interrupted) return 1
        return run.length
          ? Math.min(1, Math.max(0, player.runTime(run, player.now()) / run.length))
          : 0
      },
      set progress(value) {
        if (delegate) delegate.progress = value
        else {
          finite()
          if (!Number.isFinite(value) || value < 0 || value > 1)
            throw new RangeError('Progress must be between 0 and 1.')
          player.seek(run, value * run.length)
        }
        notify()
      },
      pause() {
        if (delegate) delegate.pause()
        else player.pause(run)
        notify()
      },
      play() {
        if (delegate) delegate.play()
        else player.resume(run)
        notify()
      },
      stop(properties) {
        if (delegate) delegate.stop(properties)
        else player.stop(run, properties?.flatMap(expand))
      },
    }
    finished.then(() => {
      state.handles.delete(run)
      arrived()
    })
    setArrival(animation, arrival)
    setArrivalTiming(animation, {
      read: () => ({
        remaining: Math.max(0, run.arrival - player.runTime(run, player.now())),
        paused: run.held !== undefined,
        arrived: run.arrived,
      }),
      subscribe(callback) {
        subscribers.add(callback)
        return () => subscribers.delete(callback)
      },
    })
    state.handles.set(run, (next) => {
      delegate = next
      // A takeover on the core still counts if the surviving tracks finish on the engine.
      void next.finished.then((completed) => run.done(completed && !run.interrupted))
      return animation
    })
    return animation
  }

  function play(
    target: unknown,
    animation: Keyframes | string,
    options: AnimateOptions | SpringName | undefined,
    delay = 0,
    layer?: string,
  ): WebAnimation {
    const elements = targets(target)
    const motion = compile(animation, options, presets)
    let done!: (completed: boolean) => void
    const finished = new Promise<boolean>((resolve) => (done = resolve))
    const run = player.play(
      elements,
      motion,
      { delay, slowdown: 1 / state.settings.timeScale, reduced: reduced(), layer },
      (completed) => done(completed),
    )
    run.done = done
    return handle(run, finished)
  }

  const isValue = (target: unknown) =>
    !!target &&
    typeof target === 'object' &&
    !(target instanceof view.Node) &&
    !Array.isArray(target)

  const runtime: WebRuntime = {
    reducedMotion() {
      assert()
      return reduced()
    },
    onReducedMotion(listener) {
      assert()
      if (typeof listener !== 'function')
        throw new TypeError('Expected a reduced-motion listener.')
      listeners.set(listener, reduced())
      return () => listeners.delete(listener)
    },
    scope(setup) {
      assert()
      if (host.engine) return host.engine.scope(setup)
      if (setup !== undefined && typeof setup !== 'function')
        throw new TypeError('Expected scope setup.')
      const scope = createWebScope(runtime, host, owners, () => scopes.delete(scope))
      scopes.add(scope)
      try {
        const result: unknown = setup?.(scope)
        if (result && typeof (result as { then?: unknown }).then === 'function')
          throw new TypeError('Web motion setup must be synchronous.')
      } catch (error) {
        scope.dispose()
        throw error
      }
      return scope
    },
    animate(target: never, animation: never, options?: never) {
      assert()
      if (host.engine) return host.engine.animate(target, animation, options)
      if (isValue(target) || typeof animation === 'number' || Array.isArray(animation))
        return (
          state.share?.valuePlayer ?? needsEngine('Animating a motion value')
        ).animateValue(0, target, animation, options)
      return play(target, animation, options)
    },
    set(target: never, values: never) {
      assert()
      if (host.engine) return host.engine.set(target, values)
      if (isValue(target))
        return (state.share?.valuePlayer ?? needsEngine('Setting a motion value')).set(
          target,
          values,
        )
      return play(target, values as Values, { duration: 0 })
    },
    stop(target: never, properties?: never, options?: { layer?: string }) {
      assert()
      if (host.engine) return host.engine.stop(target, properties, options)
      if (isValue(target)) return state.share?.valuePlayer?.stop(target, properties)
      for (const element of targets(target))
        player.stopElement(element, (properties as string[] | undefined)?.flatMap(expand))
    },
    configure(config) {
      assert()
      Object.assign(state.settings, validate(config, state.settings))
      host.engine?.configure(config)
      changed()
    },
    definePreset(name, preset) {
      assert()
      if (typeof name !== 'string' || !name)
        throw new TypeError('A preset needs a nonempty name.')
      if (!preset || typeof preset !== 'object')
        throw new TypeError('Expected a preset definition.')
      const copy = structuredClone(preset)
      compile(copy.keyframes, copy.transition, presets)
      presets.set(name, copy)
      state.presets.set(name, copy)
      host.engine?.definePreset(name, preset)
    },
    refresh(target) {
      assert()
      if (host.engine) return host.engine.refresh(target)
      targets(target)
    },
    observeGeometry(target) {
      assert()
      if (host.engine) return host.engine.observeGeometry(target)
      targets(target)
      const surface = player.surfaceOf(target)
      const lease: { binding?: WebBinding } = {}
      const leases = (surface.leases ??= new Set())
      leases.add(lease)
      return {
        dispose() {
          if (!leases.delete(lease)) return
          if (
            !leases.size &&
            !surface.channels.size &&
            player.surfaces.get(target) === surface
          )
            player.release(target)
          lease.binding?.dispose()
        },
      }
    },
    release(target) {
      player.release(target)
      state.releases.forEach((release) => release(target))
      host.engine?.release(target)
    },
    dispose() {
      if (disposed) return
      for (const scope of [...scopes]) scope.dispose()
      // Unsubscribe controllers and bindings before disposing their sources.
      // A final source notification must not repaint a released inline style.
      for (const cleanup of [...state.cleanups].reverse()) cleanup()
      for (const element of [...player.surfaces.keys()]) player.release(element)
      host.engine?.dispose()
      disposed = true
      listeners.clear()
      view.cancelAnimationFrame(frame)
      query.removeEventListener('change', changed)
    },
  } as WebRuntime
  state.runtime = runtime
  attach(runtime, host)
  return runtime
}
