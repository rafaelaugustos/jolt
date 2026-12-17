import { angleDelta, contactGeometry, constrain } from '../core/gesture-math.js'
import type { SpringParams } from '../core/spring.js'
import type { WebAnimation } from './public.js'
import type { WebReadableValue } from './value.js'
import { finite } from './value.js'
import { assertDragSpace } from './geometry.js'
import {
  cleanupResources,
  gesturePointers,
  inputBlocked,
  inputChild,
  inputEvents,
  ownStyle,
  releasePointer,
  type InteractionHost,
  type WebInteraction,
  type Uses,
} from './interaction.js'
import { createGestureScroll, type WebGestureScrollOptions } from './gesture-scroll.js'
import type { wheelZoom } from './wheel-zoom.js'
import type { FrameTask } from './scheduler.js'
import { GestureArbiter, registerGestureEndpoints } from '../core/gesture-relations.js'
import { contactId, coordinateTouch, coordinatedCapture } from './gesture-coordination.js'

export interface WebGesturePosition {
  x: number
  y: number
  scale: number
  rotate: number
}
export interface WebGestureBounds {
  left?: number
  right?: number
  top?: number
  bottom?: number
}
export interface WebGestureEvent extends WebGesturePosition {
  velocityX: number
  velocityY: number
  /** Focal point in viewport CSS pixels. */
  clientX: number
  clientY: number
  contacts: number
}
export interface WebGesturesOptions {
  pan?:
    | boolean
    | {
        axis?: 'x' | 'y' | 'both'
        threshold?: number
        failOffset?: number
        /** Fraction of pan overshoot to retain before springing back. Default 0. */
        resistance?: number
        bounds?: WebGestureBounds | ((position: WebGesturePosition) => WebGestureBounds)
      }
  pinch?: boolean | { min?: number; max?: number }
  /** Zoom around the wheel location. 'ctrl' only consumes modified wheel input. */
  wheel?: boolean | 'ctrl'
  rotate?: boolean
  initial?: Partial<WebGesturePosition>
  spring?: SpringParams
  scroll?: WebGestureScrollOptions
  onContactStart?: (event: WebGestureEvent) => void
  onContactEnd?: (event: WebGestureEvent) => void
  onStart?: (event: WebGestureEvent) => void
  onMove?: (event: WebGestureEvent) => void
  onSettled?: (event: WebGestureEvent) => void
  onEnd?: (event: WebGestureEvent) => void
  onCancel?: (event: WebGestureEvent) => void
  onTap?: (event: WebGestureEvent) => void
  onDoubleTap?: (event: WebGestureEvent) => void
}
export interface WebGestures extends WebInteraction {
  readonly x: WebReadableValue
  readonly y: WebReadableValue
  readonly scale: WebReadableValue
  readonly rotate: WebReadableValue
  readonly position: WebGesturePosition
  readonly active: boolean
  readonly contacts: number
  settleTo(position: Partial<WebGesturePosition>): void
  jumpTo(position: Partial<WebGesturePosition>): void
  updateBounds(bounds: WebGestureBounds): void
}
const keys = ['x', 'y', 'scale', 'rotate'] as const
function readBounds(input: WebGestureBounds = {}) {
  for (const [key, value] of Object.entries(input)) {
    if (!['left', 'right', 'top', 'bottom'].includes(key))
      throw new TypeError('Unknown gesture bound.')
    finite(value, key)
  }
  const result = {
    left: input.left ?? -1e9,
    right: input.right ?? 1e9,
    top: input.top ?? -1e9,
    bottom: input.bottom ?? 1e9,
  }
  if (result.left > result.right || result.top > result.bottom)
    throw new RangeError('Gesture bounds must be ordered.')
  return result
}
const panPolicies = new WeakMap<WebGestures, () => boolean>()
/** A photo at minimum zoom can fail its pan while retaining pinch recognition. */
export function setGesturePanPolicy(controller: WebGestures, accepts: () => boolean) {
  panPolicies.set(controller, accepts)
}
export function createGestures(
  target: HTMLElement,
  options: WebGesturesOptions,
  host: Pick<
    InteractionHost,
    'scheduler' | 'after' | 'reduced' | 'onReduced' | 'register' | 'error' | 'animate'
  > &
    Uses<'motionValue'> & { wheelZoom?: typeof wheelZoom },
): WebGestures {
  if (!options || typeof options !== 'object')
    throw new TypeError('Expected gesture options.')
  const callbacks = [
    'onContactStart',
    'onContactEnd',
    'onStart',
    'onMove',
    'onEnd',
    'onCancel',
    'onTap',
    'onDoubleTap',
    'onSettled',
  ] as const
  for (const key of Object.keys(options))
    if (
      ![
        'pan',
        'pinch',
        'rotate',
        'initial',
        'spring',
        'scroll',
        'wheel',
        ...callbacks,
      ].includes(key)
    )
      throw new TypeError(`Unknown gesture option: ${key}.`)
  for (const key of callbacks)
    if (options[key] !== undefined && typeof options[key] !== 'function')
      throw new TypeError(`${key} must be a function.`)
  for (const key of ['pan', 'pinch'] as const)
    if (
      options[key] !== undefined &&
      typeof options[key] !== 'boolean' &&
      (!options[key] || typeof options[key] !== 'object')
    )
      throw new TypeError(`Invalid ${key} options.`)
  const pan = typeof options.pan === 'object' ? options.pan : {},
    pinch = typeof options.pinch === 'object' ? options.pinch : {}
  const resistance = pan.resistance ?? 0
  if (
    !Number.isFinite(resistance) ||
    resistance < 0 ||
    resistance > 1 ||
    (resistance && options.scroll)
  )
    throw new RangeError(
      'Pan resistance needs a fraction from 0 to 1 and no scroll handoff.',
    )
  if (
    options.wheel !== undefined &&
    options.wheel !== false &&
    ((options.wheel !== true && options.wheel !== 'ctrl') || !options.pinch)
  )
    throw new TypeError('Wheel zoom needs pinch and a boolean or ctrl wheel policy.')
  const axis = pan.axis ?? 'both',
    threshold = pan.threshold ?? 8,
    failOffset = pan.failOffset ?? 12
  const min = pinch.min ?? 0.25,
    max = pinch.max ?? 4
  if (
    !['x', 'y', 'both'].includes(axis) ||
    ![threshold, failOffset, min, max].every((v) => Number.isFinite(v) && v > 0) ||
    min > max
  )
    throw new RangeError('Invalid gesture thresholds, axis or scale bounds.')
  let bounds = readBounds(
    typeof pan.bounds === 'function'
      ? pan.bounds({ x: 0, y: 0, scale: 1, rotate: 0, ...options.initial })
      : pan.bounds,
  )
  const initial = { x: 0, y: 0, scale: 1, rotate: 0, ...options.initial }
  for (const key of keys) finite(initial[key], key)
  if (
    initial.x < bounds.left ||
    initial.x > bounds.right ||
    initial.y < bounds.top ||
    initial.y > bounds.bottom ||
    initial.scale < min ||
    initial.scale > max
  )
    throw new RangeError('Initial gesture position must be within bounds.')
  assertDragSpace(target, true, true)
  if (
    options.scroll &&
    (!options.pan ||
      axis === 'both' ||
      (options.scroll.axis ?? 'y') !== axis ||
      options.pinch ||
      options.rotate ||
      typeof pan.bounds === 'function' ||
      (axis === 'y'
        ? pan.bounds?.top === undefined || pan.bounds.bottom === undefined
        : pan.bounds?.left === undefined || pan.bounds.right === undefined))
  )
    throw new TypeError(
      'Scroll coordination needs a bounded single-axis pan without pinch or rotation.',
    )
  const scroll = options.scroll
    ? createGestureScroll(target, options.scroll, host)
    : undefined
  const values = {
    x: host.motionValue(initial.x),
    y: host.motionValue(initial.y),
    scale: host.motionValue(initial.scale),
    rotate: host.motionValue(initial.rotate),
  }
  const outputs = Object.fromEntries(
    keys.map((key) => [key, values[key].to([0, 1], [0, 1], { clamp: false })]),
  ) as Record<(typeof keys)[number], WebReadableValue>
  const events = inputEvents(target),
    document = target.ownerDocument
  const touch =
    options.pinch || options.rotate || axis === 'both'
      ? 'none'
      : axis === 'x'
        ? 'pan-y'
        : 'pan-x'
  const kinds = gesturePointers.get(options)
  const restoreTouch =
    kinds && !kinds.includes('touch') ? () => {} : ownStyle(target, 'touch-action', touch)
  const restoreSelect = ownStyle(target, 'user-select', 'none')
  const pointers = new Map<number, { x: number; y: number }>()
  const captures = new Map<number, () => void>()
  const peers = {
    pan: new GestureArbiter(
      () => cancel(),
      () => coordinateTouch(target),
    ),
    pinch: new GestureArbiter(
      () => cancel(),
      () => coordinateTouch(target),
    ),
    rotate: new GestureArbiter(
      () => cancel(),
      () => coordinateTouch(target),
    ),
    tap: new GestureArbiter(
      () => cancel(),
      () => coordinateTouch(target),
    ),
  }
  const destinations = new Map<(typeof keys)[number], number>()
  const animations = new Map<(typeof keys)[number], WebAnimation>()
  let disposed = false,
    paused = false,
    active = false,
    hadMultiple = false,
    rejected = false,
    suppressUntil = 0
  let base = initial,
    origin = contactGeometry([]),
    previous = origin,
    geometry = origin,
    rotation = 0
  let center = { x: 0, y: 0 },
    speed = { x: 0, y: 0 },
    samples: { x: number; y: number; time: number }[] = []
  let tapped: { event: WebGestureEvent; time: number } | undefined,
    cancelTap: (() => void) | undefined,
    downAt = 0
  const position = (): WebGesturePosition => ({
    x: values.x.get(),
    y: values.y.get(),
    scale: values.scale.get(),
    rotate: values.rotate.get(),
  })
  const event = (): WebGestureEvent => ({
    ...position(),
    velocityX: speed.x,
    velocityY: speed.y,
    clientX: geometry.x,
    clientY: geometry.y,
    contacts: pointers.size,
  })
  const notify = (name: (typeof callbacks)[number], data = event()) => {
    try {
      options[name]?.(data)
    } catch (error) {
      host.error(error)
    }
  }
  const stop = () => {
    for (const animation of animations.values()) animation.stop()
    animations.clear()
    destinations.clear()
    scroll?.stop()
  }
  const write = (next: Partial<WebGesturePosition>) => {
    for (const key of keys) if (next[key] !== undefined) values[key].set(next[key]!)
  }
  const clearTap = () => {
    cancelTap?.()
    cancelTap = undefined
    tapped = undefined
  }
  const allowed = () => !paused && !disposed && !inputBlocked(target, document)
  const refresh = () => {
    if (!target.isConnected || target.ownerDocument !== document) {
      handle.dispose()
      return
    }
    if (inputBlocked(target, document)) handle.cancel()
  }
  const velocity = (time: number) => {
    const first = samples[0],
      last = samples.at(-1)
    if (!first || !last || time - last.time > 80 || last.time - first.time < 8)
      return { x: 0, y: 0 }
    const seconds = (last.time - first.time) / 1000
    return {
      x: constrain((last.x - first.x) / seconds, -5000, 5000),
      y: constrain((last.y - first.y) / seconds, -5000, 5000),
    }
  }
  const sample = (time: number) => {
    const p = position(),
      last = samples.at(-1)
    if (last && time < last.time) return
    if (last?.time === time) samples.pop()
    samples.push({ x: scroll ? geometry.x : p.x, y: scroll ? geometry.y : p.y, time })
    while (samples.length > 2 && samples[1]!.time < time - 80) samples.shift()
    speed = velocity(time)
  }
  const rebase = () => {
    base = position()
    origin = previous = geometry = contactGeometry([...pointers.values()])
    rotation = 0
    const rect = target.getBoundingClientRect()
    center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    samples = []
    speed = { x: 0, y: 0 }
  }
  const resist = (value: number, min: number, max: number) => {
    const edge = constrain(value, min, max)
    if (!resistance || edge === value) return edge
    const delta = value - edge
    return edge + (delta * resistance) / (1 + Math.abs(delta) / 120)
  }
  const flush = () => {
    if (!pointers.size || rejected) return
    if (!allowed()) {
      cancel()
      return
    }
    try {
      assertDragSpace(target, true, true)
    } catch (error) {
      cancel()
      host.error(error)
      return
    }
    geometry = contactGeometry([...pointers.values()])
    const dx = geometry.x - origin.x,
      dy = geometry.y - origin.y
    if (!active) {
      if (
        pointers.size === 1 &&
        axis !== 'both' &&
        Math.abs(axis === 'x' ? dy : dx) > failOffset &&
        Math.abs(axis === 'x' ? dx : dy) < threshold
      ) {
        rejected = true
        clearTap()
        peers.pan.fail()
        return
      }
      if (
        (pointers.size > 1 && (options.pinch || options.rotate)) ||
        (options.pan &&
          Math.hypot(axis === 'y' ? 0 : dx, axis === 'x' ? 0 : dy) >= threshold)
      ) {
        const peer =
          pointers.size > 1 && options.pinch
            ? peers.pinch
            : pointers.size > 1 && options.rotate
              ? peers.rotate
              : peers.pan
        if (peer === peers.pan && panPolicies.get(handle)?.() === false) {
          peers.pan.fail()
          return
        }
        if (
          !peer.request(() => {
            if (!allowed() || !pointers.size) return
            active = true
            clearTap()
            notify('onStart')
            host.scheduler.add(task)
          })
        )
          return
        if (!allowed() || !pointers.size) return
      } else return
    }
    if (pointers.size > 1) {
      for (const peer of [
        ...(options.pinch ? [peers.pinch] : []),
        ...(options.rotate ? [peers.rotate] : []),
      ])
        if (!peer.request(() => {})) return
    }
    rotation += angleDelta(geometry.angle, previous.angle)
    const scale =
      options.pinch && pointers.size > 1 && origin.distance > 0.001
        ? constrain((base.scale * geometry.distance) / origin.distance, min, max)
        : base.scale
    const rotate =
      options.rotate && pointers.size > 1 ? base.rotate + rotation : base.rotate
    let x = base.x,
      y = base.y
    if (options.pan) {
      const ratio = scale / base.scale,
        angle = ((rotate - base.rotate) * Math.PI) / 180
      const px = origin.x - center.x - base.x,
        py = origin.y - center.y - base.y
      if (axis !== 'y')
        x = geometry.x - center.x - ratio * (px * Math.cos(angle) - py * Math.sin(angle))
      if (axis !== 'x')
        y = geometry.y - center.y - ratio * (px * Math.sin(angle) + py * Math.cos(angle))
    }
    if (scroll) {
      const axis = scroll.axis,
        delta = geometry[axis] - previous[axis]
      const next = scroll.consume(
        delta,
        values[axis].get(),
        axis === 'x' ? [bounds.left, bounds.right] : [bounds.top, bounds.bottom],
      )
      if (axis === 'x') x = next.panel
      else y = next.panel
    }
    if (typeof pan.bounds === 'function')
      bounds = readBounds(pan.bounds({ x, y, scale, rotate }))
    write({
      x: resist(x, bounds.left, bounds.right),
      y: resist(y, bounds.top, bounds.bottom),
      scale,
      rotate,
    })
    previous = geometry
    notify('onMove')
  }
  // Use the timestamp of the last input consumed by this frame.
  let latestTime = 0
  const task: FrameTask = {
    update() {
      flush()
      if (pointers.size) sample(latestTime)
    },
  }
  let tracking: ReturnType<typeof inputEvents> | undefined
  let endWheel: (() => void) | undefined
  const stopTracking = () => {
    tracking?.dispose()
    tracking = undefined
  }
  const cancel = () => {
    stopTracking()
    endWheel?.()
    endWheel = undefined
    const contact = pointers.size > 0,
      wasActive = active
    const ids = [...pointers.keys()]
    pointers.clear()
    active = false
    rejected = false
    host.scheduler.remove(task)
    stop()
    clearTap()
    for (const id of ids) {
      if (captures.has(id)) {
        captures.get(id)!()
        captures.delete(id)
      } else releasePointer(target, id)
    }
    for (const peer of Object.values(peers)) peer.fail()
    if (resistance && !disposed && (wasActive || contact)) {
      const { x, y } = position()
      write({
        x: constrain(x, bounds.left, bounds.right),
        y: constrain(y, bounds.top, bounds.bottom),
      })
    }
    if (wasActive) notify('onCancel')
    if (contact) notify('onContactEnd')
    samples = []
    speed = { x: 0, y: 0 }
  }
  events.on(
    target,
    'pointerdown',
    (e: PointerEvent) => {
      if (
        !allowed() ||
        e.defaultPrevented ||
        e.button !== 0 ||
        (kinds && !kinds.includes(e.pointerType)) ||
        inputChild(e, target) ||
        pointers.has(e.pointerId)
      )
        return
      if (pointers.size >= 2) return
      assertDragSpace(target, true, true)
      if (!pointers.size) {
        if (endWheel) cancel()
        if (!allowed()) return
        track()
        stop()
        active = false
        rejected = false
        hadMultiple = false
        downAt = e.timeStamp
        suppressUntil = 0
        const contact = contactId(e)
        for (const peer of Object.values(peers)) peer.begin(contact)
      } else {
        flush()
        if (!allowed() || !pointers.size) return
        hadMultiple = true
        clearTap()
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      rebase()
      sample(e.timeStamp)
      try {
        if (Object.values(peers).some((peer) => peer.coordinated))
          captures.set(e.pointerId, coordinatedCapture(document, e.pointerId))
        else target.setPointerCapture(e.pointerId)
      } catch (error) {
        cancel()
        host.error(error)
        return
      }
      if (pointers.size === 1) {
        scroll?.begin(e)
        // Mouse selection can auto-scroll a WebKit viewport against a held pan.
        if (scroll && e.pointerType === 'mouse' && e.cancelable) e.preventDefault()
        notify('onContactStart')
      }
    },
    false,
  )
  function track() {
    const live = (tracking = inputEvents(target))
    live.on(
      events.view,
      'pointermove',
      (e: PointerEvent) => {
        if (!pointers.has(e.pointerId)) return
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
          cancel()
          return
        }
        // flush computes geometry once from the latest contact positions.
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        latestTime = e.timeStamp
        host.scheduler.add(task)
      },
      true,
      true,
    )
    live.on(
      events.view,
      'pointerup',
      (e: PointerEvent) => {
        if (!pointers.has(e.pointerId)) return
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        flush()
        if (!pointers.has(e.pointerId)) return
        // A release can arrive before the scheduled frame. Include the pending
        // move, keeping its input time so a stationary hold still expires.
        if (latestTime > (samples.at(-1)?.time ?? Infinity)) sample(latestTime)
        speed = velocity(e.timeStamp)
        pointers.delete(e.pointerId)
        if (captures.has(e.pointerId)) {
          captures.get(e.pointerId)!()
          captures.delete(e.pointerId)
        } else releasePointer(target, e.pointerId)
        if (pointers.size) {
          rebase()
          return
        }
        stopTracking()
        host.scheduler.remove(task)
        const wasActive = active
        active = false
        for (const peer of [peers.pan, peers.pinch, peers.rotate]) peer.finish()
        if (wasActive) {
          peers.tap.fail()
          suppressUntil = events.view.performance.now() + 500
          if (scroll) {
            const axis = scroll.axis
            scroll.release(
              speed[axis],
              () => values[axis].get(),
              () =>
                axis === 'x' ? [bounds.left, bounds.right] : [bounds.top, bounds.bottom],
              (next) => values[axis].set(next),
            )
          }
          notify('onEnd')
          if (resistance && !disposed && !animations.size && !pointers.size) {
            const { x, y } = position()
            const limitX = constrain(x, bounds.left, bounds.right)
            const limitY = constrain(y, bounds.top, bounds.bottom)
            if (x !== limitX || y !== limitY) handle.settleTo({ x: limitX, y: limitY })
          }
        } else if (!hadMultiple && !rejected && e.timeStamp - downAt < 400) {
          const data = event(),
            now = host.scheduler.now()
          peers.tap.request(() => {
            if (options.onDoubleTap) {
              if (
                tapped &&
                now - tapped.time < 300 &&
                Math.hypot(
                  data.clientX - tapped.event.clientX,
                  data.clientY - tapped.event.clientY,
                ) < 24
              ) {
                clearTap()
                notify('onDoubleTap', data)
              } else {
                if (tapped) notify('onTap', tapped.event)
                clearTap()
                tapped = { event: data, time: now }
                cancelTap = host.after(300, () => {
                  const pending = tapped
                  clearTap()
                  if (pending && allowed()) notify('onTap', pending.event)
                })
              }
            } else notify('onTap', data)
            peers.tap.finish()
          })
        } else peers.tap.fail()
        notify('onContactEnd')
        samples = []
      },
      true,
      true,
    )
    for (const type of ['pointercancel', 'lostpointercapture'])
      live.on(
        events.view,
        type,
        (e: PointerEvent) => {
          if (
            pointers.has(e.pointerId) &&
            !(
              e.type === 'lostpointercapture' &&
              captures.has(e.pointerId) &&
              document.documentElement.hasPointerCapture(e.pointerId)
            )
          )
            cancel()
        },
        true,
        true,
      )
  }
  const unwatch = watchWindow(target, cancel)
  if (options.wheel)
    host.wheelZoom?.(
      events,
      target,
      options.wheel,
      min,
      max,
      options.pan ? axis : false,
      () => (!pointers.size && allowed() ? position() : undefined),
      (e, next) => {
        if (typeof pan.bounds === 'function') bounds = readBounds(pan.bounds(next))
        next.x = constrain(next.x, bounds.left, bounds.right)
        next.y = constrain(next.y, bounds.top, bounds.bottom)
        e.preventDefault()
        geometry = { ...geometry, x: e.clientX, y: e.clientY }
        if (!endWheel) {
          stop()
          clearTap()
          speed = { x: 0, y: 0 }
          active = true
          notify('onStart')
          if (!active || !allowed()) {
            active = false
            return
          }
        }
        endWheel?.()
        endWheel = host.after(120, () => {
          endWheel = undefined
          if (!allowed()) {
            cancel()
            return
          }
          active = false
          notify('onEnd')
        })
        write(next)
        notify('onMove')
      },
    )
  events.on(target, 'dragstart', (e) => e.preventDefault(), false)
  events.on(
    target,
    'click',
    (e: MouseEvent) => {
      if (e.detail > 0 && events.view.performance.now() < suppressUntil) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    false,
    true,
  )
  const validatePosition = (input: Partial<WebGesturePosition>) => {
    if (!input || typeof input !== 'object')
      throw new TypeError('Expected a gesture position.')
    for (const [key, value] of Object.entries(input)) {
      if (!keys.includes(key as (typeof keys)[number]))
        throw new TypeError('Unknown gesture channel.')
      finite(value, key)
    }
    const next = { ...position(), ...input }
    const range = typeof pan.bounds === 'function' ? readBounds(pan.bounds(next)) : bounds
    if (
      next.x < range.left ||
      next.x > range.right ||
      next.y < range.top ||
      next.y > range.bottom ||
      next.scale < min ||
      next.scale > max
    )
      throw new RangeError('Gesture position must be inside bounds.')
    bounds = range
    return next
  }
  const handle: WebGestures = {
    get position() {
      return position()
    },
    get active() {
      return active
    },
    get contacts() {
      return pointers.size
    },
    get paused() {
      return paused
    },
    get disposed() {
      return disposed
    },
    settleTo(input) {
      if (disposed) return
      const next = validatePosition(input),
        velocity = { ...speed }
      cancel()
      if (host.reduced()) {
        write(next)
        notify('onSettled')
        return
      }
      for (const key of keys)
        if (input[key] !== undefined) {
          const animation = host.animate(values[key], next[key], {
            type: 'spring',
            ...options.spring,
            velocity: key === 'x' ? velocity.x : key === 'y' ? velocity.y : 0,
          })
          destinations.set(key, next[key])
          animations.set(key, animation)
          if (paused) animation.pause()
          void animation.finished.then(() => {
            if (animations.get(key) === animation) {
              animations.delete(key)
              destinations.delete(key)
              if (!animations.size && !disposed) notify('onSettled')
            }
          })
        }
    },
    jumpTo(input) {
      if (disposed) return
      const next = validatePosition(input)
      stop()
      write(next)
      if (pointers.size) rebase()
    },
    updateBounds(input) {
      if (disposed) return
      bounds = readBounds(input)
      const p = position()
      write({
        x: constrain(p.x, bounds.left, bounds.right),
        y: constrain(p.y, bounds.top, bounds.bottom),
      })
      if (pointers.size) rebase()
    },
    cancel,
    pause() {
      if (disposed || paused) return
      if (pointers.size || endWheel) cancel()
      clearTap()
      scroll?.stop()
      paused = true
      for (const animation of animations.values()) animation.pause()
    },
    play() {
      if (disposed || !paused) return
      paused = false
      for (const animation of animations.values()) animation.play()
    },
    dispose() {
      if (disposed) return
      disposed = true
      cleanupResources([
        cancel,
        () => events.dispose(),
        unwatch,
        restoreTouch,
        restoreSelect,
        unregister,
        removePreference,
        unregisterPeers,
        ...Object.values(peers).map((peer) => () => peer.dispose()),
        ...Object.values(outputs).map((value) => () => value.dispose()),
        ...Object.values(values).map((value) => () => value.dispose()),
      ])
    },
    // Define accessors before the spread. V8 can otherwise cache the first
    // accessor closure (and its detached target) at the allocation site.
    ...outputs,
  }
  const removePreference = host.onReduced(() => {
    if (!host.reduced() || disposed) return
    const next = Object.fromEntries(destinations)
    stop()
    write(next)
    if (Object.keys(next).length) notify('onSettled')
  })
  const unregister = host.register(target, handle, refresh)
  const unregisterPeers = registerGestureEndpoints(handle, (kind = 'pan') => {
    if (
      kind === 'longPress' ||
      (kind === 'pan' && !options.pan) ||
      (kind === 'pinch' && !options.pinch) ||
      (kind === 'rotate' && !options.rotate) ||
      (kind === 'tap' && !options.onTap && !options.onDoubleTap)
    )
      throw new TypeError(`This controller does not enable ${kind}.`)
    return peers[kind]
  })
  return handle
}

// One lifecycle listener set per window, even when a list mounts many handles.
const windows = new WeakMap<Window, { end: Set<() => void>; dispose(): void }>()
function watchWindow(target: HTMLElement, end: () => void) {
  const view = target.ownerDocument.defaultView!
  let group = windows.get(view)
  if (!group) {
    const events = inputEvents(target)
    const listeners = new Set<() => void>()
    const cancel = () => {
      for (const stop of [...listeners]) stop()
    }
    events.on(view, 'blur', cancel)
    events.on(view, 'resize', cancel)
    events.on(view.document, 'visibilitychange', () => {
      if (view.document.hidden) cancel()
    })
    group = { end: listeners, dispose: events.dispose }
    windows.set(view, group)
  }
  group.end.add(end)
  return () => {
    group.end.delete(end)
    if (!group.end.size) {
      group.dispose()
      windows.delete(view)
    }
  }
}
