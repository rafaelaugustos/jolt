export interface AudioMark {
  /** Milliseconds from the start of the audio. */
  time: number
  /** Any label: `word`, `phoneme`, `beat`, `pause`. A drive reads one type. */
  type: string
  /** The word or phoneme, or the strength of a beat from 0 to 1. */
  value?: string | number
  duration?: number
}

export interface AudioEnvelope {
  /** Milliseconds between values. */
  interval: number
  /** Loudness from 0 to 1, starting at the first sample. */
  values: readonly number[]
}

/** Loudness of decoded samples over time, as the root mean square of each window, peak at 1. */
export function amplitudeEnvelope(
  samples: ArrayLike<number>,
  sampleRate: number,
  interval = 1000 / 60,
): AudioEnvelope {
  if (!(sampleRate > 0) || !(interval > 0))
    throw new RangeError('An envelope needs a positive sample rate and interval.')
  const size = Math.max(1, Math.round((sampleRate * interval) / 1000))
  const values: number[] = []
  let peak = 0
  for (let start = 0; start < samples.length; start += size) {
    const end = Math.min(samples.length, start + size)
    let sum = 0
    for (let index = start; index < end; index++) sum += samples[index]! * samples[index]!
    const level = Math.sqrt(sum / (end - start))
    values.push(level)
    peak = Math.max(peak, level)
  }
  return {
    interval: (size / sampleRate) * 1000,
    values: values.map((level) => (peak > 0 ? level / peak : 0)),
  }
}

/** Sudden rises in loudness, as `beat` marks whose value is the level reached. */
export function detectBeats(
  envelope: AudioEnvelope,
  options: { sensitivity?: number; gap?: number } = {},
): AudioMark[] {
  const { sensitivity = 1.5, gap = 200 } = options
  const { interval, values } = envelope
  const rise = values.map((level, index) => Math.max(0, level - (values[index - 1] ?? 0)))
  const reach = Math.max(1, Math.round(500 / interval))
  const beats: AudioMark[] = []
  let last = -Infinity
  for (let index = 0; index < rise.length; index++) {
    const from = Math.max(0, index - reach)
    const to = Math.min(rise.length, index + reach + 1)
    let sum = 0
    for (let near = from; near < to; near++) sum += rise[near]!
    const time = index * interval
    if (
      rise[index]! > (sum / (to - from)) * sensitivity + 0.02 &&
      rise[index]! >= (rise[index - 1] ?? 0) &&
      rise[index]! > (rise[index + 1] ?? 0) &&
      time - last >= gap
    ) {
      beats.push({ time, type: 'beat', value: Math.min(1, values[index]!) })
      last = time
    }
  }
  return beats
}

/** The silences between timed marks, such as words, that last at least `minimum` ms. */
export function pausesBetween(marks: readonly AudioMark[], minimum = 250): AudioMark[] {
  const sorted = [...marks].sort((a, b) => a.time - b.time)
  const pauses: AudioMark[] = []
  for (let index = 1; index < sorted.length; index++) {
    const before = sorted[index - 1]!
    const end = before.time + (before.duration ?? 0)
    const duration = sorted[index]!.time - end
    if (duration >= minimum) pauses.push({ time: end, type: 'pause', duration })
  }
  return pauses
}
