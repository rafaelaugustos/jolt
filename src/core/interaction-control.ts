import type { GestureRecognizerKind } from './gesture-relations.js'
import type { EventDescription, MotionDocument } from './description.js'
import type { CompiledInteraction, GraphInputKind } from './interaction-graph.js'

/** Options for `to()`: the spring keeps the value's current velocity unless one is given. */
export interface InteractionTargetOptions {
  /** Initial velocity in the value's units per second. */
  velocity?: number
  /** `false` jumps to the target without motion. Default `true`. */
  animated?: boolean
}

/**
 * Makes the element of a slot an adjustable control for one drag value. Increment and
 * decrement move to the next and previous entry of `stops`; activation moves to `activate`.
 * Each change goes through the value's own spring and reports the value's release event, as a
 * finger release would.
 */
export interface InteractionAccessibility {
  /** The drag value the control adjusts. */
  value: string
  /** Targets in order. Defaults to the value's snap stops in document order. */
  stops?: readonly number[]
  /** Spoken name of the control. */
  label?: string
  /** Spoken value of a stop. Defaults to "2 of 4". */
  describe?: (value: number, index: number) => string
  /** Target of the activate action (double tap, Enter or Space). */
  activate?: number
  /** Names of the native custom actions. Default to Next, Previous and Activate. */
  actions?: InteractionAccessibilityActions
}

export interface InteractionAccessibilityActions {
  next?: string
  previous?: string
  activate?: string
}

export type InteractionAccessibilityOptions = Readonly<
  Record<string, InteractionAccessibility>
>

export interface AccessiblePlan {
  slot: number
  node: number
  value: string
  stops: number[]
  label?: string
  describe?: (value: number, index: number) => string
  activate?: number
  actions: Required<InteractionAccessibilityActions>
  /** Event index of the settle event that refreshes the spoken value: declared or injected. */
  settled: number
  /** Event index of the value's own release event, if the document declares one. */
  release: number
}

const prefix = 'jolt:accessibility:'

/** Relation kind of each input kind, as `gestureRelations` names recognizers. */
export const recognizerKinds: Record<GraphInputKind, GestureRecognizerKind> = {
  pan: 'pan',
  pinch: 'pinch',
  rotate: 'rotate',
  press: 'tap',
}

/** The document with one settle event per accessible value, so the spoken value follows drags. */
export function accessibleDocument(
  document: MotionDocument,
  name: string,
  accessibility: InteractionAccessibilityOptions | undefined,
): MotionDocument {
  if (accessibility === undefined) return document
  if (!accessibility || typeof accessibility !== 'object')
    throw new TypeError('accessibility must map slots to accessible values.')
  const interaction = document.interactions?.[name]
  if (!interaction) return document
  const events = { ...interaction.events }
  for (const entry of Object.values(accessibility)) {
    if (!entry || typeof entry !== 'object' || typeof entry.value !== 'string')
      throw new TypeError('Each accessible slot needs the name of a drag value.')
    if (settleOf(events, entry.value) === undefined)
      events[prefix + entry.value] = { value: entry.value, on: 'settle' }
  }
  return {
    ...document,
    interactions: { ...document.interactions, [name]: { ...interaction, events } },
  }
}

const settleOf = (events: Readonly<Record<string, EventDescription>>, value: string) =>
  Object.entries(events).find(
    ([, event]) => 'on' in event && event.on === 'settle' && event.value === value,
  )?.[0]

/** True for events the adapter added for itself; they never reach application handlers. */
export const internalEvent = (event: string) => event.startsWith(prefix)

export function accessiblePlan(
  compiled: CompiledInteraction,
  document: MotionDocument,
  name: string,
  accessibility: InteractionAccessibilityOptions | undefined,
): AccessiblePlan[] {
  if (!accessibility) return []
  const declared = document.interactions?.[name]?.events ?? {}
  return Object.entries(accessibility).map(([slot, entry]) => {
    const at = compiled.slots.indexOf(slot)
    if (at < 0) throw new TypeError(`The interaction has no "${slot}" slot.`)
    const node = compiled.values[entry.value]
    const drag = node === undefined ? undefined : compiled.drags[node]
    if (node === undefined || !drag)
      throw new TypeError(`Accessible value "${entry.value}" must be a drag value.`)
    const stops = [...(entry.stops ?? drag.stops)]
    if (stops.length < 2 || !stops.every(Number.isFinite))
      throw new TypeError(
        `Accessible value "${entry.value}" needs two or more finite stops.`,
      )
    if (entry.activate !== undefined && !Number.isFinite(entry.activate))
      throw new TypeError('The activate target must be a finite number.')
    if (entry.describe !== undefined && typeof entry.describe !== 'function')
      throw new TypeError('describe must be a function.')
    if (entry.label !== undefined && typeof entry.label !== 'string')
      throw new TypeError('label must be a string.')
    const actions = entry.actions ?? {}
    if (
      !actions ||
      typeof actions !== 'object' ||
      Object.values(actions).some(
        (label) => label !== undefined && typeof label !== 'string',
      )
    )
      throw new TypeError('actions must name each action with a string.')
    const release = Object.entries(declared).find(
      ([, event]) =>
        'on' in event && event.on === 'release' && event.value === entry.value,
    )?.[0]
    return {
      slot: at,
      node,
      value: entry.value,
      stops,
      label: entry.label,
      describe: entry.describe,
      activate: entry.activate,
      actions: {
        next: actions.next ?? 'Next',
        previous: actions.previous ?? 'Previous',
        activate: actions.activate ?? 'Activate',
      },
      settled: compiled.events.indexOf(
        settleOf(declared, entry.value) ?? prefix + entry.value,
      ),
      release: release === undefined ? -1 : compiled.events.indexOf(release),
    }
  })
}

/** Index of the stop nearest to `value`. */
export function nearestStop(stops: readonly number[], value: number) {
  let best = 0
  for (let i = 1; i < stops.length; i++)
    if (Math.abs(stops[i]! - value) < Math.abs(stops[best]! - value)) best = i
  return best
}

/** The stop one step from `value`, or undefined at either end. */
export function stepStop(stops: readonly number[], value: number, direction: 1 | -1) {
  const next = nearestStop(stops, value) + direction
  return next < 0 || next >= stops.length ? undefined : stops[next]
}

export function spokenValue(plan: AccessiblePlan, value: number) {
  const index = nearestStop(plan.stops, value)
  const stop = plan.stops[index]!
  return plan.describe
    ? String(plan.describe(stop, index))
    : `${index + 1} of ${plan.stops.length}`
}

/** Validate a `to()` call against the compiled graph; returns the node. */
export function targetNode(
  compiled: CompiledInteraction,
  name: string,
  target: number,
  options: InteractionTargetOptions | undefined,
) {
  const node = compiled.values[name]
  if (node === undefined || !compiled.drags[node])
    throw new TypeError(`"${name}" is not a drag value of the interaction.`)
  if (!Number.isFinite(target))
    throw new RangeError('The target must be a finite number.')
  if (options !== undefined && (!options || typeof options !== 'object'))
    throw new TypeError('to() options must be an object.')
  const velocity = options?.velocity
  if (velocity !== undefined && !Number.isFinite(velocity))
    throw new RangeError('The velocity must be a finite number.')
  if (options?.animated !== undefined && typeof options.animated !== 'boolean')
    throw new TypeError('animated must be boolean.')
  return { node, velocity: velocity ?? Number.NaN, animated: options?.animated ?? true }
}

/** The one input of a relation kind, or an error that names the inputs to choose from. */
export function inputOfKind(compiled: CompiledInteraction, kind: GestureRecognizerKind) {
  const matches = compiled.inputs
    .map((input, index) => ({ input, index }))
    .filter(({ input }) => recognizerKinds[input.kind] === kind)
  if (!matches.length) throw new TypeError(`The interaction has no ${kind} input.`)
  if (matches.length > 1)
    throw new TypeError(
      `The interaction has ${matches.length} ${kind} inputs; relate one with interaction.input(name).`,
    )
  return matches[0]!.index
}

export function inputNamed(compiled: CompiledInteraction, name: string) {
  const index = compiled.inputs.findIndex((input) => input.name === name)
  if (index < 0) throw new TypeError(`The interaction has no input "${name}".`)
  return index
}
