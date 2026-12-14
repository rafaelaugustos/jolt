import type {
  CurveDescription,
  KeyframeDescription,
  MotionDescription,
} from '../../core/description.js'
import { checkStagger } from '../../core/stagger.js'
import type { AnimateOptions, Keyframes, Preset, SpringName } from '../types.js'
import { merged, springs, timingKeys } from './curve.js'

const curveKeys = [
  'type',
  'duration',
  'ease',
  'times',
  'stiffness',
  'damping',
  'mass',
  'bounce',
  'velocity',
  ...timingKeys,
]
const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => `border${side}`)
const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(
  (corner) => `border${corner}Radius`,
)
export const shorthands: Record<string, string[]> = {
  scale: ['scaleX', 'scaleY'],
  borderRadius: corners,
  borderColor: sides.map((side) => side + 'Color'),
  borderWidth: sides.map((side) => side + 'Width'),
}
export const supported =
  /^(x|y|rotate[XY]?|scale[XY]?|opacity|color|backgroundColor|border(Top|Right|Bottom|Left)(Color|Width)|border(Top|Bottom)(Left|Right)Radius)$/
const engineOnly =
  /^(path|orient|layer|haptic|easeTrack|acceleration|restitution)$|^shadow|Radius[XY]$/

export const expand = (property: string) => shorthands[property] ?? [property]

/** A call that needs the full engine on a runtime that still runs on the core. */
export function needsEngine(feature: string): never {
  throw new TypeError(
    `${feature} runs on the full Web engine. Call fullEngine(runtime) from @rafaelaugusto/jolt/web/engine first.`,
  )
}

const hasCurve = (curve: object) =>
  Object.keys(curve).some((key) => !timingKeys.includes(key))

function curveOf(transition: object | string): CurveDescription {
  if (typeof transition === 'string') {
    const spring = springs[transition as SpringName]
    if (!spring) throw new TypeError(`Unknown spring "${transition}".`)
    return { ...spring }
  }
  if (transition === null || typeof transition !== 'object' || Array.isArray(transition))
    throw new TypeError('Invalid transition.')
  const curve: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(transition)) {
    if (value === undefined) continue
    if (
      engineOnly.test(key) ||
      (key === 'type' && value !== 'tween' && value !== 'spring') ||
      (key === 'repeatDelay' && value !== 0)
    )
      needsEngine(`The ${key === 'type' ? `${value} curve` : `"${key}" option`}`)
    if (!curveKeys.includes(key)) throw new TypeError(`Unsupported Web option "${key}".`)
    if (key === 'delay' && !(value >= 0)) throw new RangeError(`Invalid delay: ${value}.`)
    if (key === 'repeat' && !(value >= 0))
      throw new RangeError(`Invalid repeat: ${value}.`)
    if (key === 'duration' && !(value >= 0))
      throw new RangeError(`Invalid duration: ${value}.`)
    curve[key] = key === 'repeat' && value === Infinity ? 'infinite' : value
  }
  return curve as CurveDescription
}

function split(options: AnimateOptions | SpringName | undefined) {
  if (options == null || typeof options === 'string')
    return { base: options ? curveOf(options) : {}, overrides: {} }
  if (typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('Animation options must be an object or spring name.')
  const base: Record<string, unknown> = {}
  const overrides: Record<string, CurveDescription> = {}
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || key === 'stagger' || key === 'relative') continue
    if (supported.test(key) || shorthands[key])
      for (const property of expand(key)) overrides[property] = curveOf(value)
    else Object.assign(base, curveOf({ [key]: value }))
  }
  if (options.relative !== undefined && typeof options.relative !== 'boolean')
    throw new TypeError('relative must be boolean.')
  return { base: base as CurveDescription, overrides }
}

/** A Web `animate()` call as a #630 motion description. */
export function compile(
  animation: Keyframes | string,
  options: AnimateOptions | SpringName | undefined,
  presets: ReadonlyMap<string, Preset>,
): MotionDescription {
  const preset = typeof animation === 'string' ? presets.get(animation) : undefined
  if (typeof animation === 'string' && !preset)
    throw new TypeError(`Unknown or unsupported Web preset "${animation}".`)
  const source = preset?.keyframes ?? animation
  if (source === null || typeof source !== 'object' || Array.isArray(source))
    throw new TypeError('Expected numeric keyframes.')
  const own = split(preset?.transition),
    user = split(options)
  const base = merged(own.base, user.base)
  const keyframes: Record<string, KeyframeDescription | KeyframeDescription[]> = {}
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue
    if (engineOnly.test(key)) needsEngine(`The "${key}" property`)
    if (!supported.test(key) && !shorthands[key])
      throw new TypeError(`Unsupported Web property "${key}".`)
    const frames = Array.isArray(value) ? value : [value]
    if (
      !frames.length ||
      frames.some(
        (frame) =>
          frame !== null && !(typeof frame === 'string' ? frame : Number.isFinite(frame)),
      )
    )
      throw new TypeError(`Invalid keyframes for ${key}.`)
    for (const property of expand(key))
      keyframes[property] = value as KeyframeDescription | KeyframeDescription[]
  }
  const stagger = checkStagger(
    typeof options === 'object' && options.stagger !== undefined
      ? options.stagger
      : (preset?.transition?.stagger as AnimateOptions['stagger']),
  )
  return {
    keyframes,
    transition: base,
    properties: hasCurve(user.base)
      ? user.overrides
      : { ...own.overrides, ...user.overrides },
    ...(stagger !== undefined && { stagger: stagger as never }),
    ...((typeof options === 'object' && options.relative !== undefined
      ? options.relative
      : preset?.transition?.relative) && { relative: true }),
  }
}
