import type { MotionDocument } from '../../../src/core/description.js'
import {
  compileInteraction,
  type CompiledInteraction,
} from '../../../src/core/interaction-graph.js'
import type {
  NitroInteraction,
  NitroInteractionOptions,
  NitroMotionDocument,
} from './types'

/** The native half of an interaction: the JoltInteraction hybrid object. */
export interface NativeInteraction<View> {
  platform(): string
  reducedMotion(): boolean
  attach(
    program: number[],
    inputs: View[],
    bindings: string,
    views: View[],
    reduced: boolean,
    onEvent: (event: number, value: number) => void,
  ): void
  frames(): number
  events(): number
  value(node: number): number
  setReduced(reduced: boolean): void
  setEnabled(enabled: boolean): void
  cancel(): void
  release(): void
}

export function interactionSlots(
  document: NitroMotionDocument,
  name: string,
  parameters?: Readonly<Record<string, number>>,
): string[] {
  return compileInteraction(document as MotionDocument, name, { parameters }).slots
}

function panAndPress(compiled: CompiledInteraction) {
  const input = compiled.inputs.find(
    (item) => item.kind === 'pinch' || item.kind === 'rotate',
  )
  if (input)
    throw new TypeError(
      `NitroUI runs pan and press inputs; "${input.name}" is a ${input.kind}.`,
    )
  for (const node of Object.keys(compiled.drags))
    if (compiled.packed[compiled.initials[Number(node)]! - 1] === 1)
      throw new TypeError('NitroUI does not run drag values that start at the pointer.')
  return compiled
}

/**
 * Compiles interaction `name` once in JavaScript and hands the program to a native executor.
 * Updates recompile and reattach, keeping each dragged value where it is.
 */
export function interactionOwner<View>(
  create: () => NativeInteraction<View>,
  document: NitroMotionDocument,
  name: string,
  views: Readonly<Record<string, View>>,
  options: NitroInteractionOptions = {},
): NitroInteraction {
  if (!views || typeof views !== 'object')
    throw new TypeError('nitroInteraction() needs the views for its slots.')
  if (!options || typeof options !== 'object')
    throw new TypeError('Interaction options must be an object.')
  const mode = options.reducedMotion ?? 'user'
  if (!['user', 'always', 'never'].includes(mode))
    throw new TypeError('reducedMotion must be "user", "always" or "never".')
  let native: NativeInteraction<View> | undefined = create()
  const platform = native.platform() === 'android' ? 'android' : 'ios'
  let parameters = { ...options.parameters }
  const compile = () =>
    panAndPress(
      compileInteraction(document as MotionDocument, name, { parameters, platform }),
    )
  let compiled: CompiledInteraction
  try {
    compiled = compile()
    for (const slot of compiled.slots)
      if (!views[slot])
        throw new TypeError(`The interaction needs a view for its "${slot}" slot.`)
  } catch (error) {
    native.release()
    throw error
  }
  const handlers = options.on ?? {}
  for (const [event, handler] of Object.entries(handlers)) {
    if (!compiled.events.includes(event)) {
      native.release()
      throw new TypeError(`The interaction declares no "${event}" event.`)
    }
    if (typeof handler !== 'function') {
      native.release()
      throw new TypeError(`The "${event}" handler must be a function.`)
    }
  }
  let held = false,
    ended = false,
    framesBefore = 0,
    delivered = 0,
    kept: Record<number, number> = {}
  const last: Record<number, number> = {}
  const reduced = (target: NativeInteraction<View>) =>
    mode === 'always' ? true : mode === 'never' ? false : target.reducedMotion()

  const deliver = (event: number, value: number) => {
    if (ended) return
    delivered++
    const handler = handlers[compiled.events[event]!]
    if (!handler) return
    try {
      handler(value)
    } catch (error) {
      console.error('Jolt interaction event failed:', error)
    }
  }
  const remember = () => {
    if (!native) return
    for (const node of Object.keys(compiled.initials).map(Number))
      kept[node] = native.value(node)
    for (const index of Object.values(compiled.values)) last[index] = native.value(index)
  }
  const attach = (target: NativeInteraction<View>) => {
    const packed = [...compiled.packed]
    for (const [node, value] of Object.entries(kept)) {
      const at = compiled.initials[Number(node)]
      if (at !== undefined) packed[at] = value
    }
    target.attach(
      packed,
      compiled.inputs.map((input) => views[compiled.slots[input.slot]!]!),
      JSON.stringify(
        compiled.bindings.map(({ node, property, map }) => ({ node, property, map })),
      ),
      compiled.bindings.map((binding) => views[compiled.slots[binding.slot]!]!),
      reduced(target),
      deliver,
    )
    if (held) target.setEnabled(false)
  }
  const detach = () => {
    const previous = native
    if (!previous) return
    remember()
    framesBefore += previous.frames()
    native = undefined
    previous.cancel()
    previous.release()
  }

  try {
    attach(native)
  } catch (error) {
    native.release()
    throw error
  }

  return {
    value(key) {
      const index = compiled.values[key]
      if (index === undefined)
        throw new TypeError(`The interaction has no value "${key}".`)
      return native ? native.value(index) : (last[index] ?? kept[index] ?? 0)
    },
    get frames() {
      return framesBefore + (native?.frames() ?? 0)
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
      detach()
      compiled = replacement
      const target = create()
      try {
        attach(target)
      } catch (error) {
        target.release()
        throw error
      }
      native = target
    },
    cancel() {
      native?.cancel()
    },
    pause() {
      held = true
      native?.setEnabled(false)
    },
    play() {
      held = false
      if (!native) return
      native.setReduced(reduced(native))
      native.setEnabled(true)
    },
    dispose() {
      if (ended) return
      detach()
      ended = true
      kept = {}
    },
  }
}
