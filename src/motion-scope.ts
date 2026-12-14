import { Application } from '@nativescript/core'
import { renderActivity } from './render-activity.js'
import { pointerFollow } from './pointer.js'
import { animate, decay } from './animate.js'
import { press } from './press.js'
import { drag, type DragOptions, type DragValueOptions } from './drag.js'
import { dropZones } from './drop-zones.js'
import { gradient } from './gradient.js'
import { haptic, hapticBackend } from './haptics.js'
import { viewportEnter } from './viewport.js'
import { animateLayout, type LayoutOptions } from './layout.js'
import { animateSize, type SizeDimensions, type SizeOptions } from './size.js'
import type { SpringName } from './transition.js'
import { sequence, timeline } from './sequence.js'
import {
  motionStates,
  type MotionState,
  type MotionDefinitions,
  type MotionStates,
  type MotionStatesOptions,
} from './motion-states.js'
import type { PresetName } from './presets.js'
import type { AnimateOptions, Keyframes, Target } from './types.js'

/** A cleanup function or a handle owned exclusively by one scope. */
export type MotionResource = (() => void) | { stop(): void } | { dispose(): void }
type Controlled = {
  pause?: () => void
  play?: () => void
  readonly paused?: boolean
  readonly finished?: Promise<unknown>
  suspend?: () => void
  resume?: () => void
  readonly suspended?: boolean
}
interface Entry {
  resource?: MotionResource
  setup?: () => MotionResource
  resume: boolean
  retained?: boolean
}
const owners = new WeakMap<object, object>()

export interface MotionScope {
  readonly disposed: boolean
  /** True while manually suspended or while the application is suspended. */
  readonly suspended: boolean
  /** Owned handles/subscriptions, including suspended subscription factories. */
  readonly size: number
  renderActivity: typeof renderActivity
  pointerFollow: typeof pointerFollow
  /** Observes until reset or disposal; suspension settles running entrances. */
  viewportEnter: typeof viewportEnter
  /** Requests nothing and reports `blocked` while the scope is suspended. */
  haptic: typeof haptic
  animateLayout: typeof animateLayout
  animateSize: typeof animateSize
  animate: typeof animate
  decay: typeof decay
  sequence: typeof sequence
  timeline: typeof timeline
  press: typeof press
  drag: typeof drag
  dropZones: typeof dropZones
  /** Removed with the scope; suspension holds bindings until resume and stops concrete playback. */
  gradient: typeof gradient
  states<
    T extends Record<string, Target | null>,
    const S extends Record<string, MotionState<keyof T>>,
  >(
    targets: T,
    definitions: MotionDefinitions<T, S>,
    options?: Omit<MotionStatesOptions<Extract<keyof T, string>>, 'scope'>,
  ): MotionStates<Extract<keyof S, string>, Extract<keyof T, string>>
  /** Adopt an existing handle. Completed animations are released automatically. */
  add<T extends MotionResource>(resource: T): T
  /** Keep ownership until reset/disposal, including static resources and settled playback. */
  retain<T extends MotionResource>(resource: T): T
  /** Construct once and retain; disposes a newly created resource if adoption fails. */
  resource<T extends MotionResource>(setup: () => T): T
  /** Dispose one owned resource. Unowned resources are left alone. */
  release(resource: MotionResource): void
  /** Attach a subscription, detach on suspension, and recreate on resume. */
  use(setup: () => MotionResource): () => void
  /** Pause playable handles; cancel non-playable ones; detach subscriptions. */
  suspend(): void
  resume(): void
  /** Cancel all owned work without destroying the scope, e.g. when recycling a cell. */
  reset(): void
  dispose(): void
}

/** Framework-independent ownership with automatic app background suspension. */
export function motionScope(): MotionScope {
  const entries = new Set<Entry>()
  const adopted = new Map<MotionResource, Entry>()
  const identity = {}
  let disposed = false
  let suspended = false
  let manualSuspension = false
  let background = false
  let watching = false
  let clearing = false
  const assertAlive = () => {
    if (disposed) throw new Error('Motion scope is disposed.')
    if (clearing) throw new Error('Motion scope is resetting.')
  }
  const assertActive = () => {
    assertAlive()
    // A component may mount while the app is inactive. Adopt its work paused.
    if (manualSuspension)
      throw new Error('Motion scope is suspended; resume it before starting work.')
  }
  const validate = (resource: MotionResource) => {
    if (
      typeof resource !== 'function' &&
      (!resource ||
        (typeof (resource as { dispose?: unknown }).dispose !== 'function' &&
          typeof (resource as { stop?: unknown }).stop !== 'function'))
    )
      throw new TypeError(
        'A motion resource must be a cleanup function or expose stop()/dispose().',
      )
    const finished = (resource as Controlled).finished
    if (finished && typeof finished.then !== 'function')
      throw new TypeError('Resource finished must be a promise.')
    if (owners.has(resource) && owners.get(resource) !== identity)
      throw new Error('Motion resource already belongs to another scope.')
  }
  const forget = (entry: Entry) => {
    const resource = entry.resource
    if (resource) {
      owners.delete(resource)
      adopted.delete(resource)
      entry.resource = undefined
    }
    entry.resume = false
  }
  const disposeResource = (resource: MotionResource) => {
    if (typeof resource === 'function') resource()
    else if (typeof (resource as { dispose?: unknown }).dispose === 'function')
      (resource as { dispose(): void }).dispose()
    else (resource as { stop(): void }).stop()
  }
  const release = (entry: Entry) => {
    const resource = entry.resource
    forget(entry)
    if (!resource) return
    disposeResource(resource)
  }
  const unwatchIfEmpty = () => {
    if (!watching || entries.size) return
    Application.off(Application.suspendEvent, appSuspend)
    Application.off(Application.resumeEvent, appResume)
    watching = false
  }
  const remove = (entry: Entry) => {
    entries.delete(entry)
    unwatchIfEmpty()
    release(entry)
  }
  const attach = (entry: Entry, resource: MotionResource) => {
    validate(resource)
    if (adopted.has(resource))
      throw new Error('Subscription factory returned an already owned resource.')
    entry.resource = resource
    adopted.set(resource, entry)
    owners.set(resource, identity)
    const finished = (resource as Controlled).finished
    if (!entry.setup && !entry.retained && finished) {
      const settled = () => {
        if (entry.resource !== resource) return
        forget(entry)
        entries.delete(entry)
        unwatchIfEmpty()
      }
      void finished.then(settled, settled)
    }
  }
  const startSubscription = (entry: Entry) => {
    const resource = entry.setup!()
    validate(resource)
    // Setup may synchronously navigate away, suspend or remove its own scope.
    if (disposed || suspended || !entries.has(entry)) {
      if (!owners.has(resource)) disposeResource(resource)
      return
    }
    attach(entry, resource)
  }
  // One bad cleanup must not strand the other subscriptions.
  const visit = (action: (entry: Entry) => void) => {
    const errors: unknown[] = []
    for (const entry of [...entries]) {
      if (!entries.has(entry)) continue
      try {
        action(entry)
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length)
      throw new AggregateError(errors, 'Motion scope cleanup/lifecycle failed.')
  }
  const hold = (entry: Entry) => {
    if (entry.setup) {
      release(entry)
      return
    }
    const resource = entry.resource as Controlled | undefined
    if (
      entry.retained &&
      typeof resource?.suspend === 'function' &&
      typeof resource.resume === 'function'
    ) {
      entry.resume = resource.suspended !== true
      if (entry.resume) resource.suspend()
    } else if (
      typeof resource?.pause === 'function' &&
      typeof resource.play === 'function'
    ) {
      entry.resume = resource.paused !== true
      if (entry.resume) resource.pause()
    } else if (!entry.retained) remove(entry)
  }
  // App events and explicit/KeepAlive suspension must not clear each other.
  const synchronize = () => {
    const next = manualSuspension || (watching ? background : Application.suspended)
    if (disposed || suspended === next) return
    suspended = next
    if (suspended) visit(hold)
    else
      visit((entry) => {
        if (disposed || suspended) return
        if (entry.setup) startSubscription(entry)
        else if (entry.resume) {
          entry.resume = false
          const resource = entry.resource as Controlled
          if (
            entry.retained &&
            typeof resource.resume === 'function' &&
            typeof resource.suspend === 'function'
          )
            resource.resume()
          else resource.play?.()
        }
      })
  }
  const appSuspend = () => {
    background = true
    synchronize()
  }
  const appResume = () => {
    background = false
    synchronize()
  }
  // Pause before NativeScript unloads the background root; observe only while owned.
  const watch = () => {
    if (watching) return
    background = Application.suspended
    watching = true
    Application.on(Application.suspendEvent, appSuspend)
    Application.on(Application.resumeEvent, appResume)
    synchronize()
  }
  const startOwned = <T extends MotionResource>(factory: () => T): T => {
    assertActive()
    const resource = factory()
    try {
      return scope.add(resource)
    } catch (error) {
      if (!owners.has(resource)) disposeResource(resource)
      throw error
    }
  }
  const scope: MotionScope = {
    renderActivity: (adapter) => scope.resource(() => renderActivity(adapter)),
    pointerFollow: (target, options) =>
      scope.resource(() => pointerFollow(target, options)),
    viewportEnter: (targets, animation, options) =>
      scope.resource(() => viewportEnter(targets, animation, options)),
    haptic(style, options) {
      assertAlive()
      return scope.suspended
        ? { backend: hapticBackend(), status: 'blocked' }
        : haptic(style, options)
    },
    get disposed() {
      return disposed
    },
    get suspended() {
      return manualSuspension || (watching ? background : Application.suspended)
    },
    get size() {
      return entries.size
    },
    animateLayout(
      container: Target,
      changeOrOptions?: (() => void) | LayoutOptions | SpringName,
      options?: LayoutOptions | SpringName,
    ) {
      return startOwned(() =>
        typeof changeOrOptions === 'function'
          ? animateLayout(container, changeOrOptions, options)
          : animateLayout(container, changeOrOptions),
      )
    },
    animate: ((
      target: Target | readonly Target[],
      animation: Keyframes | PresetName,
      options?: AnimateOptions | SpringName,
    ) => startOwned(() => animate(target, animation, options))) as typeof animate,
    animateSize(
      target: Target,
      dimensions: SizeDimensions,
      changeOrOptions?: (() => void) | SizeOptions | SpringName,
      options?: SizeOptions | SpringName,
    ) {
      return startOwned(() =>
        typeof changeOrOptions === 'function'
          ? animateSize(target, dimensions, changeOrOptions, options)
          : animateSize(target, dimensions, changeOrOptions),
      )
    },
    decay(target, velocity, options) {
      return startOwned(() => decay(target, velocity, options))
    },
    timeline(steps) {
      return startOwned(() => timeline(steps))
    },
    sequence(steps) {
      return startOwned(() => sequence(steps))
    },
    press(target, pressed, options) {
      return scope.use(() => press(target, pressed, options))
    },
    drag(target: Target, options?: DragOptions | DragValueOptions) {
      return startOwned(() => drag(target, options as DragOptions))
    },
    dropZones(target, options) {
      return startOwned(() => dropZones(target, options))
    },
    gradient(target, options) {
      assertActive()
      const made = gradient(target, options)
      scope.add({
        get paused() {
          return made.suspended
        },
        pause: () => made.suspend(),
        play: () => made.resume(),
        dispose: () => made.remove(),
      })
      return made
    },
    states(targets, definitions, options) {
      return startOwned(() => motionStates(targets, definitions, options))
    },
    add(resource) {
      assertActive()
      validate(resource)
      if (adopted.has(resource)) return resource
      const entry: Entry = { resume: false }
      attach(entry, resource)
      watch()
      entries.add(entry)
      if (suspended) hold(entry)
      return resource
    },
    retain(resource) {
      assertAlive()
      validate(resource)
      const existing = adopted.get(resource)
      if (existing) {
        if (!existing.retained)
          throw new Error('Resource already adopted with a different lifetime.')
        return resource
      }
      const entry: Entry = { resume: false, retained: true }
      attach(entry, resource)
      try {
        watch()
        entries.add(entry)
        if (suspended) hold(entry)
      } catch (error) {
        remove(entry)
        throw error
      }
      return resource
    },
    resource(setup) {
      assertAlive()
      const made = setup()
      try {
        assertAlive()
        validate(made)
      } catch (error) {
        if (!owners.has(made)) disposeResource(made)
        throw error
      }
      return scope.retain(made)
    },
    release(resource) {
      const entry = adopted.get(resource)
      if (entry) remove(entry)
    },
    use(setup) {
      assertAlive()
      if (typeof setup !== 'function')
        throw new TypeError('Motion subscription needs a factory.')
      const entry: Entry = { setup, resume: false }
      watch()
      entries.add(entry)
      try {
        if (!suspended) startSubscription(entry)
      } catch (error) {
        remove(entry)
        throw error
      }
      return () => remove(entry)
    },
    suspend() {
      if (disposed) return
      manualSuspension = true
      synchronize()
    },
    resume() {
      if (disposed) return
      manualSuspension = false
      synchronize()
    },
    reset() {
      if (disposed || clearing) return
      clearing = true
      try {
        visit(remove)
      } finally {
        clearing = false
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      visit(remove)
    },
  }
  return scope
}
