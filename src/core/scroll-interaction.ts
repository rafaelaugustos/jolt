import {
  assertDocument,
  resolveParameters,
  type Amount,
  type MappingDescription,
  type MotionDocument,
  type ValueNodeDescription,
} from './description.js'
import { numericMap } from './numeric-map.js'
import { scalarProgram, type ScalarInstruction } from './scalar-program.js'

/** Properties a scroll position can drive without layout or paint. */
export const scrollProperties = [
  'opacity',
  'x',
  'y',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
] as const
export type ScrollProperty = (typeof scrollProperties)[number]

/** A piecewise linear function of the drag value: `[value, output]`, values increasing. */
export type ScrollCurve = readonly (readonly [number, number])[]

export interface ScrollStop {
  value: number
  /** The dismiss event emitted when scrolling settles here. */
  event?: string
}

export interface ScrollBinding {
  target: string
  property: ScrollProperty
  curve: ScrollCurve
}

export interface ScrollEvent {
  name: string
  crosses: number
  direction: 'up' | 'down' | 'any'
  curve: ScrollCurve
}

/**
 * An interaction whose values are functions of one pan, run by the platform's own
 * scrolling. The pan's target moves with the scroll offset; every other binding is a
 * curve over the drag value, and events are evaluated where scrolling settles.
 */
export interface ScrollPlan {
  input: string
  target: string
  handle?: string
  axis: 'x' | 'y'
  value: string
  /** The drag values scrolling can reach, smallest first. */
  range: readonly [number, number]
  initial: number
  stops: readonly ScrollStop[]
  bindings: readonly ScrollBinding[]
  events: readonly ScrollEvent[]
}

const samples = 64
const isScrollProperty = (property: string): property is ScrollProperty =>
  (scrollProperties as readonly string[]).includes(property)

function unscrollable(reason: string): never {
  throw new TypeError(`This interaction cannot run on scrolling: ${reason}`)
}

/** Linear interpolation over a curve, holding the end values. */
export function sampleCurve(curve: ScrollCurve, value: number): number {
  const first = curve[0]!,
    last = curve.at(-1)!
  if (value <= first[0]) return first[1]
  if (value >= last[0]) return last[1]
  let i = 1
  while (curve[i]![0] < value) i++
  const [x0, y0] = curve[i - 1]!,
    [x1, y1] = curve[i]!
  return y0 + ((y1 - y0) * (value - x0)) / (x1 - x0)
}

function simplify(points: [number, number][]): ScrollCurve {
  const kept: [number, number][] = []
  for (const point of points) {
    const a = kept.at(-2),
      b = kept.at(-1)
    if (a && b) {
      const predicted = a[1] + ((b[1] - a[1]) * (point[0] - a[0])) / (b[0] - a[0])
      const scale = Math.max(1, Math.abs(a[1]), Math.abs(b[1]), Math.abs(point[1]))
      if (Math.abs(predicted - point[1]) <= 1e-9 * scale) kept.pop()
    }
    kept.push(point)
  }
  return kept
}

/**
 * Compile one interaction of a description into scroll stops and curves. Throws when
 * part of the graph depends on time or on input other than the drag position: springs,
 * pan velocity and pinch need a gesture executor.
 */
export function scrollPlan(
  document: MotionDocument,
  name: string,
  parameters: Readonly<Record<string, number>> = {},
): ScrollPlan {
  assertDocument(document, { platform: 'web' })
  return compileScrollPlan(document, name, parameters)
}

/** `scrollPlan` for a description that is already known to be valid. */
export function compileScrollPlan(
  document: MotionDocument,
  name: string,
  parameters: Readonly<Record<string, number>> = {},
): ScrollPlan {
  const interaction = document.interactions?.[name]
  if (!interaction || !Object.hasOwn(document.interactions!, name))
    throw new TypeError(`Unknown interaction "${name}".`)
  const defaults = document.parameters ?? {}
  const resolve = <T>(value: T) => resolveParameters(value, parameters, defaults)
  const inputs = Object.entries(interaction.inputs)
  if (inputs.length !== 1 || inputs[0]![1].kind !== 'pan')
    unscrollable('it needs exactly one pan input.')
  const [input, pan] = inputs[0]! as [
    string,
    { target: string; handle?: string; axis?: string },
  ]
  const values = Object.entries(interaction.values ?? {})
  const drags = values.filter(([, node]) => node.kind === 'drag')
  if (drags.length !== 1) unscrollable('it needs exactly one drag value.')
  const [value, drag] = drags[0]! as [
    string,
    Extract<ValueNodeDescription, { kind: 'drag' }>,
  ]
  if (drag.input !== input) unscrollable('the drag value must follow the pan input.')
  if (drag.start === 'pointer')
    unscrollable('a value that starts at the pointer needs a gesture executor.')
  if (pan.axis !== undefined && pan.axis !== drag.axis)
    unscrollable('the pan and the drag value must share one axis.')
  for (const [name, node] of values)
    if (node.kind === 'spring')
      unscrollable(`value "${name}" follows a spring, which depends on time.`)

  const release = drag.release ? resolve(drag.release) : undefined
  const stops: ScrollStop[] = (release?.snap ?? []).map((stop) => ({ value: stop }))
  const dismiss = release?.dismiss
  if (dismiss)
    for (const to of Array.isArray(dismiss.to) ? dismiss.to : [dismiss.to])
      stops.push({ value: to as number, event: dismiss.event })
  const bounds = drag.bounds ? (resolve(drag.bounds) as number[]) : undefined
  const reachable = [
    ...(bounds ?? stops.map((stop) => stop.value)),
    ...(drag.initial !== undefined && !bounds ? [resolve(drag.initial) as number] : []),
  ]
  if (!reachable.length) unscrollable('the drag value needs bounds or stops.')
  const range = [Math.min(...reachable), Math.max(...reachable)] as const
  if (!(range[1] > range[0])) unscrollable('the drag range is empty.')
  for (const stop of stops)
    if (stop.value < range[0] || stop.value > range[1])
      unscrollable('every stop must lie within the drag bounds.')
  const initial = Math.min(
    range[1],
    Math.max(
      range[0],
      drag.initial === undefined ? 0 : (resolve(drag.initial) as number),
    ),
  )

  const nodes = new Map(values)
  const functions = new Map<string, (v: number) => number>([[value, (v) => v]])
  const knots = new Set<number>([range[0], range[1], ...stops.map((s) => s.value)])
  const resolveValue = (ref: string, path: string): ((v: number) => number) => {
    const known = functions.get(ref)
    if (known) return known
    const node = nodes.get(ref)
    if (!node) {
      const [name, channel] = ref.split('.')
      unscrollable(
        `${path} reads ${name}.${channel}; only the drag position can drive scrolling.`,
      )
    }
    if (node.kind !== 'program')
      unscrollable(`${path} reads "${ref}", which is not a function of the drag value.`)
    const args = node.inputs.map((dependency, i) =>
      resolveValue(dependency, `values.${ref}.inputs.${i}`),
    )
    const program = scalarProgram(
      resolve(node.program) as ScalarInstruction[],
      node.inputs.length,
    )
    const evaluate = (v: number) =>
      program(args.map((arg) => ({ value: arg(v), velocity: 0 }))).value
    functions.set(ref, evaluate)
    return evaluate
  }
  const curveOf = (
    ref: string,
    map: MappingDescription | undefined,
    path: string,
  ): ScrollCurve => {
    const base = resolveValue(ref, path)
    let apply = base
    if (map) {
      const input = resolve(map.input) as number[],
        output = resolve(map.output) as number[]
      const mapped = numericMap(input, output, { clamp: map.clamp })
      apply = (v) => mapped.sample(base(v)).value
      if (ref === value) input.forEach((knot) => knots.add(knot))
    }
    const at = new Set(knots)
    for (let i = 0; i <= samples; i++)
      at.add(range[0] + ((range[1] - range[0]) * i) / samples)
    const points = [...at]
      .filter((v) => v >= range[0] && v <= range[1])
      .sort((a, b) => a - b)
      .map((v) => [v, apply(v)] as [number, number])
    if (points.some(([, output]) => !Number.isFinite(output)))
      unscrollable(`${path} is not finite across the drag range.`)
    return simplify(points)
  }

  let scrolled = false
  const bindings: ScrollBinding[] = []
  interaction.bindings.forEach((binding, i) => {
    const path = `bindings.${i}`
    if (
      binding.target === pan.target &&
      binding.property === drag.axis &&
      binding.value === value &&
      !binding.map
    ) {
      scrolled = true
      return
    }
    if (!isScrollProperty(binding.property))
      unscrollable(
        `${path} animates ${binding.property}, which a scroll timeline would repaint.`,
      )
    if (binding.target === pan.target && binding.property === drag.axis)
      unscrollable(`${path} moves the scrolled target along its own axis.`)
    bindings.push({
      target: binding.target,
      property: binding.property,
      curve: curveOf(binding.value, binding.map, path),
    })
  })
  if (!scrolled)
    unscrollable(`the pan target must follow "${value}" on ${drag.axis} unmapped.`)
  const events: ScrollEvent[] = Object.entries(interaction.events ?? {}).map(
    ([name, event]) => {
      if (!('crosses' in event))
        unscrollable(
          `event "${name}" fires on ${event.on}, which needs a gesture executor.`,
        )
      return {
        name,
        crosses: resolve(event.crosses as Amount) as number,
        direction: event.direction ?? 'any',
        curve: curveOf(event.value, undefined, `events.${name}`),
      }
    },
  )
  return {
    input,
    target: pan.target,
    ...(pan.handle === undefined ? {} : { handle: pan.handle }),
    axis: drag.axis!,
    value,
    range,
    initial,
    stops: stops.sort((a, b) => a.value - b.value),
    bindings,
    events,
  }
}

/** Events whose value crossed its threshold between two settled drag values. */
export function crossedEvents(
  plan: Pick<ScrollPlan, 'events'>,
  from: number,
  to: number,
): string[] {
  return plan.events
    .filter((event) => {
      const a = sampleCurve(event.curve, from) - event.crosses,
        b = sampleCurve(event.curve, to) - event.crosses
      const up = a < 0 && b >= 0,
        down = a > 0 && b <= 0
      return event.direction === 'up'
        ? up
        : event.direction === 'down'
          ? down
          : up || down
    })
    .map((event) => event.name)
}
