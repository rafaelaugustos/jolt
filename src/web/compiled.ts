import { createWebRuntime } from './public.js'
import type { WebAnimation, WebRuntime } from './public.js'
import type { Animation as MotionAnimation } from '../core/playback.js'
import type { AnimateOptions, Keyframes, SpringName } from './types.js'

type Call = { animation: string | Keyframes; options?: AnimateOptions | SpringName }

const watched = new Map<string, Call>()
let fallback:
  | { runtime: WebRuntime; observer: IntersectionObserver; seen: WeakSet<Element> }
  | undefined

function watch(element: Element) {
  if (!fallback || fallback.seen.has(element)) return
  for (const className of element.classList)
    if (watched.has(className)) {
      fallback.seen.add(element)
      fallback.observer.observe(element)
      return
    }
}

function scan(root: ParentNode) {
  for (const className of watched.keys())
    for (const element of root.querySelectorAll(`.${CSS.escape(className)}`))
      watch(element)
}

/**
 * Plays `v-motion:inview` with the Web core in browsers without view timelines, which
 * skip the compiled rule. The motion runs once, in time, when the element scrolls in;
 * elements already on screen when this runs stay as they are.
 */
export function inViewFallback(calls: Readonly<Record<string, Call>>) {
  const document = globalThis.document
  if (!document?.defaultView?.IntersectionObserver) return
  for (const [className, call] of Object.entries(calls)) watched.set(className, call)
  if (!fallback) {
    const runtime = createWebRuntime(document)
    const pending = new WeakMap<Element, WebAnimation>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement
        const handle = pending.get(element)
        if (!handle) {
          observer.unobserve(element)
          if (entry.isIntersecting || !element.isConnected) continue
          const className = [...element.classList].find((name) => watched.has(name))!
          const { animation, options } = watched.get(className)!
          const held = runtime.animate(element, animation as Keyframes, options)
          held.pause()
          held.progress = 0
          pending.set(element, held)
          observer.observe(element)
        } else if (entry.isIntersecting) {
          observer.unobserve(element)
          pending.delete(element)
          handle.play()
        }
      }
    })
    fallback = { runtime, observer, seen: new WeakSet() }
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element) {
            watch(node)
            scan(node)
          }
    }).observe(document.documentElement, { childList: true, subtree: true })
  }
  scan(document)
}

/** An effect the build captured from the Web core: see `@rafaelaugusto/jolt/compiler`. */
export interface CompiledEffect {
  group: string
  keyframes: readonly { value: string; offset: number; easing: string }[]
  delay: number
  duration: number
  iterations: number
  direction: 'normal' | 'alternate'
}

/** A static `animate()` call resolved during the build. */
export interface CompiledMotion {
  effects: readonly CompiledEffect[]
  reduced: readonly CompiledEffect[]
  stagger?: { each: number; from: 'first' | 'last' | 'center' | number }
  /** When one element's motion looks done, with and without reduced motion. */
  arrival?: readonly [number, number]
}

export interface CompiledRuntime {
  readonly document: Document
  /** The options a runtime created for a fallback receives. */
  readonly options: { reducedMotion?: 'user' | 'always' | 'never' }
  reducedMotion(): boolean
}

/**
 * What static `animate()` calls compiled by the Jolt build plugins run on instead of a
 * Web runtime. `reducedMotion` follows the user preference unless set to always/never.
 */
export function compiledRuntime(
  document: Document,
  options: { reducedMotion?: 'user' | 'always' | 'never' } = {},
): CompiledRuntime {
  const { reducedMotion = 'user' } = options
  return {
    document,
    options,
    reducedMotion: () =>
      reducedMotion === 'always' ||
      (reducedMotion === 'user' &&
        !!document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  }
}

interface Owner {
  animation: Animation
  play: { interrupt(animation: Animation): void }
}

const owners = new WeakMap<Element, Map<string, Owner>>()
/** An element's own inline transform before compiled motion wrote its final pose there. */
const inline = new WeakMap<HTMLElement, string>()
const keep = (element: HTMLElement) => {
  if (!inline.has(element)) inline.set(element, element.style.transform)
}
const identity =
  /^translate\(0px, 0px\) rotate\(0deg\)( rotateY\(0deg\) rotateX\(0deg\))? scale\(1, 1\)$/
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
const groupOf = (property: string) =>
  /^(x|y|scale|scaleX|scaleY|rotate|rotateX|rotateY)$/.test(property)
    ? 'transform'
    : property

function last(effect: CompiledEffect) {
  const backwards = effect.direction === 'alternate' && effect.iterations % 2 === 0
  return (backwards ? effect.keyframes[0]! : effect.keyframes.at(-1)!).value
}

function spacing(stagger: CompiledMotion['stagger'], index: number, count: number) {
  if (!stagger) return 0
  const { each, from } = stagger
  const origin =
    from === 'first'
      ? 0
      : from === 'last'
        ? count - 1
        : from === 'center'
          ? (count - 1) / 2
          : from
  return each * Math.abs(index - origin)
}

/**
 * Plays a compiled call with `element.animate()`: the effects the Web core would create,
 * without the core. Starting another compiled call on the same element and property takes
 * the property over, as `animate()` does; the handle resolves `finished` with whether the
 * motion completed.
 */
export function play(
  runtime: CompiledRuntime,
  target: HTMLElement | readonly HTMLElement[],
  motion: CompiledMotion,
): WebAnimation {
  const elements = Array.isArray(target) ? [...target] : [target as HTMLElement]
  if (new Set(elements).size !== elements.length)
    throw new TypeError('Duplicate animation targets are unsupported.')
  for (const element of elements)
    if (element?.ownerDocument !== runtime.document || !element.isConnected)
      throw new TypeError(
        'Targets must be mounted HTML elements in this runtime document.',
      )
  const effects = runtime.reducedMotion() ? motion.reduced : motion.effects
  const running = new Map<Animation, { element: HTMLElement; effect: CompiledEffect }>()
  let interrupted = false,
    settled = false,
    duration = 0,
    stoppedAt = 0,
    done!: (completed: boolean) => void
  const finished = new Promise<boolean>((resolve) => (done = resolve))
  const settle = () => {
    if (running.size || settled) return
    settled = true
    done(!interrupted)
  }
  const release = (animation: Animation) => {
    const entry = running.get(animation)
    if (!entry) return
    running.delete(animation)
    const map = owners.get(entry.element)
    if (map?.get(entry.effect.group)?.animation === animation)
      map.delete(entry.effect.group)
  }
  const elapsed = () => Number(running.keys().next().value?.currentTime ?? stoppedAt)
  const self = {
    interrupt(animation: Animation) {
      if (!interrupted) stoppedAt = elapsed()
      interrupted = true
      release(animation)
      animation.cancel()
      settle()
    },
  }
  elements.forEach((element, index) => {
    const lag = spacing(motion.stagger, index, elements.length)
    let map = owners.get(element)
    if (!map) owners.set(element, (map = new Map()))
    for (const effect of effects) {
      map.get(effect.group)?.play.interrupt(map.get(effect.group)!.animation)
      if (effect.group === 'transform' && inline.has(element))
        element.style.transform = inline.get(element)!
      const animation = element.animate(
        effect.keyframes.map(({ value, offset, easing }) => ({
          [effect.group]: value,
          offset,
          easing,
        })),
        {
          delay: effect.delay + lag,
          duration: effect.duration,
          iterations: effect.iterations,
          direction: effect.direction,
          fill: 'both',
          composite: effect.group === 'transform' ? 'add' : 'replace',
        },
      )
      duration = Math.max(
        duration,
        effect.delay + lag + effect.duration * effect.iterations,
      )
      map.set(effect.group, { animation, play: self })
      running.set(animation, { element, effect })
      animation.finished.then(
        () => {
          if (!running.has(animation)) return
          release(animation)
          const value = last(effect)
          if (effect.group !== 'transform')
            element.style.setProperty(kebab(effect.group), value)
          else if (!identity.test(value)) {
            keep(element)
            element.style.transform = value
          }
          animation.cancel()
          settle()
        },
        () => {},
      )
    }
  })
  queueMicrotask(settle)
  const animations = () => [...running.keys()]
  const handle: WebAnimation = {
    finished,
    then: (fulfilled, rejected) => finished.then(fulfilled, rejected),
    ready: Promise.resolve(),
    get duration() {
      return duration
    },
    get paused() {
      return (
        !settled && animations().some((animation) => animation.playState === 'paused')
      )
    },
    get progress() {
      if (settled && !interrupted) return 1
      const time = settled ? stoppedAt : elapsed()
      return duration ? Math.min(1, Math.max(0, time / duration)) : 0
    },
    set progress(value) {
      if (!Number.isFinite(value) || value < 0 || value > 1)
        throw new RangeError('Progress must be between 0 and 1.')
      for (const animation of animations()) animation.currentTime = value * duration
    },
    pause() {
      for (const animation of animations()) animation.pause()
    },
    play() {
      for (const animation of animations()) animation.play()
    },
    stop(properties) {
      const groups = properties && new Set(properties.map(groupOf))
      for (const [animation, { element, effect }] of [...running])
        if (!groups || groups.has(effect.group)) {
          if (effect.group === 'transform') keep(element)
          animation.commitStyles()
          self.interrupt(animation)
        }
    },
  }
  return handle
}

/** Where a compiled sequence step starts: absolute, with the previous one, or after it. */
export type CompiledPosition = number | '<' | { offset: number } | null

export type CompiledStep = readonly [
  HTMLElement | readonly HTMLElement[],
  CompiledMotion,
  CompiledPosition?,
]

/**
 * Plays a `sequence()` whose steps the build resolved: each step starts when the core would
 * start it, from the arrival the build captured, and plays with `play()`.
 */
export function sequence(
  runtime: CompiledRuntime,
  steps: readonly CompiledStep[],
): MotionAnimation {
  const view = runtime.document.defaultView!
  const timers = new Set<number>()
  const started: WebAnimation[] = []
  const launched: (() => void)[][] = steps.map(() => [])
  const arrivals: Promise<unknown>[] = []
  const handles: (WebAnimation | undefined)[] = []
  const due: number[] = []
  const origin = view.performance.now()
  let stopped = false,
    pending = steps.length,
    scheduled!: () => void
  const ready = new Promise<void>((resolve) => (scheduled = resolve))
  const after = (ms: number, callback: () => void) => {
    if (stopped) return
    if (ms <= 0) return callback()
    const id = view.setTimeout(() => {
      timers.delete(id)
      if (!stopped) callback()
    }, ms)
    timers.add(id)
  }
  const launch = (index: number) => {
    if (stopped || handles[index]) return
    const [target, motion] = steps[index]!
    const count = Array.isArray(target) ? target.length : 1
    const [normal = 0, reduced = 0] = motion.arrival ?? []
    let lag = 0
    for (let i = 0; i < count; i++) lag = Math.max(lag, spacing(motion.stagger, i, count))
    const arrival = (runtime.reducedMotion() ? reduced : normal) + lag
    const handle = play(runtime, target, motion)
    handles[index] = handle
    started.push(handle)
    arrivals[index] = Promise.race([
      handle.finished,
      new Promise<void>((resolve) => after(arrival && arrival + 1, resolve)),
    ])
    due[index] = view.performance.now() + arrival
    if (!--pending) scheduled()
    for (const callback of launched[index]!) callback()
  }
  steps.forEach(([, , position], index) => {
    const begin = () => launch(index)
    if (typeof position === 'number')
      after(position - (view.performance.now() - origin), begin)
    else if (!index)
      after(typeof position === 'object' && position ? position.offset : 0, begin)
    else {
      const follow = () => {
        if (position === '<') return begin()
        const offset = position?.offset ?? 0
        if (offset >= 0) {
          void arrivals[index - 1]!.then(() => after(offset, begin))
          return
        }
        let fired = false
        const fire = () => {
          if (fired) return
          fired = true
          begin()
        }
        after(due[index - 1]! + offset - view.performance.now(), fire)
        void handles[index - 1]!.finished.then(fire)
      }
      if (handles[index - 1]) follow()
      else launched[index - 1]!.push(follow)
    }
  })
  if (!pending) scheduled()
  let completed = true
  const finished = ready
    .then(() => Promise.all(arrivals))
    .then(() => Promise.all(started.map((handle) => handle.finished)))
    .then((results) => (completed = !stopped && results.every(Boolean) && completed))
  return {
    finished,
    then: (fulfilled, rejected) => finished.then(fulfilled, rejected),
    stop() {
      if (stopped) return
      stopped = true
      completed = false
      for (const id of timers) view.clearTimeout(id)
      timers.clear()
      scheduled()
      for (const handle of started) handle.stop()
    },
  }
}

/** A static `scrollLinked()` resolved during the build. */
export interface CompiledScroll {
  frames: readonly CompiledScrollFrame[]
  /** Spatial channels held at their last keyframe, as reduced motion plays them. */
  reduced: readonly CompiledScrollFrame[]
  axis: 'x' | 'y'
  /** Pixel offsets on a scroll timeline, or named ranges on the anchor's view timeline. */
  range: readonly [string, string]
  view?: true
}

export interface CompiledScrollFrame {
  offset: number
  transform: string
  opacity: number
}

export interface CompiledScrollLink {
  readonly execution: 'scroll-timeline' | 'scheduler' | 'released'
  refresh(): void
  dispose(): void
}

type Timeline = new (options: {
  source?: Element | null
  subject?: Element
  axis: 'x' | 'y'
}) => AnimationTimeline

/**
 * Plays a compiled `scrollLinked()` on a scroll timeline, or on the view timeline of an
 * element range's anchor, as `animation-timeline: scroll()` and `view()` do. Browsers
 * without those timelines load the runtime and link the original keyframes and options.
 */
export function scrollLinked(
  runtime: CompiledRuntime,
  source: Document | HTMLElement,
  target: HTMLElement,
  motion: CompiledScroll,
  frames: unknown,
  options: { range: unknown },
): CompiledScrollLink {
  const view = runtime.document.defaultView!
  const Timeline = (view as unknown as Record<string, Timeline | undefined>)[
    motion.view ? 'ViewTimeline' : 'ScrollTimeline'
  ]
  let ended = false
  let fallback: CompiledScrollLink | undefined
  let animation: Animation | undefined
  const query = view.matchMedia?.('(prefers-reduced-motion: reduce)')
  const transform = view.getComputedStyle(target).transform
  const base = transform === 'none' ? '' : `${transform} `
  const keyframes = () =>
    (runtime.reducedMotion() ? motion.reduced : motion.frames).map((frame) => ({
      ...frame,
      transform: base + frame.transform,
    }))
  const update = () => (animation?.effect as KeyframeEffect).setKeyframes(keyframes())
  if (Timeline && view.CSS?.supports('animation-range-start', '1px')) {
    animation = new view.Animation(
      new view.KeyframeEffect(target, keyframes(), {
        duration: 'auto' as never,
        fill: 'both',
        easing: 'linear',
      }),
      new Timeline(
        motion.view
          ? {
              subject: (options.range as { element: Element }).element,
              axis: motion.axis,
            }
          : {
              source: (source === runtime.document
                ? runtime.document.scrollingElement
                : source) as Element,
              axis: motion.axis,
            },
      ),
    )
    Object.assign(animation, { rangeStart: motion.range[0], rangeEnd: motion.range[1] })
    animation.play()
    query?.addEventListener('change', update)
  } else
    import('./compiled-scroll.js')
      .then(({ link }) => {
        if (!ended) fallback = link(runtime, source, target, frames, options)
      })
      .catch((error: unknown) => view.reportError(error))
  return {
    get execution() {
      return ended
        ? 'released'
        : (fallback?.execution ?? (animation ? 'scroll-timeline' : 'scheduler'))
    },
    refresh: () => fallback?.refresh(),
    dispose() {
      if (ended) return
      ended = true
      query?.removeEventListener('change', update)
      if (animation?.playState !== 'idle') animation?.commitStyles()
      animation?.cancel()
      fallback?.dispose()
    },
  }
}
