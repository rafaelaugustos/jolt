import type { MotionDocument, SequenceStepDescription } from './description.js'

export type RecordedValues = Readonly<Record<string, number>>

/** What a recording keeps for one node. The same arguments `animate()` takes. */
export interface RecordedMotion {
  keyframes: Record<string, number[]>
  transition: { duration: number; ease: 'linear'; times?: number[] }
}
export interface RecordedDocument extends MotionDocument {
  motions: Record<string, RecordedMotion>
}

export interface RecorderOptions {
  /** The largest error a dropped sample may leave: one number, or one per property. */
  tolerance?: number | Readonly<Record<string, number>>
  /** Name of the sequence in the document. Defaults to `recording`. */
  sequence?: string
}

export interface MotionRecorder {
  /** Samples taken so far, over every node. */
  readonly samples: number
  /** One instant, in milliseconds on any clock that never runs backwards. */
  capture(time: number, nodes: Readonly<Record<string, RecordedValues>>): void
  cue(name: string, time: number): void
  /** An editable document: one motion per node and a sequence that replays them together. */
  finish(): RecordedDocument
}

const recordable = [
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
  'opacity',
  'borderRadius',
  'borderWidth',
]
const units = [1, 10, 100, 1000, 10000, 100000, 1000000]
const fine = (property: string) => property === 'opacity' || property.startsWith('scale')
const neutral = (property: string) => (fine(property) ? 1 : 0)
const slack = (property: string) =>
  property === 'opacity'
    ? 0.01
    : property.startsWith('scale')
      ? 0.005
      : property.startsWith('border')
        ? 0.25
        : 0.5
const round = (value: number, places: number) =>
  Math.floor(value * units[places]! + 0.5) / units[places]!

interface Take {
  properties: string[]
  times: number[]
  values: number[][]
}

/**
 * Turns values captured over time into a motion document. Samples that a straight
 * line between their neighbors already explains are dropped, so the result stays short
 * enough to edit by hand.
 */
export function createRecorder(options: RecorderOptions = {}): MotionRecorder {
  const { tolerance } = options
  if (
    typeof tolerance === 'number'
      ? !(tolerance > 0)
      : Object.values(tolerance ?? {}).some((value) => !(value > 0))
  )
    throw new RangeError('A recording tolerance must be positive.')
  const takes = new Map<string, Take>()
  const cues: { name: string; time: number }[] = []
  let samples = 0

  const allowed = (property: string) =>
    typeof tolerance === 'number' ? tolerance : (tolerance?.[property] ?? slack(property))

  function capture(time: number, nodes: Readonly<Record<string, RecordedValues>>) {
    if (!Number.isFinite(time)) throw new RangeError(`Invalid capture time: ${time}.`)
    for (const [node, values] of Object.entries(nodes)) {
      let take = takes.get(node)
      if (!take) {
        for (const property of Object.keys(values))
          if (!recordable.includes(property))
            throw new TypeError(`A recording keeps numbers, not "${property}".`)
        const properties = recordable.filter((property) => property in values)
        if (!properties.length) continue
        take = { properties, times: [], values: properties.map(() => []) }
        takes.set(node, take)
      }
      const { properties, times } = take
      for (const property of Object.keys(values))
        if (!properties.includes(property))
          throw new TypeError(
            `"${node}" started without ${property}: capture every property from its first sample.`,
          )
      const last = times.length - 1
      if (last >= 0 && time < times[last]!)
        throw new RangeError(`"${node}" was captured at ${times[last]} before ${time}.`)
      const index = last >= 0 && time === times[last] ? last : times.length
      const row = properties.map((property, column) => {
        const value = values[property] ?? take.values[column]![Math.min(index, last)]!
        if (!Number.isFinite(value))
          throw new TypeError(`"${node}" needs a finite ${property}.`)
        return value
      })
      times[index] = time
      row.forEach((value, column) => (take.values[column]![index] = value))
      if (index > last) samples++
    }
  }

  function keep({ properties, times, values }: Take) {
    const limits = properties.map(allowed)
    const kept = [0, times.length - 1]
    const open: [number, number][] = [[0, times.length - 1]]
    while (open.length) {
      const [from, to] = open.pop()!
      const span = times[to]! - times[from]!
      let worst = 1,
        index = -1
      for (let sample = from + 1; sample < to; sample++) {
        const progress = span > 0 ? (times[sample]! - times[from]!) / span : 0
        for (let column = 0; column < values.length; column++) {
          const track = values[column]!
          const line = track[from]! + (track[to]! - track[from]!) * progress
          const error = Math.abs(track[sample]! - line) / limits[column]!
          if (error > worst) {
            worst = error
            index = sample
          }
        }
      }
      if (index < 0) continue
      kept.push(index)
      open.push([from, index], [index, to])
    }
    return [...new Set(kept)].sort((a, b) => a - b)
  }

  function finish(): RecordedDocument {
    if (!samples) throw new RangeError('Nothing was captured.')
    let origin = Infinity
    for (const { times } of takes.values()) origin = Math.min(origin, times[0]!)
    const motions: Record<string, RecordedMotion> = {}
    const steps: SequenceStepDescription[] = []
    const ordered = [...takes].sort(
      ([a, first], [b, second]) => first.times[0]! - second.times[0]! || (a < b ? -1 : 1),
    )
    for (const [node, take] of ordered) {
      const { properties, times, values } = take
      const span = times.at(-1)! - times[0]!
      let kept = keep(take)
      const stop = (index: number) =>
        span > 0 ? round((times[index]! - times[0]!) / span, 6) : 0
      kept = kept.filter(
        (index, position) =>
          position === kept.length - 1 || stop(kept[position + 1]!) > stop(index),
      )
      if (kept.length < 2) kept = [kept[0]!, kept[0]!]
      const stops = kept.map(stop)
      const keyframes: Record<string, number[]> = {}
      properties.forEach((property, column) => {
        const places = fine(property) ? 4 : 2
        const frames = kept.map((index) => round(values[column]![index]!, places))
        if (frames.some((frame) => frame !== neutral(property)))
          keyframes[property] = frames
      })
      if (!Object.keys(keyframes).length) continue
      motions[node] = {
        keyframes,
        transition: {
          duration: round(span, 3),
          ease: 'linear',
          ...(kept.length > 2 ? { times: stops } : {}),
        },
      }
      steps.push({ target: node, motion: node, at: round(times[0]! - origin, 3) })
    }
    for (const { name, time } of [...cues].sort((a, b) => a.time - b.time))
      steps.push({ cue: name, at: round(Math.max(0, time - origin), 3) })
    if (!Object.keys(motions).length)
      throw new RangeError('Nothing moved while recording.')
    return {
      version: 1,
      motions,
      sequences: { [options.sequence ?? 'recording']: { steps } },
    }
  }

  return {
    get samples() {
      return samples
    },
    capture,
    cue(name, time) {
      if (!Number.isFinite(time)) throw new RangeError(`Invalid cue time: ${time}.`)
      cues.push({ name, time })
    },
    finish,
  }
}
