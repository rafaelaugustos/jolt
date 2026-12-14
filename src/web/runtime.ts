import { attach } from './context.js'
import type { ScrollSystem } from './features/scroll.js'
import type { ValueSystem } from './value-system.js'
import type { ValuePlayer } from './value-player.js'

import type { ListChanges } from '../core/list-changes.js'

import { limitRigTrack } from '../core/rig-limit.js'
import type { WebRig } from './rig.js'
import type { MotionBehaviors } from '../core/motion-behaviors.js'

import { compilePath, type PathProperty } from '../core/path-track.js'
import type { MotionPath } from '../core/svg-path.js'

import { animationHaptics } from './haptics.js'
import { resolveHaptic } from '../core/haptic.js'

import type { WebInteraction } from './interaction.js'
import type { StrokeSurface } from './stroke.js'
import type { WebItemsAnimation } from './items.js'
import type { WebMotionStates } from './motion-states.js'
import { ContextTimers } from './timers.js'
import { composePrepared, type TimelineAnimation } from '../core/sequence.js'
import type { WebStep, WebTimelineStep } from './sequence.js'
import { sequenceSteps } from './sequence-steps.js'

import {
  registerPlayback,
  playbackSource,
  type Animation as MotionAnimation,
} from '../core/playback.js'
import { setArrival, setArrivalTiming } from '../core/arrival.js'
import type { WebValueAnimationOptions } from './value-playback.js'
import type { createDrag } from './drag.js'
import { createWebScope, type WebMotionScope, type WebMotionResource } from './scope.js'
import type { WebPointerFollow } from './pointer.js'
import type { WebViewportEntrance } from './viewport.js'

import type { DiagnosticCollector, WebDiagnosticReason } from './diagnostics.js'
import type { WebSharedLayout } from './shared-layout.js'
import { createTrack, type Track } from '../core/track.js'

import { createOwnership } from '../core/ownership.js'
import { validateProgress } from '../core/playback.js'
import { presets as builtins } from '../core/presets.js'
import { compose, poseAt, formatPose, type Contribution, type Rest } from './compose.js'

import { FrameScheduler, type FrameTask } from './scheduler.js'

import { surfaceConflict, type StyleConflict } from './surface-conflict.js'
import type { ScrollValueNode, NativeScrollBinding, WebScrollLink } from './scroll.js'
import type { NumericValue, MotionInputNode, WebBinding, WebBindings } from './value.js'
import type { ValueShare } from './value-host.js'
import type { OwnedBinding } from './interaction.js'
import { cyclesFor, endless, flatten, sampled, span, type Point } from './curve.js'
import { prepare, type Plan } from './plan.js'
import { readProperty, resolveProperty } from './style.js'
import type { SizeOperation } from './size.js'
import type { LayoutOperation } from './layout.js'

import {
  coreProperty,
  expand,
  isColor,
  isRadius,
  isShadow,
  shadowProperties,
  isTransform,
  keyframeProperties,
  transformProperties,
  type KeyframeProperty,
} from './properties.js'
import type { createPress } from './press.js'
import {
  identity,
  keyOf,
  multiplicative,
  properties,
  type AnimateOptions,
  type Keyframes,
  type PlaybackAnimation,
  type Preset,
  type Property,
  type RuntimeOptions,
  type SpringName,
  type Values,
  type WebConfig,
} from './types.js'

type Realm = Window & typeof globalThis
type Control = { time: number; paused: boolean; pending?: boolean }
export interface Entry {
  property: Property
  layer?: string
  owner: Owner
  track: Track
  points: Point[]
  token?: symbol
  /** Owner time at which a running endless track needs its next cycles. */
  renew?: number
}
const LOOP_WINDOW = 30_000
// WebKit's cost of starting an effect grows with the square of its keyframes.
const LOOP_KEYFRAMES = 256
const clockTiming = (end: number) =>
  Number.isFinite(end)
    ? { duration: end, iterations: 1 }
    : { duration: 1000, iterations: Infinity }
export interface LiveEntry {
  layer?: string
  property: Property
  source: NumericValue
  cleanup?: () => void
}
export interface ValueEntry extends Entry {
  source: MotionInputNode
}
export interface ValueState {
  source: MotionInputNode
  entries: Map<string, ValueEntry>
  rests: Map<string, number>
  cancel(): void
}
export interface State {
  bindings: Map<string, LiveEntry>
  entries: Map<string, Entry>
  rest: Map<string, Rest>
}
export const clone = (state: State): State => ({
  bindings: new Map(state.bindings),
  entries: new Map(state.entries),
  rest: new Map(state.rest),
})
// Only a co-ownership guard is shared. Configuration, presets, clocks and tokens
// belong to each runtime; this weak registry cannot retain a document or target.
const owners = new WeakMap<HTMLElement, Surface>()

export class Surface {
  state: State
  effect?: globalThis.Animation
  disposed = false
  rebuilds = 0
  frameCount = 0
  path: 'finite' | 'scheduler' | 'scroll-timeline' = 'finite'
  private original: { transform: string; opacity: string }
  private written: { transform: string; opacity: string }
  private readonly paint = new Map<
    string,
    { original: string; priority: string; written: string }
  >()
  private className: string
  private origin: string
  private geometrySize: { width: string; height: string }
  baseline: string
  private geometryObserver?: ResizeObserver
  private geometryLeases = new Set<object>()
  get geometryObservers() {
    return this.geometryObserver ? 1 : 0
  }
  readonly task: FrameTask = {
    read: () => {
      try {
        this.assert()
      } catch (error) {
        this.runtime.release(this.target)
        throw error
      }
    },
    update: () =>
      !this.disposed &&
      [...this.state.entries.values()].some((e) => !e.owner.paused && !e.owner.pending),
    write: () => {
      if (!this.disposed && this.state.bindings.size && this.path !== 'scroll-timeline')
        this.render(this.runtime.now())
    },
  }
  rest(state = this.state): Rest[] {
    return [
      ...state.rest.values(),
      ...[...state.bindings.values()].map((e) => ({
        property: e.property,
        value: e.source.get(),
      })),
    ]
  }
  render(at: number) {
    this.write(
      formatPose(poseAt(this.snapshot(this.state, at), this.rest()), this.baseline),
    )
  }
  private write(style: {
    transform: string
    opacity: string
    paint?: Record<string, string>
  }) {
    this.target.style.transform = style.transform
    this.target.style.opacity = style.opacity
    this.written = {
      transform: this.target.style.transform,
      opacity: this.target.style.opacity,
    }
    for (const [name, value] of Object.entries(style.paint ?? {})) {
      let held = this.paint.get(name)
      if (!held) {
        held = {
          original: this.target.style.getPropertyValue(name),
          priority: this.target.style.getPropertyPriority(name),
          written: '',
        }
        this.paint.set(name, held)
      }
      this.target.style.setProperty(name, value)
      held.written = this.target.style.getPropertyValue(name)
    }
  }

  constructor(
    readonly runtime: WebRuntime,
    readonly target: HTMLElement,
  ) {
    if (owners.has(target))
      throw new Error('The target is already owned by another Web runtime.')
    const css = runtime.view.getComputedStyle(target)
    const baseline = new runtime.view.DOMMatrix(
      css.transform === 'none' ? undefined : css.transform,
    )
    if (!baseline.is2D)
      throw new TypeError('Web motion requires a static 2D CSS transform baseline.')
    if (['inline', 'none', 'contents'].includes(css.display))
      throw new TypeError('The motion surface must have a transformable box.')
    if ([css.translate, css.rotate, css.scale].some((v) => v !== 'none'))
      throw new TypeError('Individual CSS transforms must be none on a motion surface.')
    if (
      target.getAnimations().length ||
      css.transitionDuration.split(',').some((v) => parseFloat(v) > 0)
    )
      throw new TypeError(
        'Existing animations and transitions must be removed from the motion surface.',
      )
    if (['transform', 'opacity'].some((p) => target.style.getPropertyPriority(p)))
      throw new TypeError('Important inline motion styles are unsupported.')
    this.baseline = baseline.toString()
    this.origin = css.transformOrigin
    this.geometrySize = { width: css.width, height: css.height }
    this.className = target.className
    this.original = { transform: target.style.transform, opacity: target.style.opacity }
    this.written = { ...this.original }
    this.state = {
      bindings: new Map(),
      entries: new Map(),
      rest: new Map(
        transformProperties.map((property) => [
          keyOf(property),
          {
            property,
            value: property === 'opacity' ? Number(css.opacity) : identity(property),
          },
        ]),
      ),
    }
  }

  hasOnlyLayoutTransform(layer: string) {
    this.assert()
    const transform = (property: Property) =>
      isTransform(property) && property !== 'opacity'
    return (
      new this.runtime.view.DOMMatrix(this.baseline).isIdentity &&
      [...this.state.entries.values(), ...this.state.bindings.values()].every(
        (entry) => !transform(entry.property) || entry.layer === layer,
      ) &&
      [...this.state.rest].every(
        ([key, entry]) =>
          !transform(entry.property) ||
          key === keyOf(entry.property, layer) ||
          entry.value === identity(entry.property),
      )
    )
  }
  paintedLayoutTime(owner: Owner, layer: string, estimate: number, captured?: string) {
    // Browser transform interpolation can be more precise than its exposed timeline
    // tick. Match the two painted axes to the private FLIP track before pausing it.
    if (!this.hasOnlyLayoutTransform(layer)) return estimate
    const css = captured ?? this.runtime.view.getComputedStyle(this.target).transform
    const matrix = new this.runtime.view.DOMMatrix(css === 'none' ? undefined : css)
    const axes = (['x', 'y'] as const).flatMap((axis) => {
      const entry = this.state.entries.get(keyOf(axis, layer))
      return entry?.owner === owner
        ? [{ points: entry.points, painted: axis === 'x' ? matrix.e : matrix.f }]
        : []
    })
    const distance = (at: number) =>
      Math.hypot(...axes.map(({ points, painted }) => sampled(points, at) - painted))
    let best = estimate,
      error = distance(estimate)
    for (const { points, painted } of axes) {
      for (let i = 1; i < points.length; i++) {
        const from = points[i - 1]!,
          to = points[i]!
        const fraction = (painted - from.value) / (to.value - from.value)
        if (!(fraction >= 0 && fraction <= 1) || from.time === to.time) continue
        const at = from.time + fraction * (to.time - from.time)
        const next = distance(at)
        // Springs may visit the same point more than once. Prefer the nearest
        // timeline tick when the difference falls below CSS matrix precision.
        if (
          next < error - 0.00001 ||
          (Math.abs(next - error) <= 0.00001 &&
            Math.abs(at - estimate) < Math.abs(best - estimate))
        ) {
          best = at
          error = next
        }
      }
    }
    return best
  }
  assert(allowGeometry = false) {
    const { target, runtime } = this
    if (this.disposed || !target.isConnected || target.ownerDocument !== runtime.document)
      throw new Error('The motion surface is unavailable.')
    const css = runtime.view.getComputedStyle(target)
    // Border-width motion changes a content-box surface's used size and pivot.
    // That is our own geometry change, not an external transform mutation.
    const ownsGeometry =
      this.geometryLeases.size > 0 ||
      [...this.paint.keys()].some((name) => name.endsWith('-width'))
    const changes: StyleConflict[] = []
    const changed = (property: string, previous: string, current: string) => {
      if (previous !== current) changes.push({ property, previous, current })
    }
    changed('class', this.className, target.className)
    if (!allowGeometry && !ownsGeometry && css.transformOrigin !== this.origin) {
      changed('transform-origin', this.origin, css.transformOrigin)
      changed('width', this.geometrySize.width, css.width)
      changed('height', this.geometrySize.height, css.height)
    }
    for (const property of ['translate', 'rotate', 'scale'] as const)
      changed(property, 'none', css[property])
    const foreign = target
      .getAnimations()
      .filter((animation) => animation !== this.effect)
    if (foreign.length)
      changed(
        'animations',
        'none',
        foreign.map((animation) => animation.id || animation.constructor.name).join(', '),
      )
    for (const property of ['transform', 'opacity'] as const) {
      changed(property, this.written[property], target.style[property])
      changed(`${property} priority`, '', target.style.getPropertyPriority(property))
    }
    for (const [property, held] of this.paint) {
      changed(property, held.written, target.style.getPropertyValue(property))
      changed(`${property} priority`, '', target.style.getPropertyPriority(property))
    }
    if (changes.length) throw surfaceConflict(target, changes)
    if (ownsGeometry) {
      this.validateGeometry(css)
      // A live frame can run before ResizeObserver delivery. Accept only the
      // declared geometry change here; the other ownership guards still apply.
      this.origin = css.transformOrigin
      this.geometrySize = { width: css.width, height: css.height }
    }
    return css
  }

  private validateGeometry(css: CSSStyleDeclaration) {
    if (
      ['inline', 'none', 'contents'].includes(css.display) ||
      css.transitionDuration.split(',').some((v) => parseFloat(v) > 0) ||
      parseFloat(css.transformOrigin.split(' ')[2] ?? '0') !== 0
    )
      throw new TypeError(
        'Geometry refresh needs a transformable 2D box without CSS transitions.',
      )
  }
  refreshGeometry() {
    const css = this.assert(true)
    this.validateGeometry(css)
    // The browser applies the new pivot to the existing transform effect. Its
    // keyframes, logical values, velocity and animation clock need no rebuild.
    this.origin = css.transformOrigin
    this.geometrySize = { width: css.width, height: css.height }
  }
  observeGeometry(): WebBinding {
    this.refreshGeometry()
    const token = {}
    this.geometryLeases.add(token)
    if (!this.geometryObserver) {
      this.geometryObserver = new this.runtime.view.ResizeObserver(() => {
        if (this.disposed) return
        try {
          this.refreshGeometry()
        } catch (error) {
          this.runtime.release(this.target)
          this.runtime.view.reportError(error)
        }
      })
      this.geometryObserver.observe(this.target, { box: 'border-box' })
    }
    return {
      dispose: () => {
        if (this.geometryLeases.has(token) && !this.disposed && this.target.isConnected)
          this.origin = this.runtime.view.getComputedStyle(this.target).transformOrigin
        if (!this.geometryLeases.delete(token)) return
        if (!this.geometryLeases.size) {
          this.geometryObserver?.disconnect()
          this.geometryObserver = undefined
        }
      },
    }
  }

  snapshot(
    state: State,
    at: number,
    controls = new Map<Owner, Control>(),
  ): Contribution[] {
    return [...state.entries.values()].map((entry) => {
      const control = controls.get(entry.owner)
      return {
        property: entry.property,
        points: entry.points,
        time: control?.time ?? entry.owner.time(at),
        paused: control
          ? control.paused || !!control.pending
          : entry.owner.paused || entry.owner.pending,
      }
    })
  }

  prepare(state: State, at: number, controls: Map<Owner, Control>) {
    this.assert()
    if (state.bindings.size) {
      const current = formatPose(
        poseAt(this.snapshot(state, at, controls), this.rest(state)),
        this.baseline,
      )
      const nodes = [...state.bindings.values()].map((e) =>
        this.runtime.scrollOps?.binding(e.source, e.property),
      )
      const first = nodes[0]
      const Timeline = (
        this.runtime.view as unknown as {
          ScrollTimeline?: new (options: {
            source: Element
            axis: 'x' | 'y'
          }) => AnimationTimeline
        }
      ).ScrollTimeline
      if (
        Timeline &&
        this.runtime.view.CSS.supports('animation-range-start', '1px') &&
        first?.native &&
        nodes.every(
          (n) =>
            n?.native &&
            // Singular scale endpoints fail to interpolate on WebKit's scroll timeline.
            // Keep these mappings on the existing scheduler, including signed scales.
            !(
              n.property.startsWith('scale') && n.points.some((point) => point.value <= 0)
            ) &&
            n.scroll === first.scroll &&
            n.range[0] === first.range[0] &&
            n.range[1] === first.range[1],
        ) &&
        [...state.entries.values()].every((e) => {
          const c = controls.get(e.owner)
          return c ? c.paused || c.pending : e.owner.paused || e.owner.pending
        })
      ) {
        const values = nodes as NativeScrollBinding[]
        const rests = [
          ...state.rest.values(),
          ...values
            .filter((n) => n.spatiallyReduced)
            .map((n) => ({ property: n.property, value: n.get() })),
        ]
        const entries = [
          ...this.snapshot(state, at, controls),
          ...values
            .filter((n) => !n.spatiallyReduced)
            .map((n) => ({
              property: n.property,
              points: n.points,
              time: 0,
              paused: false,
            })),
        ]
        const compiled = compose(entries, rests, this.baseline, this.runtime.maxKeyframes)
        let animation: globalThis.Animation | undefined
        try {
          if (compiled.frames.length) {
            animation = new this.runtime.view.Animation(
              new this.runtime.view.KeyframeEffect(this.target, compiled.frames, {
                duration: 'auto',
                fill: 'both',
                easing: 'linear',
              }),
              new Timeline({ source: first.scroll.element, axis: first.scroll.axis }),
            )
            const ranged = animation as globalThis.Animation & {
              rangeStart: string
              rangeEnd: string
            }
            if (!('rangeStart' in animation))
              throw new Error('Animation ranges are unsupported.')
            ranged.rangeStart = `${first.range[0]}px`
            ranged.rangeEnd = `${first.range[1]}px`
            void animation.finished.catch(() => {})
          }
          return { ...compiled, ...current, animation, path: 'scroll-timeline' as const }
        } catch {
          animation?.cancel()
        }
      }
      return {
        ...current,
        duration: 0,
        frames: [] as Keyframe[],
        animation: undefined as globalThis.Animation | undefined,
        path: 'scheduler' as const,
      }
    }
    const result = compose(
      this.snapshot(state, at, controls),
      [...state.rest.values()],
      this.baseline,
      this.runtime.maxKeyframes,
      this.runtime.linearEasing,
    )
    const animation =
      result.duration > 0
        ? new this.runtime.view.Animation(
            new this.runtime.view.KeyframeEffect(this.target, result.frames, {
              duration: result.duration,
              fill: 'both',
              easing: 'linear',
            }),
            this.runtime.document.timeline,
          )
        : undefined
    if (animation) void animation.finished.catch(() => {})
    return { ...result, animation, path: 'finite' as const }
  }

  commit(state: State, prepared: ReturnType<Surface['prepare']>) {
    const previous = this.effect
    this.write(prepared)
    this.state = state
    this.effect = prepared.animation
    this.path = prepared.path
    this.frameCount = prepared.frames.length
    this.rebuilds++
    owners.set(this.target, this)
    previous?.cancel()
    if (this.effect && this.path !== 'scroll-timeline') {
      const animation = this.effect
      void animation.finished.then(
        () => {
          if (this.effect !== animation || this.disposed) return
          this.effect = undefined
          animation.cancel()
        },
        () => {},
      )
    }
  }

  restore() {
    this.disposed = true
    this.geometryObserver?.disconnect()
    this.geometryObserver = undefined
    this.geometryLeases.clear()
    this.effect?.cancel()
    this.effect = undefined
    for (const property of ['transform', 'opacity'] as const)
      if (
        this.target.style[property] === this.written[property] &&
        !this.target.style.getPropertyPriority(property)
      )
        this.target.style[property] = this.original[property]
    for (const [name, held] of this.paint)
      if (
        this.target.style.getPropertyValue(name) === held.written &&
        !this.target.style.getPropertyPriority(name)
      ) {
        if (held.original)
          this.target.style.setProperty(name, held.original, held.priority)
        else this.target.style.removeProperty(name)
      }
    this.paint.clear()
    this.runtime.scheduler.remove(this.task)
    for (const entry of this.state.bindings.values()) entry.cleanup?.()
    this.state.bindings.clear()
    this.state.entries.clear()
    this.state.rest.clear()
    if (owners.get(this.target) === this) owners.delete(this.target)
  }
}

export class Owner implements PlaybackAnimation {
  diagnosticReason?: WebDiagnosticReason
  readonly finished: Promise<boolean>
  readonly ready: Promise<void>
  readonly entries = new Set<Entry>()
  clock?: globalThis.Animation
  pending: boolean
  paused = false
  settled = false
  complete = true
  private held = 0
  private anchor: number
  private end: number
  private resolve!: (value: boolean) => void
  private resolveReady!: () => void
  private notify!: () => void
  private arrive!: () => void
  private arrived = false
  private cancelArrival?: () => void
  feedback?: ReturnType<typeof animationHaptics>

  constructor(
    private runtime: WebRuntime,
    readonly duration: number,
    at: number,
  ) {
    this.anchor = at
    this.end = duration
    this.pending = runtime.document.timeline.currentTime === null
    this.finished = new Promise((resolve) => {
      this.resolve = resolve
    })
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve
    })
    this.notify = registerPlayback(this, () => ({
      time: this.time(),
      duration: this.duration,
      paused: this.paused,
      ready: !this.pending,
      settled: this.settled,
      completed: this.complete && this.settled,
    }))
    setArrival(
      this,
      new Promise<void>((resolve) => {
        this.arrive = resolve
      }),
    )
    setArrivalTiming(this, {
      read: () => ({
        remaining: this.pending
          ? undefined
          : Math.max(0, this.arrivalTime() - this.time()),
        paused: this.paused,
        arrived: this.arrived,
      }),
      subscribe: (callback) => playbackSource(this).subscribe(callback),
    })
    runtime.rememberPlayback(this)
  }

  time(at?: number) {
    if (this.settled || this.pending || this.paused) return this.held
    at ??= this.runtime.now()
    // The default DocumentTimeline and performance clock share the document's
    // origin. Project its resolved start time to this command, rather than using
    // the previous rendering tick during a long input task (notably WebKit).
    const start =
      typeof this.clock?.startTime === 'number'
        ? this.clock.startTime
        : this.anchor - this.held
    return Math.max(0, Math.min(this.duration, at - start))
  }
  get progress() {
    if (!Number.isFinite(this.duration))
      throw new RangeError('Progress requires a finite animation.')
    return this.settled && this.complete
      ? 1
      : this.duration
        ? this.time() / this.duration
        : this.settled
          ? 1
          : 0
  }
  set progress(value: number) {
    validateProgress(value, this.duration)
    this.feedback?.seek(this.duration * value)
    if (!this.settled)
      this.runtime.control(this, {
        time: this.duration * value,
        paused: this.paused,
        pending: this.pending,
      })
  }
  pause() {
    if (!this.settled && !this.paused)
      this.runtime.control(this, {
        time: this.time(),
        paused: true,
        pending: this.pending,
      })
  }
  play() {
    if (!this.settled && this.paused)
      this.runtime.control(this, {
        time: this.held,
        paused: false,
        pending: this.pending,
      })
  }
  stop(properties?: readonly KeyframeProperty[], options?: { layer?: string }) {
    if (!this.settled) this.runtime.stopOwner(this, properties, options)
  }
  then<A = boolean, B = never>(
    onfulfilled?: ((value: boolean) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.finished.then(onfulfilled, onrejected)
  }

  prepare(control: Control, at: number) {
    if (!this.duration) return undefined
    const clock = new this.runtime.view.Animation(
      new this.runtime.view.KeyframeEffect(null, [], {
        ...clockTiming(this.end),
        fill: 'both',
      }),
      this.runtime.document.timeline,
    )
    void clock.finished.catch(() => {})
    try {
      if (control.paused || control.pending) {
        clock.pause()
        clock.currentTime = control.time
      } else {
        clock.play()
        clock.startTime = at - control.time
      }
    } catch (error) {
      clock.cancel()
      throw error
    }
    return clock
  }
  apply(control: Control, at: number, clock?: globalThis.Animation) {
    const previous = this.clock
    this.held = control.time
    this.anchor = at
    this.paused = control.paused
    this.pending = !!control.pending
    this.clock = clock
    previous?.cancel()
    this.watch()
    if (!this.pending) this.resolveReady()
    this.notify()
  }
  private arrivalTime() {
    return Math.max(0, ...[...this.entries].map((e) => e.track.arrival))
  }
  private scheduleArrival() {
    this.cancelArrival?.()
    this.cancelArrival = undefined
    if (this.arrived || this.settled || this.paused || this.pending) return
    const remaining = this.arrivalTime() - this.time()
    if (remaining <= 0) {
      this.arrived = true
      this.arrive()
      this.notify()
    } else if (Number.isFinite(remaining)) {
      const id = this.runtime.view.setTimeout(
        () => this.scheduleArrival(),
        Math.min(remaining, 2_147_483_647),
      )
      this.cancelArrival = () => this.runtime.view.clearTimeout(id)
    }
  }
  private watch() {
    if (this.clock)
      void this.clock.finished.then(
        () => {
          if (
            !this.settled &&
            !this.paused &&
            !this.pending &&
            this.clock?.playState === 'finished'
          )
            this.runtime.completeOwner(this)
        },
        () => {},
      )
  }
  refresh(at: number) {
    if (this.settled) return
    this.end = Math.max(0, ...[...this.entries].map((e) => e.track.end))
    this.notify()
    this.scheduleArrival()
    if (!this.entries.size) this.settle(this.complete, at)
    else {
      this.clock?.effect?.updateTiming(clockTiming(this.end))
      this.watch()
      if (!this.paused && !this.pending && this.time(at) >= this.end)
        queueMicrotask(() => {
          if (!this.settled && !this.paused && !this.pending && this.time() >= this.end)
            this.runtime.completeOwner(this)
        })
    }
  }
  settle(completed: boolean, at: number) {
    if (this.settled) return
    this.held = this.time(at)
    this.settled = true
    this.complete = completed
    this.clock?.cancel()
    this.clock = undefined
    this.entries.clear()
    this.cancelArrival?.()
    this.cancelArrival = undefined
    this.arrived = true
    this.arrive()
    this.notify()
    this.feedback = undefined
    this.resolveReady()
    this.resolve(completed)
    this.runtime.forget(this)
    // A retained terminal handle must not keep the document/context alive.
    this.runtime = undefined!
  }
}

/** Internal implementation. Package exports and framework adapters are separate work. */
export class WebRuntime {
  readonly sharedLayouts = new Map<HTMLElement, WebSharedLayout>()
  nextShared = 0
  diagnostic?: DiagnosticCollector
  readonly scopes = new Set<WebMotionScope>()
  readonly resourceOwners = new WeakMap<WebMotionResource, object>()
  readonly pointerFollowers = new Set<WebPointerFollow>()
  readonly renderActivities = new Set<RenderActivity>()
  readonly propertyResources = new Set<{ dispose(): void }>()
  readonly viewportEntrances = new Set<WebViewportEntrance>()
  readonly preferenceListeners = new Set<() => void>()
  readonly preferenceTask: FrameTask = { update: () => this.preferenceChanged() }
  readonly view: Realm
  readonly maxKeyframes: number
  /** Whether the browser parses CSS `linear()` easing, for springs as two keyframes. */
  readonly linearEasing: boolean
  settings: Required<WebConfig>
  readonly presets = new Map<string, Preset>()
  readonly surfaces = new Map<HTMLElement, Surface>()
  readonly animations = new Set<Owner>()
  readonly ownership = createOwnership<HTMLElement, string>()
  readonly observers = new Map<Node, MutationObserver>()
  readonly presses = new Map<HTMLElement, ReturnType<typeof createPress>>()
  readonly interactions = new Map<HTMLElement, Map<WebInteraction, () => void>>()
  readonly gestureInputs = new WeakMap<HTMLElement, WebInteraction>()
  readonly zoomInputs = new WeakMap<HTMLElement, WebInteraction>()
  readonly headerInputs = new WeakMap<HTMLElement, WebInteraction>()
  readonly reorderInputs = new WeakMap<HTMLElement, WebInteraction>()
  readonly drags = new Map<HTMLElement, ReturnType<typeof createDrag>>()
  readonly sizes = new Map<HTMLElement, SizeOperation>()
  readonly heldLayoutNodes = new WeakMap<HTMLElement, number>()
  readonly layouts = new Map<HTMLElement, LayoutOperation>()
  readonly contactTransforms = new WeakMap<PointerEvent, WeakMap<Owner, string>>()
  readonly captureLayoutContact = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return
    // A consumer can create its drag in target capture. Sample the hit branch before
    // those writes; the passive read never takes ownership of unclaimed contacts.
    let transforms: WeakMap<Owner, string> | undefined
    for (const node of event.composedPath()) {
      if (!(node instanceof this.view.HTMLElement)) continue
      const owner = this.layoutFor(node)?.translation(node)
      if (owner instanceof Owner && !owner.paused && !owner.settled) {
        transforms ??= new WeakMap()
        transforms.set(owner, this.view.getComputedStyle(node).transform)
      }
    }
    if (transforms) this.contactTransforms.set(event, transforms)
  }
  nextLayout = 0
  nextInteraction = 0
  readonly preference: MediaQueryList
  reported: boolean
  disposed = false
  pendingFrame?: FrameTask
  readonly scheduler: FrameScheduler
  readonly values: Set<NumericValue>
  readonly playbacks = new WeakSet<MotionAnimation>()
  readonly paths = new Map<SVGGeometryElement, StrokeSurface>()
  readonly listControllers = new Map<HTMLElement, ListChanges<unknown>>()
  readonly itemAnimations = new Set<WebItemsAnimation>()
  readonly behaviorControllers = new Set<MotionBehaviors>()
  readonly rigControllers = new Set<WebRig>()
  readonly stateControllers = new Set<WebMotionStates>()
  readonly groups = new Set<MotionAnimation>()
  readonly groupVisibility = new Set<() => void>()
  readonly timers: ContextTimers
  readonly valueTracks = new Set<ValueEntry>()
  readonly valueStates = new Map<MotionInputNode, ValueState>()
  valueOps?: ValueSystem
  valuePlayer?: ValuePlayer
  scrollOps?: ScrollSystem
  readonly valueTask: FrameTask = {
    update: () => {
      this.valueOps!.sampleValues(this)
      return [...this.valueTracks.values()].some(
        (e) =>
          e.source.observed && !e.owner.paused && !e.owner.pending && !e.owner.settled,
      )
    },
  }
  readonly scrollSources = new Set<ScrollValueNode>()
  readonly scrollLinks = new Map<HTMLElement, Set<WebScrollLink & { owns(): boolean }>>()
  readonly nodes: WeakMap<object, NumericValue>
  readonly visibility = () => {
    this.scheduler.hidden(this.document.hidden)
    this.timers.visibilityChanged()
    for (const change of this.groupVisibility) change()
    if (this.document.hidden) this.scheduleLoops()
    else this.renewLoops(true)
  }
  loopTimer?: () => void
  readonly report = (error: unknown) => this.view.reportError(error)

  constructor(
    readonly document: Document,
    options: RuntimeOptions = {},
    shared?: ValueShare,
  ) {
    attach(this, { engine: this })
    const view = document?.defaultView
    if (!view)
      throw new TypeError('A live document is required to create the Web runtime.')
    this.view = view as Realm
    this.scheduler =
      shared?.scheduler ??
      new FrameScheduler({
        now: () => this.now(),
        request: (callback) => this.view.requestAnimationFrame(callback),
        cancel: (id) => this.view.cancelAnimationFrame(id),
        error: this.report,
      })
    this.values = shared?.values ?? new Set()
    this.nodes = shared?.nodes ?? new WeakMap()
    this.valuePlayer = shared?.valuePlayer
    this.timers = new ContextTimers(
      this.view,
      () => this.scheduler.now(),
      () => this.document.hidden,
    )
    if (!this.view.Animation || !this.view.KeyframeEffect || !document.timeline)
      throw new Error('Web Animations API is required.')
    this.settings = this.validate(options, { timeScale: 1, reducedMotion: 'user' })
    this.maxKeyframes = options.maxKeyframes ?? 6001
    this.linearEasing = !!this.view.CSS?.supports?.(
      'animation-timing-function',
      'linear(0, 1)',
    )
    if (
      !Number.isSafeInteger(this.maxKeyframes) ||
      this.maxKeyframes < 2 ||
      this.maxKeyframes > 60001
    )
      throw new RangeError('maxKeyframes must be an integer from 2 to 60001.')
    this.preference = this.view.matchMedia('(prefers-reduced-motion: reduce)')
    this.reported = this.effective()
    this.preference.addEventListener('change', this.preferenceChanged)
    this.document.addEventListener('visibilitychange', this.visibility)
    this.visibility()
    for (const [name, preset] of Object.entries(builtins)) {
      if (
        Object.keys(preset.keyframes).every(
          (p) => p === 'scale' || properties.includes(p as Property),
        )
      )
        this.presets.set(name, this.copyPreset(preset as Preset))
    }
  }

  valueSystem() {
    const ops = this.valueOps ?? this.valuePlayer
    if (!ops)
      throw new TypeError('Expected a live mutable motion value owned by this runtime.')
    return ops as ValueSystem
  }

  /** The live input value behind a handle of this runtime. */
  mutable(target: object) {
    const node = this.nodes.get(target)
    if (!node || !('playback' in node) || node.disposed)
      throw new TypeError('Expected a live mutable motion value owned by this runtime.')
    return node as MotionInputNode
  }

  /** Bind values to base channels, or to a private layer's transform and opacity. */
  bindValues(target: HTMLElement, values: WebBindings, layer?: string): OwnedBinding {
    this.assert()
    this.targets(target)
    if (!values || typeof values !== 'object' || !Object.keys(values).length)
      throw new TypeError('bind() requires numeric motion values.')
    const surface = this.surfaces.get(target) ?? new Surface(this, target)
    const state = clone(surface.state)
    const added = new Map<string, LiveEntry>()
    for (const [name, value] of Object.entries(values)) {
      if (!keyframeProperties.includes(name as KeyframeProperty))
        throw new TypeError('Unsupported binding property.')
      const source = this.nodes.get(value)
      if (!source || source.disposed)
        throw new TypeError('Bindings require a live value from this runtime.')
      for (const property of expand(name as KeyframeProperty)) {
        if (name !== property && values[property]) continue
        if (name === 'borderRadius' && values[property.slice(0, -1) as KeyframeProperty])
          continue
        if (isColor(property) !== (source.kind === 'color'))
          throw new TypeError(
            'Color channels require a color mapping; numeric channels require numeric values.',
          )
        this.ensureRadius(state, surface, property)
        if (layer && !isTransform(property))
          throw new TypeError('Interaction layers require transform or opacity channels.')
        const key = keyOf(property, layer),
          entry = { property, source, layer }
        state.entries.delete(key)
        state.rest.delete(key)
        state.bindings.set(key, entry)
        added.set(key, entry)
      }
    }
    this.transaction(new Map([[surface, state]]), this.now())
    // Interaction consumers explicitly track changing image, row and header geometry.
    // Keep that lease active until their private contribution has been removed.
    const geometry = layer ? surface.observeGeometry() : undefined
    return {
      dispose: () => {
        try {
          this.unbindValues(surface, added)
        } finally {
          geometry?.dispose()
        }
      },
      owns: () =>
        !surface.disposed &&
        [...added].every(([key, entry]) => surface.state.bindings.get(key) === entry),
    }
  }

  /** Measure a surface again and prepare its playback from the current state. */
  rebuild(target: HTMLElement) {
    const surface = this.surfaces.get(target)
    if (!surface) return
    surface.refreshGeometry()
    this.transaction(new Map([[surface, clone(surface.state)]]), this.now())
  }

  unbindValues(surface: Surface, selected: ReadonlyMap<string, LiveEntry>) {
    if (surface.disposed) return
    if (this.unavailable(surface.target)) {
      this.release(surface.target)
      return
    }
    const state = clone(surface.state)
    for (const [key, entry] of selected)
      if (state.bindings.get(key) === entry) {
        state.bindings.delete(key)
        if (entry.layer) state.rest.delete(key)
        else this.rest(state, key, entry.property, entry.source.get())
      }
    if (state.bindings.size !== surface.state.bindings.size) {
      try {
        this.transaction(new Map([[surface, state]]), this.now())
      } catch (error) {
        this.release(surface.target)
        throw error
      }
    }
  }

  now() {
    return this.view.performance.now()
  }
  assert() {
    if (this.disposed) throw new Error('The Web runtime is disposed.')
  }
  effective() {
    return (
      this.settings.reducedMotion === 'always' ||
      (this.settings.reducedMotion === 'user' && this.preference.matches)
    )
  }
  reduced() {
    const reduced = this.effective()
    if (reduced !== this.reported) this.scheduler.add(this.preferenceTask)
    return reduced
  }
  reducedMotion() {
    this.assert()
    return this.reduced()
  }
  onReducedMotion(listener: (reduced: boolean) => void) {
    this.assert()
    if (typeof listener !== 'function')
      throw new TypeError('Expected a reduced-motion listener.')
    let previous = this.reduced()
    const changed = () => {
      const next = this.reduced()
      if (next === previous) return
      previous = next
      try {
        listener(next)
      } catch (error) {
        this.report(error)
      }
    }
    return this.watchPreference(changed)
  }
  validate(options: WebConfig, current: Required<WebConfig>): Required<WebConfig> {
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
  configure(options: WebConfig) {
    this.assert()
    this.settings = this.validate(options, this.settings)
    this.preferenceChanged()
  }
  scope(setup?: (scope: WebMotionScope) => void): WebMotionScope {
    this.assert()
    if (setup !== undefined && typeof setup !== 'function')
      throw new TypeError('Expected scope setup.')
    const scope = createWebScope(
      this,
      { engine: this },
      this.resourceOwners,
      () => this.scopes.delete(scope),
      (reason, resource) => {
        this.diagnostic?.record({
          reason,
          time: this.now(),
          scope: this.diagnostic.id(scope),
          owner: resource && this.diagnostic.id(resource),
        })
      },
    )
    this.scopes.add(scope)
    try {
      const result: unknown = setup?.(scope)
      if (result && typeof (result as { then?: unknown }).then === 'function')
        throw new TypeError('Web motion setup must be synchronous.')
    } catch (error) {
      try {
        scope.dispose()
      } catch (cleanup) {
        throw new AggregateError([error, cleanup], 'Web scope setup and cleanup failed.')
      }
      throw error
    }
    return scope
  }
  diagnosticEvent(
    reason: WebDiagnosticReason,
    owner?: object,
    target?: HTMLElement,
    property?: Property,
    layer?: string,
  ) {
    const diagnostic = this.diagnostic
    if (diagnostic)
      diagnostic.record({
        reason,
        time: this.now(),
        owner: owner && diagnostic.id(owner),
        target: target && diagnostic.id(target),
        property,
        layer,
      })
  }
  watchPreference = (listener: () => void) => {
    this.preferenceListeners.add(listener)
    return () => {
      this.preferenceListeners.delete(listener)
    }
  }
  copyPreset(preset: Preset): Preset {
    const copy = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(copy)
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)]))
          : v
    return copy(preset) as Preset
  }
  /** Validate keyframes and options the way `play()` prepares them, without playing. */
  check(animation: Keyframes | string, options?: AnimateOptions | SpringName) {
    prepare(animation, options, this.presets, 1)
  }
  definePreset(name: string, preset: Preset) {
    this.assert()
    if (!name || Object.hasOwn(builtins, name))
      throw new TypeError('A custom preset needs a new nonempty name.')
    const copied = this.copyPreset(preset)
    prepare(copied.keyframes, copied.transition, this.presets, 1, true)
    this.presets.set(name, copied)
  }

  targets(target: HTMLElement | readonly HTMLElement[]): HTMLElement[] {
    const result = Array.isArray(target) ? [...target] : [target as HTMLElement]
    if (new Set(result).size !== result.length)
      throw new TypeError('Duplicate animation targets are unsupported.')
    for (const element of result)
      if (
        !(element instanceof this.view.HTMLElement) ||
        element.ownerDocument !== this.document ||
        !element.isConnected
      )
        throw new TypeError(
          'Targets must be mounted HTML elements in this runtime document.',
        )
    return result
  }

  refresh(target: HTMLElement) {
    this.assert()
    this.targets(target)
    const surface = this.surfaces.get(target)
    if (!surface)
      throw new Error('Claim the motion surface before refreshing its geometry.')
    surface.refreshGeometry()
  }
  observeGeometry(target: HTMLElement): WebBinding {
    this.assert()
    this.targets(target)
    const surface = this.surfaces.get(target)
    if (!surface)
      throw new Error('Claim the motion surface before observing its geometry.')
    return surface.observeGeometry()
  }

  geometryLease(target: HTMLElement) {
    let surface = this.surfaces.get(target)
    if (!surface) {
      surface = new Surface(this, target)
      this.transaction(new Map([[surface, clone(surface.state)]]), this.now())
    }
    return surface.observeGeometry()
  }

  rememberPlayback(animation: MotionAnimation) {
    this.playbacks.add(animation)
  }

  animate(
    target: HTMLElement | readonly HTMLElement[] | import('./value.js').WebMotionValue,
    animation: Keyframes | string | number | readonly (number | null)[],
    options?: AnimateOptions | WebValueAnimationOptions | SpringName,
  ): PlaybackAnimation & { readonly ready: Promise<void> } {
    if (
      typeof animation === 'number' ||
      Array.isArray(animation) ||
      this.nodes.has(target)
    )
      return this.valueSystem().animateValue(
        this,
        target,
        animation as number | readonly (number | null)[],
        options,
      )
    return this.play(
      target as HTMLElement | readonly HTMLElement[],
      animation as Keyframes | string,
      options as AnimateOptions | SpringName,
      undefined,
      undefined,
      true,
    )
  }

  sequence(steps: readonly WebStep[]): MotionAnimation {
    return this.group(steps, false)
  }
  timeline(steps: readonly WebTimelineStep[]): TimelineAnimation {
    return this.group(steps, true) as TimelineAnimation
  }
  group(
    steps: readonly WebStep[] | readonly WebTimelineStep[],
    controlled: boolean,
  ): MotionAnimation {
    this.assert()
    const seeds = new Map<HTMLElement, Plan[]>(),
      claimed = new Map<HTMLElement, Set<Property>>()
    const prepared = sequenceSteps(steps, controlled, (input, animation, options) => {
      if (
        typeof animation === 'number' ||
        Array.isArray(animation) ||
        this.nodes.has(input as object)
      ) {
        if (!controlled)
          throw new TypeError(
            'Numeric tuple steps belong to timeline(); sequence can use a value factory.',
          )
        return this.valueSystem().valueStep(
          this,
          input as object,
          animation as number | readonly (number | null)[],
          options as WebValueAnimationOptions | SpringName,
        )
      }
      const targets = this.targets(input as HTMLElement | readonly HTMLElement[]),
        plans = prepare(
          animation as Keyframes | string,
          options as AnimateOptions | SpringName,
          this.presets,
          targets.length,
        )
      this.compileElements(targets, plans, this.now())
      for (let index = 0; index < targets.length; index++) {
        const target = targets[index]!,
          used = claimed.get(target) ?? new Set<Property>(),
          initial = seeds.get(target) ?? []
        for (const plan of plans[index]!) {
          const first = plan.frames[0]
          if (
            !used.has(plan.property) &&
            first !== null &&
            first !== undefined &&
            !plan.relative &&
            plan.layer === undefined
          )
            initial.push({
              ...plan,
              frames: [first, first],
              path: undefined,
              transition: {
                curve: {
                  type: 'tween',
                  duration: 0,
                  ease: [(t: number) => t],
                  times: undefined,
                },
                delay: 0,
                repeat: 0,
                reverse: false,
              },
            })
          used.add(plan.property)
        }
        claimed.set(target, used)
        seeds.set(target, initial)
      }
      return () => this.play(targets, {}, undefined, undefined, plans)
    })
    // Every descriptor is checked before applying any hidden starting state.
    for (const [target, plans] of seeds)
      if (plans.length) this.play(target, {}, undefined, undefined, [plans])
    const animation = composePrepared(prepared, controlled, {
      driver: {
        now: () => this.scheduler.now(),
        after: (ms, callback) => this.timers.after(ms, callback),
      },
      slowdown: 1 / this.settings.timeScale,
      active: () => !this.document.hidden,
      cancelled: () => this.disposed,
    })
    if (this.disposed) {
      animation.stop()
      return animation
    }
    this.groups.add(animation)
    this.rememberPlayback(animation)
    let held = false
    const visibility = () => {
      if (!controlled) return
      const handle = animation as TimelineAnimation
      if (this.document.hidden && !handle.paused) {
        held = true
        handle.pause()
      } else if (!this.document.hidden && held) {
        held = false
        handle.play()
      }
    }
    this.groupVisibility.add(visibility)
    visibility()
    const done = () => {
      this.groups.delete(animation)
      this.groupVisibility.delete(visibility)
    }
    void animation.finished.then(done, done)
    return animation
  }

  compileElements(targets: readonly HTMLElement[], plans: Plan[][], at: number) {
    const compiled: {
      surface: Surface
      plans: { plan: Plan; track: Track; points: Point[] }[]
    }[] = []
    for (let i = 0; i < targets.length; i++) {
      const element = targets[i]!
      const surface = this.surfaces.get(element) ?? new Surface(this, element)
      surface.assert()
      const paths = new Map<MotionPath, ReturnType<typeof compilePath>>()
      const tracks = plans[i]!.map((plan) => {
        const key = keyOf(plan.property, plan.layer),
          old = surface.state.entries.get(key)
        const time = old?.owner.time(at) ?? 0
        const from = old
          ? old.track.valueAt(time)
          : (surface.state.bindings.get(key)?.source.get() ??
            surface.state.rest.get(key)?.value ??
            (plan.layer === undefined
              ? readProperty(element, plan.property)
              : identity(plan.property)))
        const velocity = old
          ? !old.owner.paused && !old.owner.pending
            ? old.track.velocityAt(time)
            : 0
          : (surface.state.bindings.get(key)?.source.getVelocity() ?? 0)
        const values = plan.frames.map((input) => {
          const value =
            input === null
              ? null
              : resolveProperty(element, plan.property, plan.source, input)
          return value === null
            ? from
            : plan.relative && !isColor(plan.property)
              ? multiplicative(plan.property)
                ? from * value
                : from + value
              : value
        })
        if (plan.path && !paths.has(plan.path))
          paths.set(
            plan.path,
            compilePath(plan.path, plan.transition, {
              timeScale: this.settings.timeScale,
              reducedMotion: this.reduced(),
            }),
          )
        const track = plan.path
          ? paths.get(plan.path)!(plan.property as PathProperty, plan.relative ? from : 0)
          : createTrack(coreProperty(plan.property), values, plan.transition, velocity, {
              timeScale: this.settings.timeScale,
              reducedMotion: this.reduced(),
            })
        const bounded = limitRigTrack(track, plan.range)
        return {
          plan,
          track: bounded,
          points: endless(bounded) ? [] : flatten(bounded, this.maxKeyframes),
        }
      })
      compiled.push({ surface, plans: tracks })
    }
    return compiled
  }

  play(
    target: HTMLElement | readonly HTMLElement[],
    animation: Keyframes | string,
    options?: AnimateOptions | SpringName,
    privateLayer?: string,
    prepared?: Plan[][],
    loops = false,
  ): PlaybackAnimation & { readonly ready: Promise<void> } {
    this.assert()
    const targets = this.targets(target)
    const plans =
      prepared ?? prepare(animation, options, this.presets, targets.length, loops)
    if (privateLayer !== undefined)
      for (const tracks of plans) for (const plan of tracks) plan.layer = privateLayer
    const feedback = resolveHaptic(
      typeof options === 'object' && options.haptic !== undefined
        ? options.haptic
        : typeof animation === 'string'
          ? this.presets.get(animation)?.transition?.haptic
          : undefined,
    )
    const at = this.now(),
      pending = this.document.timeline.currentTime === null
    const compiled = this.compileElements(targets, plans, at)
    const owner = new Owner(
      this,
      Math.max(0, ...compiled.flatMap((c) => c.plans.map((p) => p.track.end))),
      at,
    )
    const proposals = new Map<Surface, State>()
    for (const { surface, plans: tracks } of compiled) {
      if (!tracks.length) continue
      const state = clone(surface.state)
      for (const { plan, track, points } of tracks) {
        this.ensureRadius(state, surface, plan.property)
        const key = keyOf(plan.property, plan.layer)
        state.entries.delete(key)
        state.bindings.delete(key)
        if (track.end === 0) this.rest(state, key, plan.property, track.to, plan.layer)
        else {
          state.rest.delete(key)
          state.entries.set(key, {
            owner,
            property: plan.property,
            layer: plan.layer,
            track,
            points,
          })
        }
      }
      proposals.set(surface, state)
    }
    this.transaction(
      proposals,
      at,
      new Map([[owner, { time: 0, paused: false, pending }]]),
    )
    owner.refresh(at)
    if (feedback && !privateLayer)
      owner.feedback = animationHaptics(
        owner,
        compiled.flatMap((c) => c.plans.map((p) => p.track)),
        feedback,
        {
          document: this.document,
          reduced: () => this.reduced(),
          after: (ms, action) => this.timers.after(ms, action),
          visibility: (callback) => {
            this.groupVisibility.add(callback)
            return () => this.groupVisibility.delete(callback)
          },
        },
        () =>
          owner.complete &&
          targets.every(
            (t) =>
              t.isConnected &&
              t.ownerDocument === this.document &&
              t.getClientRects().length > 0 &&
              !t.closest('[inert],[hidden]') &&
              this.view.getComputedStyle(t).visibility === 'visible',
          ),
      )
    return owner
  }

  set(
    target: HTMLElement | readonly HTMLElement[],
    values: Values,
  ): PlaybackAnimation & { readonly ready: Promise<void> }
  set(target: import('./value.js').WebMotionValue, value: number): void
  set(
    target: HTMLElement | readonly HTMLElement[] | import('./value.js').WebMotionValue,
    values: Values | number,
  ) {
    if (typeof values === 'number' || this.nodes.has(target)) {
      const source = this.mutable(target)
      if (typeof values !== 'number')
        throw new TypeError('Expected a finite numeric value.')
      source.set(values)
      return
    }
    if (
      !values ||
      typeof values !== 'object' ||
      Object.values(values).some((v) => typeof v !== 'number' && typeof v !== 'string')
    )
      throw new TypeError('set() requires one value per property.')
    return this.animate(target, values, { duration: 0 })
  }

  layoutFor(node: Element) {
    return node instanceof this.view.HTMLElement && node.parentElement
      ? this.layouts.get(node.parentElement)
      : undefined
  }

  rest(state: State, key: string, property: Property, value: number, layer?: string) {
    if (layer !== undefined && value === identity(property)) state.rest.delete(key)
    else state.rest.set(key, { property, value })
  }

  ensureRadius(state: State, surface: Surface, property: Property) {
    if (isShadow(property)) {
      for (const sibling of shadowProperties) {
        const key = keyOf(sibling)
        if (!state.rest.has(key) && !state.entries.has(key) && !state.bindings.has(key))
          state.rest.set(key, {
            property: sibling,
            value: readProperty(surface.target, sibling),
          })
      }
      return
    }
    if (!isRadius(property)) return
    const sibling =
      `${property.slice(0, -1)}${property.endsWith('X') ? 'Y' : 'X'}` as Property
    const key = keyOf(sibling)
    if (!state.rest.has(key) && !state.entries.has(key) && !state.bindings.has(key))
      state.rest.set(key, {
        property: sibling,
        value: readProperty(surface.target, sibling),
      })
  }

  transaction(
    proposals: Map<Surface, State>,
    at: number,
    controls = new Map<Owner, Control>(),
    removed = 'cancel' as 'cancel' | 'finish',
  ) {
    const prepared = new Map<Surface, ReturnType<Surface['prepare']>>()
    const clocks = new Map<Owner, globalThis.Animation | undefined>()
    try {
      for (const [surface, state] of proposals) {
        this.windowLoops(state, at, controls)
        prepared.set(surface, surface.prepare(state, at, controls))
      }
      // Construct and validate every effect before changing ownership or old playback.
      for (const data of prepared.values())
        if (data.animation) {
          data.animation.play()
          if (data.path !== 'scroll-timeline') data.animation.startTime = at
        }
      for (const [owner, control] of controls)
        clocks.set(owner, owner.prepare(control, at))
    } catch (error) {
      for (const data of prepared.values()) data.animation?.cancel()
      for (const clock of clocks.values()) clock?.cancel()
      for (const owner of controls.keys())
        if (!this.animations.has(owner)) owner.settle(false, at)
      throw error
    }
    for (const [owner, control] of controls) owner.apply(control, at, clocks.get(owner))
    const affected = new Set<Owner>(controls.keys())
    for (const [surface, state] of proposals) {
      for (const [key, previous] of surface.state.entries)
        if (state.entries.get(key) !== previous) {
          if (removed !== 'finish')
            previous.owner.diagnosticReason =
              state.entries.has(key) || state.bindings.has(key)
                ? 'interrupted'
                : 'stopped'
          this.diagnosticEvent(
            state.entries.has(key) || state.bindings.has(key)
              ? 'interrupted'
              : removed === 'finish'
                ? 'completed'
                : 'stopped',
            previous.owner,
            surface.target,
            previous.property,
            previous.layer,
          )
          previous.owner.entries.delete(previous)
          previous.owner.complete &&= removed === 'finish'
          affected.add(previous.owner)
          this.ownership.invalidate(surface.target, [key])
        }
      for (const [key, entry] of state.entries)
        if (surface.state.entries.get(key) !== entry) {
          this.diagnosticEvent(
            'claimed',
            entry.owner,
            surface.target,
            entry.property,
            entry.layer,
          )
          entry.token = this.ownership.claim(surface.target, key)
          entry.owner.entries.add(entry)
          affected.add(entry.owner)
        }
      for (const [key, previous] of surface.state.bindings)
        if (
          state.bindings.get(key) !== previous ||
          surface.path !== prepared.get(surface)!.path
        ) {
          previous.cleanup?.()
          if (state.bindings.get(key) !== previous)
            this.diagnosticEvent(
              state.entries.has(key) || state.bindings.has(key)
                ? 'interrupted'
                : 'released',
              previous.source,
              surface.target,
              previous.property,
            )
          if (!state.entries.has(key) && !state.bindings.has(key))
            this.ownership.invalidate(surface.target, [key])
        }
      for (const [key, entry] of state.bindings)
        if (
          surface.state.bindings.get(key) !== entry ||
          surface.path !== prepared.get(surface)!.path
        ) {
          if (surface.state.bindings.get(key) !== entry)
            this.ownership.claim(surface.target, key)
          if (surface.state.bindings.get(key) !== entry)
            this.diagnosticEvent('claimed', entry.source, surface.target, entry.property)
          const ending = () => this.unbindValues(surface, new Map([[key, entry]]))
          entry.cleanup =
            prepared.get(surface)!.path === 'scroll-timeline'
              ? entry.source.onDispose(ending)
              : entry.source.listen(() => this.scheduler.add(surface.task), ending)
        }
      surface.commit(state, prepared.get(surface)!)
      if (state.bindings.size && surface.path !== 'scroll-timeline')
        this.scheduler.add(surface.task)
      else this.scheduler.remove(surface.task)
      this.surfaces.set(surface.target, surface)
    }
    for (const owner of affected) {
      if (!owner.settled) this.animations.add(owner)
      owner.refresh(at)
    }
    this.observe()
    this.schedulePending()
    this.scheduleLoops()
    for (const drag of this.drags.values()) drag.refresh()
    for (const links of [...this.scrollLinks.values()])
      for (const link of [...links]) if (!link.owns()) link.dispose()
  }

  /** Give every endless track of a surface the cycles ahead of its clock that fit the budget. */
  windowLoops(state: State, at: number, controls: Map<Owner, Control>) {
    const running: [Entry, number][] = []
    let finite = 0
    for (const entry of state.entries.values()) {
      const control = controls.get(entry.owner)
      const held = control
        ? control.paused || !!control.pending
        : entry.owner.paused || entry.owner.pending
      if (!endless(entry.track)) {
        if (!held) finite += entry.points.length
        continue
      }
      const time = control?.time ?? entry.owner.time(at)
      if (held) {
        entry.points = span(entry.track, time, 0, this.maxKeyframes)
        entry.renew = undefined
      } else running.push([entry, time])
    }
    if (!running.length) return
    const room = Math.min(LOOP_KEYFRAMES, Math.max(0, (this.maxKeyframes >> 1) - finite))
    let length = LOOP_WINDOW
    while (
      length > 1 &&
      running.reduce(
        (sum, [entry, time]) =>
          sum + entry.track.times.length * cyclesFor(entry.track, time, length),
        0,
      ) > room
    )
      length /= 2
    for (const [entry, time] of running) {
      entry.points = span(entry.track, time, length, this.maxKeyframes)
      entry.renew = (time + entry.points.at(-1)!.time) / 2
    }
  }
  scheduleLoops() {
    this.loopTimer?.()
    this.loopTimer = undefined
    if (this.disposed) return
    const at = this.now()
    let wait = Infinity
    for (const surface of this.surfaces.values())
      for (const entry of surface.state.entries.values())
        if (entry.renew !== undefined) {
          wait = Math.min(wait, entry.renew - entry.owner.time(at))
          const effect = surface.effect
          if (
            this.document.hidden &&
            surface.path === 'finite' &&
            typeof effect?.startTime === 'number'
          ) {
            // A pending pause keeps advancing until the next frame; a seek completes it now.
            const time = at - effect.startTime
            effect.pause()
            effect.currentTime = time
          }
        }
    if (wait < Infinity && !this.document.hidden)
      this.loopTimer = this.timers.after(Math.max(0, wait), () => {
        this.loopTimer = undefined
        this.renewLoops()
      })
  }
  renewLoops(all = false) {
    if (this.disposed) return
    const at = this.now(),
      proposals = new Map<Surface, State>()
    for (const surface of this.surfaces.values())
      if (
        [...surface.state.entries.values()].some(
          (e) => e.renew !== undefined && (all || e.owner.time(at) >= e.renew - 1),
        )
      )
        proposals.set(surface, clone(surface.state))
    if (!proposals.size) {
      this.scheduleLoops()
      return
    }
    try {
      this.transaction(proposals, at)
    } catch {
      for (const surface of proposals.keys()) this.release(surface.target)
    }
  }

  control(owner: Owner, control: Control) {
    this.assert()
    const proposals = new Map<Surface, State>()
    for (const surface of this.surfaces.values())
      if ([...surface.state.entries.values()].some((e) => e.owner === owner))
        proposals.set(surface, clone(surface.state))
    this.transaction(proposals, this.now(), new Map([[owner, control]]))
    this.valueOps?.sampleValues(this)
    this.valueOps?.scheduleValues(this)
  }

  stopOwner(
    owner: Owner,
    selected?: readonly KeyframeProperty[],
    options?: { layer?: string },
  ) {
    owner.diagnosticReason = 'stopped'
    if (selected?.some((name) => !keyframeProperties.includes(name)))
      throw new TypeError('Unsupported property to stop.')
    const names = selected?.flatMap(expand)
    const matches = (entry: Entry) =>
      entry.owner === owner &&
      (!names || names.includes(entry.property)) &&
      (options?.layer === undefined || entry.layer === options.layer)
    for (const [target, surface] of this.surfaces)
      if ([...surface.state.entries.values()].some(matches) && this.unavailable(target))
        this.release(target)
    for (const entry of [...this.valueTracks.values()])
      if (matches(entry)) this.valueOps!.removeValue(this, entry, false)
    this.remove(matches, false)
  }
  completeOwner(owner: Owner) {
    if (owner.settled || owner.paused || owner.pending) return
    try {
      for (const entry of [...this.valueTracks.values()])
        if (entry.owner === owner) this.valueOps!.removeValue(this, entry, true)
      this.remove((entry) => entry.owner === owner, true)
    } catch {
      for (const [target, surface] of this.surfaces)
        if ([...surface.state.entries.values()].some((e) => e.owner === owner))
          this.release(target)
    }
  }

  stop(
    target: HTMLElement | readonly HTMLElement[] | import('./value.js').WebMotionValue,
    selected?: readonly KeyframeProperty[] | { layer?: string },
    options?: { layer?: string },
  ) {
    this.assert()
    if (
      this.nodes.has(target) ||
      (!Array.isArray(target) && !(target instanceof this.view.HTMLElement))
    ) {
      const source = this.mutable(target)
      if (Array.isArray(selected))
        throw new TypeError('Numeric values have named layers, not property keys.')
      ;(this.valueOps ?? this.valuePlayer)?.resetValue(
        this,
        source,
        (selected as { layer?: string } | undefined)?.layer,
      )
      return
    }
    if (selected !== undefined && !Array.isArray(selected))
      throw new TypeError('Expected property keys.')
    const targets = new Set(this.targets(target as HTMLElement | readonly HTMLElement[]))
    const names = (selected as readonly KeyframeProperty[] | undefined)?.flatMap(expand)
    if (names?.some((p) => !properties.includes(p as Property)))
      throw new TypeError('Unsupported property to stop.')
    for (const surface of this.surfaces.values())
      if (targets.has(surface.target) && options?.layer === undefined)
        this.unbindValues(
          surface,
          new Map(
            [...surface.state.bindings].filter(
              ([, entry]) => !names || names.includes(entry.property),
            ),
          ),
        )
    this.remove(
      (entry) =>
        (!names || names.includes(entry.property)) &&
        (options?.layer === undefined || entry.layer === options.layer),
      false,
      (surface) => targets.has(surface.target),
    )
  }

  remove(
    matches: (entry: Entry) => boolean,
    completed: boolean,
    includes = (_surface: Surface) => true,
  ) {
    const at = this.now(),
      proposals = new Map<Surface, State>()
    for (const surface of this.surfaces.values()) {
      if (!includes(surface)) continue
      const state = clone(surface.state)
      for (const [key, entry] of state.entries)
        if (matches(entry) && this.ownership.get(surface.target, key) === entry.token) {
          state.entries.delete(key)
          this.rest(
            state,
            key,
            entry.property,
            completed
              ? entry.track.to
              : sampled(entry.points, entry.owner.time(at), 'right', entry.property),
            entry.layer,
          )
          proposals.set(surface, state)
        }
    }
    this.transaction(proposals, at, new Map(), completed ? 'finish' : 'cancel')
  }

  preferenceChanged = () => {
    if (this.disposed) return
    this.scheduler.remove(this.preferenceTask)
    const reduced = this.effective()
    const changed = reduced !== this.reported
    this.reported = reduced
    // Resources can read MediaQueryList.matches before its change event, and a
    // change reverted before the next rendering update may dispatch no event at
    // all (Firefox). reduced() then schedules this pass for the next frame, and
    // listeners run even when the preference ends at the last reported value.
    for (const listener of [...this.preferenceListeners]) listener()
    if (!changed) return
    if (reduced) this.diagnosticEvent('reduced-motion')
    for (const value of this.values)
      (value as { preferenceChanged?(): void }).preferenceChanged?.()
    for (const size of this.sizes.values()) size.reduced()
    if (reduced) {
      try {
        this.remove(
          (entry) => entry.property !== 'opacity' && !isColor(entry.property),
          true,
        )
      } catch {
        for (const target of [...this.surfaces.keys()]) this.release(target)
      }
    }
    const scroll = new Map<Surface, State>()
    for (const surface of this.surfaces.values())
      if (
        [...surface.state.bindings.values()].some((e) => this.scrollOps?.linked(e.source))
      )
        scroll.set(surface, clone(surface.state))
    if (scroll.size) this.transaction(scroll, this.now())
  }

  schedulePending() {
    if (this.pendingFrame !== undefined || ![...this.animations].some((a) => a.pending))
      return
    const task: FrameTask = {
      update: () => {
        this.pendingFrame = undefined
        if (this.disposed) return
        if (this.document.timeline.currentTime === null) {
          this.schedulePending()
          return
        }
        const at = this.now(),
          controls = new Map<Owner, Control>()
        for (const owner of this.animations)
          if (owner.pending)
            controls.set(owner, {
              time: owner.time(at),
              paused: owner.paused,
              pending: false,
            })
        const proposals = new Map<Surface, State>()
        for (const surface of this.surfaces.values())
          if ([...surface.state.entries.values()].some((e) => controls.has(e.owner)))
            proposals.set(surface, clone(surface.state))
        try {
          this.transaction(proposals, at, controls)
        } catch {
          for (const surface of proposals.keys()) this.release(surface.target)
        }
      },
    }
    this.pendingFrame = task
    this.scheduler.add(task)
  }

  observe() {
    const roots = new Set<Node>()
    if (
      this.paths.size ||
      this.drags.size ||
      this.interactions.size ||
      this.surfaces.size ||
      this.scrollSources.size ||
      this.layouts.size ||
      this.sharedLayouts.size
    )
      roots.add(this.document)
    for (const target of this.interactions.keys()) roots.add(target.getRootNode())
    for (const target of this.drags.keys()) roots.add(target.getRootNode())
    for (const target of this.paths.keys()) roots.add(target.getRootNode())
    for (const source of this.scrollSources) roots.add(source.element.getRootNode())
    for (const surface of this.surfaces.values()) roots.add(surface.target.getRootNode())
    for (const [root, observer] of this.observers)
      if (!roots.has(root)) {
        observer.disconnect()
        this.observers.delete(root)
      }
    for (const root of roots)
      if (!this.observers.has(root)) {
        const observer = new this.view.MutationObserver(() => {
          for (const [target, drawing] of this.paths)
            if (!target.isConnected || target.ownerDocument !== this.document)
              drawing.dispose()
          for (const [container, shared] of this.sharedLayouts)
            if (!container.isConnected || container.ownerDocument !== this.document)
              shared.dispose()
          for (const [target, layout] of this.layouts)
            if (
              !target.isConnected ||
              target.ownerDocument !== this.document ||
              !target.getClientRects().length
            )
              layout.stop()
          for (const source of [...this.scrollSources])
            if (
              !source.element.isConnected ||
              source.element.ownerDocument !== this.document
            )
              source.dispose()
          for (const target of [...this.surfaces.keys()])
            if (this.unavailable(target)) this.release(target, true)
          for (const entries of [...this.interactions.values()])
            for (const refresh of [...entries.values()]) refresh()
          for (const press of this.presses.values()) press.refresh()
          for (const drag of this.drags.values()) drag.refresh()
          this.observe()
        })
        observer.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            'disabled',
            'aria-disabled',
            'aria-busy',
            'inert',
            'open',
            'hidden',
          ],
        })
        this.observers.set(root, observer)
      }
  }

  /**
   * Detached targets release, and so do mounted targets without a box, unless a
   * controller registered on the target keeps it and the target itself is still a box.
   */
  unavailable(target: HTMLElement) {
    return (
      !target.isConnected ||
      target.ownerDocument !== this.document ||
      (!target.getClientRects().length &&
        !(
          [...(this.interactions.get(target)?.keys() ?? [])].some((resource) =>
            resource.retainUnrendered?.(),
          ) && !/^(none|contents)$/.test(this.view.getComputedStyle(target).display)
        ))
    )
  }

  release(target: HTMLElement, detached = false) {
    const surface = this.surfaces.get(target)
    // Mark first: controller cleanup can dispose bound values and re-enter unbind.
    if (surface) surface.disposed = true
    for (const resource of [...(this.interactions.get(target)?.keys() ?? [])])
      if (!detached || !resource.retainDetached?.()) resource.dispose()
    if (this.surfaces.has(target)) this.diagnosticEvent('released', undefined, target)
    this.layouts.get(target)?.stop()
    this.layouts.delete(target)
    this.sizes.get(target)?.detach()
    this.sizes.delete(target)
    for (const link of [...(this.scrollLinks.get(target) ?? [])]) link.dispose()
    this.drags.get(target)?.detach()
    this.drags.delete(target)
    this.presses.get(target)?.detach()
    this.presses.delete(target)
    if (!surface) return
    const at = this.now(),
      affected = new Set<Owner>()
    for (const entry of surface.state.entries.values()) {
      entry.owner.diagnosticReason = 'released'
      entry.owner.entries.delete(entry)
      entry.owner.complete = false
      affected.add(entry.owner)
    }
    this.ownership.invalidate(target)
    surface.restore()
    this.surfaces.delete(target)
    for (const owner of affected) owner.refresh(at)
    this.observe()
    this.scheduleLoops()
  }

  forget(owner: Owner) {
    this.diagnosticEvent(
      owner.complete ? 'completed' : (owner.diagnosticReason ?? 'interrupted'),
      owner,
    )
    this.animations.delete(owner)
    if (this.pendingFrame !== undefined && ![...this.animations].some((a) => a.pending)) {
      this.scheduler.remove(this.pendingFrame)
      this.pendingFrame = undefined
    }
  }

  /** Internal diagnostics for conformance fixtures, not a frame subscription. */
  inspect(target: HTMLElement) {
    const surface = this.surfaces.get(target),
      at = this.now()
    return {
      scopes: this.scopes.size,
      paths: this.paths.size,
      itemAnimations: this.itemAnimations.size,
      groups: this.groups.size,
      timers: this.timers.size,
      sharedLayouts: this.sharedLayouts.size,
      pointerFollowers: this.pointerFollowers.size,
      viewportEntrances: this.viewportEntrances.size,
      preferenceListeners: this.preferenceListeners.size,
      drags: this.drags.size,
      targets: this.surfaces.size,
      values: this.values.size,
      interactions: [...this.interactions.values()].reduce(
        (sum, entries) => sum + entries.size,
        0,
      ),
      valueAnimations: this.valueTracks.size,
      valueTracks: [...this.valueTracks].map((e) => ({
        layer: e.layer,
        from: e.track.valueAt(0),
        initialVelocity: e.track.velocityAt(0),
        time: e.owner.time(at),
        duration: e.track.end,
      })),
      sizes: this.sizes.size,
      layouts: this.layouts.size,
      scrollSources: this.scrollSources.size,
      scheduler: {
        tasks: this.scheduler.size,
        pending: this.scheduler.pending,
        frames: this.scheduler.frames,
      },
      animations: this.animations.size,
      observers: this.observers.size,
      geometryObservers: [...this.surfaces.values()].reduce(
        (sum, s) => sum + s.geometryObservers,
        0,
      ),
      pendingFrame: this.pendingFrame !== undefined,
      ...(surface && {
        pose: poseAt(surface.snapshot(surface.state, at), surface.rest()),
        bindings: surface.state.bindings.size,
        execution: surface.path,
        effects: surface.target.getAnimations().length,
        keyframes: surface.frameCount,
        rebuilds: surface.rebuilds,
        tracks: [...surface.state.entries.values()].map((e) => ({
          property: e.property,
          layer: e.layer,
          time: e.owner.time(at),
          clockTime: e.owner.clock?.currentTime,
          startTime: e.owner.clock?.startTime,
          initialVelocity: e.track.velocityAt(0),
          from: e.track.values[0],
          position: e.track.valueAt(e.owner.time(at)),
          velocity:
            e.owner.paused || e.owner.pending ? 0 : e.track.velocityAt(e.owner.time(at)),
          duration: e.track.end,
          paused: e.owner.paused,
          pending: e.owner.pending,
        })),
      }),
    }
  }

  dispose() {
    for (const controller of [...this.listControllers.values()]) controller.dispose()
    if (this.disposed) return
    this.disposed = true
    const errors: unknown[] = []
    for (const resource of [
      ...this.behaviorControllers,
      ...this.rigControllers,
      ...this.scopes,
      ...[...this.interactions.values()].flatMap((entries) => [...entries.keys()]),
      ...[...this.drags.values()].map((drag) => drag.handle),
      ...this.stateControllers,
      ...this.itemAnimations,
      ...this.paths.values(),
      ...this.pointerFollowers,
      ...this.renderActivities,
      ...this.propertyResources,
      ...this.viewportEntrances,
      ...this.sharedLayouts.values(),
    ]) {
      try {
        resource.dispose()
      } catch (error) {
        errors.push(error)
      }
    }
    this.paths.clear()
    this.behaviorControllers.clear()
    this.rigControllers.clear()
    this.stateControllers.clear()
    this.itemAnimations.clear()
    this.scopes.clear()
    this.pointerFollowers.clear()
    this.renderActivities.clear()
    this.propertyResources.clear()
    this.viewportEntrances.clear()
    this.preferenceListeners.clear()
    this.preference.removeEventListener('change', this.preferenceChanged)
    this.document.removeEventListener('visibilitychange', this.visibility)
    for (const group of [...this.groups]) group.stop()
    this.groups.clear()
    this.groupVisibility.clear()
    this.timers.dispose()
    for (const layout of this.layouts.values()) layout.stop()
    for (const target of [...this.surfaces.keys()]) this.release(target)
    for (const observer of this.observers.values()) observer.disconnect()
    this.observers.clear()
    for (const value of [...this.values]) value.dispose()
    this.scheduler.dispose()
    this.pendingFrame = undefined
    this.presets.clear()
    this.diagnosticEvent('disposed')
    this.diagnostic?.end()
    if (errors.length) throw new AggregateError(errors, 'Web runtime cleanup failed.')
  }
}

export const createWebRuntime = (
  document: Document,
  options?: RuntimeOptions,
  shared?: ValueShare,
) => new WebRuntime(document, options, shared)
import type { RenderActivity } from '../core/render-activity.js'
