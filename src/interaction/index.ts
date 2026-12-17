import { Application, Trace, View, isAndroid } from '@nativescript/core'
import type { MotionDocument } from '../core/description.js'
import {
  registerGestureEndpoints,
  type GestureEndpoint,
  type GestureRecognizerKind,
} from '../core/gesture-relations.js'
import {
  accessibleDocument,
  accessiblePlan,
  inputNamed,
  inputOfKind,
  internalEvent,
  recognizerKinds,
  spokenValue,
  stepStop,
  targetNode,
  type AccessiblePlan,
  type InteractionAccessibility,
  type InteractionAccessibilityActions,
  type InteractionAccessibilityOptions,
  type InteractionTargetOptions,
} from '../core/interaction-control.js'
import {
  compileInteraction,
  type CompiledInteraction,
  type GraphInputKind,
} from '../core/interaction-graph.js'
import { scaledProgram, type PackedGraph } from '../core/interaction-program.js'
import { sheetActions } from '../bottom-sheet/native.js'
import { onReducedMotion, reducedMotion, timeScale } from '../config.js'
import { retainInteractiveLayout } from '../driver/ios-layout.js'
import { nativeGestureEndpoints } from '../gesture-relations-native.js'
import { retainBound } from '../live-spring-driver.js'

export type {
  InteractionAccessibility,
  InteractionAccessibilityActions,
  InteractionAccessibilityOptions,
  InteractionTargetOptions,
  MotionDocument,
  PackedGraph,
}

export interface InteractionOptions {
  /** Values for the document's parameters, such as measured sizes. */
  parameters?: Readonly<Record<string, number>>
  /** Handlers for declared events. They are the only calls the interaction makes into JavaScript. */
  on?: Readonly<Record<string, (value: number) => void>>
  /** Slots that become adjustable controls for a drag value, keyed by slot name. */
  accessibility?: InteractionAccessibilityOptions
}

/** One input of the graph, for `gestureRelations` with other Jolt recognizers. */
export interface InteractionInput {
  readonly name: string
  readonly kind: GraphInputKind
}

export interface Interaction {
  /** The current value of a named value or `input.channel`, read from the native executor. */
  value(name: string): number
  /** The current velocity of a named value or `input.channel`, per second. */
  velocity(name: string): number
  /**
   * Move a drag value to `target`, within its bounds, with the value's own spring. One call into
   * the native executor; no JavaScript runs per frame. A moving value keeps its velocity unless
   * `options.velocity` replaces it, and a value under a finger leaves that finger.
   */
  to(name: string, target: number, options?: InteractionTargetOptions): void
  /** A relation endpoint for one input; the interaction itself stands for its only input of a kind. */
  input(name: string): InteractionInput
  /** Frames the native executor has stepped. */
  readonly frames: number
  /** Events delivered to JavaScript. */
  readonly events: number
  readonly paused: boolean
  readonly disposed: boolean
  /** Resolve the parameters again, keeping each dragged value where it is. */
  update(parameters: Readonly<Record<string, number>>): void
  /** End every contact: drags return to their starting stop without velocity. */
  cancel(): void
  pause(): void
  play(): void
  dispose(): void
}

type NativeRecognizer = UIGestureRecognizer | org.rafaelaugusto.jolt.GesturePeer

interface NativeGraph {
  readonly frames: number
  value(node: number): number
  velocity(node: number): number
  to(node: number, target: number, velocity: number, animated: boolean): boolean
  recognizer(input: number): NativeRecognizer | null
  replace(packed: string, bindings: string): void
  setReduced(value: boolean): void
  setEnabled(value: boolean): void
  cancel(): void
  dispose(): void
}

function available() {
  return isAndroid
    ? typeof org !== 'undefined' &&
        typeof org.rafaelaugusto?.jolt?.InteractionGraph === 'function'
    : typeof JoltInteractionGraph !== 'undefined'
}

const bindingList = (compiled: CompiledInteraction) =>
  JSON.stringify(
    compiled.bindings.map(({ node, property, map }) => ({ node, property, map })),
  )

function attachNative(
  compiled: CompiledInteraction,
  packed: number[],
  views: readonly View[],
  reduced: boolean,
  onEvent: (event: number, value: number) => void,
): NativeGraph {
  const native = (slot: number) => views[slot]!.nativeViewProtected
  const inputs = compiled.inputs.map((input) => native(input.slot))
  const bound = compiled.bindings.map((binding) => native(binding.slot))
  const bindings = bindingList(compiled)
  const program = JSON.stringify(packed)
  if (isAndroid) {
    const Graph = org.rafaelaugusto.jolt.InteractionGraph
    const inputViews = Array.create(android.view.View, inputs.length)
    const previous = Array.create(android.view.View.OnTouchListener, inputs.length)
    compiled.inputs.forEach((input, i) => {
      if (
        input.kind !== 'press' &&
        !(inputs[i] instanceof org.rafaelaugusto.jolt.GestureSurface)
      )
        throw new TypeError(
          `The ${input.kind} slot "${compiled.slots[input.slot]}" must be a GestureSurface on Android.`,
        )
      inputViews[i] = inputs[i]
      const listener =
        input.kind === 'press'
          ? (
              views[input.slot] as View & {
                touchListener?: android.view.View.OnTouchListener
              }
            ).touchListener
          : undefined
      if (listener) previous[i] = listener
    })
    const bindingViews = Array.create(android.view.View, bound.length)
    bound.forEach((view, i) => (bindingViews[i] = view))
    const graph = new Graph(
      program,
      inputViews,
      previous,
      bindings,
      bindingViews,
      reduced,
      new Graph.Listener({ onEvent }),
    )
    return {
      get frames() {
        return graph.getFrames()
      },
      value: (node) => graph.value(node),
      velocity: (node) => graph.velocity(node),
      to: (node, target, velocity, animated) =>
        graph.to(node, target, velocity, animated),
      recognizer: (input) => graph.recognizer(input),
      replace: (next, list) => graph.replace(next, list),
      setReduced: (value) => graph.setReduced(value),
      setEnabled: (value) => graph.setEnabled(value),
      cancel: () => graph.cancel(),
      dispose: () => graph.dispose(),
    }
  }
  const graph = JoltInteractionGraph.attachInputsBindingsViewsReducedOnEvent(
    program,
    NSArray.arrayWithArray(inputs),
    bindings,
    NSArray.arrayWithArray(bound),
    reduced,
    onEvent,
  )
  return {
    get frames() {
      return graph.frames
    },
    value: (node) => graph.value(node),
    velocity: (node) => graph.velocity(node),
    to: (node, target, velocity, animated) =>
      graph.toTargetVelocityAnimated(node, target, velocity, animated),
    recognizer: (input) => graph.recognizer(input),
    replace: (next, list) => graph.replaceBindings(next, list),
    setReduced: (value) => graph.setReduced(value),
    setEnabled: (value) => graph.setEnabled(value),
    cancel: () => graph.cancel(),
    dispose: () => graph.dispose(),
  }
}

/** Adjustable trait and increment/decrement where iOS 17 offers them; custom actions everywhere. */
function adjustable(
  view: View,
  plan: AccessiblePlan,
  step: (direction: 1 | -1) => void,
  activate: (() => void) | undefined,
) {
  const original = {
    accessible: view.accessible,
    role: view.accessibilityRole,
    label: view.accessibilityLabel,
    value: view.accessibilityValue,
  }
  view.accessible = true
  view.accessibilityRole = 'adjustable' as View['accessibilityRole']
  if (plan.label !== undefined) view.accessibilityLabel = plan.label
  const releaseActions = sheetActions(view, [
    { label: plan.actions.next, run: () => step(1) },
    { label: plan.actions.previous, run: () => step(-1) },
    ...(activate ? [{ label: plan.actions.activate, run: activate }] : []),
  ])
  const native = view.nativeViewProtected as {
    respondsToSelector(selector: string): boolean
    accessibilityIncrementBlock: (() => void) | null
    accessibilityDecrementBlock: (() => void) | null
    accessibilityActivateBlock: (() => boolean) | null
  }
  const blocks =
    !isAndroid &&
    typeof native?.respondsToSelector === 'function' &&
    native.respondsToSelector('setAccessibilityIncrementBlock:')
  if (blocks) {
    native.accessibilityIncrementBlock = () => step(1)
    native.accessibilityDecrementBlock = () => step(-1)
    if (activate)
      native.accessibilityActivateBlock = () => {
        activate()
        return true
      }
  }
  return () => {
    releaseActions()
    if (blocks) {
      native.accessibilityIncrementBlock = null
      native.accessibilityDecrementBlock = null
      native.accessibilityActivateBlock = null
    }
    view.accessible = original.accessible
    view.accessibilityRole = original.role
    view.accessibilityLabel = original.label
    view.accessibilityValue = original.value
  }
}

/**
 * Run interaction `name` of a motion document on native views. Input, springs, release rules
 * and bindings execute natively every frame; only the declared events call into JavaScript.
 *
 * ```ts
 * interaction(document, 'card', { card: surface }, { parameters: { width: 320 } })
 * ```
 */
export function interaction(
  document: MotionDocument,
  name: string,
  views: Readonly<Record<string, View>>,
  options: InteractionOptions = {},
): Interaction {
  return run(document, name, views, options, compileInteraction)
}

/** Build plugin target for fixed graphs without dynamic parameters or accessible controls. */
export function packedInteraction(
  graph: PackedGraph,
  views: Readonly<Record<string, View>>,
  options: InteractionOptions = {},
): Omit<Interaction, 'update'> {
  return run({ version: 1 }, '', views, options, () => scaledProgram(graph, timeScale()))
}

function run(
  document: MotionDocument,
  name: string,
  views: Readonly<Record<string, View>>,
  options: InteractionOptions,
  pack: typeof compileInteraction,
): Interaction {
  if (!views || typeof views !== 'object')
    throw new TypeError('interaction() needs the views for its slots.')
  if (!options || typeof options !== 'object')
    throw new TypeError('Interaction options must be an object.')
  let parameters = { ...options.parameters }
  const platform = isAndroid ? 'android' : 'ios'
  const source = accessibleDocument(document, name, options.accessibility)
  const compile = () =>
    pack(source, name, { parameters, platform, timeScale: timeScale() })
  let compiled = compile()
  for (const slot of compiled.slots)
    if (!(views[slot] instanceof View))
      throw new TypeError(`The interaction needs a view for its "${slot}" slot.`)
  const handlers = options.on ?? {}
  for (const [event, handler] of Object.entries(handlers)) {
    if (!compiled.events.includes(event) || internalEvent(event))
      throw new TypeError(`The interaction declares no "${event}" event.`)
    if (typeof handler !== 'function')
      throw new TypeError(`The "${event}" handler must be a function.`)
  }
  let plans = accessiblePlan(compiled, document, name, options.accessibility)
  if (!available()) throw new Error('Rebuild the native app to run interaction graphs.')
  const slotViews = compiled.slots.map((slot) => views[slot]!)
  const unique = [...new Set(slotViews)]
  let graph: NativeGraph | undefined,
    held = false,
    suspended = false,
    ended = false,
    framesBefore = 0,
    delivered = 0,
    releases: (() => void)[] = []
  let kept: Record<number, number> = {}
  const last: Record<number, number> = {}
  const lastVelocity: Record<number, number> = {}
  const endpoints = new Map<number, ReturnType<typeof nativeGestureEndpoints>>()

  const call = (event: string | undefined, value: number) => {
    if (event === undefined) return
    try {
      handlers[event]?.(value)
    } catch (error) {
      Trace.write(
        `Jolt interaction event failed: ${String(error)}`,
        Trace.categories.Error,
        Trace.messageType.error,
      )
    }
  }
  const speak = (plan: AccessiblePlan, value: number) => {
    slotViews[plan.slot]!.accessibilityValue = spokenValue(plan, value)
  }
  const deliver = (event: number, value: number) => {
    if (ended) return
    delivered++
    const named = compiled.events[event]
    for (const plan of plans) if (plan.settled === event) speak(plan, value)
    if (named !== undefined && !internalEvent(named)) call(named, value)
  }
  const remember = () => {
    if (!graph) return
    for (const node of Object.keys(compiled.initials).map(Number))
      kept[node] = graph.value(node)
    for (const index of Object.values(compiled.values)) {
      last[index] = graph.value(index)
      lastVelocity[index] = graph.velocity(index)
    }
  }
  const program = (target: CompiledInteraction) => {
    const packed = [...target.packed]
    for (const [node, value] of Object.entries(kept)) {
      const at = target.initials[Number(node)]
      if (at !== undefined) packed[at] = value
    }
    return packed
  }
  const forgetEndpoints = () => {
    for (const peers of endpoints.values()) peers.dispose()
    endpoints.clear()
  }
  const detach = () => {
    const previous = graph
    if (!previous) return
    remember()
    framesBefore += previous.frames
    forgetEndpoints()
    graph = undefined
    previous.cancel()
    previous.dispose()
    releases.forEach((release) => release())
    releases = []
  }
  const move = (plan: AccessiblePlan, target: number) => {
    if (!graph) return
    graph.to(plan.node, target, Number.NaN, true)
    speak(plan, target)
    if (plan.release >= 0) {
      delivered++
      call(compiled.events[plan.release], target)
    }
  }
  const attach = () => {
    if (
      ended ||
      graph ||
      slotViews.some((view) => !view.isLoaded || !view.nativeViewProtected)
    )
      return
    graph = attachNative(compiled, program(compiled), slotViews, reducedMotion(), deliver)
    for (const binding of compiled.bindings) {
      const view = slotViews[binding.slot]!
      releases.push(retainBound(view.nativeViewProtected))
      if (!isAndroid) releases.push(retainInteractiveLayout(view))
    }
    for (const plan of plans) {
      const value = () => graph?.value(plan.node) ?? 0
      speak(plan, value())
      releases.push(
        adjustable(
          slotViews[plan.slot]!,
          plan,
          (direction) => {
            const target = stepStop(plan.stops, value(), direction)
            if (target !== undefined) move(plan, target)
          },
          plan.activate === undefined ? undefined : () => move(plan, plan.activate!),
        ),
      )
    }
    if (held || suspended) graph.setEnabled(false)
  }
  const suspend = () => {
    suspended = true
    graph?.setEnabled(false)
  }
  const resume = () => {
    suspended = false
    if (!held) graph?.setEnabled(true)
  }
  const releaseReduced = onReducedMotion((reduced) => graph?.setReduced(reduced))
  for (const view of unique) {
    view.on('loaded', attach)
    view.on('unloaded', detach)
  }
  Application.on(Application.suspendEvent, suspend)
  Application.on(Application.resumeEvent, resume)

  const endpoint = (index: number): GestureEndpoint => {
    if (!graph || ended)
      throw new TypeError('The interaction must be mounted to relate its inputs.')
    let peers = endpoints.get(index)
    if (!peers) {
      const current = graph
      peers = nativeGestureEndpoints(() => current.recognizer(index))
      endpoints.set(index, peers)
    }
    return peers.endpoint(recognizerKinds[compiled.inputs[index]!.kind])
  }
  const relate = (index: number, kind: GestureRecognizerKind | undefined) => {
    const input = compiled.inputs[index]!
    if (kind !== undefined && kind !== recognizerKinds[input.kind])
      throw new TypeError(`Input "${input.name}" is a ${input.kind} input.`)
    return endpoint(index)
  }
  const named = new Map<string, InteractionInput>()

  const valueIndex = (key: string) => {
    const index = compiled.values[key]
    if (index === undefined) throw new TypeError(`The interaction has no value "${key}".`)
    return index
  }

  const control: Interaction = {
    value(key) {
      const index = valueIndex(key)
      return graph ? graph.value(index) : (last[index] ?? kept[index] ?? 0)
    },
    velocity(key) {
      const index = valueIndex(key)
      return graph ? graph.velocity(index) : (lastVelocity[index] ?? 0)
    },
    to(key, target, settings) {
      const { node, velocity, animated } = targetNode(compiled, key, target, settings)
      if (ended) return
      if (graph) graph.to(node, target, velocity, animated)
      else {
        const { min, max } = compiled.drags[node]!
        kept[node] = Math.max(min, Math.min(max, target))
        last[node] = kept[node]!
      }
    },
    input(key) {
      const index = inputNamed(compiled, key)
      let handle = named.get(key)
      if (!handle) {
        handle = Object.freeze({ name: key, kind: compiled.inputs[index]!.kind })
        named.set(key, handle)
        registerGestureEndpoints(handle, (kind) =>
          relate(inputNamed(compiled, key), kind),
        )
      }
      return handle
    },
    get frames() {
      return framesBefore + (graph?.frames ?? 0)
    },
    get events() {
      return delivered
    },
    get paused() {
      return held
    },
    get disposed() {
      return ended
    },
    update(next) {
      if (ended) return
      parameters = { ...parameters, ...next }
      const replacement = compile()
      const nextPlans = accessiblePlan(replacement, document, name, options.accessibility)
      if (graph) {
        remember()
        try {
          graph.replace(JSON.stringify(program(replacement)), bindingList(replacement))
          compiled = replacement
          plans = nextPlans
          for (const plan of plans) speak(plan, graph.value(plan.node))
          return
        } catch {
          detach()
          compiled = replacement
          plans = nextPlans
          attach()
          return
        }
      }
      compiled = replacement
      plans = nextPlans
    },
    cancel() {
      graph?.cancel()
    },
    pause() {
      held = true
      graph?.setEnabled(false)
    },
    play() {
      held = false
      if (!suspended) graph?.setEnabled(true)
    },
    dispose() {
      if (ended) return
      detach()
      ended = true
      releaseReduced()
      for (const view of unique) {
        view.off('loaded', attach)
        view.off('unloaded', detach)
      }
      Application.off(Application.suspendEvent, suspend)
      Application.off(Application.resumeEvent, resume)
      kept = {}
    },
  }
  registerGestureEndpoints(control, (kind) => {
    if (kind === undefined && compiled.inputs.length !== 1)
      throw new TypeError('Name the recognizer kind, or relate interaction.input(name).')
    return relate(kind === undefined ? 0 : inputOfKind(compiled, kind), kind)
  })
  try {
    attach()
  } catch (error) {
    control.dispose()
    throw error
  }
  return control
}
