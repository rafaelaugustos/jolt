import {
  bezierOf,
  easingName,
  isEasingName,
  type CubicBezier,
  type Easing,
  type EasingFunction,
  type EasingName,
} from './easing.js'
import type { Haptic } from './haptic.js'
import { presets } from './presets.js'
import { scalarProgram, type ScalarInstruction } from './scalar-program.js'
import type { SequencePosition } from './sequence.js'
import { springs, type SpringName, type Transition } from './transition.js'

export const descriptionVersion = 1

/**
 * A number supplied when the description is used: a theme token, a measured size.
 * The value is `parameter × scale + offset`, then clamped to `min` and `max`.
 */
export interface ParameterRef {
  param: string
  scale?: number
  offset?: number
  min?: number
  max?: number
}
export type Amount = number | ParameterRef

/** A built-in name, cubic-bezier control points, or evenly spaced samples from 0 to 1. */
export type EasingDescription = EasingName | CubicBezier | { samples: readonly number[] }

export interface TimingDescription {
  delay?: Amount
  repeat?: number | 'infinite'
  repeatType?: 'loop' | 'reverse'
  repeatDelay?: Amount | readonly [Amount, Amount]
}

/** The serializable form of `Transition`: the same keys, without callbacks or `Infinity`. */
export interface CurveDescription extends TimingDescription {
  type?: 'tween' | 'spring' | 'gravity'
  duration?: Amount
  ease?: EasingDescription | readonly EasingDescription[]
  times?: readonly number[]
  easeTrack?: boolean
  stiffness?: Amount
  damping?: Amount
  mass?: Amount
  bounce?: Amount
  velocity?: Amount
  acceleration?: Amount
  restitution?: Amount
}

/** A curve, the id of one in the document's `curves`, or a built-in spring name. */
export type CurveRef = CurveDescription | string

export type KeyframeDescription = number | string | null | ParameterRef

export interface StaggerDescription {
  each: Amount
  from?: 'first' | 'last' | 'center' | number
}

export interface MotionDescription {
  keyframes: Readonly<
    Record<string, KeyframeDescription | readonly KeyframeDescription[]>
  >
  path?: string
  orient?: boolean
  transition?: CurveRef
  /** Per-property curves or timing, merged over `transition` like `animate()` options. */
  properties?: Readonly<Record<string, CurveRef>>
  stagger?: Amount | StaggerDescription
  relative?: boolean
  layer?: string
  haptic?: Haptic
}

export type SequenceStepDescription =
  | { target: string; motion: string | MotionDescription; at?: SequencePosition }
  | { cue: string; at?: SequencePosition }

export interface SequenceDescription {
  steps: readonly SequenceStepDescription[]
}

export type InputDescription =
  | { kind: 'pan'; target: string; handle?: string; axis?: 'x' | 'y' | 'both' }
  | { kind: 'press'; target: string }
  | { kind: 'pinch'; target: string }
  | { kind: 'rotate'; target: string }
  | { kind: 'scroll'; source: string; axis?: 'x' | 'y' }

export const inputChannels = {
  pan: ['x', 'y', 'velocityX', 'velocityY', 'active', 'pointerX', 'pointerY'],
  press: ['pressed'],
  pinch: ['scale', 'velocity', 'active'],
  rotate: ['rotation', 'velocity', 'active'],
  scroll: ['offset', 'velocity'],
} as const satisfies Record<InputDescription['kind'], readonly string[]>

/** `input.channel` for an input, or the name of a value. */
export type ValueRef = string

export interface ReleaseDescription {
  /** Settle at the stop closest to where the release velocity would carry the value. */
  snap?: readonly Amount[]
  /** Decay friction per millisecond used to project the landing point. */
  friction?: Amount
  spring?: CurveRef
  /**
   * Leave toward `to` and emit `event` past a distance or above a speed. A pair is
   * `[toward smaller values, toward larger values]`, following the release direction.
   */
  dismiss?: {
    to: Amount | readonly [Amount, Amount]
    distance?: Amount
    velocity?: Amount
    event: string
  }
}

export type ValueNodeDescription =
  | {
      kind: 'drag'
      /** A pan, pinch or rotate input. A pinch multiplies the value; a rotate adds degrees. */
      input: string
      /** The pan axis the value follows; pinch and rotate inputs have none. */
      axis?: 'x' | 'y'
      /**
       * `pointer` moves the value to where a contact lands on the pan view along `axis`,
       * then follows the pointer from there. The default keeps the value and adds movement.
       */
      start?: 'value' | 'pointer'
      initial?: Amount
      bounds?: readonly [Amount, Amount]
      rubberband?: Amount
      release?: ReleaseDescription
    }
  | { kind: 'spring'; follow: ValueRef; spring: CurveRef; initial?: Amount }
  | {
      kind: 'program'
      inputs: readonly ValueRef[]
      program: readonly ScalarInstruction[]
    }

export interface MappingDescription {
  input: readonly Amount[]
  output: readonly Amount[]
  clamp?: boolean
}

export interface BindingDescription {
  target: string
  property: string
  value: ValueRef
  map?: MappingDescription
}

/**
 * A crossing fires whenever a value passes an amount. `release` fires once when a contact lets
 * go of a drag value, with the stop it springs to; `settle` fires once when the value comes to
 * rest after a release, an app-set target or a cancel, with where it rests.
 */
export type EventDescription =
  | { value: ValueRef; crosses: Amount; direction?: 'up' | 'down' | 'any' }
  | { value: ValueRef; on: 'release' | 'settle' }

/** Inputs drive values, values drive view properties; only declared events reach the app. */
export interface InteractionDescription {
  inputs: Readonly<Record<string, InputDescription>>
  values?: Readonly<Record<string, ValueNodeDescription>>
  bindings: readonly BindingDescription[]
  events?: Readonly<Record<string, EventDescription>>
}

export interface MotionDocument {
  version: typeof descriptionVersion
  /** Every parameter the document uses, with its default; `null` must be supplied. */
  parameters?: Readonly<Record<string, number | null>>
  curves?: Readonly<Record<string, CurveDescription>>
  motions?: Readonly<Record<string, MotionDescription>>
  sequences?: Readonly<Record<string, SequenceDescription>>
  interactions?: Readonly<Record<string, InteractionDescription>>
}

export const portableProperties = [
  'opacity',
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
  'backgroundColor',
  'borderColor',
  'color',
  'borderRadius',
  'borderWidth',
] as const
export type PortableProperty = (typeof portableProperties)[number]

export type DescriptionPlatform = 'ios' | 'android' | 'web'

const everywhere: readonly DescriptionPlatform[] = ['ios', 'android', 'web']
const iosAndWeb: readonly DescriptionPlatform[] = ['ios', 'web']
const android: readonly DescriptionPlatform[] = ['android']
const web: readonly DescriptionPlatform[] = ['web']
const platformsByProperty = new Map<string, readonly DescriptionPlatform[]>([
  ...portableProperties.map((property) => [property, everywhere] as const),
  ...['shadowOpacity', 'shadowRadius', 'shadowOffsetX', 'shadowOffsetY'].map(
    (property) => [property, iosAndWeb] as const,
  ),
  ['elevation', android],
  ['translationZ', android],
])
const webProperty =
  /^(shadowColor|border(Top|Right|Bottom|Left)(Color|Width)|border(TopLeft|TopRight|BottomRight|BottomLeft)Radius[XY]?)$/
const colorProperty = /(^color|Color)$/

/** The platforms a keyframe property plays on, or undefined when none knows it. */
export function propertyPlatforms(
  property: string,
): readonly DescriptionPlatform[] | undefined {
  return (
    platformsByProperty.get(property) ?? (webProperty.test(property) ? web : undefined)
  )
}

export interface DescriptionIssue {
  path: string
  message: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isSpringName = (name: unknown): name is SpringName =>
  typeof name === 'string' && Object.hasOwn(springs, name)
const isParameterRef = (value: unknown): value is ParameterRef =>
  isRecord(value) && typeof value.param === 'string'

const curveKeys = new Set([
  'type',
  'delay',
  'repeat',
  'repeatType',
  'repeatDelay',
  'duration',
  'ease',
  'times',
  'easeTrack',
  'stiffness',
  'damping',
  'mass',
  'bounce',
  'velocity',
  'acceleration',
  'restitution',
])
const springOnly = ['stiffness', 'damping', 'mass', 'bounce'] as const
const tweenOnly = ['ease', 'times', 'easeTrack'] as const
const gravityOnly = ['acceleration', 'restitution'] as const
const motionKeys = new Set([
  'keyframes',
  'path',
  'orient',
  'transition',
  'properties',
  'stagger',
  'relative',
  'layer',
  'haptic',
])

class Validation {
  readonly issues: DescriptionIssue[] = []
  constructor(
    readonly document: Record<string, unknown>,
    readonly platform: DescriptionPlatform | undefined,
  ) {}

  fail(path: string, message: string) {
    this.issues.push({ path, message })
  }

  amount(path: string, value: unknown, check?: (n: number) => boolean, rule?: string) {
    if (isParameterRef(value)) {
      const parameters = this.document.parameters
      if (!isRecord(parameters) || !Object.hasOwn(parameters, value.param))
        this.fail(path, `Parameter "${value.param}" is not declared.`)
      for (const key of ['scale', 'offset', 'min', 'max'] as const)
        if (value[key] !== undefined && !Number.isFinite(value[key]))
          this.fail(`${path}.${key}`, 'Must be a finite number.')
      return
    }
    if (typeof value !== 'number' || !Number.isFinite(value))
      return this.fail(path, 'Must be a finite number or a parameter.')
    if (check && !check(value)) this.fail(path, `Must be ${rule}.`)
  }

  easing(path: string, ease: unknown) {
    if (isEasingName(ease)) return
    if (Array.isArray(ease) && ease.length === 4) {
      if (!ease.every(Number.isFinite))
        return this.fail(path, 'Control points must be finite.')
      if (ease[0] < 0 || ease[0] > 1 || ease[2] < 0 || ease[2] > 1)
        this.fail(path, 'Control point x values must be between 0 and 1.')
      return
    }
    if (isRecord(ease) && Array.isArray(ease.samples)) {
      if (ease.samples.length < 2 || !ease.samples.every(Number.isFinite))
        this.fail(path, 'Samples need at least two finite numbers.')
      return
    }
    this.fail(path, 'Must be an easing name, four control points or { samples }.')
  }

  curve(path: string, curve: unknown) {
    if (typeof curve === 'string') {
      const curves = this.document.curves
      if (!isSpringName(curve) && !(isRecord(curves) && Object.hasOwn(curves, curve)))
        this.fail(path, `Unknown curve "${curve}".`)
      return
    }
    if (!isRecord(curve)) return this.fail(path, 'Must be a curve or the name of one.')
    for (const key of Object.keys(curve))
      if (!curveKeys.has(key)) this.fail(`${path}.${key}`, 'Is not a curve key.')
    const has = (keys: readonly string[]) => keys.some((key) => curve[key] !== undefined)
    if (
      curve.type !== undefined &&
      !['tween', 'spring', 'gravity'].includes(curve.type as string)
    )
      this.fail(`${path}.type`, 'Must be tween, spring or gravity.')
    const spring = curve.type === 'spring' || has(springOnly)
    if (spring && has(tweenOnly))
      this.fail(path, 'A spring has no ease, times or easeTrack.')
    if (curve.type === 'gravity' && (has(springOnly) || has(tweenOnly)))
      this.fail(path, 'Gravity takes acceleration and restitution only.')
    if (curve.type !== 'gravity' && has(gravityOnly))
      this.fail(path, 'acceleration and restitution need type gravity.')
    const positive = (n: number) => n > 0
    const nonnegative = (n: number) => n >= 0
    for (const key of ['delay', 'duration'] as const)
      if (curve[key] !== undefined)
        this.amount(`${path}.${key}`, curve[key], nonnegative, 'zero or more')
    for (const key of ['stiffness', 'mass', 'acceleration'] as const)
      if (curve[key] !== undefined)
        this.amount(`${path}.${key}`, curve[key], positive, 'positive')
    if (curve.damping !== undefined)
      this.amount(`${path}.damping`, curve.damping, nonnegative, 'zero or more')
    if (curve.bounce !== undefined)
      this.amount(
        `${path}.bounce`,
        curve.bounce,
        (n) => n >= -1 && n <= 1,
        'between -1 and 1',
      )
    if (curve.restitution !== undefined)
      this.amount(
        `${path}.restitution`,
        curve.restitution,
        (n) => n >= 0 && n < 1,
        'in [0, 1)',
      )
    if (curve.velocity !== undefined) this.amount(`${path}.velocity`, curve.velocity)
    if (
      curve.repeat !== undefined &&
      curve.repeat !== 'infinite' &&
      !(Number.isInteger(curve.repeat) && (curve.repeat as number) >= 0)
    )
      this.fail(`${path}.repeat`, 'Must be a whole number of repeats or "infinite".')
    if (
      curve.repeatType !== undefined &&
      !['loop', 'reverse'].includes(curve.repeatType as string)
    )
      this.fail(`${path}.repeatType`, 'Must be loop or reverse.')
    if (Array.isArray(curve.repeatDelay)) {
      if (curve.repeatDelay.length !== 2)
        this.fail(`${path}.repeatDelay`, 'A range is [min, max].')
      curve.repeatDelay.forEach((value, i) =>
        this.amount(`${path}.repeatDelay.${i}`, value, nonnegative, 'zero or more'),
      )
    } else if (curve.repeatDelay !== undefined)
      this.amount(`${path}.repeatDelay`, curve.repeatDelay, nonnegative, 'zero or more')
    if (
      Array.isArray(curve.ease) &&
      !(curve.ease.length === 4 && curve.ease.every(Number.isFinite))
    )
      curve.ease.forEach((ease, i) => this.easing(`${path}.ease.${i}`, ease))
    else if (curve.ease !== undefined) this.easing(`${path}.ease`, curve.ease)
    if (curve.times !== undefined) this.times(`${path}.times`, curve.times)
  }

  times(path: string, times: unknown) {
    if (
      !Array.isArray(times) ||
      times.length < 2 ||
      !times.every(
        (t, i) =>
          Number.isFinite(t) && t >= 0 && t <= 1 && (i === 0 || t >= times[i - 1]),
      )
    )
      this.fail(path, 'Must be at least two ascending offsets between 0 and 1.')
  }

  property(path: string, property: string) {
    const platforms = propertyPlatforms(property)
    if (!platforms) this.fail(path, `Unknown property "${property}".`)
    else if (this.platform && !platforms.includes(this.platform))
      this.fail(path, `"${property}" does not play on ${this.platform}.`)
  }

  keyframe(path: string, property: string, value: unknown) {
    if (value === null) return
    if (typeof value === 'string') {
      if (this.platform && this.platform !== 'web' && !colorProperty.test(property))
        this.fail(path, 'Native keyframes take strings for colors only.')
      return
    }
    this.amount(path, value)
  }

  motion(path: string, motion: unknown) {
    if (!isRecord(motion)) return this.fail(path, 'Must be a motion description.')
    for (const key of Object.keys(motion))
      if (!motionKeys.has(key)) this.fail(`${path}.${key}`, 'Is not a motion key.')
    if (!isRecord(motion.keyframes))
      return this.fail(`${path}.keyframes`, 'Must be an object.')
    const properties = Object.keys(motion.keyframes)
    if (!properties.length && motion.path === undefined)
      this.fail(`${path}.keyframes`, 'Needs at least one property or a path.')
    for (const property of properties) {
      const at = `${path}.keyframes.${property}`
      this.property(at, property)
      const value = motion.keyframes[property]
      if (Array.isArray(value)) {
        if (!value.length) this.fail(at, 'Needs at least one keyframe.')
        value.forEach((frame, i) => this.keyframe(`${at}.${i}`, property, frame))
      } else this.keyframe(at, property, value)
    }
    if (motion.path !== undefined && typeof motion.path !== 'string')
      this.fail(`${path}.path`, 'Must be an SVG path string.')
    if (motion.orient !== undefined && motion.path === undefined)
      this.fail(`${path}.orient`, 'Needs a path.')
    if (motion.transition !== undefined)
      this.curve(`${path}.transition`, motion.transition)
    if (motion.properties !== undefined) {
      if (!isRecord(motion.properties))
        this.fail(`${path}.properties`, 'Must be an object.')
      else
        for (const [property, curve] of Object.entries(motion.properties)) {
          if (property !== 'path' && !properties.includes(property))
            this.fail(`${path}.properties.${property}`, 'Has no keyframes.')
          this.curve(`${path}.properties.${property}`, curve)
        }
    }
    const stagger = motion.stagger
    if (isRecord(stagger) && !isParameterRef(stagger)) {
      this.amount(`${path}.stagger.each`, stagger.each, (n) => n >= 0, 'zero or more')
      const from = stagger.from
      if (
        from !== undefined &&
        !['first', 'last', 'center'].includes(from as string) &&
        !Number.isInteger(from)
      )
        this.fail(`${path}.stagger.from`, 'Must be first, last, center or an index.')
    } else if (stagger !== undefined)
      this.amount(`${path}.stagger`, stagger, (n) => n >= 0, 'zero or more')
  }

  position(path: string, at: unknown) {
    if (at === undefined || at === '<' || (typeof at === 'number' && Number.isFinite(at)))
      return
    if (typeof at === 'string' && /^[+-]\d+(\.\d+)?$/.test(at)) return
    this.fail(path, 'Must be milliseconds, "<", "+ms" or "-ms".')
  }

  sequence(path: string, sequence: unknown) {
    if (!isRecord(sequence) || !Array.isArray(sequence.steps) || !sequence.steps.length)
      return this.fail(path, 'Needs at least one step.')
    sequence.steps.forEach((step: unknown, i: number) => {
      const at = `${path}.steps.${i}`
      if (!isRecord(step)) return this.fail(at, 'Must be a step.')
      this.position(`${at}.at`, step.at)
      if (typeof step.cue === 'string') return
      if (typeof step.target !== 'string')
        this.fail(`${at}.target`, 'Must name a target slot.')
      if (typeof step.motion === 'string') {
        const motions = this.document.motions
        if (!isRecord(motions) || !Object.hasOwn(motions, step.motion))
          this.fail(`${at}.motion`, `Unknown motion "${step.motion}".`)
      } else this.motion(`${at}.motion`, step.motion)
    })
  }

  interaction(path: string, interaction: unknown) {
    if (!isRecord(interaction)) return this.fail(path, 'Must be an interaction.')
    const inputs = isRecord(interaction.inputs) ? interaction.inputs : {}
    const values = isRecord(interaction.values) ? interaction.values : {}
    if (!isRecord(interaction.inputs) || !Object.keys(inputs).length)
      this.fail(`${path}.inputs`, 'Needs at least one input.')
    for (const name of Object.keys(values))
      if (Object.hasOwn(inputs, name))
        this.fail(`${path}.values.${name}`, 'Shares a name with an input.')
    for (const [name, input] of Object.entries(inputs)) {
      const at = `${path}.inputs.${name}`
      if (!isRecord(input) || !Object.hasOwn(inputChannels, input.kind as string))
        this.fail(at, 'Must be a pan, press, pinch, rotate or scroll input.')
      else if (
        input.kind === 'scroll'
          ? typeof input.source !== 'string'
          : typeof input.target !== 'string'
      )
        this.fail(at, 'Must name its target slot.')
    }
    const reference = (at: string, ref: unknown) => {
      if (typeof ref !== 'string')
        return this.fail(at, 'Must name a value or input channel.')
      if (Object.hasOwn(values, ref)) return ref
      const [name, channel] = ref.split('.')
      const input = Object.hasOwn(inputs, name!) ? inputs[name!] : undefined
      const channels = isRecord(input)
        ? (inputChannels[input.kind as InputDescription['kind']] as
            readonly string[] | undefined)
        : undefined
      if (!channels?.includes(channel!))
        this.fail(at, `Unknown value or input channel "${ref}".`)
    }
    const dependencies = new Map<string, string[]>()
    for (const [name, node] of Object.entries(values)) {
      const at = `${path}.values.${name}`
      const uses: string[] = []
      dependencies.set(name, uses)
      const use = (where: string, ref: unknown) => {
        const value = reference(where, ref)
        if (value) uses.push(value)
      }
      if (!isRecord(node)) {
        this.fail(at, 'Must be a value node.')
        continue
      }
      if (node.initial !== undefined) this.amount(`${at}.initial`, node.initial)
      if (node.kind === 'drag') {
        const input = isRecord(inputs[node.input as string])
          ? inputs[node.input as string]
          : undefined
        if (
          !isRecord(input) ||
          !['pan', 'pinch', 'rotate'].includes(input.kind as string)
        ) {
          this.fail(`${at}.input`, 'Must name a pan, pinch or rotate input.')
          if (node.axis !== undefined && node.axis !== 'x' && node.axis !== 'y')
            this.fail(`${at}.axis`, 'Must be x or y.')
        } else if (input.kind === 'pan') {
          if (node.axis !== 'x' && node.axis !== 'y')
            this.fail(`${at}.axis`, 'Must be x or y.')
        } else {
          if (node.axis !== undefined)
            this.fail(`${at}.axis`, `A ${input.kind} input has no axis.`)
          if (node.start === 'pointer')
            this.fail(`${at}.start`, 'Only a pan can start at the pointer.')
        }
        if (
          node.start !== undefined &&
          node.start !== 'value' &&
          node.start !== 'pointer'
        )
          this.fail(`${at}.start`, 'Must be value or pointer.')
        if (node.bounds !== undefined) {
          if (!Array.isArray(node.bounds) || node.bounds.length !== 2)
            this.fail(`${at}.bounds`, 'Must be [min, max].')
          else node.bounds.forEach((value, i) => this.amount(`${at}.bounds.${i}`, value))
        }
        if (node.rubberband !== undefined)
          this.amount(
            `${at}.rubberband`,
            node.rubberband,
            (n) => n >= 0 && n <= 1,
            'between 0 and 1',
          )
        if (node.release !== undefined) this.release(`${at}.release`, node.release)
      } else if (node.kind === 'spring') {
        use(`${at}.follow`, node.follow)
        this.curve(`${at}.spring`, node.spring)
      } else if (node.kind === 'program') {
        if (!Array.isArray(node.inputs) || !node.inputs.length)
          this.fail(`${at}.inputs`, 'Needs at least one input.')
        else node.inputs.forEach((ref, i) => use(`${at}.inputs.${i}`, ref))
        try {
          scalarProgram(
            node.program as ScalarInstruction[],
            Array.isArray(node.inputs) ? node.inputs.length : 0,
          )
        } catch (error) {
          this.fail(`${at}.program`, (error as Error).message)
        }
      } else this.fail(`${at}.kind`, 'Must be drag, spring or program.')
    }
    const visiting = new Set<string>()
    const done = new Set<string>()
    const visit = (name: string): boolean => {
      if (done.has(name)) return false
      if (visiting.has(name)) return true
      visiting.add(name)
      const cycle = (dependencies.get(name) ?? []).some(visit)
      visiting.delete(name)
      done.add(name)
      return cycle
    }
    for (const name of dependencies.keys())
      if (!done.has(name) && visit(name))
        this.fail(`${path}.values.${name}`, 'Depends on itself.')
    if (!Array.isArray(interaction.bindings) || !interaction.bindings.length)
      this.fail(`${path}.bindings`, 'Needs at least one binding.')
    else
      interaction.bindings.forEach((binding: unknown, i: number) => {
        const at = `${path}.bindings.${i}`
        if (!isRecord(binding)) return this.fail(at, 'Must be a binding.')
        if (typeof binding.target !== 'string')
          this.fail(`${at}.target`, 'Must name a target slot.')
        if (typeof binding.property !== 'string')
          this.fail(`${at}.property`, 'Must name a property.')
        else this.property(`${at}.property`, binding.property)
        reference(`${at}.value`, binding.value)
        if (binding.map !== undefined) this.mapping(`${at}.map`, binding.map)
      })
    if (interaction.events !== undefined) {
      if (!isRecord(interaction.events))
        return this.fail(`${path}.events`, 'Must be an object.')
      const motions = new Set<string>()
      for (const [name, event] of Object.entries(interaction.events)) {
        const at = `${path}.events.${name}`
        if (!isRecord(event)) {
          this.fail(at, 'Must be an event.')
          continue
        }
        reference(`${at}.value`, event.value)
        if (event.on !== undefined) {
          if (event.on !== 'release' && event.on !== 'settle')
            this.fail(`${at}.on`, 'Must be release or settle.')
          if (event.crosses !== undefined || event.direction !== undefined)
            this.fail(at, 'A release or settle event takes no crossing.')
          const node = values[event.value as string]
          if (!isRecord(node) || node.kind !== 'drag')
            this.fail(`${at}.value`, 'Release and settle events need a drag value.')
          const key = `${String(event.value)} ${String(event.on)}`
          if (motions.has(key))
            this.fail(
              at,
              `"${String(event.value)}" already has a ${String(event.on)} event.`,
            )
          motions.add(key)
          continue
        }
        this.amount(`${at}.crosses`, event.crosses)
        if (
          event.direction !== undefined &&
          !['up', 'down', 'any'].includes(event.direction as string)
        )
          this.fail(`${at}.direction`, 'Must be up, down or any.')
      }
    }
  }

  release(path: string, release: unknown) {
    if (!isRecord(release)) return this.fail(path, 'Must be a release rule.')
    if (release.snap !== undefined) {
      if (!Array.isArray(release.snap) || !release.snap.length)
        this.fail(`${path}.snap`, 'Needs at least one stop.')
      else release.snap.forEach((stop, i) => this.amount(`${path}.snap.${i}`, stop))
    }
    if (release.friction !== undefined)
      this.amount(
        `${path}.friction`,
        release.friction,
        (n) => n > 0 && n < 1,
        'between 0 and 1',
      )
    if (release.spring !== undefined) this.curve(`${path}.spring`, release.spring)
    const dismiss = release.dismiss
    if (dismiss === undefined) return
    if (!isRecord(dismiss) || typeof dismiss.event !== 'string')
      return this.fail(`${path}.dismiss`, 'Needs a target value and an event name.')
    if (Array.isArray(dismiss.to)) {
      if (dismiss.to.length !== 2)
        this.fail(`${path}.dismiss.to`, 'A pair is [smaller, larger].')
      dismiss.to.forEach((value, i) => this.amount(`${path}.dismiss.to.${i}`, value))
    } else this.amount(`${path}.dismiss.to`, dismiss.to)
    if (dismiss.distance === undefined && dismiss.velocity === undefined)
      this.fail(`${path}.dismiss`, 'Needs a distance, a velocity or both.')
    if (dismiss.distance !== undefined)
      this.amount(`${path}.dismiss.distance`, dismiss.distance, (n) => n > 0, 'positive')
    if (dismiss.velocity !== undefined)
      this.amount(`${path}.dismiss.velocity`, dismiss.velocity, (n) => n > 0, 'positive')
  }

  mapping(path: string, map: unknown) {
    if (!isRecord(map) || !Array.isArray(map.input) || !Array.isArray(map.output))
      return this.fail(path, 'Needs input and output ranges.')
    if (map.input.length < 2 || map.input.length !== map.output.length)
      this.fail(path, 'Input and output need the same length, at least two.')
    map.input.forEach((value, i) => this.amount(`${path}.input.${i}`, value))
    map.output.forEach((value, i) => this.amount(`${path}.output.${i}`, value))
    const input = map.input.filter((value): value is number => typeof value === 'number')
    if (
      input.length === map.input.length &&
      input.some((value, i) => i > 0 && value <= input[i - 1]!)
    )
      this.fail(`${path}.input`, 'Must increase.')
  }
}

/** Every problem in a document, with the path to it; an empty list means it is valid. */
export function validateDocument(
  document: unknown,
  options: { platform?: DescriptionPlatform } = {},
): DescriptionIssue[] {
  if (!isRecord(document)) return [{ path: '', message: 'Must be an object.' }]
  const check = new Validation(document, options.platform)
  if (document.version !== descriptionVersion)
    check.fail('version', `Must be ${descriptionVersion}.`)
  const groups = ['parameters', 'curves', 'motions', 'sequences', 'interactions'] as const
  for (const key of Object.keys(document))
    if (key !== 'version' && !(groups as readonly string[]).includes(key))
      check.fail(key, 'Is not a document key.')
  for (const group of groups)
    if (document[group] !== undefined && !isRecord(document[group]))
      check.fail(group, 'Must be an object.')
  const entries = (group: (typeof groups)[number]) =>
    isRecord(document[group])
      ? Object.entries(document[group] as Record<string, unknown>)
      : []
  for (const [name, value] of entries('parameters'))
    if (value !== null && !(typeof value === 'number' && Number.isFinite(value)))
      check.fail(`parameters.${name}`, 'Must be a finite default or null.')
  for (const [name, curve] of entries('curves')) {
    if (isSpringName(name)) check.fail(`curves.${name}`, 'Shadows a built-in spring.')
    if (typeof curve === 'string')
      check.fail(`curves.${name}`, 'Must be a curve, not a reference.')
    else check.curve(`curves.${name}`, curve)
  }
  for (const [name, motion] of entries('motions')) check.motion(`motions.${name}`, motion)
  for (const [name, sequence] of entries('sequences'))
    check.sequence(`sequences.${name}`, sequence)
  for (const [name, interaction] of entries('interactions'))
    check.interaction(`interactions.${name}`, interaction)
  return check.issues
}

export function assertDocument(
  document: unknown,
  options?: { platform?: DescriptionPlatform },
): asserts document is MotionDocument {
  const issues = validateDocument(document, options)
  if (issues.length)
    throw new TypeError(
      `Invalid motion description:\n${issues.map((i) => `  ${i.path || '(root)'}: ${i.message}`).join('\n')}`,
    )
}

/** The parameters a description refers to. With none, it is fully known at build time. */
export function parametersOf(value: unknown, found = new Set<string>()): Set<string> {
  if (isParameterRef(value)) found.add(value.param)
  else if (Array.isArray(value)) value.forEach((item) => parametersOf(item, found))
  else if (isRecord(value))
    Object.values(value).forEach((item) => parametersOf(item, found))
  return found
}

type Resolved<T> = T extends ParameterRef
  ? number
  : T extends readonly (infer U)[]
    ? Resolved<U>[]
    : T extends object
      ? { [K in keyof T]: Resolved<T[K]> }
      : T

/** Replaces every parameter with its number. `parameters` falls back to the document defaults. */
export function resolveParameters<T>(
  value: T,
  parameters: Readonly<Record<string, number>>,
  defaults: Readonly<Record<string, number | null>> = {},
): Resolved<T> {
  if (isParameterRef(value)) {
    const base = Object.hasOwn(parameters, value.param)
      ? parameters[value.param]
      : defaults[value.param]
    if (typeof base !== 'number' || !Number.isFinite(base))
      throw new RangeError(`Parameter "${value.param}" has no value.`)
    const scaled = base * (value.scale ?? 1) + (value.offset ?? 0)
    return Math.min(
      value.max ?? Infinity,
      Math.max(value.min ?? -Infinity, scaled),
    ) as Resolved<T>
  }
  if (Array.isArray(value))
    return value.map((item) =>
      resolveParameters(item, parameters, defaults),
    ) as Resolved<T>
  if (isRecord(value)) {
    const resolved: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value))
      resolved[key] =
        key === 'parameters' ? item : resolveParameters(item, parameters, defaults)
    return resolved as Resolved<T>
  }
  return value as Resolved<T>
}

const sampleCount = 64

export function describeEasing(easing: Easing): EasingDescription {
  if (typeof easing !== 'function') return easing
  const name = easingName(easing)
  if (name) return name
  const bezier = bezierOf(easing)
  if (bezier) return bezier
  return {
    samples: Array.from({ length: sampleCount + 1 }, (_, i) => easing(i / sampleCount)),
  }
}

export function easingFromDescription(easing: EasingDescription): Easing {
  if (typeof easing === 'string' || Array.isArray(easing)) return easing as Easing
  const samples = (easing as { samples: readonly number[] }).samples
  const segments = samples.length - 1
  return ((progress: number) => {
    if (progress <= 0) return samples[0]!
    if (progress >= 1) return samples[segments]!
    const position = progress * segments
    const index = Math.floor(position)
    const from = samples[index]!
    return from + (samples[index + 1]! - from) * (position - index)
  }) satisfies EasingFunction
}

const isCubicBezier = (ease: unknown): ease is CubicBezier =>
  Array.isArray(ease) && ease.length === 4 && ease.every((n) => typeof n === 'number')

export function describeTransition(transition: Transition): CurveDescription {
  const described: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(transition)) {
    if (value === undefined) continue
    if (!curveKeys.has(key)) throw new TypeError(`"${key}" is not a transition key.`)
    if (key === 'ease')
      described.ease =
        Array.isArray(value) && !isCubicBezier(value)
          ? value.map((ease) => describeEasing(ease as Easing))
          : describeEasing(value as Easing)
    else if (key === 'repeat') described.repeat = value === Infinity ? 'infinite' : value
    else described[key] = Array.isArray(value) ? [...value] : value
  }
  return described as CurveDescription
}

function curveFromDescription(
  curve: CurveRef,
  document: MotionDocument | undefined,
): Transition | SpringName {
  if (typeof curve === 'string') {
    if (isSpringName(curve)) return curve
    const found = document?.curves?.[curve]
    if (!found) throw new RangeError(`Unknown curve "${curve}".`)
    return curveFromDescription(found, document)
  }
  if (parametersOf(curve).size)
    throw new TypeError(
      'Resolve parameters before turning a description into a transition.',
    )
  const transition: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(curve)) {
    if (key === 'ease')
      transition.ease =
        Array.isArray(value) && !isCubicBezier(value)
          ? value.map((ease) => easingFromDescription(ease as EasingDescription))
          : easingFromDescription(value as EasingDescription)
    else if (key === 'repeat') transition.repeat = value === 'infinite' ? Infinity : value
    else transition[key] = Array.isArray(value) ? [...value] : value
  }
  return transition as Transition
}

const motionOptionKeys = ['stagger', 'relative', 'layer', 'haptic'] as const

/** Splits `animate()` keyframes and options into a description. Throws on callbacks. */
export function describeMotion(
  keyframes: Readonly<Record<string, unknown>>,
  options?: Readonly<Record<string, unknown>> | SpringName,
): MotionDescription {
  const motion: Record<string, unknown> = { keyframes: {} }
  const frames = motion.keyframes as Record<string, unknown>
  for (const [property, value] of Object.entries(keyframes)) {
    if (value === undefined) continue
    if (property === 'path' || property === 'orient') {
      motion[property] = value
      continue
    }
    const valid = (frame: unknown) =>
      frame === null ||
      typeof frame === 'string' ||
      (typeof frame === 'number' && Number.isFinite(frame))
    if (Array.isArray(value) ? !value.every(valid) : !valid(value))
      throw new TypeError(`Keyframes for "${property}" must be numbers, strings or null.`)
    frames[property] = Array.isArray(value) ? [...value] : value
  }
  if (typeof options === 'string') {
    motion.transition = options
    return motion as unknown as MotionDescription
  }
  const transition: Record<string, unknown> = {}
  const properties: Record<string, CurveRef> = {}
  for (const [key, value] of Object.entries(options ?? {})) {
    if (value === undefined) continue
    if ((motionOptionKeys as readonly string[]).includes(key)) motion[key] = value
    else if (key === 'path' || Object.hasOwn(frames, key))
      properties[key] =
        typeof value === 'string' ? value : describeTransition(value as Transition)
    else transition[key] = value
  }
  if (Object.keys(transition).length)
    motion.transition = describeTransition(transition as Transition)
  if (Object.keys(properties).length) motion.properties = properties
  return motion as unknown as MotionDescription
}

/** The `animate(target, keyframes, options)` arguments a description stands for. */
export function motionArguments(
  motion: MotionDescription,
  document?: MotionDocument,
): {
  keyframes: Record<string, number | string | null | (number | string | null)[]>
  options?: Record<string, unknown> | SpringName
} {
  if (parametersOf(motion).size)
    throw new TypeError('Resolve parameters before turning a description into arguments.')
  const keyframes: Record<string, number | string | null | (number | string | null)[]> =
    {}
  for (const [property, value] of Object.entries(motion.keyframes))
    keyframes[property] = Array.isArray(value)
      ? [...value]
      : (value as number | string | null)
  if (motion.path !== undefined) (keyframes as Record<string, unknown>).path = motion.path
  if (motion.orient !== undefined)
    (keyframes as Record<string, unknown>).orient = motion.orient
  const base =
    motion.transition === undefined
      ? undefined
      : curveFromDescription(motion.transition, document)
  const extras = motionOptionKeys.filter((key) => motion[key] !== undefined)
  if (typeof base === 'string' && !motion.properties && !extras.length)
    return { keyframes, options: base }
  const options: Record<string, unknown> =
    typeof base === 'string' ? { ...springs[base] } : { ...base }
  for (const [property, curve] of Object.entries(motion.properties ?? {}))
    options[property] = curveFromDescription(curve, document)
  for (const key of extras) options[key] = motion[key]
  return Object.keys(options).length ? { keyframes, options } : { keyframes }
}

export type PresetName = keyof typeof presets

export function describePreset(name: PresetName): MotionDescription {
  const preset = presets[name] as {
    keyframes: Record<string, unknown>
    transition?: Record<string, unknown>
  }
  return describeMotion(preset.keyframes, preset.transition)
}
