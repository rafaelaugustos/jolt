export interface ConfettiOptions {
  /** Approximate number of particles in the burst. Defaults to 80. */
  count?: number
  colors?: readonly string[]
}

export interface ParticleOptions {
  colors?: readonly string[]
  shape?: 'circle' | 'rectangle' | 'ring'
  /** Center point, or a line across the top/bottom of the target. */
  source?: 'center' | 'top' | 'bottom'
  /** Total particles per second, shared across all colors. Defaults to 20. */
  rate?: number
  /** Particle lifetime in milliseconds. Defaults to 3000. */
  lifetime?: number
  /** Longest side in DIPs. Defaults to 6. */
  size?: number
  /** DIPs per second. Defaults to 60. */
  velocity?: number
  velocityRange?: number
  /** Degrees clockwise from right: -90 is up, 90 is down. Defaults to -90. */
  angle?: number
  /** Emission cone in degrees, from 0 to 360. Defaults to 30. */
  spread?: number
  /** Downward acceleration in DIPs per second squared. Defaults to 0. */
  gravity?: number
  /** Degrees per second. Defaults to 0. */
  spin?: number
  spinRange?: number
  /** Fade each particle over its lifetime. Defaults to true. */
  fadeOut?: boolean
  /** Emit for this many milliseconds, then let particles expire. Omit to keep emitting. */
  duration?: number
}

export type ParticleSettings = Required<Omit<ParticleOptions, 'duration'>> & {
  duration?: number
}
export function particleSettings(
  options: ParticleOptions,
  validColor: (color: string) => boolean,
  burst = false,
): ParticleSettings {
  const colors = options.colors ?? ['#ffffff']
  if (
    !Array.isArray(colors) ||
    colors.length === 0 ||
    colors.length > 32 ||
    Array.from(colors).some((color) => typeof color !== 'string' || !validColor(color))
  )
    throw new TypeError('Particles need 1 to 32 valid color strings.')
  const shape = options.shape ?? 'circle'
  const source = options.source ?? 'center'
  if (!['circle', 'rectangle', 'ring'].includes(shape))
    throw new TypeError('Unknown particle shape.')
  if (!['center', 'top', 'bottom'].includes(source))
    throw new TypeError('Unknown particle source.')
  const lifetime = particleNumber('lifetime', options.lifetime ?? 3000, 1, 60000)
  const rate = particleNumber('rate', options.rate ?? 20, 0, burst ? 50000 : 10000)
  if (!burst && (rate * lifetime) / 1000 > 10000)
    throw new RangeError('Particle rate × lifetime must not exceed 10000 live particles.')
  const duration =
    options.duration === undefined
      ? undefined
      : particleNumber('duration', options.duration, 1, 2147483647 - lifetime - 50)
  const fadeOut = options.fadeOut ?? true
  if (typeof fadeOut !== 'boolean')
    throw new TypeError('Particle fadeOut must be a boolean.')
  return {
    colors: [...colors],
    shape,
    source,
    lifetime,
    rate,
    duration,
    fadeOut,
    size: particleNumber('size', options.size ?? 6, 1, 128),
    velocity: particleNumber('velocity', options.velocity ?? 60, 0, 10000),
    velocityRange: particleNumber('velocityRange', options.velocityRange ?? 0, 0, 10000),
    angle: particleNumber('angle', options.angle ?? -90, -360, 360),
    spread: particleNumber('spread', options.spread ?? 30, 0, 360),
    gravity: particleNumber('gravity', options.gravity ?? 0, -10000, 10000),
    spin: particleNumber('spin', options.spin ?? 0, -3600, 3600),
    spinRange: particleNumber('spinRange', options.spinRange ?? 0, 0, 3600),
  }
}

export function particleNumber(
  name: string,
  value: number,
  min: number,
  max: number,
): number {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`Particle ${name} must be between ${min} and ${max}.`)
  return value
}
