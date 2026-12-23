import { isColorProperty } from './color.js'
import {
  assertDocument,
  motionArguments,
  resolveParameters,
  type MotionDescription,
  type MotionDocument,
} from './description.js'
import { compilePath, type PathProperty } from './path-track.js'
import { defaults, precision, type Property } from './properties.js'
import { parsePosition } from './sequence.js'
import { checkStagger, staggerDelay, type StaggerInput } from './stagger.js'
import { parsePath } from './svg-path.js'
import { createTrack, type Track } from './track.js'
import {
  fitTransition,
  mergeTransitions,
  resolveTransition,
  springs,
  type SpringName,
  type Transition,
} from './transition.js'

export type SceneValue = number | string
export type SceneValues = Readonly<Record<string, SceneValue>>

export interface SceneOptions {
  /** Which sequence to play. Optional when the document has only one. */
  sequence?: string
  /** Values before the first step. Animated colors need one unless their keyframes start explicitly. */
  nodes?: Readonly<Record<string, SceneValues>>
  /** The nodes behind a target slot, in stagger order. A slot defaults to one node with its name. */
  targets?: Readonly<Record<string, readonly string[]>>
  parameters?: Readonly<Record<string, number>>
  reducedMotion?: boolean
  /** Fixes the pauses drawn from a `repeatDelay` range. */
  seed?: number
}

export interface SceneFrame {
  /** Milliseconds, clamped to the scene. */
  readonly time: number
  readonly nodes: Readonly<Record<string, SceneValues>>
}

export interface SceneCue {
  readonly name: string
  readonly at: number
}

export interface SampledScene {
  /** Milliseconds until everything settles; Infinity when a step repeats forever. */
  readonly duration: number
  readonly cues: readonly SceneCue[]
  /** The whole scene at one instant. Order, direction and earlier calls make no difference. */
  sampleAt(time: number): SceneFrame
  /** Every frame at a fixed rate, from the start until the scene has settled. */
  frames(fps: number): Generator<SceneFrame, void, undefined>
}

interface Clip {
  start: number
  track: Track
}
interface Channel {
  property: string
  core: Property
  layer: string | undefined
  initial: number | undefined
  clips: Clip[]
}
type Frame = number | string | null

const multiplies = (property: string) =>
  property === 'opacity' || property.startsWith('scale')
const composes = (property: string) => Object.hasOwn(defaults, property)

function coreProperty(property: string): Property {
  if (Object.hasOwn(precision, property)) return property as Property
  if (/Color$/.test(property)) return 'borderColor'
  return /Width$/.test(property) ? 'borderWidth' : 'borderRadius'
}

function parseColor(value: string): number {
  const text = value.trim().toLowerCase()
  if (text === 'transparent') return 0
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(text)?.[1]
  if (hex) {
    const full = hex.length < 6 ? hex.replace(/./g, '$&$&') : hex
    const alpha = full.length === 8 ? full.slice(6) : 'ff'
    return parseInt(alpha + full.slice(0, 6), 16)
  }
  const channels = /^rgba?\(([^()]+)\)$/
    .exec(text)?.[1]
    ?.split(/[\s,/]+/)
    .filter(Boolean)
  if (channels && (channels.length === 3 || channels.length === 4)) {
    const [r, g, b, a = 1] = channels.map((channel, index) => {
      const number = parseFloat(channel)
      if (!channel.endsWith('%')) return Number(channel)
      return index === 3 ? number / 100 : (number / 100) * 255
    }) as [number, number, number, number?]
    const byte = (channel: number) => Math.round(Math.min(255, Math.max(0, channel)))
    if ([r, g, b, a].every(Number.isFinite))
      return ((byte(a * 255) << 24) | (byte(r) << 16) | (byte(g) << 8) | byte(b)) >>> 0
  }
  throw new TypeError(`A sampled scene reads hex and rgb() colors, not "${value}".`)
}

const formatColor = (value: number) =>
  `rgba(${(value >>> 16) & 255}, ${(value >>> 8) & 255}, ${value & 255}, ${+((value >>> 24) / 255).toFixed(4)})`

function numeric(property: string, core: Property, value: SceneValue): number {
  if (isColorProperty(core)) {
    if (typeof value === 'string') return parseColor(value)
  } else if (typeof value === 'number' && Number.isFinite(value)) return value
  throw new TypeError(
    isColorProperty(core)
      ? `"${property}" needs a color.`
      : `"${property}" needs a finite number: a scene has no layout to resolve "${value}" against.`,
  )
}

const expand = (property: string) =>
  property === 'scale' ? ['scaleX', 'scaleY'] : [property]

const named = (transition: Transition | SpringName) =>
  typeof transition === 'string' ? springs[transition] : transition

function clipAt(channel: Channel, time: number) {
  const { clips } = channel
  let low = 0,
    high = clips.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (clips[middle]!.start <= time) low = middle + 1
    else high = middle
  }
  return clips[low - 1]
}

const valueAt = (channel: Channel, time: number) => {
  const clip = clipAt(channel, time)
  return clip ? clip.track.valueAt(time - clip.start) : channel.initial
}

/**
 * Plans a document's sequence with the curves `animate()` plays, then answers what
 * every node looks like at any instant. It needs no view, clock or animation frame.
 */
export function createScene(
  document: MotionDocument,
  options: SceneOptions = {},
): SampledScene {
  assertDocument(document)
  const settings = { timeScale: 1, reducedMotion: options.reducedMotion ?? false }
  const sequences = document.sequences ?? {}
  const names = Object.keys(sequences)
  const name = options.sequence ?? (names.length === 1 ? names[0]! : undefined)
  if (name === undefined || !Object.hasOwn(sequences, name))
    throw new RangeError(
      name === undefined
        ? `Choose a sequence: ${names.join(', ') || 'the document has none'}.`
        : `Unknown sequence "${name}".`,
    )
  const { steps } = sequences[name]!
  const nodes = new Map<string, Map<string, Channel>>()
  const cues: SceneCue[] = []

  const channelOf = (node: string, property: string, layer?: string) => {
    let channels = nodes.get(node)
    if (!channels) nodes.set(node, (channels = new Map()))
    const key = JSON.stringify([property, layer ?? null])
    let channel = channels.get(key)
    if (!channel) {
      const core = coreProperty(property)
      channel = {
        property,
        core,
        layer,
        initial: composes(property)
          ? multiplies(property)
            ? 1
            : 0
          : isColorProperty(core)
            ? undefined
            : 0,
        clips: [],
      }
      channels.set(key, channel)
    }
    return channel
  }

  for (const [node, values] of Object.entries(options.nodes ?? {})) {
    if (!nodes.has(node)) nodes.set(node, new Map())
    for (const [property, value] of Object.entries(values))
      for (const expanded of expand(property)) {
        const channel = channelOf(node, expanded)
        channel.initial = numeric(expanded, channel.core, value)
      }
  }

  const launch = (index: number, start: number): number => {
    const step = steps[index]!
    if ('cue' in step) {
      cues.push({ name: step.cue, at: start })
      return start
    }
    const source =
      typeof step.motion === 'string' ? document.motions?.[step.motion] : step.motion
    if (!source) throw new RangeError(`Unknown motion "${step.motion as string}".`)
    const resolve = <T>(value: T) =>
      resolveParameters(value, options.parameters ?? {}, document.parameters)
    const motion = resolve(source) as MotionDescription
    const { keyframes, options: played } = motionArguments(motion, {
      ...document,
      curves: Object.fromEntries(
        Object.entries(document.curves ?? {}).map(([key, curve]) => [
          key,
          usesCurve(motion, key) ? resolve(curve) : curve,
        ]),
      ) as MotionDocument['curves'],
    })
    const base: Record<string, unknown> = { ...named((played ?? {}) as Transition) }
    const overrides: Record<string, Transition | SpringName> = {}
    for (const property of Object.keys(motion.properties ?? {})) {
      overrides[property] = base[property] as Transition | SpringName
      delete base[property]
    }
    const stagger = checkStagger(base.stagger as StaggerInput)
    for (const key of ['stagger', 'relative', 'layer', 'haptic']) delete base[key]
    const { path, orient, ...own } = keyframes as Record<string, unknown>
    const geometry = typeof path === 'string' ? parsePath(path) : undefined
    const owned = orient ? ['x', 'y', 'rotate'] : ['x', 'y']
    if (geometry && (motion.layer !== undefined || owned.some((key) => key in own)))
      throw new TypeError(
        'A path owns x and y, and rotate when it orients; it cannot play on a named layer.',
      )
    const targets = Object.hasOwn(options.targets ?? {}, step.target)
      ? options.targets![step.target]!
      : [step.target]
    let arrival = start

    const transitionOf = (keys: readonly string[], core: Property, count: number) => {
      const override = keys.map((key) => overrides[key]).find(Boolean)
      const merged = override
        ? mergeTransitions(base as Transition, named(override))
        : (base as Transition)
      const transition = resolveTransition(fitTransition(merged, count), core, count)
      if (transition.seed !== undefined)
        transition.seed = (options.seed ?? 0) + (index + 1) / (steps.length + 1)
      return transition
    }
    const add = (channel: Channel, track: Track) => {
      channel.clips.push({ start, track })
      arrival = Math.max(arrival, start + track.arrival)
    }

    targets.forEach((node, position) => {
      const wait = staggerDelay(stagger, position, targets.length)
      if (geometry) {
        const transition = transitionOf(['path'], 'opacity', 2)
        transition.delay += wait
        const compiled = compilePath(geometry, transition, settings)
        for (const axis of owned as PathProperty[]) {
          const channel = channelOf(node, axis)
          add(channel, compiled(axis, motion.relative ? valueAt(channel, start)! : 0))
        }
      }
      for (const [key, value] of Object.entries(own))
        for (const property of expand(key)) {
          if (property !== key && own[property] !== undefined) continue
          const channel = channelOf(node, property, motion.layer)
          const { core } = channel
          if (motion.layer !== undefined && !composes(property))
            throw new TypeError(`"${property}" cannot play on a named layer.`)
          const from = valueAt(channel, start)
          const frames = (Array.isArray(value) ? [...value] : [value]) as Frame[]
          if (frames.length === 1) frames.unshift(null)
          const values = frames.map((frame) => {
            if (frame === null) {
              if (from === undefined)
                throw new TypeError(
                  `"${node}" needs a starting ${property}: give it in nodes or as the first keyframe.`,
                )
              return from
            }
            const absolute = numeric(property, core, frame)
            if (!motion.relative || isColorProperty(core)) return absolute
            return multiplies(property) ? from! * absolute : from! + absolute
          })
          const previous = clipAt(channel, start)
          const velocity = previous?.track.velocityAt(start - previous.start) ?? 0
          const transition = transitionOf([property, key], core, values.length)
          transition.delay += wait
          add(channel, createTrack(core, values, transition, velocity, settings))
        }
    })
    return arrival
  }

  // Steps launch in time order, as playback would, so each one continues from the
  // value and velocity it interrupts even when an absolute position jumps the queue.
  const positions = steps.map((step) => parsePosition(step.at))
  const waiting = new Map<number, number>()
  positions.forEach((position, index) => {
    if (typeof position === 'number') waiting.set(index, position)
    else if (index === 0)
      waiting.set(0, typeof position === 'object' ? Math.max(0, position.offset) : 0)
  })
  while (waiting.size) {
    const [index, start] = [...waiting].reduce((first, next) =>
      next[1] < first[1] || (next[1] === first[1] && next[0] < first[0]) ? next : first,
    )
    if (!Number.isFinite(start))
      throw new RangeError(
        `Step ${index} never starts: the one before it repeats forever.`,
      )
    waiting.delete(index)
    const arrival = launch(index, start)
    const next = positions[index + 1]
    if (index + 1 < steps.length && typeof next !== 'number')
      waiting.set(
        index + 1,
        next === '<' ? start : Math.max(start, arrival + (next?.offset ?? 0)),
      )
  }

  let duration = cues.at(-1)?.at ?? 0
  for (const channels of nodes.values())
    for (const { clips } of channels.values()) {
      const last = clips.at(-1)
      if (last) duration = Math.max(duration, last.start + last.track.end)
    }

  const sampleAt = (requested: number): SceneFrame => {
    const time = Math.min(duration, Math.max(0, requested))
    if (!Number.isFinite(time)) throw new RangeError(`Invalid scene time: ${requested}.`)
    const sampled: [string, SceneValues][] = []
    for (const [node, channels] of nodes) {
      const values = new Map<string, SceneValue>()
      for (const channel of channels.values()) {
        const { property, core } = channel
        const value = valueAt(channel, time)
        if (value === undefined) continue
        const under = values.get(property) as number | undefined
        values.set(
          property,
          isColorProperty(core)
            ? formatColor(value)
            : under === undefined
              ? value
              : multiplies(property)
                ? under * value
                : under + value,
        )
      }
      const opacity = values.get('opacity')
      if (opacity !== undefined)
        values.set('opacity', Math.min(1, Math.max(0, opacity as number)))
      sampled.push([node, Object.fromEntries(values)])
    }
    return { time, nodes: Object.fromEntries(sampled) }
  }

  return {
    duration,
    cues,
    sampleAt,
    *frames(fps) {
      if (!Number.isFinite(fps) || fps <= 0) throw new RangeError(`Invalid rate: ${fps}.`)
      if (!Number.isFinite(duration))
        throw new RangeError('This scene repeats forever. Call sampleAt() for a range.')
      const count = Math.ceil(+((duration * fps) / 1000).toFixed(6))
      for (let index = 0; index <= count; index++) yield sampleAt((index * 1000) / fps)
    },
  }
}

const usesCurve = (motion: MotionDescription, name: string) =>
  motion.transition === name || Object.values(motion.properties ?? {}).includes(name)
