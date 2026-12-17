import { watchMounts } from '../mounts.js'
import type { CurveDescription, MotionDescription } from '../../core/description.js'
import { staggerDelay } from '../../core/stagger.js'
import { curveOf, length, merged, segment, type Frame, type Segment } from './curve.js'

export const transforms = [
  'x',
  'y',
  'rotate',
  'rotateY',
  'rotateX',
  'scaleX',
  'scaleY',
] as const
export const isTransform = (property: string) =>
  (transforms as readonly string[]).includes(property)
export const groupOf = (property: string) =>
  isTransform(property) ? 'transform' : property
const STEP = 1000 / 60

const unit = (property: string) =>
  /^(opacity|scale)/.test(property) ? '' : /^rotate/.test(property) ? 'deg' : 'px'
export const cssValue = (property: string, value: Frame) =>
  typeof value === 'number' ? value + unit(property) : value
export const cssName = (property: string) =>
  property.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())

function mix(property: string, a: Frame, b: Frame, f: number): Frame {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * f
  if (a === b || !f) return a
  if (f === 1) return b
  return /olor/.test(property)
    ? `color-mix(in oklab, ${b} ${Math.min(100, Math.max(0, f * 100))}%, ${a})`
    : `calc(${cssValue(property, a)} * ${1 - f} + ${cssValue(property, b)} * ${f})`
}

/**
 * Colors in a non-legacy form, so the browser interpolates them in premultiplied
 * OKLab like the engine and native platforms, rather than in gamma-encoded sRGB.
 */
const paint = (property: string, value: string) =>
  /olor/.test(property) ? `color-mix(in oklab, ${value}, ${value})` : value

function valueOf(property: string, segment: Segment, time: number): Frame {
  if (segment.at) return segment.at(time)
  const { frames } = segment
  const position = segment.progress(time) * (frames.length - 1)
  const index = Math.min(frames.length - 2, Math.max(0, Math.floor(position)))
  return mix(property, frames[index]!, frames[index + 1]!, position - index)
}

export interface Run {
  origin: number
  /** Run time while paused. */
  held?: number
  length: number
  /** Run time when every spring looks done. */
  arrival: number
  arrived: boolean
  arrive?: () => void
  lives: Set<Live>
  interrupted: boolean
  settled: boolean
  timer?: ReturnType<typeof setTimeout>
  done(completed: boolean): void
}

export interface Live {
  run: Run
  surface: Surface
  property: string
  /** A private contribution composed over the base channel. */
  layer?: string
  segment: Segment
  curve: CurveDescription
}

export interface Channel {
  property: string
  layer?: string
  lives: Live[]
  rest: Frame
  /** A bound value, read at each write instead of the rest. */
  source?: Source
}

export interface Source {
  get(): Frame
  getVelocity(): number
}

/** Scale and opacity layers multiply the base value; the others add to it. */
const neutral = (property: string) => +/^(opacity|scale)/.test(property)
export const keyOf = (property: string, layer?: string) =>
  layer ? property + ' ' + layer : property

export interface Surface {
  element: HTMLElement
  channels: Map<string, Channel>
  animations: Map<string, Animation>
  baseline?: string
  leases?: Set<{ binding?: import('../value.js').WebBinding }>
  /** Inline values from before the first write, by CSS name. */
  original: Map<string, { value: string; priority: string; written: string }>
}

export interface PlayOptions {
  curves?: Readonly<Record<string, CurveDescription>>
  delay?: number
  slowdown?: number
  /** Transforms jump to their final values. */
  reduced?: boolean
  layer?: string
}

const runTime = (run: Run, time: number) => run.held ?? time - run.origin

export type Player = ReturnType<typeof createPlayer>

type Bound = (surface: Surface, group: string, depth: boolean, moving: boolean) => void
/** Unbind a channel that playback or `stop()` takes, holding its value. */
type Taken = (surface: Surface, channel: Channel) => void
export type Internals = [
  surfaceOf: (element: HTMLElement) => Surface,
  channelOf: (surface: Surface, property: string, layer?: string) => Channel,
  composed: (surface: Surface, property: string, time: number, value?: Frame) => Frame,
  css: (surface: Surface, group: string, time: number, depth: boolean) => string,
  pose: (surface: Surface, value: (property: string) => Frame, depth: boolean) => string,
  write: (surface: Surface, group: string, value: string) => void,
  render: (surface: Surface, group: string) => void,
  halt: (lives: readonly Live[]) => void,
]

export function createPlayer(
  document: Document,
  detach?: (element: HTMLElement) => void,
) {
  const view = document.defaultView!
  const surfaces = new Map<HTMLElement, Surface>()
  // The build-time recorder has no DOM or mounted targets.
  const observe = detach && watchMounts(document, surfaces, detach)
  const now = () => view.performance.now()

  function surfaceOf(element: HTMLElement) {
    let surface = surfaces.get(element)
    if (!surface) {
      surface = {
        element,
        channels: new Map(),
        animations: new Map(),
        original: new Map(),
      }
      surfaces.set(element, surface)
      observe?.(element)
    }
    return surface
  }

  function channelOf(surface: Surface, property: string, layer?: string): Channel {
    const key = keyOf(property, layer)
    let channel = surface.channels.get(key)
    if (!channel) {
      // Transform layers compose with a neutral base until the application
      // supplies its own channel. Only opacity needs a computed base value.
      if (layer && property === 'opacity') channelOf(surface, property)
      if (surface.baseline === undefined && isTransform(property)) {
        const transform = view.getComputedStyle(surface.element).transform
        surface.baseline = transform === 'none' ? '' : transform
      }
      let rest: Frame = neutral(property)
      if (!layer && !isTransform(property)) {
        const computed = view
          .getComputedStyle(surface.element)
          .getPropertyValue(cssName(property))
        rest = /olor/.test(property) ? computed : parseFloat(computed) || 0
      }
      surface.channels.set(key, (channel = { property, layer, lives: [], rest }))
    }
    return channel
  }

  function valueAt(surface: Surface, property: string, time: number, layer?: string) {
    const channel = surface.channels.get(keyOf(property, layer))
    let live: Live | undefined
    for (const candidate of channel?.lives ?? [])
      if (runTime(candidate.run, time) >= candidate.segment.start) live = candidate
    // Before its delay ends, a motion holds its first frame, as its effect fills backwards.
    live ??= channel?.lives[0]
    if (!live)
      return {
        value: channel?.source?.get() ?? channel?.rest ?? +property.startsWith('scale'),
        speed: channel?.source?.getVelocity() ?? 0,
      }
    const local = Math.max(0, runTime(live.run, time) - live.segment.start)
    return {
      value: valueOf(property, live.segment, local),
      speed: local < length(live.segment) ? (live.segment.speed?.(local) ?? 0) : 0,
    }
  }

  function arrive(run: Run) {
    if (run.arrived) return
    run.arrived = true
    run.arrive?.()
  }

  function settle(run: Run) {
    if (run.lives.size || run.settled) return
    run.held ??= runTime(run, now())
    run.settled = true
    clearTimeout(run.timer)
    arrive(run)
    run.done(!run.interrupted)
  }

  function remove(live: Live, interrupted: boolean) {
    const channel = live.surface.channels.get(keyOf(live.property, live.layer))!
    channel.lives = channel.lives.filter((candidate) => candidate !== live)
    live.run.lives.delete(live)
    if (interrupted) live.run.interrupted = true
    settle(live.run)
  }

  /** Retire lives that ended or that a later life replaced. */
  function prune(surface: Surface, time: number) {
    for (const channel of surface.channels.values()) {
      const lives = channel.lives
      let latest = lives.length - 1
      while (
        latest > 0 &&
        runTime(lives[latest]!.run, time) < lives[latest]!.segment.start
      )
        latest--
      for (const [index, live] of lives.entries()) {
        if (index < latest) remove(live, true)
        else if (
          live.run.held === undefined &&
          runTime(live.run, time) - live.segment.start >= length(live.segment)
        ) {
          channel.rest = valueAt(surface, channel.property, time, channel.layer).value
          remove(live, false)
        }
      }
    }
  }

  function pose(surface: Surface, value: (property: string) => Frame, depth: boolean) {
    const [x, y, rotate, rotateY, rotateX, scaleX, scaleY] = transforms.map((property) =>
      cssValue(property, value(property)),
    )
    return `${surface.baseline} translate(${x}, ${y}) rotate(${rotate})${
      depth ? ` rotateY(${rotateY}) rotateX(${rotateX})` : ''
    } scale(${scaleX}, ${scaleY})`.trim()
  }

  function composed(
    surface: Surface,
    property: string,
    time: number,
    value = valueAt(surface, property, time).value,
  ) {
    for (const channel of surface.channels.values())
      if (channel.layer && channel.property === property) {
        const layer = valueAt(surface, property, time, channel.layer).value as number
        value = neutral(property) ? (value as number) * layer : (value as number) + layer
      }
    return value
  }

  function css(surface: Surface, group: string, time: number, depth: boolean) {
    return group === 'transform'
      ? pose(surface, (property) => composed(surface, property, time), depth)
      : String(cssValue(group, composed(surface, group, time)))
  }

  function write(surface: Surface, group: string, value: string) {
    const name = cssName(group),
      style = surface.element.style
    let original = surface.original.get(name)
    if (!original) {
      original = {
        value: style.getPropertyValue(name),
        priority: style.getPropertyPriority(name),
        written: '',
      }
      surface.original.set(name, original)
    }
    style.setProperty(name, value)
    // Browsers normalize values such as transforms and colors when serialized.
    original.written = style.getPropertyValue(name)
  }

  function render(surface: Surface, group: string) {
    const time = now()
    prune(surface, time)
    surface.animations.get(group)?.cancel()
    surface.animations.delete(group)
    const channels = [...surface.channels.values()].filter(
      (channel) => groupOf(channel.property) === group,
    )
    const lives = channels.flatMap((channel) => channel.lives)
    const depth =
      group === 'transform' &&
      channels.some(
        (channel) =>
          /^rotate[XY]/.test(channel.property) && (channel.lives.length || channel.rest),
      )
    const name = group
    const first = lives[0]
    const moving = lives.filter((live) => live.run.held === undefined)
    if (channels.some((channel) => channel.source))
      return bound!(surface, group, depth, moving.length > 0)
    if (!first || !moving.length) {
      write(surface, group, css(surface, group, time, depth))
      return
    }
    const timing = (live: Live) => {
      const { start, duration, repeat, alternate, offsets, easings } = live.segment
      return [start, duration, repeat, alternate, offsets, easings].join()
    }
    let keyframes: Keyframe[]
    let options: KeyframeEffectOptions
    let startTime = first.run.origin
    if (
      lives.every((live) => live.run === first.run && timing(live) === timing(first)) &&
      channels.every((channel) => !channel.layer && channel.lives.length <= 1) &&
      first.run.held === undefined
    ) {
      const { segment } = first
      const frame = (property: string, index: number) =>
        lives.find((live) => live.property === property)?.segment.frames[index] ??
        valueAt(surface, property, time).value
      keyframes = segment.offsets.map((offset, index) => ({
        [name]:
          group === 'transform'
            ? pose(surface, (property) => frame(property, index), depth)
            : paint(group, String(cssValue(group, segment.frames[index]!))),
        offset,
        easing: segment.easings[index] ?? 'linear',
      }))
      options = {
        delay: segment.start,
        duration: segment.duration,
        iterations: segment.repeat + 1,
        direction: segment.alternate ? 'alternate' : 'normal',
      }
    } else {
      const ends = moving.map(
        (live) => live.run.origin + live.segment.start + length(live.segment),
      )
      const finite = ends.filter(Number.isFinite)
      const end = finite.length < ends.length ? time + 2000 : Math.max(time, ...finite)
      const span = end - time
      const count = Math.max(1, Math.min(600, Math.ceil(span / STEP)))
      keyframes = Array.from({ length: count + 1 }, (_, index) => ({
        [name]: paint(group, css(surface, group, time + (index / count) * span, depth)),
        offset: index / count,
      }))
      options = { duration: span }
      startTime = time
    }
    const animation = surface.element.animate(keyframes, { ...options, fill: 'both' })
    animation.startTime = startTime
    surface.animations.set(group, animation)
    animation.finished.then(
      () => {
        if (surface.animations.get(group) !== animation || gone(surface)) return
        const at = now()
        prune(surface, at)
        if (channels.some((channel) => channel.lives.length)) render(surface, group)
        else {
          write(surface, group, css(surface, group, at, depth))
          surface.animations.delete(group)
          animation.cancel()
        }
      },
      () => {},
    )
  }

  function refresh(lives: Iterable<Live>) {
    const groups = new Map<Surface, Set<string>>()
    for (const live of lives) {
      const set = groups.get(live.surface) ?? new Set()
      groups.set(live.surface, set.add(groupOf(live.property)))
    }
    for (const [surface, set] of groups) for (const group of set) render(surface, group)
  }

  const groups = (surface: Surface) =>
    new Set(
      [...surface.channels.values()]
        .filter((channel) => channel.lives.length)
        .map((channel) => groupOf(channel.property)),
    )

  function arm(run: Run) {
    clearTimeout(run.timer)
    if (run.settled || run.held !== undefined) return
    const time = runTime(run, now())
    if (time >= run.arrival) arrive(run)
    const next = run.arrived ? run.length : run.arrival
    if (Number.isFinite(next))
      run.timer = setTimeout(
        () => {
          for (const surface of new Set([...run.lives].map((live) => live.surface))) {
            if (gone(surface)) continue
            const busy = groups(surface)
            prune(surface, now())
            const still = groups(surface)
            // Settle on the timer, not on the next frame, so a resolved handle reads the end.
            for (const group of busy) if (!still.has(group)) render(surface, group)
          }
          arm(run)
        },
        Math.max(0, next - time) + 1,
      )
  }

  /** Stop lives where they are; their values become the rest. */
  function halt(lives: readonly Live[]) {
    const time = now()
    for (const live of lives) {
      const channel = live.surface.channels.get(keyOf(live.property, live.layer))
      if (!channel?.lives.includes(live)) continue
      channel.rest = valueAt(live.surface, live.property, time, live.layer).value
      remove(live, true)
    }
    refresh(lives)
  }

  function play(
    elements: readonly HTMLElement[],
    motion: MotionDescription,
    options: PlayOptions,
    done: (completed: boolean) => void,
  ): Run {
    const { curves = {}, slowdown = 1, layer } = options
    const base = curveOf(motion.transition, curves)
    const time = now()
    const run: Run = {
      origin: time,
      length: 0,
      arrival: 0,
      arrived: false,
      lives: new Set(),
      interrupted: false,
      settled: false,
      done,
    }
    // Compile each track once per call. Siblings with the same start state
    // share the solved spring / easing table, even when staggered. The cache
    // never crosses a play or conflates interrupted velocities.
    const tracks = Object.entries(motion.keyframes).map(([property, value]) => {
      const override = motion.properties?.[property]
      const curve = merged(base, override ? curveOf(override, curves) : undefined)
      return {
        property,
        value,
        curve,
        previous: undefined as
          { value: Frame; speed: number; segment: Segment } | undefined,
      }
    })
    elements.forEach((element, index) => {
      const surface = surfaceOf(element)
      const stagger = motion.stagger as number | { each: number } | undefined
      const offset =
        (options.delay ?? 0) +
        staggerDelay(stagger as never, index, elements.length) * slowdown
      for (const track of tracks) {
        const { property, value, curve, previous } = track
        const start = offset + ((curve.delay as number | undefined) ?? 0) * slowdown
        const channel = channelOf(surface, property, layer)
        const current = valueAt(surface, property, time + start, layer)
        if (!start) for (const live of [...channel.lives]) remove(live, true)
        let prepared: Segment
        if (
          previous &&
          previous.value === current.value &&
          previous.speed === current.speed
        ) {
          prepared =
            start === previous.segment.start
              ? previous.segment
              : { ...previous.segment, start }
        } else {
          const frames: Frame[] = []
          for (const [i, frame] of (Array.isArray(value)
            ? value
            : [null, value]
          ).entries())
            frames.push(
              frame === null
                ? i
                  ? frames[i - 1]!
                  : current.value
                : motion.relative &&
                    typeof frame === 'number' &&
                    typeof current.value === 'number'
                  ? current.value + frame
                  : (frame as Frame),
            )
          prepared = segment(
            property,
            options.reduced && isTransform(property) ? { duration: 0 } : curve,
            frames,
            start,
            current.speed,
            slowdown,
          )
          if (elements.length > 1) track.previous = { ...current, segment: prepared }
        }
        if (channel.source) taken!(surface, channel)
        const live: Live = { run, surface, property, layer, curve, segment: prepared }
        channel.lives.push(live)
        run.lives.add(live)
        run.length = Math.max(run.length, start + length(live.segment))
        run.arrival = Math.max(run.arrival, start + live.segment.arrival)
      }
    })
    refresh(run.lives)
    arm(run)
    settle(run)
    return run
  }

  function pause(run: Run) {
    if (run.settled || run.held !== undefined) return
    run.held = now() - run.origin
    arm(run)
    refresh(run.lives)
  }

  function resume(run: Run) {
    if (run.settled || run.held === undefined) return
    run.origin = now() - run.held
    run.held = undefined
    arm(run)
    refresh(run.lives)
  }

  function seek(run: Run, time: number) {
    if (run.settled) return
    if (run.held !== undefined) run.held = time
    else run.origin = now() - time
    arm(run)
    refresh(run.lives)
  }

  function stop(run: Run, properties?: readonly string[]) {
    halt(
      [...run.lives].filter((live) => !properties || properties.includes(live.property)),
    )
  }

  function stopElement(element: HTMLElement, properties?: readonly string[]) {
    const surface = surfaces.get(element)
    if (!surface) return
    const channels = [...surface.channels.values()].filter(
      (channel) =>
        !channel.layer && (!properties || properties.includes(channel.property)),
    )
    for (const channel of channels) if (channel.source) taken!(surface, channel)
    halt(channels.flatMap((channel) => channel.lives))
  }

  /** Release a surface whose element left the document. */
  const gone = (surface: Surface) =>
    (!surface.element.isConnected || surface.element.ownerDocument !== document) &&
    ((detach ?? release)(surface.element), true)

  /**
   * Cancel every effect and put the element's own inline styles back. A silent
   * release leaves the runs unsettled, for the full engine to continue them.
   */
  function release(element: HTMLElement, silent = false) {
    const surface = surfaces.get(element)
    if (!surface) return
    surfaces.delete(element)
    observe?.()
    for (const channel of surface.channels.values())
      for (const live of channel.lives)
        if (!silent) remove(live, true)
        else if (live.run.lives.delete(live) && !live.run.lives.size) {
          live.run.settled = true
          clearTimeout(live.run.timer)
        }
    for (const animation of surface.animations.values()) animation.cancel()
    const { style } = element
    for (const [name, { value, priority, written }] of surface.original)
      if (style.getPropertyValue(name) === written && !style.getPropertyPriority(name))
        style.setProperty(name, value, priority)
  }

  let bound: Bound | undefined, taken: Taken | undefined
  return {
    /**
     * Let bound values into the player. `install` receives its internals and returns
     * how to write a group with a bound channel, and what to do when playback or
     * `stop()` takes one.
     */
    extend(install: (internals: Internals) => [Bound, Taken]) {
      ;[bound, taken] = install([
        surfaceOf,
        channelOf,
        composed,
        css,
        pose,
        write,
        render,
        halt,
      ])
    },
    now,
    surfaceOf,
    surfaces,
    play,
    pause,
    resume,
    seek,
    stop,
    stopElement,
    release,
    valueAt,
    runTime,
    settle,
  }
}
