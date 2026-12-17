import { GestureArbiter, registerGestureEndpoints } from '../core/gesture-relations.js'
import { contactId, coordinateTouch, coordinatedCapture } from './gesture-coordination.js'
import { cancelPressContact } from './press.js'
import type { FrameScheduler, FrameTask } from './scheduler.js'
import { finite, type WebMotionValue } from './value.js'
import { DEFAULT_FRICTION } from '../core/decay.js'
import {
  PREDICTION_TIMEOUT,
  dragDestination,
  type DragCurve,
} from '../core/drag-physics.js'
import { resistDrag, resumeDrag } from '../core/drag-resistance.js'
import type { Plan } from './plan.js'
import type { PlaybackAnimation } from './types.js'
import type { SpringParams } from '../core/spring.js'
import { renderedAncestors } from './geometry.js'

export interface WebDragOptions {
  axis?: 'x' | 'y' | 'both'
  /** Bounds constrain direct dragging and snap destinations; springs may overshoot. */
  bounds?: { left?: number; right?: number; top?: number; bottom?: number }
  /** Per-axis snap positions; omitted axes return to the position at attachment. */
  snap?: readonly number[] | { x?: readonly number[]; y?: readonly number[] }
  spring?: SpringParams
  disabled?: boolean
  /** Existing spring-return behavior is retained; decay uses the native drag solver. */
  release?: 'spring' | 'decay'
  friction?: number
  rubberband?: boolean
  /** Drive a borrowed numeric value instead of the input element's translation. */
  value?: WebMotionValue
  /** Element inside the dragged element that alone starts the drag; it may be a button. */
  handle?: HTMLElement
  /** Admit button/link press descendants after movement slop; editable controls remain excluded. */
  dragFromPress?: boolean
  /**
   * Shows the element where the browser predicts the pointer is heading
   * (`getPredictedEvents()`), where available. Events, release velocity and snapping
   * keep using real pointer events. Defaults to false.
   */
  predict?: boolean
  onStart?: (event: WebDragEvent) => void
  onMove?: (event: WebDragEvent) => void
  onRelease?: (event: WebDragRelease) => void
  onCancel?: (event: WebDragEvent) => void
  onSettle?: (event: WebDragEvent) => void
}
export interface WebDragEvent {
  x: number
  y: number
  velocity: DragPoint
}
export interface WebDragRelease extends WebDragEvent {
  target: DragPoint
  animation: NonNullable<WebDrag['animation']>
}
export interface WebDrag {
  readonly dragging: boolean
  readonly settling: boolean
  readonly paused: boolean
  readonly disposed: boolean
  readonly position: DragPoint
  readonly animation?: PlaybackAnimation & { readonly ready: Promise<void> }
  update(state: { disabled: boolean }): void
  /** Freeze owned translation at the current input, with no snap. */
  cancel(): void
  pause(): void
  play(): void
  dispose(): void
}
export type DragPoint = { x: number; y: number }
export interface DragHost {
  scheduler: FrameScheduler
  error(error: unknown): void
  read(): DragPoint
  begin(contactTime: number, contact?: PointerEvent): void
  owns(): boolean
  write(point: DragPoint, velocity: DragPoint): void
  release(point: DragPoint, velocity: DragPoint): NonNullable<WebDrag['animation']>
  cancel(): void
  dispose(): void
  validate(): void
}
const clamp = (n: number, min = -Infinity, max = Infinity) =>
  Math.min(max, Math.max(min, n))

export function dragOptions(options: WebDragOptions) {
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected drag options.')
  for (const key of Object.keys(options))
    if (
      ![
        'axis',
        'bounds',
        'snap',
        'spring',
        'disabled',
        'release',
        'friction',
        'rubberband',
        'value',
        'handle',
        'dragFromPress',
        'predict',
        'onStart',
        'onMove',
        'onRelease',
        'onCancel',
        'onSettle',
      ].includes(key)
    )
      throw new TypeError(`Unsupported drag option: ${key}.`)
  const axis = options.axis ?? 'both'
  if (!['x', 'y', 'both'].includes(axis)) throw new TypeError('Invalid drag axis.')
  if (options.disabled !== undefined && typeof options.disabled !== 'boolean')
    throw new TypeError('disabled must be boolean.')
  if (options.dragFromPress !== undefined && typeof options.dragFromPress !== 'boolean')
    throw new TypeError('dragFromPress must be boolean.')
  if (options.predict !== undefined && typeof options.predict !== 'boolean')
    throw new TypeError('predict must be boolean.')
  if (options.release !== undefined && !['spring', 'decay'].includes(options.release))
    throw new TypeError('Invalid drag release mode.')
  const friction = options.friction ?? DEFAULT_FRICTION
  if (!Number.isFinite(friction) || friction <= 0 || friction >= 1)
    throw new RangeError('Drag friction must be between zero and one exclusively.')
  if (options.rubberband !== undefined && typeof options.rubberband !== 'boolean')
    throw new TypeError('rubberband must be boolean.')
  if (options.value && axis === 'both')
    throw new TypeError('A value drag requires one axis.')
  for (const name of ['onStart', 'onMove', 'onRelease', 'onCancel', 'onSettle'] as const)
    if (options[name] !== undefined && typeof options[name] !== 'function')
      throw new TypeError(`${name} must be a function.`)
  const bounds = { ...options.bounds }
  for (const [key, value] of Object.entries(bounds)) {
    if (!['left', 'right', 'top', 'bottom'].includes(key))
      throw new TypeError('Invalid drag bound.')
    finite(value, key)
  }
  if (
    (bounds.left ?? -Infinity) > (bounds.right ?? Infinity) ||
    (bounds.top ?? -Infinity) > (bounds.bottom ?? Infinity)
  )
    throw new RangeError('Drag bounds must be ordered.')
  const snap: { x?: readonly number[]; y?: readonly number[] } = {}
  const inputSnap = Array.isArray(options.snap)
    ? Object.fromEntries(
        (axis === 'both' ? ['x', 'y'] : [axis]).map((a) => [a, options.snap]),
      )
    : options.snap
  for (const [key, points] of Object.entries(inputSnap ?? {})) {
    if (!['x', 'y'].includes(key) || !Array.isArray(points) || !points.length)
      throw new TypeError('Snap needs nonempty x/y arrays.')
    if (axis !== 'both' && key !== axis)
      throw new TypeError('Snap positions must match the drag axis.')
    snap[key as 'x' | 'y'] = points.map((n) => finite(n, 'snap position'))
  }
  for (const key of ['x', 'y'] as const) {
    const min = bounds[key === 'x' ? 'left' : 'top'] ?? -Infinity
    const max = bounds[key === 'x' ? 'right' : 'bottom'] ?? Infinity
    if (snap[key]?.some((n) => n < min || n > max))
      throw new RangeError('Snap positions must be inside drag bounds.')
  }
  return { ...options, axis, bounds, snap, friction, spring: { ...options.spring } }
}

export function dragCurve(
  config: ReturnType<typeof dragOptions>,
  axis: 'x' | 'y',
  velocity: number,
): DragCurve {
  return {
    type: 'drag',
    velocity,
    friction: config.friction,
    bounds: [
      config.bounds[axis === 'x' ? 'left' : 'top'] ?? -Infinity,
      config.bounds[axis === 'x' ? 'right' : 'bottom'] ?? Infinity,
    ],
    snap: config.snap[axis],
    rubberband: config.rubberband ?? false,
  }
}
export function dragPlans(
  config: ReturnType<typeof dragOptions>,
  velocity: DragPoint,
): Plan[] {
  const axes: ('x' | 'y')[] = config.axis === 'both' ? ['x', 'y'] : [config.axis]
  return axes.map((property) => ({
    property,
    source: property,
    frames: [null, null],
    relative: false,
    transition: {
      curve: dragCurve(config, property, velocity[property]),
      delay: 0,
      repeat: 0,
      reverse: false,
    },
  }))
}

interface DragAdapter {
  shift(delta: DragPoint): void
  beforeRelease?: (moved: boolean) => void
}
const adapters = new WeakMap<WebDrag, DragAdapter>()
/** Internal adapter hook: offset an active contact without moving it under the pointer. */
export function shiftDrag(drag: WebDrag, delta: DragPoint) {
  adapters.get(drag)?.shift(delta)
}
/** Internal adapter hook: inspect the final input before release motion changes values. */
export function beforeDragRelease(drag: WebDrag, callback: (moved: boolean) => void) {
  const adapter = adapters.get(drag)
  if (adapter) adapter.beforeRelease = callback
}
const contains = (target: HTMLElement, handle: HTMLElement) => {
  for (const node of renderedAncestors(handle))
    if (node === target) return handle !== target
  return false
}

export function createDrag(target: HTMLElement, input: WebDragOptions, host: DragHost) {
  const options = dragOptions(input)
  const document = target.ownerDocument
  const view = document.defaultView! as Window & typeof globalThis
  const handle = options.handle ?? target
  if (
    options.handle !== undefined &&
    (!(handle instanceof view.HTMLElement) ||
      handle.ownerDocument !== document ||
      !contains(target, handle))
  )
    throw new TypeError('A drag handle must be an element inside the dragged element.')
  const abort = new view.AbortController()
  const originalTouch = handle.style.touchAction
  const touch = options.axis === 'x' ? 'pan-y' : options.axis === 'y' ? 'pan-x' : 'none'
  handle.style.touchAction = touch
  let pointer: number | undefined,
    disabled = options.disabled ?? false,
    disposed = false,
    paused = false,
    settling = false
  let start: DragPoint = { x: 0, y: 0 },
    origin = start,
    latest = start,
    ahead: DragPoint = { x: 0, y: 0 },
    aheadAt = 0
  let moved = false,
    suppressUntil = 0
  let samples: { x: number; y: number; time: number }[] = []
  let animation: WebDrag['animation']
  let admitted = false
  let fromPress = false,
    pressPath: Element[] = [],
    contactOrigin = origin
  let releaseShared: (() => void) | undefined
  const peer = new GestureArbiter(
    () => {
      // Preemption relinquishes this contact's movement before the winner starts.
      // Explicit cancel() retains its separate public freeze-at-current-position contract.
      if (pointer !== undefined && admitted && host.owns())
        host.write(contactOrigin, { x: 0, y: 0 })
      cancel()
    },
    () => coordinateTouch(target),
  )
  const initial = host.read()
  let resistance = { x: 200, y: 200 }
  const notify = (
    name: 'onStart' | 'onMove' | 'onCancel' | 'onSettle',
    speed = { x: 0, y: 0 },
    point: DragPoint = host.read(),
  ) => {
    try {
      options[name]?.({ ...point, velocity: speed })
    } catch (error) {
      host.error(error)
    }
  }
  const task: FrameTask = {
    read: () => {
      if (pointer !== undefined) {
        try {
          host.validate()
        } catch (error) {
          cancel()
          throw error
        }
      }
    },
    update: () => {
      if (pointer !== undefined) flush()
    },
  }
  const expiry: FrameTask = {
    update: () => {
      if (pointer === undefined || !admitted || (!ahead.x && !ahead.y)) return false
      if (view.performance.now() - aheadAt < PREDICTION_TIMEOUT) return true
      ahead = { x: 0, y: 0 }
      host.write(position(), velocity(samples.at(-1)?.time ?? 0))
      return false
    },
  }
  const blocked = (includePaused = true) => {
    if (
      disabled ||
      (includePaused && paused) ||
      disposed ||
      !target.isConnected ||
      target.ownerDocument !== document ||
      target.matches(':disabled') ||
      (handle !== target && (handle.matches(':disabled') || !contains(target, handle)))
    )
      return true
    for (const node of renderedAncestors(handle)) {
      if (
        node.hasAttribute('inert') ||
        node.getAttribute('aria-disabled') === 'true' ||
        node.getAttribute('aria-busy') === 'true'
      )
        return true
    }
    return false
  }
  const position = (offset?: DragPoint): DragPoint => {
    const axis = (key: 'x' | 'y') => {
      if ((key === 'x' && options.axis === 'y') || (key === 'y' && options.axis === 'x'))
        return origin[key]
      const value = origin[key] + latest[key] - start[key] + (offset?.[key] ?? 0)
      const bounds = dragCurve(options, key, 0).bounds
      return options.rubberband
        ? resistDrag(value, bounds, resistance[key])
        : clamp(value, ...bounds)
    }
    return { x: axis('x'), y: axis('y') }
  }
  let contactTime = 0
  const flush = () => {
    if (!admitted) {
      const dx = latest.x - start.x,
        dy = latest.y - start.y
      if (
        options.axis !== 'both' &&
        Math.abs(options.axis === 'x' ? dy : dx) > 12 &&
        Math.abs(options.axis === 'x' ? dx : dy) < 8
      ) {
        peer.fail()
        cancel()
        return
      }
      if (Math.hypot(options.axis === 'y' ? 0 : dx, options.axis === 'x' ? 0 : dy) < 8)
        return
      if (
        !peer.request(() => {
          admitted = true
          host.begin(contactTime)
          if (fromPress && pointer !== undefined) {
            if (peer.coordinated) releaseShared = coordinatedCapture(document, pointer)
            else handle.setPointerCapture(pointer)
            suppressUntil = Infinity
            for (const node of pressPath) cancelPressContact(node, pointer)
          }
          if (pointer === undefined) return
          notify('onStart')
          host.scheduler.add(task)
        })
      )
        return
      if (pointer === undefined) return
    }
    if (blocked() || !host.owns()) {
      cancel()
      return
    }
    const speed = velocity(samples.at(-1)?.time ?? 0)
    host.write(position(ahead), speed)
    notify('onMove', speed, position())
  }
  const releaseCapture = (id: number) => {
    if (releaseShared) {
      releaseShared()
      releaseShared = undefined
      return
    }
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
  }
  const stopRelease = () => {
    const current = animation
    animation = undefined
    settling = false
    current?.stop()
  }
  const cancel = () => {
    const wasSettling = settling
    stopRelease()
    if (pointer === undefined) {
      if (wasSettling) notify('onCancel')
      return
    }
    const id = pointer
    view.removeEventListener('pointerup', end, true)
    if (fromPress && admitted) suppressUntil = view.performance.now() + 500
    pointer = undefined
    admitted = false
    peer.fail()
    host.scheduler.remove(task)
    host.scheduler.remove(expiry)
    try {
      host.cancel()
    } finally {
      releaseCapture(id)
      samples = []
      pressPath = []
      notify('onCancel')
    }
  }
  const capture = (event: PointerEvent) => {
    latest = { x: event.clientX, y: event.clientY }
    moved ||= Math.hypot(latest.x - start.x, latest.y - start.y) > 3
    const p = position(),
      time = event.timeStamp
    const previous = samples.at(-1)
    if (!Number.isFinite(time) || (previous && time < previous.time)) return
    if (previous?.time === time) samples.pop()
    samples.push({ ...p, time })
    while (samples.length > 2 && samples[1]!.time < time - 80) samples.shift()
  }
  const velocity = (at: number) => {
    const first = samples[0],
      last = samples.at(-1)
    if (!first || !last || at - last.time > 80 || last.time - first.time < 8)
      return { x: 0, y: 0 }
    const dt = (last.time - first.time) / 1000
    return {
      x: clamp((last.x - first.x) / dt, -5000, 5000),
      y: clamp((last.y - first.y) / dt, -5000, 5000),
    }
  }
  const destination = (p: DragPoint, speed: DragPoint): DragPoint => {
    if (options.release === 'decay')
      return {
        x: dragDestination(p.x, dragCurve(options, 'x', speed.x)),
        y: dragDestination(p.y, dragCurve(options, 'y', speed.y)),
      }
    const snap = (axis: 'x' | 'y') => {
      const points = options.snap[axis] ?? [initial[axis]]
      const projected = p[axis] + speed[axis] * 0.15
      return points.reduce((best, n) =>
        Math.abs(n - projected) < Math.abs(best - projected) ? n : best,
      )
    }
    return {
      x: clamp(snap('x'), options.bounds.left, options.bounds.right),
      y: clamp(snap('y'), options.bounds.top, options.bounds.bottom),
    }
  }
  const listen = <E extends Event>(
    node: EventTarget,
    type: string,
    action: (event: E) => void,
    passive = true,
    captureEvent = false,
  ) =>
    node.addEventListener(type, action as EventListener, {
      signal: abort.signal,
      passive,
      capture: captureEvent,
    })
  listen(handle, 'pointerdown', (event: PointerEvent) => {
    if (
      disposed ||
      pointer !== undefined ||
      blocked() ||
      event.defaultPrevented ||
      !event.isPrimary ||
      event.button !== 0
    )
      return
    fromPress = false
    pressPath = []
    for (const node of event.composedPath()) {
      if (node === handle) break
      if (!(node instanceof view.Element)) continue
      if (node.matches('input, select, textarea, [contenteditable]')) return
      pressPath.push(node)
      if (node.matches('button, a[href], [role="button"]')) {
        if (
          !options.dragFromPress ||
          node.matches(':disabled') ||
          node.getAttribute('aria-disabled') === 'true'
        )
          return
        fromPress = true
      }
    }
    host.validate()
    origin = host.read()
    contactOrigin = { ...origin }
    stopRelease()
    if (options.rubberband)
      for (const axis of ['x', 'y'] as const) {
        const next = resumeDrag(
          origin[axis],
          dragCurve(options, axis, 0).bounds,
          Math.max(1, target[axis === 'x' ? 'clientWidth' : 'clientHeight']),
        )
        origin[axis] = next.origin
        resistance[axis] = next.length
      }
    contactTime = event.timeStamp
    start = latest = { x: event.clientX, y: event.clientY }
    ahead = { x: 0, y: 0 }
    admitted = !peer.coordinated && !fromPress
    // A slop- or relation-gated drag samples at its later admission, not at press time.
    if (admitted) host.begin(contactTime, event)
    pointer = event.pointerId
    // Register in pointerdown bubble order. A nested gesture may first cross
    // its threshold on pointerup and must be able to block this release.
    view.addEventListener('pointerup', end, { passive: true, capture: true })
    peer.begin(contactId(event))
    moved = false
    suppressUntil = 0
    samples = []
    capture(event)
    try {
      // Preserve the browser's native click target for a press that stays below slop.
      if (!fromPress) {
        if (peer.coordinated) releaseShared = coordinatedCapture(document, pointer)
        else handle.setPointerCapture(pointer)
      }
      if (admitted) notify('onStart')
    } catch (error) {
      cancel()
      throw error
    }
  })
  listen(
    view,
    'pointermove',
    (event: PointerEvent) => {
      if (event.pointerId !== pointer) return
      if (!(event.buttons & 1)) {
        cancel()
        return
      }
      for (const sample of event.getCoalescedEvents?.() ?? []) capture(sample)
      capture(event)
      const predicted = options.predict ? event.getPredictedEvents?.().at(-1) : undefined
      ahead = predicted
        ? { x: predicted.clientX - event.clientX, y: predicted.clientY - event.clientY }
        : { x: 0, y: 0 }
      aheadAt = view.performance.now()
      host.scheduler.add(task)
      if (ahead.x || ahead.y) host.scheduler.add(expiry)
    },
    true,
    true,
  )
  function end(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    view.removeEventListener('pointerup', end, true)
    const speed = velocity(event.timeStamp)
    capture(event)
    ahead = { x: 0, y: 0 }
    flush()
    if (pointer === undefined) return
    if (!admitted) {
      cancel()
      return
    }
    peer.finish()
    const hook = adapter.beforeRelease
    if (hook) {
      try {
        hook(moved)
      } catch (error) {
        host.error(error)
      }
      if (pointer === undefined) return
    }
    const p = position(),
      id = pointer
    pointer = undefined
    host.scheduler.remove(task)
    host.scheduler.remove(expiry)
    if (moved) {
      suppressUntil = view.performance.now() + 500
      const to = destination(p, speed)
      try {
        const current = (animation = host.release(to, speed))
        settling = true
        void current.finished.then((result) => {
          if (animation !== current || disposed) return
          settling = false
          notify(result ? 'onSettle' : 'onCancel')
        }, host.error)
        try {
          options.onRelease?.({ ...p, velocity: speed, target: to, animation: current })
        } catch (error) {
          host.error(error)
        }
      } finally {
        releaseCapture(id)
        samples = []
      }
    } else host.cancel()
    releaseCapture(id)
    samples = []
    pressPath = []
  }
  for (const type of ['pointercancel', 'lostpointercapture'])
    listen(
      view,
      type,
      (event: PointerEvent) => {
        if (
          event.pointerId === pointer &&
          !(
            event.type === 'lostpointercapture' &&
            (handle.hasPointerCapture(event.pointerId) ||
              (releaseShared &&
                document.documentElement.hasPointerCapture(event.pointerId)))
          )
        )
          cancel()
      },
      true,
      true,
    )
  listen(view, 'blur', cancel)
  listen(view, 'resize', cancel)
  listen(document, 'visibilitychange', () => {
    if (document.hidden) cancel()
  })
  // Only scrolling the source's coordinate system invalidates the contact.
  // An independent destination may scroll under a stationary pointer.
  const onScroll = (event: Event) => {
    const scroller = event.composedPath()[0]
    if (
      scroller === document ||
      scroller === view ||
      scroller === target ||
      (scroller instanceof view.HTMLElement && contains(scroller, target))
    )
      cancel()
  }
  listen(view, 'scroll', onScroll, true, true)
  let scrollRoot: Node | undefined
  const watchRoot = () => {
    const root = target.getRootNode()
    if (root === scrollRoot) return
    scrollRoot?.removeEventListener('scroll', onScroll, true)
    scrollRoot = root
    if (root !== document)
      root.addEventListener('scroll', onScroll, { capture: true, passive: true })
  }
  watchRoot()
  listen(
    handle,
    'dragstart',
    (event) => {
      if (pointer !== undefined) event.preventDefault()
    },
    false,
  )
  listen(
    handle,
    'click',
    (event: MouseEvent) => {
      if (event.detail > 0 && view.performance.now() < suppressUntil) {
        event.preventDefault()
        event.stopImmediatePropagation()
        suppressUntil = 0
      }
    },
    false,
    true,
  )
  const dispose = (stopAnimation = true) => {
    if (disposed) return
    if (!stopAnimation) animation = undefined
    cancel()
    peer.dispose()
    disposed = true
    abort.abort()
    host.scheduler.remove(task)
    host.scheduler.remove(expiry)
    scrollRoot?.removeEventListener('scroll', onScroll, true)
    scrollRoot = undefined
    if (stopAnimation && target.isConnected && target.ownerDocument === document)
      animation?.stop()
    if (handle.style.touchAction === touch) handle.style.touchAction = originalTouch
    host.dispose()
  }
  const adapter: DragAdapter = {
    shift: (delta) => shift(delta),
  }
  const shift = (delta: DragPoint) => {
    if (pointer === undefined || disposed) return
    const before = position()
    origin = { x: origin.x + delta.x, y: origin.y + delta.y }
    const after = position()
    contactOrigin = {
      x: contactOrigin.x + after.x - before.x,
      y: contactOrigin.y + after.y - before.y,
    }
    samples = samples.map((sample) => ({
      ...sample,
      x: sample.x + after.x - before.x,
      y: sample.y + after.y - before.y,
    }))
    host.write(after, velocity(samples.at(-1)?.time ?? 0))
  }
  const controller = {
    handle: {
      get dragging() {
        return pointer !== undefined && admitted
      },
      get settling() {
        return settling
      },
      get paused() {
        return paused
      },
      get disposed() {
        return disposed
      },
      get position() {
        return host.read()
      },
      pause() {
        if (disposed || paused) return
        if (pointer !== undefined) cancel()
        paused = true
        animation?.pause()
      },
      play() {
        if (disposed || !paused) return
        paused = false
        animation?.play()
      },
      get animation() {
        return animation
      },
      update(state: { disabled: boolean }) {
        if (disposed) throw new Error('The drag binding is disposed.')
        if (!state || typeof state.disabled !== 'boolean')
          throw new TypeError('disabled must be boolean.')
        disabled = state.disabled
        if (disabled) cancel()
      },
      cancel,
      dispose: () => dispose(),
    } satisfies WebDrag,
    refresh: () => {
      watchRoot()
      if (!target.isConnected || target.ownerDocument !== document) {
        dispose()
        return
      }
      if ((pointer !== undefined || settling) && blocked(false)) cancel()
      if (pointer !== undefined && !host.owns()) cancel()
    },
    detach: () => dispose(!!options.value),
  }
  registerGestureEndpoints(controller.handle, (kind = 'pan') => {
    if (kind !== 'pan') throw new TypeError('Drag exposes a pan recognizer.')
    return peer
  })
  adapters.set(controller.handle, adapter)
  return controller
}
