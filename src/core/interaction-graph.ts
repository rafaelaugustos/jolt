import {
  assertDocument,
  inputChannels,
  propertyPlatforms,
  resolveParameters,
  type CurveDescription,
  type CurveRef,
  type DescriptionPlatform,
  type InputDescription,
  type InteractionDescription,
  type MotionDocument,
  type ReleaseDescription,
  type ValueNodeDescription,
} from './description.js'
import { DEFAULT_FRICTION } from './decay.js'
import type { ScalarInstruction } from './scalar-program.js'
import { springPhysics, type SpringPhysics } from './spring.js'
import { springs, type SpringName } from './transition.js'

/**
 * Wire format of a compiled interaction. Bump when the packed layout changes; every executor
 * rejects a program whose format it does not know. `benchmarks/interaction-program.md`
 * describes the layout.
 */
export const interactionFormat = 2
/** Stands in for an open bound; the same limit native gestures use. */
export const interactionLimit = 1e9

const inputCodes = { pan: 0, press: 1, pinch: 2, rotate: 3 } as const
const channelCodes = {
  x: 0,
  y: 1,
  velocityX: 2,
  velocityY: 3,
  active: 4,
  pressed: 5,
  pointerX: 6,
  pointerY: 7,
  scale: 8,
  velocity: 9,
  rotation: 10,
} as const
const dragAxes = { x: 0, y: 1, pinch: 2, rotate: 3 } as const
const operationCodes = {
  input: 0,
  constant: 1,
  map: 2,
  add: 3,
  sub: 4,
  mul: 5,
  div: 6,
  min: 7,
  max: 8,
  clamp: 9,
  abs: 10,
  sin: 11,
  cos: 12,
  velocity: 13,
} as const

/** The properties a graph binds. Transforms and opacity stay on the compositor everywhere. */
export const graphProperties = [
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
  'opacity',
] as const
export type GraphProperty = Exclude<(typeof graphProperties)[number], 'scale'>

export interface GraphMapping {
  input: number[]
  output: number[]
  clamp: boolean
}
export interface GraphBinding {
  slot: number
  property: GraphProperty
  node: number
  map: GraphMapping | null
}
export type GraphInputKind = keyof typeof inputCodes
export interface GraphInput {
  name: string
  kind: GraphInputKind
  /** The slot that receives touches: the pan handle, or the target. */
  slot: number
  axis: 'x' | 'y' | 'both'
}
/** What an adapter needs to know about a drag value to move it or describe it. */
export interface GraphDrag {
  input: number
  min: number
  max: number
  /** The resolved `release.snap` stops, in declaration order. */
  stops: number[]
}

/**
 * A graph ready to execute. `packed` is the numeric program every executor reads (Web, iOS
 * and Android). Slots, bindings and event names stay with the adapter that owns the views.
 */
export interface CompiledInteraction {
  packed: number[]
  slots: string[]
  inputs: GraphInput[]
  bindings: GraphBinding[]
  /** Event names; executors report the index. */
  events: string[]
  /** Node index of every named value and input channel. */
  values: Record<string, number>
  /** Where each drag value's starting position sits in `packed`, by node index. */
  initials: Record<number, number>
  /** Every drag value, by node index. Only these accept app-set targets. */
  drags: Record<number, GraphDrag>
}

export interface CompileOptions {
  parameters?: Readonly<Record<string, number>>
  platform?: DescriptionPlatform
  /** Slow motion: springs keep their shape and play `timeScale` times slower. */
  timeScale?: number
}

type Resolved<T> = T extends { param: string }
  ? number
  : T extends readonly (infer U)[]
    ? Resolved<U>[]
    : T extends object
      ? { [K in keyof T]: Resolved<T[K]> }
      : T

type ResolvedRelease = Resolved<ReleaseDescription>
type ResolvedNode = Resolved<ValueNodeDescription>

function increasing(map: { input: number[]; output: number[]; clamp: boolean }) {
  if (map.input.length < 2 || map.input.length !== map.output.length)
    throw new RangeError('A mapping needs at least two input and output stops.')
  if (map.input.at(-1)! < map.input[0]!)
    return {
      input: [...map.input].reverse(),
      output: [...map.output].reverse(),
      clamp: map.clamp,
    }
  return map
}

/**
 * Resolve an interaction of a validated document into the executor program. Throws when the
 * graph uses something the executors do not run (scroll inputs, color and layout bindings)
 * instead of silently dropping it.
 */
export function compileInteraction(
  document: MotionDocument,
  name: string,
  options: CompileOptions = {},
  springOffsets?: number[],
): CompiledInteraction {
  assertDocument(document, { platform: options.platform })
  const source = document.interactions?.[name]
  if (!source) throw new TypeError(`The document has no interaction "${name}".`)
  const parameters = options.parameters ?? {}
  const defaults = document.parameters ?? {}
  const graph = resolveParameters(
    source,
    parameters,
    defaults,
  ) as Resolved<InteractionDescription>
  const curves = resolveParameters(document.curves ?? {}, parameters, defaults) as Record<
    string,
    Resolved<CurveDescription>
  >
  const scale = options.timeScale ?? 1
  if (!Number.isFinite(scale) || scale <= 0)
    throw new RangeError('timeScale must be a positive number.')

  const physics = (
    ref: Resolved<CurveRef> | undefined,
    fallback: SpringName,
  ): SpringPhysics => {
    const curve =
      ref === undefined
        ? springs[fallback]
        : typeof ref === 'string'
          ? Object.hasOwn(springs, ref)
            ? springs[ref as SpringName]
            : curves[ref]
          : ref
    if (!curve) throw new TypeError(`Unknown curve "${String(ref)}".`)
    if (curve.type === 'tween' || curve.type === 'gravity')
      throw new TypeError('Interaction values follow springs, not tweens or gravity.')
    const spring = curve as {
      stiffness?: number
      damping?: number
      mass?: number
      bounce?: number
      duration?: number
    }
    const result = springPhysics({
      stiffness: spring.stiffness,
      damping: spring.damping,
      mass: spring.mass,
      bounce: spring.bounce,
      duration: spring.duration,
    })
    return {
      stiffness: result.stiffness / (scale * scale),
      damping: result.damping / scale,
      mass: result.mass,
    }
  }

  const slots: string[] = []
  const slot = (key: string) => {
    const index = slots.indexOf(key)
    if (index >= 0) return index
    slots.push(key)
    return slots.length - 1
  }

  const inputNames = Object.keys(graph.inputs)
  const inputs: GraphInput[] = inputNames.map((key) => {
    const input = graph.inputs[key] as Resolved<InputDescription>
    if (input.kind === 'scroll')
      throw new TypeError(
        `Interaction input "${key}" is a scroll; executors run pan, press, pinch and rotate inputs.`,
      )
    if (input.kind === 'pan') slot(input.target)
    return {
      name: key,
      kind: input.kind,
      slot: slot(input.kind === 'pan' ? (input.handle ?? input.target) : input.target),
      axis: input.kind === 'pan' ? (input.axis ?? 'both') : 'both',
    }
  })

  const events: string[] = []
  const event = (key: string) => {
    const index = events.indexOf(key)
    if (index >= 0) return index
    events.push(key)
    return events.length - 1
  }

  const values = graph.values ?? {}
  const order: string[] = []
  const visiting = new Set<string>()
  const channelsUsed: string[] = []
  const visitRef = (ref: string) => {
    if (Object.hasOwn(values, ref)) visit(ref)
    else if (!channelsUsed.includes(ref)) channelsUsed.push(ref)
  }
  const visit = (key: string) => {
    if (order.includes(key) || visiting.has(key)) return
    visiting.add(key)
    const node = values[key] as ResolvedNode
    if (node.kind === 'spring') visitRef(node.follow)
    else if (node.kind === 'program') node.inputs.forEach(visitRef)
    visiting.delete(key)
    order.push(key)
  }
  for (const binding of graph.bindings) visitRef(binding.value)
  for (const item of Object.values(graph.events ?? {})) visitRef(item.value)
  for (const key of Object.keys(values)) visit(key)

  const index: Record<string, number> = {}
  const header = 6 + inputs.length * 2
  const packedNodes: number[] = []
  let count = 0
  for (const ref of channelsUsed) {
    const [input, channel] = ref.split('.') as [string, string]
    const at = inputNames.indexOf(input)
    const kind = inputs[at]?.kind
    const code = channelCodes[channel as keyof typeof channelCodes]
    if (
      kind === undefined ||
      code === undefined ||
      !(inputChannels[kind] as readonly string[]).includes(channel)
    )
      throw new TypeError(`Interaction channel "${ref}" is not executed.`)
    packedNodes.push(0, at, code)
    index[ref] = count++
  }
  const draggedAxes = new Set<string>()
  const initials: Record<number, number> = {}
  const drags: Record<number, GraphDrag> = {}
  for (const key of order) {
    const node = values[key] as ResolvedNode
    if (node.kind === 'drag') {
      const at = inputNames.indexOf(node.input)
      const kind = inputs[at]!.kind as 'pan' | 'pinch' | 'rotate'
      const axis = `${node.input}.${node.axis}`
      if (draggedAxes.has(axis))
        throw new TypeError(
          kind === 'pan'
            ? `Two values drag the ${node.axis} axis of "${node.input}".`
            : `Two values follow the ${kind} "${node.input}".`,
        )
      draggedAxes.add(axis)
      const [min, max] = (node.bounds ?? [-interactionLimit, interactionLimit]) as [
        number,
        number,
      ]
      if (!(min <= max)) throw new RangeError(`Value "${key}" has unordered bounds.`)
      const initial = Math.min(
        max,
        Math.max(min, node.initial ?? (kind === 'pinch' ? 1 : 0)),
      )
      const release = node.release as ResolvedRelease | undefined
      const spring = physics(release?.spring, 'smooth')
      const friction = release?.friction ?? DEFAULT_FRICTION
      const projection = release ? 1 / (1000 * -Math.log(friction)) : 0
      const snaps = [...(release?.snap ?? [])]
      initials[count] = header + packedNodes.length + 4
      drags[count] = { input: at, min, max, stops: [...snaps] }
      springOffsets?.push(header + packedNodes.length + 8)
      packedNodes.push(
        1,
        at,
        kind === 'pan' ? dragAxes[node.axis!] : dragAxes[kind],
        node.start === 'pointer' ? 1 : 0,
        initial,
        min,
        max,
        node.rubberband ?? 0,
        spring.stiffness,
        spring.damping,
        spring.mass,
        projection,
        snaps.length,
        ...snaps,
      )
      const dismiss = release?.dismiss
      if (!dismiss) packedNodes.push(-1)
      else {
        let smaller: number | undefined, larger: number | undefined
        if (Array.isArray(dismiss.to)) [smaller, larger] = dismiss.to as number[]
        else {
          const to = dismiss.to as number
          const low = snaps.length ? Math.min(...snaps) : initial
          const high = snaps.length ? Math.max(...snaps) : initial
          if (to > high) larger = to
          else if (to < low) smaller = to
          else
            throw new RangeError(
              `Value "${key}" dismisses to ${to}, which is not past its outermost stop.`,
            )
        }
        packedNodes.push(
          event(dismiss.event),
          smaller === undefined ? 0 : 1,
          smaller ?? 0,
          larger === undefined ? 0 : 1,
          larger ?? 0,
          dismiss.distance ?? -1,
          dismiss.velocity ?? -1,
        )
      }
    } else if (node.kind === 'spring') {
      const spring = physics(node.spring, 'smooth')
      springOffsets?.push(header + packedNodes.length + 4)
      packedNodes.push(
        2,
        index[node.follow]!,
        node.initial === undefined ? 0 : 1,
        node.initial ?? 0,
        spring.stiffness,
        spring.damping,
        spring.mass,
      )
    } else {
      packedNodes.push(3, node.inputs.length, ...node.inputs.map((ref) => index[ref]!))
      packedNodes.push(node.program.length)
      for (const instruction of node.program as ScalarInstruction[]) {
        const code = operationCodes[instruction.op]
        if (instruction.op === 'constant')
          packedNodes.push(code, 0, -1, instruction.value)
        else if (instruction.op === 'map') {
          const map = increasing({
            input: [...instruction.input],
            output: [...instruction.output],
            clamp: instruction.clamp,
          })
          packedNodes.push(
            code,
            instruction.a,
            -1,
            0,
            map.input.length,
            map.clamp ? 1 : 0,
          )
          packedNodes.push(...map.input, ...map.output)
        } else
          packedNodes.push(
            code,
            instruction.a,
            'b' in instruction && instruction.b !== undefined ? instruction.b : -1,
            'maximum' in instruction && instruction.maximum !== undefined
              ? instruction.maximum
              : 0,
          )
      }
    }
    index[key] = count++
  }

  const crossings: number[] = []
  const motions: number[] = []
  let crossingCount = 0,
    motionCount = 0
  for (const [key, item] of Object.entries(graph.events ?? {})) {
    if ('on' in item) {
      motions.push(event(key), index[item.value]!, item.on === 'release' ? 0 : 1)
      motionCount++
      continue
    }
    crossings.push(
      event(key),
      index[item.value]!,
      item.crosses,
      item.direction === 'up' ? 1 : item.direction === 'down' ? -1 : 0,
    )
    crossingCount++
  }

  const bindings: GraphBinding[] = []
  for (const binding of graph.bindings) {
    const property = binding.property as (typeof graphProperties)[number]
    if (!(graphProperties as readonly string[]).includes(property))
      throw new TypeError(
        propertyPlatforms(property)
          ? `Interaction graphs bind transforms and opacity; "${property}" is not executed.`
          : `Unknown property "${property}".`,
      )
    const map = binding.map
      ? increasing({
          input: [...binding.map.input],
          output: [...binding.map.output],
          clamp: binding.map.clamp ?? true,
        })
      : null
    const target = slot(binding.target)
    for (const each of property === 'scale'
      ? (['scaleX', 'scaleY'] as const)
      : [property])
      bindings.push({ slot: target, property: each, node: index[binding.value]!, map })
  }

  const packed = [
    interactionFormat,
    inputs.length,
    count,
    crossingCount,
    events.length,
    motionCount,
    ...inputs.flatMap((input) => [
      inputCodes[input.kind],
      input.axis === 'x' ? 0 : input.axis === 'y' ? 1 : 2,
    ]),
    ...packedNodes,
    ...crossings,
    ...motions,
  ]
  if (!packed.every(Number.isFinite))
    throw new RangeError('An interaction resolved to a value that is not finite.')
  return { packed, slots, inputs, bindings, events, values: index, initials, drags }
}
