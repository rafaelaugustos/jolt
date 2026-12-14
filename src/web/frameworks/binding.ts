import {
  createWebRuntime,
  presets,
  type WebRuntime,
  type WebAnimation,
  type WebPress,
  type WebPressOptions,
  type Keyframes,
  type Values,
  type AnimateOptions,
  type SpringName,
  type WebMotionScope,
  type WebMotionResource,
} from '../public.js'
import { observeConnection } from '../vue/attachment.js'
import { press } from '../entries/press.js'
import { springs } from '../../core/transition.js'
import { use } from '../engine.js'

export type AnimateValue =
  string | Keyframes | readonly [string | Keyframes, (AnimateOptions | SpringName)?]
export type PressValue = Values | readonly [Values, WebPressOptions?]
export type HoverValue = Values | readonly [Values, (AnimateOptions | SpringName)?]
export interface BindingOptions {
  /** Borrowed; never configured, released or disposed by a framework binding. */
  runtime?: WebRuntime
}

// Only live DOM bindings acquire a context. Imports and server renders do not.
// Sharing the context lets press compose with animate on the same element.
const contexts = new WeakMap<
  Document,
  { runtime: WebRuntime; users: number; targets: Map<HTMLElement, number> }
>()

/** Copy plain declarative input so in-place user changes are not mistaken for equality. */
function snapshot<T>(value: T, seen = new Set<object>()): T {
  if (!value || typeof value !== 'object') return value
  if (seen.has(value)) throw new TypeError('Motion definitions cannot contain cycles.')
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)
    throw new TypeError('Motion definitions require plain objects and arrays.')
  seen.add(value)
  const result = Array.isArray(value)
    ? value.map((item) => snapshot(item, seen))
    : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, snapshot(v, seen)]))
  seen.delete(value)
  return result as T
}
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  )
}

function owner(
  node: HTMLElement,
  options: BindingOptions,
  change: (connected: boolean) => void,
) {
  const document = node?.ownerDocument
  const view = document?.defaultView as (Window & typeof globalThis) | null
  if (!view || !(node instanceof view.HTMLElement))
    throw new TypeError('Web motion bindings require a DOM HTMLElement.')
  let entry = contexts.get(document)
  if (!options.runtime) {
    if (!entry) {
      entry = { runtime: createWebRuntime(document), users: 0, targets: new Map() }
      contexts.set(document, entry)
    }
    entry.users++
    entry.targets.set(node, (entry.targets.get(node) ?? 0) + 1)
  }
  const runtime = options.runtime ?? entry!.runtime
  const scope = runtime.scope()
  let disposed = false
  const connection = observeConnection(node, (connected) => {
    if (disposed) return
    if (node.ownerDocument !== document) {
      destroy()
      return
    }
    if (connected) scope.resume()
    change(connected)
    if (!connected) scope.suspend()
  })
  function destroy() {
    if (disposed) return
    disposed = true
    connection.dispose()
    try {
      scope.dispose()
    } finally {
      if (!options.runtime) {
        const count = entry!.targets.get(node)! - 1
        if (count) entry!.targets.set(node, count)
        else {
          entry!.targets.delete(node)
          runtime.release(node)
        }
        if (--entry!.users === 0) {
          contexts.delete(document)
          runtime.dispose()
        }
      }
    }
  }
  return {
    runtime,
    scope,
    destroy,
    get disposed() {
      return disposed
    },
  }
}

export type MotionSetup = (
  scope: WebMotionScope,
  node: HTMLElement,
  runtime: WebRuntime,
) => void | WebMotionResource

/** Transactional setup uses existing scope factories. Disconnect tears down and reconnect rebuilds it. */
export function motionBinding(
  node: HTMLElement,
  initial: MotionSetup,
  options: BindingOptions = {},
) {
  let setup = initial
  if (typeof setup !== 'function') throw new TypeError('Motion setup must be a function.')
  const binding = owner(node, options, () => {})
  let release: (() => void) | undefined
  function install(next: MotionSetup) {
    if (typeof next !== 'function')
      throw new TypeError('Motion setup must be a function.')
    // Scope.use owns transactional setup, resource adoption and reentrant cleanup.
    const nextRelease = binding.scope.use((scope) => next(scope, node, binding.runtime))
    release?.()
    release = nextRelease
    setup = next
  }
  try {
    if (!node.isConnected) binding.scope.suspend()
    install(setup)
  } catch (error) {
    binding.destroy()
    throw error
  }
  return {
    get disposed() {
      return binding.disposed
    },
    update(next: MotionSetup) {
      if (!binding.disposed && next !== setup) install(next)
    },
    destroy: binding.destroy,
  }
}

/** Framework-independent owner; detached nodes retain the latest declaration. */
export function animateBinding(
  node: HTMLElement,
  initial?: AnimateValue,
  options: BindingOptions = {},
) {
  let value = snapshot(initial),
    pending = true,
    manualPause = false
  let current: WebAnimation | undefined
  const binding = owner(node, options, (connected) => {
    if (connected) play()
    else {
      manualPause = current?.paused ?? false
      pending = true
    }
  })
  function play() {
    if (binding.disposed || !node.isConnected || !pending) return current
    if (value === undefined) {
      binding.scope.reset()
      current = undefined
    } else {
      const [frames, transition] = Array.isArray(value) ? value : [value, undefined]
      const next = binding.scope.animate(
        node,
        frames as string | Keyframes,
        transition as AnimateOptions | SpringName | undefined,
      )
      current = next
      if (manualPause) next.pause()
    }
    pending = false
    return current
  }
  try {
    play()
  } catch (error) {
    binding.destroy()
    throw error
  }
  return {
    get current() {
      return current
    },
    get disposed() {
      return binding.disposed
    },
    update(next?: AnimateValue, replay = false) {
      if (binding.disposed) return
      const copied = snapshot(next)
      if (!replay && same(value, copied)) return current
      const previous = value
      value = copied
      pending = true
      try {
        return play()
      } catch (error) {
        value = previous
        pending = false
        throw error
      }
    },
    destroy: binding.destroy,
  }
}

export function pressBinding(
  node: HTMLElement,
  initial?: PressValue,
  options: BindingOptions = {},
) {
  let value = snapshot(initial),
    current: WebPress | undefined
  const binding = owner(node, options, (connected) => {
    if (connected) {
      if (!current) play()
    } else {
      if (current) binding.scope.release(current)
      current = undefined
    }
  })
  function play() {
    if (binding.disposed || !node.isConnected) return
    const [values, settings] = Array.isArray(value) ? value : [value, undefined]
    pressing.set(node, {
      keys: Object.keys((values as Values | undefined) ?? { scale: 0.96 }).flatMap(
        (key) => (key === 'scale' ? ['scale', 'scaleX', 'scaleY'] : [key]),
      ),
      transition: (settings as WebPressOptions | undefined)?.transition,
    })
    // Validate/create the replacement before releasing working feedback.
    const next = binding.scope.retain(
      press(
        binding.runtime,
        node,
        values as Values | undefined,
        settings as WebPressOptions | undefined,
      ),
    )
    if (current) binding.scope.release(current)
    current = next
  }
  try {
    play()
  } catch (error) {
    binding.destroy()
    throw error
  }
  return {
    get disposed() {
      return binding.disposed
    },
    update(next?: PressValue) {
      if (binding.disposed) return
      const copied = snapshot(next)
      if (same(value, copied)) return
      const previous = value
      value = copied
      try {
        play()
      } catch (error) {
        value = previous
        throw error
      }
    },
    destroy: binding.destroy,
  }
}

const layered = new Set([
  'x',
  'y',
  'rotate',
  'rotateX',
  'rotateY',
  'scale',
  'scaleX',
  'scaleY',
  'opacity',
])
const pressing = new WeakMap<
  HTMLElement,
  { keys: string[]; transition?: AnimateOptions | SpringName }
>()
let hovers = 0

function transitionOf(
  transition: AnimateOptions | SpringName,
  layer?: string,
): AnimateOptions {
  const resolved =
    typeof transition === 'string' ? { ...springs[transition] } : { ...transition }
  if (typeof transition === 'string' && !Object.hasOwn(springs, transition))
    throw new TypeError(`Unknown spring "${transition}".`)
  return layer ? { ...resolved, layer } : resolved
}

/**
 * Values while a mouse or pen hovers the element, as compiled `:hover` CSS applies them.
 * Transforms and opacity go on their own layer, so they combine with entrances; press
 * feedback on the same element takes over the properties it sets while pressed.
 */
export function hoverBinding(
  node: HTMLElement,
  initial?: HoverValue,
  options: BindingOptions = {},
) {
  let value = snapshot(initial)
  const setup = (): MotionSetup => (scope, element) => {
    if (value === undefined) return
    const [values, transition = 'snappy'] = (Array.isArray(value) ? value : [value]) as [
      Values,
      (AnimateOptions | SpringName)?,
    ]
    if (
      !values ||
      typeof values !== 'object' ||
      Array.isArray(values) ||
      !Object.keys(values).length
    )
      throw new TypeError('Hover requires values.')
    const layer = `jolt:hover:${++hovers}`
    const own: Values = {},
      base: Values = {}
    for (const [key, setting] of Object.entries(values) as [
      keyof Values,
      number | string,
    ][])
      (layered.has(key) && typeof setting === 'number' ? own : base)[key] = setting
    const view = element.ownerDocument.defaultView!
    const capable = view.matchMedia?.('(hover: hover)')
    const neutral = (keys: string[]) =>
      Object.fromEntries(
        keys.map((key) => [key, key === 'opacity' || key.startsWith('scale') ? 1 : 0]),
      ) as Keyframes
    const onLayer = (frames: Keyframes, options: AnimateOptions) =>
      use(scope, (engine) => engine.animate(element, frames, options))
    let rest: Keyframes | undefined
    let inside = false,
      down = false
    const show = (keys: string[], at: AnimateOptions | SpringName) => {
      const layer_ = Object.fromEntries(
        keys.filter((key) => key in own).map((key) => [key, own[key as keyof Values]]),
      )
      if (Object.keys(layer_).length)
        onLayer(layer_ as Keyframes, transitionOf(at, layer))
    }
    const enter = (event: PointerEvent) => {
      if (inside || event.pointerType === 'touch' || (capable && !capable.matches)) return
      inside = true
      if (Object.keys(base).length) {
        if (!rest) {
          const style = view.getComputedStyle(element)
          rest = Object.fromEntries(
            Object.keys(base).map((key) => [
              key,
              style.getPropertyValue(
                key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()),
              ),
            ]),
          ) as Keyframes
        }
        scope.animate(element, base as Keyframes, transition)
      }
      const pressed = down ? pressing.get(element) : undefined
      show(
        Object.keys(own).filter((key) => !pressed?.keys.includes(key)),
        transition,
      )
    }
    const leave = () => {
      if (!inside) return
      inside = false
      down = false
      if (rest) scope.animate(element, rest, transition)
      if (Object.keys(own).length)
        onLayer(neutral(Object.keys(own)), transitionOf(transition, layer))
    }
    const press = (event: PointerEvent) => {
      const pressed = pressing.get(element)
      if (event.type === 'pointerdown') {
        if (event.button !== 0) return
        down = true
        const shared = pressed?.keys.filter((key) => key in own) ?? []
        if (inside && shared.length)
          onLayer(neutral(shared), transitionOf(pressed!.transition ?? 'snappy', layer))
      } else if (down) {
        down = false
        if (inside && pressed) show(pressed.keys, transition)
      }
    }
    const events = [
      ['pointerenter', enter],
      ['pointerleave', leave],
      ['pointercancel', leave],
      ['pointerdown', press],
      ['pointerup', press],
    ] as const
    for (const [type, listener] of events)
      element.addEventListener(type, listener as EventListener)
    return () => {
      for (const [type, listener] of events)
        element.removeEventListener(type, listener as EventListener)
      if (inside)
        try {
          if (rest) scope.animate(element, rest, { duration: 0 })
          if (Object.keys(own).length)
            onLayer(neutral(Object.keys(own)), { duration: 0, layer })
        } catch {}
    }
  }
  const binding = motionBinding(node, setup(), options)
  return {
    get disposed() {
      return binding.disposed
    },
    update(next?: HoverValue) {
      if (binding.disposed) return
      const copied = snapshot(next)
      if (same(value, copied)) return
      const previous = value
      value = copied
      try {
        binding.update(setup())
      } catch (error) {
        value = previous
        throw error
      }
    },
    destroy: binding.destroy,
  }
}

type ViewTimelineConstructor = new (options: { subject: Element }) => {
  readonly currentTime: CSSNumberish | null
}

/**
 * In-view motion as compiled CSS plays it. Where view timelines exist, it follows the
 * element from `entry 0%` to `cover 30%`, and scrolling back reverses it. Elsewhere it
 * plays once, in time, when an element that starts off screen scrolls in.
 */
export function inViewBinding(
  node: HTMLElement,
  initial?: AnimateValue,
  options: BindingOptions = {},
) {
  let value = snapshot(initial)
  const setup = (): MotionSetup => (scope, element) => {
    if (value === undefined) return
    const [keyframes, transition] = (Array.isArray(value) ? value : [value]) as [
      string | Keyframes,
      (AnimateOptions | SpringName)?,
    ]
    const view = element.ownerDocument.defaultView!
    const Timeline = (view as unknown as { ViewTimeline?: ViewTimelineConstructor })
      .ViewTimeline
    if (Timeline && view.CSS?.supports('animation-timeline: view()')) {
      const timeline = new Timeline({ subject: element })
      const handle = scope.animate(element, keyframes, transition)
      handle.pause()
      let frame = 0
      const update = () => {
        frame = 0
        const time = timeline.currentTime
        const cover =
          time === null
            ? 100
            : typeof time === 'number'
              ? time
              : (time as CSSUnitValue).value
        handle.progress = Math.min(1, Math.max(0, cover / 30))
      }
      const schedule = () => {
        if (!frame) frame = view.requestAnimationFrame(update)
      }
      update()
      const document = element.ownerDocument
      document.addEventListener('scroll', schedule, { capture: true, passive: true })
      view.addEventListener('resize', schedule)
      return () => {
        view.cancelAnimationFrame(frame)
        document.removeEventListener('scroll', schedule, { capture: true })
        view.removeEventListener('resize', schedule)
      }
    }
    if (!view.IntersectionObserver) return
    let held: WebAnimation | undefined
    const observer = new view.IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]!
      if (!held) {
        if (entry.isIntersecting) {
          observer.disconnect()
          return
        }
        held = scope.animate(element, keyframes, transition)
        held.pause()
        held.progress = 0
      } else if (entry.isIntersecting) {
        observer.disconnect()
        held.play()
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }
  const binding = motionBinding(node, setup(), options)
  return {
    get disposed() {
      return binding.disposed
    },
    update(next?: AnimateValue) {
      if (binding.disposed) return
      const copied = snapshot(next)
      if (same(value, copied)) return
      const previous = value
      value = copied
      try {
        binding.update(setup())
      } catch (error) {
        value = previous
        throw error
      }
    },
    destroy: binding.destroy,
  }
}

export interface PresenceOptions extends BindingOptions {
  enter?: AnimateValue
  leave?: AnimateValue
}
/** Resolve only explicit/built-in recipes: custom registry lookup remains runtime-private. */
export function fromCurrent(value: AnimateValue): AnimateValue {
  const [definition, options] = Array.isArray(value) ? value : [value, undefined]
  if (typeof definition === 'string' && !Object.hasOwn(presets, definition))
    throw new TypeError(
      'Interrupted presence presets must be built-in or explicit keyframes.',
    )
  const preset =
    typeof definition === 'string'
      ? presets[definition as keyof typeof presets]
      : undefined
  const frames = preset?.keyframes ?? (definition as Keyframes)
  return [
    Object.fromEntries(
      Object.entries(frames).map(([key, v]) => [
        key,
        Array.isArray(v) ? [null, ...v.slice(1)] : v,
      ]),
    ) as Keyframes,
    options ?? preset?.transition,
  ]
}
/** The framework retains/removes its own node; this owner only reports completed exits. */
export function presenceBinding(
  node: HTMLElement,
  initial: boolean,
  onExit: () => void,
  options: PresenceOptions = {},
) {
  let present = initial,
    enter = snapshot(options.enter ?? 'fadeIn'),
    leave = snapshot(options.leave ?? 'fadeOut')
  let pending = true,
    entered = false,
    epoch = 0,
    exiting = false
  let restore: (() => void) | undefined
  const binding = owner(node, options, (connected) => {
    if (connected) run()
    else {
      epoch++
      pending = true
    }
  })
  function accessibility() {
    if (!present && !exiting) {
      const hidden = node.getAttribute('aria-hidden'),
        inert = node.inert
      node.setAttribute('aria-hidden', 'true')
      node.inert = true
      restore = () => {
        if (hidden === null) node.removeAttribute('aria-hidden')
        else node.setAttribute('aria-hidden', hidden)
        node.inert = inert
      }
      exiting = true
    } else if (present && exiting) {
      restore?.()
      restore = undefined
      exiting = false
    }
  }
  function run() {
    if (binding.disposed || !node.isConnected || !pending) return
    const value = present ? enter : leave
    const input = entered || !present ? fromCurrent(value) : value
    const [definition, transition] = Array.isArray(input) ? input : [input, undefined]
    const animation = binding.scope.animate(
      node,
      definition as string | Keyframes,
      transition as AnimateOptions | SpringName | undefined,
    )
    const generation = ++epoch
    pending = false
    entered = true
    accessibility()
    if (!present)
      void animation.finished.then((completed) => {
        if (completed && !binding.disposed && generation === epoch && !present) onExit()
      })
  }
  try {
    run()
  } catch (error) {
    binding.destroy()
    throw error
  }
  return {
    get disposed() {
      return binding.disposed
    },
    update(next: boolean, settings: PresenceOptions = options) {
      if (binding.disposed) return
      const nextEnter = snapshot(settings.enter ?? 'fadeIn'),
        nextLeave = snapshot(settings.leave ?? 'fadeOut')
      if (next === present && same(enter, nextEnter) && same(leave, nextLeave)) return
      const previous = { present, enter, leave }
      present = next
      enter = nextEnter
      leave = nextLeave
      pending = true
      try {
        run()
      } catch (error) {
        ;({ present, enter, leave } = previous)
        pending = false
        throw error
      }
    },
    destroy() {
      epoch++
      restore?.()
      restore = undefined
      binding.destroy()
    },
  }
}
