import type {
  CurveDescription,
  CurveRef,
  EasingDescription,
} from '../../core/description.js'
import { bezierOf, cubicBezier, linear, resolveEasing } from '../../core/easing.js'
import type { EasingFunction, EasingName } from '../../core/easing.js'
import { solveSpring, springPhysics, type SpringParams } from '../../core/spring.js'

export const springs: Readonly<Record<string, CurveDescription>> = {
  smooth: { type: 'spring', duration: 500, bounce: 0 },
  snappy: { type: 'spring', duration: 400, bounce: 0.15 },
  bouncy: { type: 'spring', duration: 550, bounce: 0.4 },
}

const STEP = 1000 / 60
export const timingKeys = ['delay', 'repeat', 'repeatType', 'repeatDelay']

export type Frame = number | string

/** One property's motion, timed from its run's origin in milliseconds. */
export interface Segment {
  start: number
  duration: number
  frames: readonly Frame[]
  offsets: readonly number[]
  /** CSS easing between consecutive frames. */
  easings: readonly string[]
  /** Extra plays after the first; Infinity repeats forever. */
  repeat: number
  alternate: boolean
  /** Position along the frames, 0 to 1, at a time from the segment start. */
  progress(time: number): number
  /** Numeric value at a time from the segment start. */
  at?(time: number): number
  /** Units per second. */
  speed?(time: number): number
  spring?: { stiffness: number; damping: number; mass: number }
  /** When a spring looks done, from the segment start; sequences move on then. */
  arrival: number
}

export const length = (segment: Segment) =>
  segment.duration && segment.duration * (segment.repeat + 1)

/** Time inside one play, with `alternate` plays running backwards. */
export function local(segment: Segment, time: number) {
  const { duration, repeat, alternate } = segment
  if (time <= 0 || !duration) return time <= 0 ? 0 : duration
  if (time >= length(segment)) return alternate && repeat % 2 ? 0 : duration
  const play = Math.floor(time / duration),
    within = time - play * duration
  return alternate && play % 2 ? duration - within : within
}

export function curveOf(
  ref: CurveRef | undefined,
  curves: Readonly<Record<string, CurveDescription>>,
): CurveDescription {
  if (typeof ref !== 'string') return ref ?? {}
  const curve = curves[ref] ?? springs[ref]
  if (!curve) throw new TypeError(`Unknown curve "${ref}".`)
  return curve
}

function css(ease: EasingFunction): string {
  if (ease === linear) return 'linear'
  const bezier = bezierOf(ease)
  return bezier ? `cubic-bezier(${bezier})` : progressCSS(ease, 1, 1 / 40)
}

/** A CSS `linear()` easing through `progress` sampled on [0, span]. */
export function progressCSS(
  progress: (time: number) => number,
  span: number,
  step: number,
) {
  const points: string[] = []
  for (let time = 0; ; time = Math.min(span, time + step)) {
    points.push(`${+progress(time).toFixed(4)} ${+((time / span) * 100).toFixed(3)}%`)
    if (time >= span) break
  }
  return `linear(${points})`
}

function easingOf(description: EasingDescription): EasingFunction {
  if (typeof description === 'object' && 'samples' in description) {
    const samples = description.samples
    return (p) => {
      const position = Math.min(1, Math.max(0, p)) * (samples.length - 1)
      const index = Math.min(samples.length - 2, Math.floor(position))
      return (
        samples[index]! + (samples[index + 1]! - samples[index]!) * (position - index)
      )
    }
  }
  return Array.isArray(description)
    ? cubicBezier(...(description as [number, number, number, number]))
    : resolveEasing(description as EasingName)
}

const physical = /^(x|y|scale[XY]?|rotate[XY]?)$/

export const isSpring = (curve: CurveDescription, property: string, frames: number) =>
  curve.type
    ? curve.type === 'spring'
    : ['stiffness', 'damping', 'mass', 'bounce', 'velocity'].some(
        (key) => curve[key as keyof CurveDescription] !== undefined,
      ) ||
      !(
        curve.duration !== undefined ||
        curve.ease !== undefined ||
        curve.times !== undefined ||
        frames > 2 ||
        !physical.test(property)
      )

const precisionOf = (property: string) =>
  /^[xy]$/.test(property)
    ? 0.25
    : /^rotate|Width|Radius/.test(property)
      ? 0.1
      : /^scale/.test(property)
        ? 0.001
        : 0.002

/** `velocity` is in units per second along the property, from the interrupted motion. */
export function segment(
  property: string,
  curve: CurveDescription,
  frames: readonly Frame[],
  start: number,
  velocity: number,
  slowdown = 1,
): Segment {
  const first = frames[0]!,
    last = frames.at(-1)!
  const repeat = curve.repeat === 'infinite' ? Infinity : ((curve.repeat as number) ?? 0)
  const timing = { start, repeat, alternate: curve.repeatType === 'reverse' }
  if (isSpring(curve, property, frames.length)) {
    const physics = springPhysics(curve as SpringParams)
    const numeric = typeof first === 'number' && typeof last === 'number'
    const motion = numeric
      ? solveSpring(
          physics,
          first,
          last,
          (velocity + ((curve.velocity as number | undefined) ?? 0)) * slowdown,
          precisionOf(property),
        )
      : solveSpring(physics, 0, 1, 0, 0.001)
    const duration = motion.duration * slowdown
    const position = (time: number) => motion.position(time / slowdown)
    const progress = numeric
      ? (time: number) => (first === last ? 1 : (position(time) - first) / (last - first))
      : position
    const steps = Math.max(1, Math.ceil((duration / 1000) * 60))
    const distance = (i: number) => Math.abs(progress((i / steps) * duration) - 1)
    let i = steps,
      farthest = 0
    for (let j = 0; j < steps; j++) farthest = Math.max(farthest, distance(j))
    while (i > 0 && distance(i - 1) <= farthest * 0.05) i--
    const result: Segment = {
      ...timing,
      arrival: repeat ? duration && duration * (repeat + 1) : (i / steps) * duration,
      duration,
      frames: [first, last],
      offsets: [0, 1],
      easings: first === last ? [] : [progressCSS(progress, duration, STEP)],
      progress: (time) => progress(local(result, time)),
      spring: physics,
      ...(numeric && {
        at: (time: number) => position(local(result, time)),
        speed: (time: number) =>
          motion.velocity(local(result, time) / slowdown) / slowdown,
      }),
    }
    return result
  }
  const duration = ((curve.duration as number | undefined) ?? 300) * slowdown
  const offsets =
    curve.times ?? frames.map((_, index) => index / Math.max(1, frames.length - 1))
  const list = Array.isArray(curve.ease) && typeof curve.ease[0] !== 'number'
  const eases = frames
    .slice(1)
    .map((_, index) =>
      easingOf(
        (list
          ? (curve.ease as readonly EasingDescription[])[index]
          : (curve.ease as EasingDescription | undefined)) ?? 'easeOut',
      ),
    )
  const position = (time: number) => {
    const p = duration ? local(result, time) / duration : 1
    let index = 0
    while (index < offsets.length - 2 && p > offsets[index + 1]!) index++
    const span = offsets[index + 1]! - offsets[index]!
    return index + eases[index]!(span ? (p - offsets[index]!) / span : 1)
  }
  const at = (time: number) => {
    const p = position(time),
      index = Math.min(frames.length - 2, Math.floor(p))
    const a = frames[index] as number
    return a + ((frames[index + 1] as number) - a) * (p - index)
  }
  const result: Segment = {
    ...timing,
    arrival: duration && duration * (repeat + 1),
    duration,
    frames,
    offsets,
    easings: eases.map(css),
    progress: (time) => position(time) / Math.max(1, frames.length - 1),
    ...(frames.every((frame) => typeof frame === 'number') && {
      at,
      speed: (time: number) => (at(time + 0.5) - at(time - 0.5)) * 1000,
    }),
  }
  return result
}

const springy = (curve: CurveDescription) =>
  curve.type === 'spring' ||
  ['stiffness', 'damping', 'mass', 'bounce', 'velocity'].some(
    (key) => curve[key as keyof CurveDescription] !== undefined,
  )

/** The same merge as `animate()` options over a preset or a per-property override. */
export function merged(base: CurveDescription, override?: CurveDescription) {
  if (!override) return base
  if (
    Object.keys(override).every((key) => timingKeys.includes(key)) ||
    !(springy(base) || springy(override))
  )
    return { ...base, ...override }
  const timing = Object.fromEntries(
    Object.entries(base).filter(([key]) => timingKeys.includes(key)),
  )
  return { ...timing, ...override }
}

/** The rest of a segment from `elapsed`, as keyframes and a transition for the engine. */
export function remainder(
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
