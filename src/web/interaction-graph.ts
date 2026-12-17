import type { MotionDocument } from '../core/description.js'
import { angleDelta, contactGeometry } from '../core/gesture-math.js'
import {
  GestureArbiter,
  registerGestureEndpoints,
  type GestureRecognizerKind,
} from '../core/gesture-relations.js'
import {
  accessibleDocument,
  accessiblePlan,
  inputNamed,
  inputOfKind,
  internalEvent,
  nearestStop,
  recognizerKinds,
  spokenValue,
  stepStop,
  targetNode,
  type AccessiblePlan,
  type InteractionAccessibilityOptions,
  type InteractionTargetOptions,
} from '../core/interaction-control.js'
import { InteractionCore } from '../core/interaction-core.js'
import {
  type compileInteraction,
  type CompiledInteraction,
  type GraphInputKind,
} from '../core/interaction-graph.js'
import { contactId, coordinateTouch, coordinatedCapture } from './gesture-coordination.js'
import {
  type InteractionHost,
  type Uses,
  type WebInteraction,
  cleanupResources,
  inputBlocked,
  inputEvents,
  ownAttribute,
  ownStyle,
  releasePointer,
} from './interaction.js'
import { cancelPressContact } from './press.js'
import type { FrameTask } from './scheduler.js'
import type { WebBinding, WebMotionValue, WebReadableValue } from './value.js'

export interface WebInteractionOptions {
  /** Values for the document's parameters, such as measured sizes. */
  parameters?: Readonly<Record<string, number>>
  /** Handlers for declared events. They are the only calls the graph makes into application code. */
  on?: Readonly<Record<string, (value: number) => void>>
  /** Slots that become adjustable controls (role="slider") for a drag value, keyed by slot name. */
  accessibility?: InteractionAccessibilityOptions
  /**
   * Let a pan start on a button, link, `[role="button"]` or non-text input inside its element,
   * as native pans do. The pan takes the pointer once it passes the slop and the click that
   * would follow is suppressed; a press that stays below the slop still clicks. Text fields,
   * selects and editable content keep their pointer. Default false.
   */
  panFromPress?: boolean
}

/** One input of the graph, for `gestureRelations` with other Jolt recognizers. */
export interface WebInteractionInput {
  readonly name: string
  readonly kind: GraphInputKind
}

export interface WebInteractionGraph extends WebInteraction {
  /** The current value of a named value or `input.channel`. */
  value(name: string): number
  /** The current velocity of a named value or `input.channel`, per second. */
  velocity(name: string): number
  /**
   * Move a drag value to `target`, within its bounds, with the value's own spring. A moving value
   * keeps its velocity unless `options.velocity` replaces it, and a value under a finger leaves
   * that finger.
   */
  to(name: string, target: number, options?: InteractionTargetOptions): void
  /** A relation endpoint for one input; the graph itself stands for its only input of a kind. */
  input(name: string): WebInteractionInput
  /** Frames the executor has stepped. */
  readonly frames: number
  /** Events delivered to application code. */
  readonly events: number
  /** Resolve the parameters again, keeping each dragged value where it is. */
  update(parameters: Readonly<Record<string, number>>): void
}

type GraphHost = Pick<
  InteractionHost,
  'scheduler' | 'reduced' | 'onReduced' | 'error' | 'register'
> &
  Uses<'motionValue' | 'bind'>

interface Sample {
  x: number
  y: number
  time: number
}

interface Recognizer {
  input: number
  kind: 'pan' | 'pinch' | 'rotate'
  axis: 'x' | 'y' | 'both'
  arbiter: GestureArbiter
  state: 'idle' | 'possible' | 'active' | 'done'
  origin: { x: number; y: number }
  last: { x: number; y: number }
  span: number
  angle: number
  samples: Sample[]
  total: number
}

interface Surface {
  element: HTMLElement
  recognizers: Recognizer[]
  pointers: Map<number, { x: number; y: number }>
  first: number | undefined
  pressPath: Element[] | undefined
  captures: Map<number, () => void>
  suppressUntil: number
}

const maxStep = 0.064
const slop = 8
const failOffset = 12
const editable =
  'select,textarea,[contenteditable]:not([contenteditable="false"]),input:not([type="button"],[type="submit"],[type="reset"],[type="checkbox"],[type="radio"],[type="image"])'
const pressable = 'button,a[href],[role="button"],input'

function velocity(samples: readonly Sample[], time: number) {
  const first = samples[0],
    last = samples.at(-1)
  if (!first || !last || time - last.time > 80 || last.time - first.time < 8)
    return { x: 0, y: 0 }
  const seconds = (last.time - first.time) / 1000,
    limit = (value: number) => Math.max(-5000, Math.min(5000, value))
  return {
    x: limit((last.x - first.x) / seconds),
    y: limit((last.y - first.y) / seconds),
  }
}
function sample(samples: Sample[], point: Sample) {
  const last = samples.at(-1)
  if (last && point.time < last.time) return
  if (last?.time === point.time) samples.pop()
  samples.push(point)
  while (samples.length > 2 && samples[1]!.time < point.time - 80) samples.shift()
}

/** A client point in the element's own box: translation and scale are undone, rotation is not. */
function local(element: HTMLElement, x: number, y: number) {
  const rect = element.getBoundingClientRect()
  const sx =
    rect.width > 0 && element.offsetWidth > 0 ? element.offsetWidth / rect.width : 1
  const sy =
    rect.height > 0 && element.offsetHeight > 0 ? element.offsetHeight / rect.height : 1
  return { x: (x - rect.left) * sx, y: (y - rect.top) * sy }
}

export function createInteractionGraph(
  document: MotionDocument,
  name: string,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions,
  host: GraphHost,
  pack: typeof compileInteraction,
): WebInteractionGraph {
  if (!elements || typeof elements !== 'object')
    throw new TypeError('interaction() needs the elements for its slots.')
  if (!options || typeof options !== 'object')
    throw new TypeError('Interaction options must be an object.')
  if (options.panFromPress !== undefined && typeof options.panFromPress !== 'boolean')
    throw new TypeError('panFromPress must be boolean.')
  let parameters = { ...options.parameters }
  const source = accessibleDocument(document, name, options.accessibility)
  const compile = () => pack(source, name, { parameters, platform: 'web' })
  let compiled: CompiledInteraction = compile()
  const slots = compiled.slots.map((slot) => {
    const element = elements[slot]
    if (!element || typeof element !== 'object' || element.nodeType !== 1)
      throw new TypeError(`The interaction needs an element for its "${slot}" slot.`)
    return element
  })
  const handlers = options.on ?? {}
  for (const [event, handler] of Object.entries(handlers)) {
    if (!compiled.events.includes(event) || internalEvent(event))
      throw new TypeError(`The interaction declares no "${event}" event.`)
    if (typeof handler !== 'function')
      throw new TypeError(`The "${event}" handler must be a function.`)
  }
  let plans: AccessiblePlan[] = accessiblePlan(
    compiled,
    document,
    name,
    options.accessibility,
  )
  const events = inputEvents(slots[0]!),
    view = events.view,
    ownerDocument = slots[0]!.ownerDocument
  let core = new InteractionCore(compiled.packed),
    values = new Map<number, WebMotionValue>(),
    bindings: WebBinding[] = [],
    disposed = false,
    paused = false,
    last: number | undefined,
    framesBefore = 0,
    delivered = 0
  const presses = new Map<number, number>()
  const cleanups: (() => void)[] = []
  const surfaces = new Map<HTMLElement, Surface>()
  const arbiters: GestureArbiter[] = []

  const write = () => {
    for (const [node, value] of values) value.set(core.value(node))
  }
  const call = (event: string | undefined, value: number) => {
    if (event === undefined) return
    try {
      handlers[event]?.(value)
    } catch (error) {
      host.error(error)
    }
  }
  const speak = (plan: AccessiblePlan, value: number) => {
    const element = slots[plan.slot]!
    element.setAttribute('aria-valuenow', String(nearestStop(plan.stops, value) + 1))
    element.setAttribute('aria-valuetext', spokenValue(plan, value))
  }
  const deliver = () => {
    const drained = core.drain()
    for (let i = 0; i + 1 < drained.length && !disposed; i += 2) {
      delivered++
      const event = drained[i]!,
        value = drained[i + 1]!
      const named = compiled.events[event]
      for (const plan of plans) if (plan.settled === event) speak(plan, value)
      if (named !== undefined && !internalEvent(named)) call(named, value)
    }
  }
  const task: FrameTask = {
    update(time) {
      if (disposed) return false
      const seconds =
        last === undefined ? 1 / 120 : Math.min(maxStep, (time - last) / 1000)
      last = time
      if (!core.isMoving) {
        last = undefined
        return false
      }
      core.step(Math.max(0, seconds))
      write()
      deliver()
      if (core.isMoving) return true
      last = undefined
      return false
    },
  }
  const changed = () => {
    if (disposed) return
    write()
    deliver()
    if (core.isMoving) host.scheduler.add(task)
  }
  const bind = () => {
    values = new Map()
    for (const node of new Set(compiled.bindings.map((binding) => binding.node)))
      values.set(node, host.motionValue(core.value(node)))
    const grouped = new Map<HTMLElement, Record<string, WebReadableValue>>()
    for (const binding of compiled.bindings) {
      const value = values.get(binding.node)!
      const mapped = binding.map
        ? value.to(binding.map.input, binding.map.output, { clamp: binding.map.clamp })
        : value
      const element = slots[binding.slot]!
      grouped.set(element, { ...grouped.get(element), [binding.property]: mapped })
    }
    bindings = [...grouped].map(([element, entries]) => host.bind(element, entries))
  }
  const unbind = () => {
    cleanupResources([
      ...bindings.map((binding) => () => binding.dispose()),
      ...[...values.values()].map((value) => () => value.dispose()),
    ])
    bindings = []
    values = new Map()
  }
  const allowed = (element: HTMLElement) =>
    !disposed && !paused && !inputBlocked(element, element.ownerDocument)

  const centroid = (surface: Surface) => contactGeometry([...surface.pointers.values()])
  const pair = (surface: Surface) => {
    const points = [...surface.pointers.values()]
    return points.length >= 2 ? contactGeometry(points.slice(0, 2)) : undefined
  }
  const locate = (surface: Surface) => {
    if (!surface.pointers.size) return
    const point = centroid(surface)
    const at = local(surface.element, point.x, point.y)
    for (const recognizer of surface.recognizers)
      if (recognizer.kind === 'pan' && recognizer.state !== 'done')
        core.locate(recognizer.input, at.x, at.y)
  }
  const rebase = (surface: Surface, point: { x: number; y: number }, time: number) => {
    for (const recognizer of surface.recognizers)
      if (recognizer.kind === 'pan') {
        const shift = {
          x: point.x - recognizer.last.x,
          y: point.y - recognizer.last.y,
        }
        recognizer.origin = {
          x: recognizer.origin.x + shift.x,
          y: recognizer.origin.y + shift.y,
        }
        recognizer.last = { x: point.x, y: point.y }
        recognizer.samples = [{ x: point.x, y: point.y, time }]
      }
  }
  const capture = (surface: Surface, id: number) => {
    if (surface.captures.has(id)) return
    try {
      if (surface.recognizers.some(({ arbiter }) => arbiter.coordinated))
        surface.captures.set(id, coordinatedCapture(ownerDocument, id))
      else {
        surface.element.setPointerCapture(id)
        surface.captures.set(id, () => releasePointer(surface.element, id))
      }
    } catch (error) {
      host.error(error)
    }
  }
  const uncapture = (surface: Surface, id: number) => {
    surface.captures.get(id)?.()
    surface.captures.delete(id)
  }
  const reject = (recognizer: Recognizer) => {
    if (recognizer.state === 'done' || recognizer.state === 'idle') return
    const wasActive = recognizer.state === 'active'
    recognizer.state = 'done'
    if (wasActive) core.end(recognizer.input, 0, 0, true)
    else if (recognizer.kind === 'pan') core.contact(recognizer.input, false, true)
    changed()
  }
  const activate = (surface: Surface, recognizer: Recognizer) => {
    if (recognizer.state !== 'possible' || !surface.pointers.size) return
    recognizer.state = 'active'
    recognizer.total = recognizer.kind === 'pinch' ? 1 : 0
    // Pan samples use client coordinates seeded by pointerdown or rebase.
    if (recognizer.kind !== 'pan')
      recognizer.samples = [{ x: recognizer.total, y: 0, time: view.performance.now() }]
    if (surface.pressPath) {
      for (const id of surface.pointers.keys()) {
        capture(surface, id)
        for (const node of surface.pressPath) cancelPressContact(node, id)
      }
      surface.suppressUntil = Infinity
    }
    core.begin(recognizer.input)
  }
  const finish = (
    surface: Surface,
    recognizer: Recognizer,
    time: number,
    cancelled: boolean,
  ) => {
    const state = recognizer.state
    if (state === 'done' || state === 'idle') {
      recognizer.state = 'idle'
      return
    }
    recognizer.state = 'idle'
    if (cancelled) recognizer.arbiter.fail()
    else recognizer.arbiter.finish()
    if (state !== 'active') {
      if (recognizer.kind === 'pan') core.contact(recognizer.input, false, cancelled)
      return
    }
    if (recognizer.kind === 'pan') {
      const speed = cancelled ? { x: 0, y: 0 } : velocity(recognizer.samples, time)
      core.end(
        recognizer.input,
        recognizer.axis === 'y' ? 0 : speed.x,
        recognizer.axis === 'x' ? 0 : speed.y,
        cancelled,
      )
    } else
      core.end(
        recognizer.input,
        cancelled ? 0 : velocity(recognizer.samples, time).x,
        0,
        cancelled,
      )
    if (surface.pressPath) surface.suppressUntil = view.performance.now() + 500
  }
  const endSurface = (surface: Surface, time: number, cancelled: boolean) => {
    if (!surface.pointers.size && surface.first === undefined) return
    for (const recognizer of surface.recognizers)
      finish(surface, recognizer, time, cancelled)
    for (const id of [...surface.captures.keys()]) uncapture(surface, id)
    surface.pointers.clear()
    surface.first = undefined
    surface.pressPath = undefined
    changed()
  }
  const cancelInput = () => {
    for (const surface of surfaces.values()) endSurface(surface, 0, true)
    for (const [input, id] of [...presses]) {
      presses.delete(input)
      releasePointer(slots[compiled.inputs[input]!.slot]!, id)
      core.press(input, false)
    }
    core.cancel()
    changed()
  }
  /** The press path below the element, or null when a child keeps the pointer. */
  const pressPath = (event: PointerEvent, element: HTMLElement): Element[] | null => {
    const path: Element[] = []
    let fromPress = false
    for (const node of event.composedPath()) {
      if (node === element) break
      if (!(node instanceof view.Element)) continue
      if (node.matches(editable)) return null
      path.push(node)
      if (node.matches(pressable)) {
        if (
          !options.panFromPress ||
          node.matches(':disabled') ||
          node.getAttribute('aria-disabled') === 'true'
        )
          return null
        fromPress = true
      }
    }
    return fromPress ? path : []
  }

  compiled.inputs.forEach((input, index) => {
    const element = slots[input.slot]!
    if (input.kind === 'press') {
      const arbiter = new GestureArbiter(() => {
        const id = presses.get(index)
        if (id === undefined) return
        presses.delete(index)
        core.press(index, false)
        changed()
      })
      arbiters[index] = arbiter
      events.on(element, 'pointerdown', (e: PointerEvent) => {
        if (!allowed(element) || e.button !== 0 || presses.has(index)) return
        presses.set(index, e.pointerId)
        arbiter.begin(contactId(e))
        core.press(index, true)
        changed()
      })
      const up = (cancelled: boolean) => (e: PointerEvent) => {
        if (presses.get(index) !== e.pointerId) return
        presses.delete(index)
        if (cancelled) arbiter.fail()
        else arbiter.request(() => arbiter.finish())
        core.press(index, false)
        changed()
      }
      events.on(view, 'pointerup', up(false), true, true)
      events.on(view, 'pointercancel', up(true), true, true)
      return
    }
    let surface = surfaces.get(element)
    if (!surface) {
      surface = {
        element,
        recognizers: [],
        pointers: new Map(),
        first: undefined,
        pressPath: undefined,
        captures: new Map(),
        suppressUntil: 0,
      }
      surfaces.set(element, surface)
    }
    const owner = surface
    const recognizer: Recognizer = {
      input: index,
      kind: input.kind,
      axis: input.axis,
      arbiter: new GestureArbiter(
        () => reject(recognizer),
        () => coordinateTouch(element),
      ),
      state: 'idle',
      origin: { x: 0, y: 0 },
      last: { x: 0, y: 0 },
      span: 0,
      angle: 0,
      samples: [],
      total: 0,
    }
    arbiters[index] = recognizer.arbiter
    owner.recognizers.push(recognizer)
  })

  for (const surface of surfaces.values()) {
    const element = surface.element
    const kinds = surface.recognizers
    const only = kinds.length === 1 && kinds[0]!.kind === 'pan' ? kinds[0]!.axis : 'both'
    cleanups.push(
      ownStyle(
        element,
        'touch-action',
        only === 'x' ? 'pan-y' : only === 'y' ? 'pan-x' : 'none',
      ),
      ownStyle(element, 'user-select', 'none'),
    )
    events.on(
      element,
      'pointerdown',
      (e: PointerEvent) => {
        if (
          !allowed(element) ||
          e.defaultPrevented ||
          e.button !== 0 ||
          surface.pointers.has(e.pointerId) ||
          surface.pointers.size >= 2
        )
          return
        const path = pressPath(e, element)
        if (path === null) return
        const first = !surface.pointers.size
        surface.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const point = centroid(surface),
          two = pair(surface)
        if (two)
          for (const recognizer of surface.recognizers)
            if (recognizer.kind !== 'pan') {
              recognizer.span = two.distance
              recognizer.angle = two.angle
            }
        if (first) {
          surface.first = e.pointerId
          surface.pressPath = path.length ? path : undefined
          surface.suppressUntil = 0
          locate(surface)
          for (const recognizer of surface.recognizers) {
            recognizer.state = 'possible'
            recognizer.span = 0
            recognizer.origin = { x: point.x, y: point.y }
            recognizer.last = { x: point.x, y: point.y }
            recognizer.samples = [{ x: point.x, y: point.y, time: e.timeStamp }]
            recognizer.arbiter.begin(contactId(e))
            if (recognizer.kind === 'pan') core.contact(recognizer.input, true)
          }
        } else {
          locate(surface)
          rebase(surface, point, e.timeStamp)
        }
        if (!surface.pressPath || surface.recognizers.some((r) => r.state === 'active'))
          capture(surface, e.pointerId)
        changed()
      },
      false,
    )
    events.on(
      element,
      'dragstart',
      (e: DragEvent) => {
        if (surface.pointers.size) e.preventDefault()
      },
      false,
    )
    events.on(
      element,
      'click',
      (e: MouseEvent) => {
        if (e.detail > 0 && view.performance.now() < surface.suppressUntil) {
          e.preventDefault()
          e.stopImmediatePropagation()
          surface.suppressUntil = 0
        }
      },
      false,
      true,
    )
    events.on(
      view,
      'pointermove',
      (e: PointerEvent) => {
        if (!surface.pointers.has(e.pointerId)) return
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
          endSurface(surface, e.timeStamp, true)
          return
        }
        surface.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const point = centroid(surface),
          two = pair(surface),
          time = e.timeStamp
        locate(surface)
        for (const recognizer of surface.recognizers) {
          if (disposed || !surface.pointers.size) return
          if (recognizer.state === 'done' || recognizer.state === 'idle') continue
          if (recognizer.kind === 'pan') {
            if (recognizer.state === 'possible') {
              const dx = point.x - recognizer.origin.x,
                dy = point.y - recognizer.origin.y
              const axis = recognizer.axis
              const along = axis === 'x' ? Math.abs(dx) : Math.abs(dy)
              const across = axis === 'x' ? Math.abs(dy) : Math.abs(dx)
              if (axis !== 'both' && across > failOffset && along < slop) {
                recognizer.state = 'done'
                recognizer.arbiter.fail()
                core.contact(recognizer.input, false, true)
                continue
              }
              if ((axis === 'both' ? Math.hypot(dx, dy) : along) < slop) continue
              if (!recognizer.arbiter.request(() => activate(surface, recognizer)))
                continue
              activate(surface, recognizer)
            }
            if (recognizer.state !== 'active') continue
            sample(recognizer.samples, { x: point.x, y: point.y, time })
            const speed = velocity(recognizer.samples, time)
            const dx = point.x - recognizer.last.x,
              dy = point.y - recognizer.last.y
            recognizer.last = { x: point.x, y: point.y }
            core.move(
              recognizer.input,
              recognizer.axis === 'y' ? 0 : dx,
              recognizer.axis === 'x' ? 0 : dy,
              recognizer.axis === 'y' ? 0 : speed.x,
              recognizer.axis === 'x' ? 0 : speed.y,
            )
          } else if (two && recognizer.span > 0) {
            const degrees = angleDelta(two.angle, recognizer.angle)
            if (recognizer.state === 'possible') {
              const travel =
                recognizer.kind === 'pinch'
                  ? Math.abs(two.distance - recognizer.span)
                  : (Math.abs(degrees) * Math.PI * two.distance) / 360
              if (travel < slop) continue
              if (!recognizer.arbiter.request(() => activate(surface, recognizer)))
                continue
              activate(surface, recognizer)
            }
            if (recognizer.state !== 'active') continue
            if (recognizer.kind === 'pinch') {
              const factor = two.distance / recognizer.span
              recognizer.total *= factor
              sample(recognizer.samples, { x: recognizer.total, y: 0, time })
              core.pinch(recognizer.input, factor, velocity(recognizer.samples, time).x)
            } else {
              recognizer.total += degrees
              sample(recognizer.samples, { x: recognizer.total, y: 0, time })
              core.rotate(recognizer.input, degrees, velocity(recognizer.samples, time).x)
            }
            recognizer.span = two.distance
            recognizer.angle = two.angle
          }
        }
        changed()
      },
      true,
      true,
    )
    const lift = (cancelled: boolean) => (e: PointerEvent) => {
      if (!surface.pointers.has(e.pointerId)) return
      if (cancelled || surface.pointers.size === 1) {
        if (!cancelled) {
          surface.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
          locate(surface)
        }
        endSurface(surface, e.timeStamp, cancelled)
        return
      }
      for (const recognizer of surface.recognizers)
        if (recognizer.kind !== 'pan') finish(surface, recognizer, e.timeStamp, false)
      surface.pointers.delete(e.pointerId)
      uncapture(surface, e.pointerId)
      locate(surface)
      rebase(surface, centroid(surface), e.timeStamp)
      changed()
    }
    events.on(view, 'pointerup', lift(false), true, true)
    events.on(view, 'pointercancel', lift(true), true, true)
    events.on(element, 'lostpointercapture', (e: PointerEvent) => {
      if (
        surface.captures.has(e.pointerId) &&
        !element.hasPointerCapture(e.pointerId) &&
        !ownerDocument.documentElement.hasPointerCapture(e.pointerId)
      )
        lift(true)(e)
    })
  }

  const move = (plan: AccessiblePlan, target: number | undefined) => {
    if (target === undefined || disposed) return
    core.to(plan.node, target)
    speak(plan, target)
    if (plan.release >= 0) {
      delivered++
      call(compiled.events[plan.release], target)
    }
    changed()
  }
  const accessible = () => {
    for (const plan of plans) {
      const element = slots[plan.slot]!
      cleanups.push(
        ownAttribute(element, 'role', 'slider'),
        ownAttribute(element, 'aria-valuemin', '1'),
        ownAttribute(element, 'aria-valuemax', String(plan.stops.length)),
        ownAttribute(element, 'aria-valuenow', '1'),
        ownAttribute(element, 'aria-valuetext', ''),
      )
      if (plan.label !== undefined)
        cleanups.push(ownAttribute(element, 'aria-label', plan.label))
      if (!element.hasAttribute('tabindex'))
        cleanups.push(ownAttribute(element, 'tabindex', '0'))
      speak(plan, core.value(plan.node))
    }
    for (const element of new Set(plans.map((plan) => slots[plan.slot]!)))
      events.on(
        element,
        'keydown',
        (e: KeyboardEvent) => {
          if (disposed || paused || e.defaultPrevented || e.target !== element) return
          const plan = plans.find((entry) => slots[entry.slot] === element)
          if (!plan) return
          const value = core.value(plan.node)
          const target =
            e.key === 'ArrowRight' || e.key === 'ArrowUp'
              ? stepStop(plan.stops, value, 1)
              : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
                ? stepStop(plan.stops, value, -1)
                : e.key === 'Home'
                  ? plan.stops[0]
                  : e.key === 'End'
                    ? plan.stops.at(-1)
                    : (e.key === 'Enter' || e.key === ' ') && plan.activate !== undefined
                      ? plan.activate
                      : null
          if (target === null) return
          e.preventDefault()
          move(plan, target)
        },
        false,
      )
  }

  const relate = (index: number, kind: GestureRecognizerKind | undefined) => {
    const input = compiled.inputs[index]!
    if (kind !== undefined && kind !== recognizerKinds[input.kind])
      throw new TypeError(`Input "${input.name}" is a ${input.kind} input.`)
    if (disposed) throw new TypeError('The interaction was disposed.')
    return arbiters[index]!
  }
  const named = new Map<string, WebInteractionInput>()

  const handle: WebInteractionGraph = {
    get disposed() {
      return disposed
    },
    get paused() {
      return paused
    },
    get frames() {
      return framesBefore + core.frames
    },
    get events() {
      return delivered
    },
    value(key) {
      const index = compiled.values[key]
      if (index === undefined)
        throw new TypeError(`The interaction has no value "${key}".`)
      return core.value(index)
    },
    velocity(key) {
      const index = compiled.values[key]
      if (index === undefined)
        throw new TypeError(`The interaction has no value "${key}".`)
      return core.velocity(index)
    },
    to(key, target, settings) {
      const { node, velocity, animated } = targetNode(compiled, key, target, settings)
      if (disposed) return
      core.to(node, target, velocity, animated)
      changed()
    },
    input(key) {
      const index = inputNamed(compiled, key)
      let entry = named.get(key)
      if (!entry) {
        entry = Object.freeze({ name: key, kind: compiled.inputs[index]!.kind })
        named.set(key, entry)
        unregister.push(
          registerGestureEndpoints(entry, (kind) =>
            relate(inputNamed(compiled, key), kind),
          ),
        )
      }
      return entry
    },
    update(next) {
      if (disposed) return
      parameters = { ...parameters, ...next }
      const replacement = compile()
      const nextPlans = accessiblePlan(replacement, document, name, options.accessibility)
      cancelInput()
      const packed = [...replacement.packed]
      for (const [node, at] of Object.entries(replacement.initials))
        packed[at] = core.value(Number(node))
      framesBefore += core.frames
      unbind()
      compiled = replacement
      plans = nextPlans
      core = new InteractionCore(packed)
      core.setReduced(host.reduced())
      last = undefined
      bind()
      for (const plan of plans) speak(plan, core.value(plan.node))
      changed()
    },
    cancel() {
      if (!disposed) cancelInput()
    },
    pause() {
      if (disposed || paused) return
      paused = true
      cancelInput()
    },
    play() {
      paused = false
    },
    dispose() {
      if (disposed) return
      // A runtime may already have released its values. Cancel capture and
      // recognizers without publishing another frame into those values.
      disposed = true
      cancelInput()
      host.scheduler.remove(task)
      for (const surface of surfaces.values())
        for (const id of [...surface.captures.keys()]) uncapture(surface, id)
      cleanupResources([
        () => events.dispose(),
        ...cleanups,
        ...unregister,
        ...arbiters.map((arbiter) => () => arbiter.dispose()),
        () => unbind(),
      ])
    },
  }
  const refresh = () => {
    if (disposed) return
    if (slots.some((element) => !element.isConnected)) handle.dispose()
    else if (slots.some((element) => inputBlocked(element, element.ownerDocument)))
      cancelInput()
  }
  const unregister: (() => void)[] = []
  try {
    core.setReduced(host.reduced())
    bind()
    accessible()
    unregister.push(
      host.onReduced(() => {
        core.setReduced(host.reduced())
        changed()
      }),
      registerGestureEndpoints(handle, (kind) => {
        if (kind === undefined && compiled.inputs.length !== 1)
          throw new TypeError(
            'Name the recognizer kind, or relate interaction.input(name).',
          )
        return relate(kind === undefined ? 0 : inputOfKind(compiled, kind), kind)
      }),
    )
    for (const element of new Set(slots))
      unregister.push(host.register(element, handle, refresh))
  } catch (error) {
    handle.dispose()
    throw error
  }
  return handle
}
