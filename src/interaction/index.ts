import { Application, Trace, View, isAndroid } from '@nativescript/core'
import type { MotionDocument } from '../core/description.js'
import {
  compileInteraction,
  type CompiledInteraction,
} from '../core/interaction-graph.js'
import { onReducedMotion, reducedMotion, timeScale } from '../config.js'
import { retainInteractiveLayout } from '../driver/ios-layout.js'
import { retainBound } from '../live-spring-driver.js'

export type { MotionDocument }

export interface InteractionOptions {
  /** Values for the document's parameters, such as measured sizes. */
  parameters?: Readonly<Record<string, number>>
  /** Handlers for declared events. They are the only calls the interaction makes into JavaScript. */
  on?: Readonly<Record<string, (value: number) => void>>
}

export interface Interaction {
  /** The current value of a named value or `input.channel`, read from the native executor. */
  value(name: string): number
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

interface NativeGraph {
  readonly frames: number
  readonly events: number
  value(node: number): number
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

function attachNative(
  compiled: CompiledInteraction,
  packed: number[],
  views: Readonly<Record<string, View>>,
  reduced: boolean,
  onEvent: (event: number, value: number) => void,
): NativeGraph {
  const native = (slot: number) => views[compiled.slots[slot]!]!.nativeViewProtected
  const inputs = compiled.inputs.map((input) => native(input.slot))
  const bound = compiled.bindings.map((binding) => native(binding.slot))
  const bindings = JSON.stringify(
    compiled.bindings.map(({ node, property, map }) => ({ node, property, map })),
  )
  const program = JSON.stringify(packed)
  if (isAndroid) {
    for (const input of compiled.inputs)
      if (
        input.kind === 'pan' &&
        !(native(input.slot) instanceof org.rafaelaugusto.jolt.GestureSurface)
      )
        throw new TypeError(
          `The pan slot "${compiled.slots[input.slot]}" must be a GestureSurface on Android.`,
        )
    const Graph = org.rafaelaugusto.jolt.InteractionGraph
    const inputViews = Array.create(android.view.View, inputs.length)
    const previous = Array.create(android.view.View.OnTouchListener, inputs.length)
    compiled.inputs.forEach((input, i) => {
      inputViews[i] = inputs[i]
      const listener =
        input.kind === 'press'
          ? (
              views[compiled.slots[input.slot]!] as View & {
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
      get events() {
        return graph.getEvents()
      },
      value: (node) => graph.value(node),
      setReduced: (value) => graph.setReduced(value),
      setEnabled: (value) => graph.setEnabled(value),
      cancel: () => graph.cancel(),
      dispose: () => graph.dispose(),
    }
  }
  return JoltInteractionGraph.attachInputsBindingsViewsReducedOnEvent(
    program,
    NSArray.arrayWithArray(inputs),
    bindings,
    NSArray.arrayWithArray(bound),
    reduced,
    onEvent,
  )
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
  if (!views || typeof views !== 'object')
    throw new TypeError('interaction() needs the views for its slots.')
  if (!options || typeof options !== 'object')
    throw new TypeError('Interaction options must be an object.')
  let parameters = { ...options.parameters }
  const platform = isAndroid ? 'android' : 'ios'
  const compile = () =>
    compileInteraction(document, name, { parameters, platform, timeScale: timeScale() })
  let compiled = compile()
  for (const slot of compiled.slots)
    if (!(views[slot] instanceof View))
      throw new TypeError(`The interaction needs a view for its "${slot}" slot.`)
  const handlers = options.on ?? {}
  for (const [event, handler] of Object.entries(handlers)) {
    if (!compiled.events.includes(event))
      throw new TypeError(`The interaction declares no "${event}" event.`)
    if (typeof handler !== 'function')
      throw new TypeError(`The "${event}" handler must be a function.`)
  }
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

  const deliver = (event: number, value: number) => {
    if (ended) return
    delivered++
    try {
      handlers[compiled.events[event]!]?.(value)
    } catch (error) {
      Trace.write(
        `Jolt interaction event failed: ${String(error)}`,
        Trace.categories.Error,
        Trace.messageType.error,
      )
    }
  }
  const remember = () => {
    if (!graph) return
    for (const node of Object.keys(compiled.initials).map(Number))
      kept[node] = graph.value(node)
    for (const index of Object.values(compiled.values)) last[index] = graph.value(index)
  }
  const detach = () => {
    const previous = graph
    if (!previous) return
    remember()
    framesBefore += previous.frames
    graph = undefined
    previous.cancel()
    previous.dispose()
    releases.forEach((release) => release())
    releases = []
  }
  const attach = () => {
    if (
      ended ||
      graph ||
      slotViews.some((view) => !view.isLoaded || !view.nativeViewProtected)
    )
      return
    const packed = [...compiled.packed]
    for (const [node, value] of Object.entries(kept)) {
      const at = compiled.initials[Number(node)]
      if (at !== undefined) packed[at] = value
    }
    graph = attachNative(compiled, packed, views, reducedMotion(), deliver)
    for (const binding of compiled.bindings) {
      const view = slotViews[binding.slot]!
      releases.push(retainBound(view.nativeViewProtected))
      if (!isAndroid) releases.push(retainInteractiveLayout(view))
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

  const control: Interaction = {
    value(key) {
      const index = compiled.values[key]
      if (index === undefined)
        throw new TypeError(`The interaction has no value "${key}".`)
      return graph ? graph.value(index) : (last[index] ?? kept[index] ?? 0)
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
      const reattach = !!graph
      detach()
      compiled = replacement
      if (reattach) attach()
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
  try {
    attach()
  } catch (error) {
    control.dispose()
    throw error
  }
  return control
}
