import type { MotionDocument } from '../core/description.js'
import { InteractionCore } from '../core/interaction-core.js'
import {
  compileInteraction,
  type CompiledInteraction,
} from '../core/interaction-graph.js'
import {
  type InteractionHost,
  type Uses,
  type WebInteraction,
  cleanupResources,
  inputBlocked,
  inputChild,
  inputEvents,
  ownStyle,
  releasePointer,
} from './interaction.js'
import type { FrameTask } from './scheduler.js'
import type { WebBinding, WebMotionValue, WebReadableValue } from './value.js'

export interface WebInteractionOptions {
  /** Values for the document's parameters, such as measured sizes. */
  parameters?: Readonly<Record<string, number>>
  /** Handlers for declared events. They are the only calls the graph makes into application code. */
  on?: Readonly<Record<string, (value: number) => void>>
}

export interface WebInteractionGraph extends WebInteraction {
  /** The current value of a named value or `input.channel`. */
  value(name: string): number
  /** Frames the executor has stepped. */
  readonly frames: number
  /** Events delivered to application code. */
  readonly events: number
  /** Resolve the parameters again, keeping each dragged value where it is. */
  update(parameters: Readonly<Record<string, number>>): void
}

type GraphHost = InteractionHost & Uses<'motionValue' | 'bind'>

interface Contact {
  id: number
  x: number
  y: number
  active: boolean
  samples: { x: number; y: number; time: number }[]
  release(): void
}

const maxStep = 0.064

function velocity(samples: Contact['samples'], time: number) {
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

export function createInteractionGraph(
  document: MotionDocument,
  name: string,
  elements: Readonly<Record<string, HTMLElement>>,
  options: WebInteractionOptions,
  host: GraphHost,
): WebInteractionGraph {
  if (!elements || typeof elements !== 'object')
    throw new TypeError('interaction() needs the elements for its slots.')
  if (!options || typeof options !== 'object')
    throw new TypeError('Interaction options must be an object.')
  let parameters = { ...options.parameters }
  const compile = () =>
    compileInteraction(document, name, { parameters, platform: 'web' })
  let compiled: CompiledInteraction = compile()
  const slots = compiled.slots.map((slot) => {
    const element = elements[slot]
    if (!element || typeof element !== 'object' || element.nodeType !== 1)
      throw new TypeError(`The interaction needs an element for its "${slot}" slot.`)
    return element
  })
  const handlers = options.on ?? {}
  for (const [event, handler] of Object.entries(handlers)) {
    if (!compiled.events.includes(event))
      throw new TypeError(`The interaction declares no "${event}" event.`)
    if (typeof handler !== 'function')
      throw new TypeError(`The "${event}" handler must be a function.`)
  }
  const events = inputEvents(slots[0]!),
    view = events.view
  let core = new InteractionCore(compiled.packed),
    values = new Map<number, WebMotionValue>(),
    bindings: WebBinding[] = [],
    disposed = false,
    paused = false,
    last: number | undefined,
    framesBefore = 0,
    delivered = 0
  const contacts = new Map<number, Contact>()
  const presses = new Map<number, number>()
  const cleanups: (() => void)[] = []

  const write = () => {
    for (const [node, value] of values) value.set(core.value(node))
  }
  const deliver = () => {
    const drained = core.drain()
    for (let i = 0; i + 1 < drained.length && !disposed; i += 2) {
      delivered++
      try {
        handlers[compiled.events[drained[i]!]!]?.(drained[i + 1]!)
      } catch (error) {
        host.error(error)
      }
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
      const source = values.get(binding.node)!
      const mapped = binding.map
        ? source.to(binding.map.input, binding.map.output, { clamp: binding.map.clamp })
        : source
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

  const endContact = (input: number, contact: Contact, cancelled: boolean, time = 0) => {
    contacts.delete(input)
    contact.release()
    if (contact.active) {
      const speed = cancelled ? { x: 0, y: 0 } : velocity(contact.samples, time)
      core.end(input, speed.x, speed.y, cancelled)
    } else core.contact(input, false)
    changed()
  }
  const cancelInput = () => {
    for (const [input, contact] of [...contacts]) endContact(input, contact, true)
    for (const [input, id] of [...presses]) {
      presses.delete(input)
      releasePointer(slots[compiled.inputs[input]!.slot]!, id)
      core.press(input, false)
    }
    core.cancel()
    changed()
  }
  const allowed = (element: HTMLElement) =>
    !disposed && !paused && !inputBlocked(element, element.ownerDocument)

  compiled.inputs.forEach((input, index) => {
    const element = slots[input.slot]!
    if (input.kind === 'press') {
      events.on(element, 'pointerdown', (e: PointerEvent) => {
        if (!allowed(element) || e.button !== 0 || presses.has(index)) return
        presses.set(index, e.pointerId)
        core.press(index, true)
        changed()
      })
      const up = (e: PointerEvent) => {
        if (presses.get(index) !== e.pointerId) return
        presses.delete(index)
        core.press(index, false)
        changed()
      }
      events.on(view, 'pointerup', up, true, true)
      events.on(view, 'pointercancel', up, true, true)
      return
    }
    const axis = input.axis
    cleanups.push(
      ownStyle(
        element,
        'touch-action',
        axis === 'x' ? 'pan-y' : axis === 'y' ? 'pan-x' : 'none',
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
          contacts.has(index) ||
          inputChild(e, element)
        )
          return
        try {
          element.setPointerCapture(e.pointerId)
        } catch (error) {
          host.error(error)
          return
        }
        contacts.set(index, {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          active: false,
          samples: [{ x: e.clientX, y: e.clientY, time: e.timeStamp }],
          release: () => releasePointer(element, e.pointerId),
        })
        core.contact(index, true)
        changed()
      },
      false,
    )
    events.on(
      element,
      'dragstart',
      (e: DragEvent) => {
        if (contacts.has(index)) e.preventDefault()
      },
      false,
    )
    events.on(
      view,
      'pointermove',
      (e: PointerEvent) => {
        const contact = contacts.get(index)
        if (!contact || contact.id !== e.pointerId) return
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
          endContact(index, contact, true)
          return
        }
        const origin = contact.samples[0]!
        const dx = e.clientX - (contact.active ? contact.x : origin.x),
          dy = e.clientY - (contact.active ? contact.y : origin.y)
        if (!contact.active) {
          const along = axis === 'x' ? Math.abs(dx) : axis === 'y' ? Math.abs(dy) : 0
          const across = axis === 'x' ? Math.abs(dy) : axis === 'y' ? Math.abs(dx) : 0
          if (axis !== 'both' && across > 12 && along < 8) {
            endContact(index, contact, false)
            return
          }
          if ((axis === 'both' ? Math.hypot(dx, dy) : along) < 8) return
          contact.active = true
          core.begin(index)
        }
        contact.samples.push({ x: e.clientX, y: e.clientY, time: e.timeStamp })
        while (contact.samples.length > 2 && contact.samples[1]!.time < e.timeStamp - 80)
          contact.samples.shift()
        const speed = velocity(contact.samples, e.timeStamp)
        core.move(index, axis === 'y' ? 0 : dx, axis === 'x' ? 0 : dy, speed.x, speed.y)
        contact.x = e.clientX
        contact.y = e.clientY
        changed()
      },
      true,
      true,
    )
    const finish = (cancelled: boolean) => (e: PointerEvent) => {
      const contact = contacts.get(index)
      if (!contact || contact.id !== e.pointerId) return
      endContact(index, contact, cancelled, e.timeStamp)
    }
    events.on(view, 'pointerup', finish(false), true, true)
    events.on(view, 'pointercancel', finish(true), true, true)
    events.on(element, 'lostpointercapture', finish(true))
  })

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
    update(next) {
      if (disposed) return
      parameters = { ...parameters, ...next }
      const replacement = compile()
      cancelInput()
      const packed = [...replacement.packed]
      for (const [node, at] of Object.entries(replacement.initials))
        packed[at] = core.value(Number(node))
      framesBefore += core.frames
      unbind()
      compiled = replacement
      core = new InteractionCore(packed)
      core.setReduced(host.reduced())
      last = undefined
      bind()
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
      disposed = true
      host.scheduler.remove(task)
      for (const contact of contacts.values()) contact.release()
      contacts.clear()
      cleanupResources([
        () => events.dispose(),
        ...cleanups,
        ...unregister,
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
    unregister.push(
      host.onReduced(() => {
        core.setReduced(host.reduced())
        changed()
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
