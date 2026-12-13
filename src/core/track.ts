import { clampDecoration, isDecorationProperty } from './decoration.js'
import {
  bezierOf,
  easingName,
  isBuiltinEasing,
  linear,
  type EasingFunction,
} from './easing.js'
import { sampleCurve, type SampledCurve } from './sampling.js'
import type { CurveTable } from './curve-tables.js'
import { solveDecay } from './decay.js'
import { solveGravity } from './gravity.js'
import { solveDragRelease } from './drag-physics.js'
import { precision, type Property } from './properties.js'
import { solveSpring, springPhysics, springTrajectory } from './spring.js'
import type { Curve, RepeatDelayRange, ResolvedTransition } from './transition.js'
import { colorMixer, isColorProperty, type ColorProperty } from './color.js'

/** Resolved by the caller, never read from a platform or a global configuration. */
export interface CompilationSettings {
  timeScale: number
  reducedMotion: boolean
}

/**
 * One property animated over time. The curve is computed here and sampled,
 * so the platform plays plain keyframes and nothing runs in JavaScript per frame.
 */
export interface Track {
  readonly property: Property
  readonly delay: number
  /** One iteration, in milliseconds. */
  readonly duration: number
  readonly repeat: number
  readonly reverse: boolean
  /** Offsets from 0 to 1 within one iteration, paired with `values`. */
  readonly times: readonly number[]
  readonly values: readonly number[]
  /** Where the property is left once the track is over. */
  readonly to: number
  /** Milliseconds from the start until the end of the last iteration. */
  readonly end: number
  /** When it looks done: a spring is close to its target and stays there, long before it settles. */
  readonly arrival: number
  /** Setup diagnostics; absent on exact linear tracks and compound representations. */
  readonly sampling?: SampledCurve['sampling']
  valueAt(elapsed: number): number
  /** Units per second. */
  velocityAt(elapsed: number): number
}

export interface Motion {
  duration: number
  position(time: number): number
  velocity(time: number): number
  times: number[]
  values: number[]
  sampling?: SampledCurve['sampling']
  arrival?: number
}

const SAMPLES_PER_SECOND = 60
const MAX_DECAY_SAMPLES = 6000
const ARRIVAL_TOLERANCE = 0.05
const SHARED_MOTIONS = 64

const motions = new Map<string, Motion>()
const easingIds = new WeakMap<EasingFunction, number>()
let nextEasingId = 0

function easingKey(ease: EasingFunction) {
  // A user function may not be pure, so only built-in easings and Bézier curves are shared.
  if (!isBuiltinEasing(ease)) return undefined
  let id = easingIds.get(ease)
  if (id === undefined) easingIds.set(ease, (id = nextEasingId++))
  return id
}

function curveKey(curve: Curve, velocity: number) {
  switch (curve.type) {
    case 'spring': {
      const { stiffness, damping, mass } = curve.physics
      return `s${stiffness};${damping};${mass};${curve.velocity ?? velocity}`
    }
    case 'gravity':
      return `g${curve.acceleration};${curve.restitution};${curve.velocity ?? velocity}`
    case 'decay':
      return `d${curve.friction};${curve.velocity};${curve.snap ?? ''}`
    case 'drag':
      return `r${curve.velocity};${curve.friction};${curve.bounds};${curve.snap ?? ''};${curve.rubberband}`
    case 'tween': {
      const eases = curve.ease.map(easingKey)
      const track = curve.track === undefined ? '' : easingKey(curve.track)
      if (track === undefined || eases.includes(undefined)) return undefined
      return `t${curve.duration};${eases};${curve.times ?? ''};${track}`
    }
  }
}

function motionKey(
  property: Property,
  keyframes: readonly number[],
  curve: Curve,
  velocity: number,
  slowdown: number,
) {
  const shape = curveKey(curve, velocity)
  return shape === undefined ? undefined : `${property}|${slowdown}|${keyframes}|${shape}`
}

const stableEasing = (ease: EasingFunction) =>
  ease === linear ? 'linear' : (easingName(ease) ?? bezierOf(ease)?.join(' '))

/** The same inputs as `motionKey`, named so that a build and the app agree on them. */
export function curveTableKey(
  property: Property,
  keyframes: readonly number[],
  curve: Curve,
  velocity: number,
  slowdown: number,
) {
  let shape: string | undefined
  if (curve.type === 'spring') {
    const { stiffness, damping, mass } = curve.physics
    shape = `s${stiffness};${damping};${mass};${curve.velocity ?? velocity}`
  } else if (curve.type === 'tween' && (!curve.track || curve.track === linear)) {
    const eases = curve.ease.map((ease) => stableEasing(ease))
    if (!eases.includes(undefined))
      shape = `t${curve.duration};${eases.join(',')};${curve.times ?? ''}`
  }
  return shape === undefined ? undefined : `${property}|${slowdown}|${keyframes}|${shape}`
}

type TableLookup = (
  property: Property,
  keyframes: readonly number[],
  curve: Curve,
  velocity: number,
  slowdown: number,
) => Motion | undefined

let lookupTable: TableLookup | undefined

/** Installed by `registerCurveTables`, so apps without tables carry none of this. */
export function useCurveTables(lookup: TableLookup) {
  lookupTable = lookup
}

/** The motion a registered table describes, with the closed form for interruptions. */
export function tableMotion(
  property: Property,
  keyframes: readonly number[],
  curve: Curve,
  velocity: number,
  slowdown: number,
  table: CurveTable,
): Motion | undefined {
  const [, duration, arrival, times, values] = table
  const base = duration / slowdown
  let motion: Motion
  if (curve.type === 'spring') {
    const to = keyframes[1]!
    const trajectory = springTrajectory(
      curve.physics,
      keyframes[0]!,
      to,
      curve.velocity ?? velocity * slowdown,
    )
    motion = {
      duration: base,
      times: times as number[],
      values: values as number[],
      position: (time) => (time >= base ? to : trajectory.position(time)),
      velocity: (time) => (time >= base ? 0 : trajectory.velocity(time)),
    }
  } else if (curve.type === 'tween') {
    motion = tween(property, keyframes, curve, slowdown, table)
  } else return undefined
  return { ...slow(motion, slowdown), arrival }
}

/** What a build step registers so that `createTrack` skips sampling these inputs. */
export function sampleCurveTable(
  property: Property,
  keyframes: readonly number[],
  transition: ResolvedTransition,
  velocity: number,
  settings: Readonly<CompilationSettings>,
): CurveTable | undefined {
  const { curve } = transition
  const slowdown = 1 / settings.timeScale
  if (isColorProperty(property)) return undefined
  if (property !== 'opacity' && settings.reducedMotion) return undefined
  const key = curveTableKey(property, keyframes, curve, velocity, slowdown)
  if (key === undefined || keyframes.length < 2) return undefined
  if (curve.type === 'spring' && keyframes.length !== 2) return undefined
  const motion = slow(
    curve.type === 'spring'
      ? spring(property, keyframes, curve, velocity * slowdown, slowdown)
      : tween(property, keyframes, curve as Extract<Curve, { type: 'tween' }>, slowdown),
    slowdown,
  )
  return [key, motion.duration, sharedArrival(motion), motion.times, motion.values]
}

function sharedMotion(key: string) {
  const motion = motions.get(key)
  if (motion) {
    motions.delete(key)
    motions.set(key, motion)
  }
  return motion
}

function shareMotion(key: string, motion: Motion) {
  motions.set(key, motion)
  if (motions.size > SHARED_MOTIONS) motions.delete(motions.keys().next().value!)
}

/** Sampling benchmarks measure the work itself, not a shared result. */
export function forgetSharedMotions() {
  motions.clear()
}

function sharedArrival(motion: Motion) {
  return (motion.arrival ??= arrival(motion))
}

export function createTrack(
  property: Property,
  keyframes: readonly number[],
  transition: ResolvedTransition,
  velocity: number,
  settings: Readonly<CompilationSettings>,
): Track {
  if (!Number.isFinite(settings.timeScale) || settings.timeScale <= 0)
    throw new RangeError('timeScale must be a finite number greater than zero.')
  if (isColorProperty(property))
    return colorTrack(property, keyframes, transition, settings)
  const { curve } = transition
  if (property !== 'opacity' && settings.reducedMotion)
    return instantTrack(
      property,
      restingValue(property, keyframes, curve, transition.repeat, transition.reverse),
    )
  const slowdown = 1 / settings.timeScale
  const delay = transition.delay * slowdown
  // Rows of a stagger, and repeated calls, sample the same trajectory once.
  // Their tracks then share its keyframe arrays, which nothing mutates.
  const key = motionKey(property, keyframes, curve, velocity, slowdown)
  let played = key === undefined ? undefined : sharedMotion(key)
  if (!played) {
    played =
      lookupTable?.(property, keyframes, curve, velocity, slowdown) ??
      slow(
        curve.type === 'spring'
          ? spring(property, keyframes, curve, velocity * slowdown, slowdown)
          : curve.type === 'drag'
            ? dragMotion(property, keyframes[0]!, curve, slowdown)
            : curve.type === 'decay'
              ? decay(property, keyframes[0]!, curve, slowdown)
              : curve.type === 'gravity'
                ? gravity(property, keyframes, curve, velocity * slowdown, slowdown)
                : tween(property, keyframes, curve, slowdown),
        slowdown,
      )
    if (key !== undefined) shareMotion(key, played)
  }
  const { motion, repeat, reverse } = pauseBetweenRepeats(
    played,
    transition.repeat,
    transition.reverse,
    transition.repeatDelay ?? 0,
    slowdown,
    transition.seed,
  )
  const { duration } = motion
  const first = motion.values[0]!
  const last = motion.values.at(-1)!
  const finite = Number.isFinite(repeat)
  const endsBackwards = reverse && finite && repeat % 2 === 1
  const end = delay + (duration === 0 ? 0 : duration * (repeat + 1))

  const localTime = (elapsed: number): [time: number, direction: number] => {
    const time = elapsed - delay
    if (time <= 0) return [0, 1]
    if (time >= end - delay) return [endsBackwards ? 0 : duration, 1]
    const iteration = Math.floor(time / duration)
    const local = time - iteration * duration
    return reverse && iteration % 2 === 1 ? [duration - local, -1] : [local, 1]
  }

  const track: Track = {
    property,
    delay,
    duration,
    repeat,
    reverse,
    times: motion.times,
    values: motion.values,
    sampling: motion.sampling,
    to: !finite || endsBackwards ? first : last,
    end,
    arrival:
      (curve.type === 'spring' ||
        curve.type === 'drag' ||
        (curve.type === 'decay' && curve.snap !== undefined)) &&
      transition.repeat === 0
        ? delay + sharedArrival(motion)
        : end,
    valueAt: (elapsed) => motion.position(localTime(elapsed)[0]),
    velocityAt: (elapsed) => {
      // At the exact handoff, retain the incoming spring velocity.
      if (
        elapsed < delay ||
        (elapsed === delay && curve.type !== 'spring' && curve.type !== 'gravity') ||
        elapsed >= end
      )
        return 0
      const [time, direction] = localTime(elapsed)
      return motion.velocity(time) * direction
    },
  }
  if (!isDecorationProperty(property)) return track
  return {
    ...track,
    values: track.values.map((value) => clampDecoration(property, value)),
    to: clampDecoration(property, track.to),
    valueAt: (elapsed) => clampDecoration(property, track.valueAt(elapsed)),
  }
}

/** Already at its end: the engine writes the value and plays nothing. */
export function instantTrack(property: Property, value: number): Track {
  const to = isDecorationProperty(property) ? clampDecoration(property, value) : value
  return {
    property,
    delay: 0,
    duration: 0,
    repeat: 0,
    reverse: false,
    times: [0, 1],
    values: [to, to],
    to,
    end: 0,
    arrival: 0,
    valueAt: () => to,
    velocityAt: () => 0,
  }
}

function restingValue(
  property: Property,
  keyframes: readonly number[],
  curve: Curve,
  repeat: number,
  reverse: boolean,
) {
  const first = keyframes[0]!
  if (!Number.isFinite(repeat) || (reverse && repeat % 2 === 1)) return first
  if (curve.type === 'drag') return solveDragRelease(first, curve).to
  if (curve.type !== 'decay') return keyframes.at(-1)!
  const landing = solveDecay(
    first,
    curve.velocity,
    curve.friction,
    precision[property],
  ).to
  return curve.snap ? closest(curve.snap, landing) : landing
}

function closest(stops: readonly number[], target: number) {
  return stops.reduce((best, stop) =>
    Math.abs(stop - target) < Math.abs(best - target) ? stop : best,
  )
}

function colorTrack(
  property: ColorProperty,
  colors: readonly number[],
  transition: ResolvedTransition,
  settings: Readonly<CompilationSettings>,
): Track {
  const progress = createTrack(
    'opacity',
    colors.map((_, i) => i),
    transition,
    0,
    settings,
  )
  const mixes = colors.slice(1).map((color, i) => colorMixer(colors[i]!, color))
  const colorAt = (position: number) => {
    const p = Math.max(0, Math.min(colors.length - 1, position))
    const segment = Math.min(mixes.length - 1, Math.floor(p))
    return mixes[segment]!(p - segment)
  }
  // Linear timing still needs intermediate colors: native RGB interpolation is
  // only the short bridge between these perceptually spaced samples.
  const steps = Math.max(
    1,
    Math.min(
      MAX_DECAY_SAMPLES,
      Math.ceil((progress.duration / 1000) * SAMPLES_PER_SECOND),
    ),
  )
  const times = [
    ...new Set([
      ...progress.times,
      ...Array.from({ length: steps + 1 }, (_, i) => i / steps),
    ]),
  ].sort((a, b) => a - b)
  return {
    ...progress,
    property,
    times,
    values: times.map((time) =>
      colorAt(
        time === 0
          ? progress.values[0]!
          : time === 1
            ? progress.values.at(-1)!
            : progress.valueAt(progress.delay + time * progress.duration),
      ),
    ),
    to: colorAt(progress.to),
    valueAt: (elapsed) => colorAt(progress.valueAt(elapsed)),
    // Packed colors have no scalar velocity to carry into another spring.
    velocityAt: () => 0,
  }
}

/** An endless loop with drawn pauses plays this many of them, then starts over. */
const DRAWN_CYCLES = 16

/**
 * Holds the end value for `delay` ms before each repeat, inside the keyframes, so both
 * platforms play it natively. Finite repeats are laid out one after another, with no
 * wait after the last; endless ones loop a cycle that waits at each turn,
 * or DRAWN_CYCLES cycles when the waits are drawn from a range.
 */
function pauseBetweenRepeats(
  motion: Motion,
  repeat: number,
  reverse: boolean,
  delay: number | RepeatDelayRange,
  slowdown: number,
  seed = Math.random(),
): { motion: Motion; repeat: number; reverse: boolean } {
  const [shortest, longest] = typeof delay === 'number' ? [delay, delay] : delay
  if (longest <= 0 || repeat <= 0 || motion.duration === 0)
    return { motion, repeat, reverse }
  const draw = random(seed)
  const pause = () => (shortest + draw() * (longest - shortest)) * slowdown
  type Segment = { kind: 'forward' | 'backward' | 'hold'; duration: number }
  const play = (backward: boolean): Segment => ({
    kind: backward ? 'backward' : 'forward',
    duration: motion.duration,
  })
  const hold = (): Segment => ({ kind: 'hold', duration: pause() })
  const segments: Segment[] = []
  if (Number.isFinite(repeat))
    for (let i = 0; i <= repeat; i++) {
      if (i > 0) segments.push(hold())
      segments.push(play(reverse && i % 2 === 1))
    }
  else {
    const cycles = shortest === longest ? (reverse ? 2 : 1) : DRAWN_CYCLES
    for (let i = 0; i < cycles; i++) segments.push(play(reverse && i % 2 === 1), hold())
  }

  const total = segments.reduce((sum, segment) => sum + segment.duration, 0)
  const starts = segments.map((_, i) =>
    segments.slice(0, i).reduce((sum, segment) => sum + segment.duration, 0),
  )
  const last = motion.values.length - 1
  const endOf = (i: number) => {
    const segment = segments[i]!
    if (segment.kind === 'forward') return motion.values[last]!
    if (segment.kind === 'backward') return motion.values[0]!
    return endOf(i - 1)
  }

  const times: number[] = []
  const values: number[] = []
  segments.forEach((segment, i) => {
    const start = starts[i]!
    if (segment.kind === 'hold') {
      const held = endOf(i - 1)
      const next = segments[i + 1]
      const jumps =
        next !== undefined &&
        (next.kind === 'forward' ? motion.values[0] : motion.values[last]) !== held
      // A loop jumps back to its start at the end of the hold, not across it.
      const jump = jumps ? Math.min(1, segment.duration / 10) : 0
      times.push((start + segment.duration - jump) / total)
      values.push(held)
      return
    }
    for (let k = 0; k <= last; k++) {
      const index = segment.kind === 'forward' ? k : last - k
      const offset = motion.times[index]!
      const time = segment.kind === 'forward' ? offset : 1 - offset
      if (k === 0 && i > 0 && values.at(-1) === motion.values[index]) continue
      times.push((start + time * motion.duration) / total)
      values.push(motion.values[index]!)
    }
  })

  const locate = (time: number) => {
    let i = 0
    while (i < segments.length - 1 && time >= starts[i + 1]!) i++
    return [i, time - starts[i]!] as const
  }
  return {
    motion: {
      duration: total,
      times,
      values,
      position: (time) => {
        const [i, local] = locate(Math.max(0, Math.min(total, time)))
        const segment = segments[i]!
        if (segment.kind === 'hold') return endOf(i - 1)
        return motion.position(
          segment.kind === 'forward' ? local : motion.duration - local,
        )
      },
      velocity: (time) => {
        const [i, local] = locate(Math.max(0, Math.min(total, time)))
        const segment = segments[i]!
        if (segment.kind === 'hold') return 0
        return segment.kind === 'forward'
          ? motion.velocity(local)
          : -motion.velocity(motion.duration - local)
      },
    },
    repeat: Number.isFinite(repeat) ? 0 : Infinity,
    reverse: false,
  }
}

/** Mulberry32: the same seed draws the same pauses for every track of one animation. */
function random(seed: number) {
  let state = Math.floor(seed * 2 ** 32) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** Plays the same trajectory over a longer or shorter time. */
function slow(motion: Motion, factor: number): Motion {
  if (factor === 1) return motion
  return {
    ...motion,
    duration: motion.duration * factor,
    position: (time) => motion.position(time / factor),
    velocity: (time) => motion.velocity(time / factor) / factor,
  }
}

/** Keyframes per second of playback, so slowed curves stay smooth. */
function samples(duration: number, density: number) {
  return Math.max(
    1,
    Math.min(
      MAX_DECAY_SAMPLES,
      Math.ceil(((duration * density) / 1000) * SAMPLES_PER_SECOND),
    ),
  )
}

function samplingProjection(property: Property) {
  return isDecorationProperty(property)
    ? {
        apply: (value: number) => clampDecoration(property, value),
        breaks: property === 'shadowOpacity' ? [0, 1] : [0],
      }
    : undefined
}

function dragMotion(
  property: Property,
  from: number,
  curve: Extract<Curve, { type: 'drag' }>,
  density: number,
): Motion {
  const motion = solveDragRelease(from, curve)
  return {
    ...motion,
    ...sampleCurve({
      duration: motion.duration,
      position: motion.position,
      tolerance: precision[property],
      projection: samplingProjection(property),
      slowdown: density,
    }),
  }
}

function gravity(
  property: Property,
  [from, to]: readonly number[],
  curve: Extract<Curve, { type: 'gravity' }>,
  velocity: number,
  density: number,
): Motion {
  const motion = solveGravity(
    from!,
    to!,
    curve.acceleration,
    curve.restitution,
    curve.velocity ?? velocity,
    precision[property],
  )
  return {
    ...motion,
    ...sampleCurve({
      duration: motion.duration,
      position: motion.position,
      tolerance: precision[property],
      breakpoints: motion.breakpoints,
      errorBound: motion.interpolationError,
      slowdown: density,
    }),
  }
}

function decay(
  property: Property,
  from: number,
  curve: Extract<Curve, { type: 'decay' }>,
  density: number,
): Motion {
  const motion = solveDecay(from, curve.velocity, curve.friction, precision[property])
  if (curve.snap) {
    return spring(
      property,
      [from, closest(curve.snap, motion.to)],
      { type: 'spring', physics: springPhysics({}), velocity: curve.velocity },
      0,
      density,
    )
  }

  return {
    ...motion,
    ...sampleCurve({
      duration: motion.duration,
      position: motion.position,
      tolerance: precision[property],
      projection: samplingProjection(property),
      errorBound: motion.interpolationError,
      slowdown: density,
    }),
  }
}

function arrival({ position, values, duration }: Motion) {
  // Sequence timing is a compatibility contract, independent of the native representation.
  // Retain the previous 60 Hz arrival grid without allocating its keyframe arrays.
  const steps = samples(duration, 1),
    target = values.at(-1)!
  let distance = 0
  for (let i = 0; i < steps; i++)
    distance = Math.max(distance, Math.abs(position((i / steps) * duration) - target))
  const tolerance = distance * ARRIVAL_TOLERANCE
  let i = steps
  while (i > 0 && Math.abs(position(((i - 1) / steps) * duration) - target) <= tolerance)
    i--
  return (i / steps) * duration
}

function spring(
  property: Property,
  [from, to]: readonly number[],
  curve: Extract<Curve, { type: 'spring' }>,
  velocity: number,
  density: number,
): Motion {
  const motion = solveSpring(
    curve.physics,
    from!,
    to!,
    curve.velocity ?? velocity,
    precision[property],
  )
  return {
    ...motion,
    ...sampleCurve({
      duration: motion.duration,
      position: motion.position,
      tolerance: precision[property],
      projection: samplingProjection(property),
      errorBound: motion.interpolationError,
      slowdown: density,
    }),
  }
}

function tween(
  property: Property,
  keyframes: readonly number[],
  curve: Extract<Curve, { type: 'tween' }>,
  density: number,
  table?: CurveTable,
): Motion {
  if (curve.track && curve.track !== linear)
    return easedTrack(property, keyframes, curve, density)
  const { duration, ease } = curve
  const offsets = curve.times ?? keyframes.map((_, i) => i / (keyframes.length - 1))

  const position = (time: number) => {
    const progress = duration > 0 ? Math.min(Math.max(time / duration, 0), 1) : 1
    let i = 0
    while (i < offsets.length - 2 && progress > offsets[i + 1]!) i++
    const start = offsets[i]!
    const span = offsets[i + 1]! - start
    const local = span > 0 ? (progress - start) / span : 1
    const from = keyframes[i]!
    return from + (keyframes[i + 1]! - from) * ease[i]!(local)
  }

  const velocity = (time: number) => (position(time + 0.5) - position(time - 0.5)) * 1000
  if (table)
    return {
      duration,
      position,
      velocity,
      times: table[3] as number[],
      values: table[4] as number[],
    }
  const times = [0]
  const values = [keyframes[0]!]
  let sampling: SampledCurve['sampling'] | undefined
  for (let i = 0; i < keyframes.length - 1; i++) {
    const start = offsets[i]!
    const span = offsets[i + 1]! - start
    const from = keyframes[i]!
    const to = keyframes[i + 1]!
    const easing = ease[i]!
    if (easing === linear || from === to || span === 0 || duration === 0) {
      times.push(start + span)
      values.push(to)
    } else {
      const sampled = sampleCurve({
        duration: span * duration,
        slowdown: density,
        tolerance: precision[property],
        projection: samplingProjection(property),
        custom: !isBuiltinEasing(easing),
        position: (t) =>
          t >= span * duration ? to : from + (to - from) * easing(t / (span * duration)),
      })
      sampling = sampling
        ? {
            ...sampled.sampling,
            method:
              sampling.method === 'uniform-fallback'
                ? sampling.method
                : sampled.sampling.method,
            reason: sampling.reason ?? sampled.sampling.reason,
            evaluations: sampling.evaluations + sampled.sampling.evaluations,
          }
        : sampled.sampling
      for (let j = 1; j < sampled.times.length; j++) {
        times.push(
          j === sampled.times.length - 1
            ? offsets[i + 1]!
            : start + span * sampled.times[j]!,
        )
        values.push(sampled.values[j]!)
      }
    }
  }

  return { duration, position, velocity, times, values, sampling }
}

/** One easing over the whole timeline, retaining crossings of piecewise keyframe seams. */
function easedTrack(
  property: Property,
  keyframes: readonly number[],
  curve: Extract<Curve, { type: 'tween' }>,
  density: number,
): Motion {
  const { duration, track: ease = linear } = curve
  const offsets = curve.times ?? keyframes.map((_, i) => i / (keyframes.length - 1))
  const last = keyframes.length - 1

  // Like `interpolate`, an easing past 0 or 1 extends the first or last segment.
  const at = (progress: number) => {
    let i = 0
    while (i < last - 1 && progress > offsets[i + 1]!) i++
    const start = offsets[i]!
    const span = offsets[i + 1]! - start
    const from = keyframes[i]!
    const to = keyframes[i + 1]!
    if (span <= 0) return progress < start ? from : to
    return from + ((to - from) * (progress - start)) / span
  }
  const position = (time: number) =>
    at(ease(duration > 0 ? Math.min(Math.max(time / duration, 0), 1) : 1))

  // Invert each logical knot separately: even adjacent knots making a very narrow
  // pulse must survive. Custom functions may have undetected crossings; see sampling limits.
  const breakpoints: number[] = []
  const probes = 64
  const eased = Array.from({ length: probes + 1 }, (_, i) => ease(i / probes))
  for (const offset of offsets.slice(1, -1)) {
    for (let i = 0; i < probes; i++) {
      const left = eased[i]!,
        right = eased[i + 1]!
      if (
        offset < Math.min(left, right) ||
        offset > Math.max(left, right) ||
        left === right
      )
        continue
      let a = i / probes,
        b = (i + 1) / probes
      for (let step = 0; step < 40; step++) {
        const mid = (a + b) / 2,
          value = ease(mid)
        if (value < offset === left < right) a = mid
        else b = mid
      }
      breakpoints.push(((a + b) / 2) * duration)
    }
  }
  const sampled = sampleCurve({
    duration,
    slowdown: density,
    tolerance: precision[property],
    projection: samplingProjection(property),
    custom: !isBuiltinEasing(ease),
    breakpoints,
    position: (t) => (t >= duration ? keyframes[last]! : position(t)),
  })
  return {
    duration,
    position,
    velocity: (time) => (position(time + 0.5) - position(time - 0.5)) * 1000,
    ...sampled,
  }
}
