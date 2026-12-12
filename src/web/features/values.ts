import { type NumericMapOptions, numericMap } from '../../core/numeric-map.js'
import type { Animation as MotionAnimation } from '../../core/playback.js'
import { scalarOperations } from '../../core/scalar.js'
import type { Track } from '../../core/track.js'
import type { Point } from '../curve.js'
import type { OwnedBinding } from '../interaction.js'
import { ProgressNode } from '../progress.js'
import {
  keyframeProperties,
  type KeyframeProperty,
  expand,
  isColor,
  isTransform,
} from '../properties.js'
import {
  type WebRuntime,
  Surface,
  clone,
  type LiveEntry,
  type ValueState,
  type ValueEntry,
  Owner,
} from '../runtime.js'
import { type WebSpringOptions, SpringValueNode } from '../spring-value.js'
import { parseColor } from '../style.js'
import { keyOf, type SpringName } from '../types.js'
import {
  type WebValueAnimationOptions,
  valuePlan,
  valueTrack,
} from '../value-playback.js'
import {
  type WebReadableValue,
  MotionInputNode,
  type WebValueHandle,
  NumericValue,
  ArithmeticValueNode,
  ColorMappedNode,
  DerivedValueNode,
  type WebBindings,
  type WebBinding,
} from '../value.js'

export function playbackProgress(
  runtime: WebRuntime,
  animation: MotionAnimation,
): WebReadableValue {
  runtime.assert()
  if (!runtime.playbacks.has(animation))
    throw new TypeError('Expected a playback handle from this runtime.')
  const node = new ProgressNode(animation, runtime.scheduler, runtime.report, () =>
    runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.readableHandle())
}

export function motionValue(runtime: WebRuntime, initial: number) {
  runtime.assert()
  const node = new MotionInputNode(runtime.scheduler, initial, runtime.report, () =>
    runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.handle())
}

export function valueHandle<T extends WebValueHandle>(
  runtime: WebRuntime,
  node: NumericValue,
  handle: T,
): T & WebReadableValue {
  installValues(runtime)
  const operations = scalarOperations<WebReadableValue>((op, operand, maximum) => {
    runtime.assert()
    const right =
      typeof operand === 'object' && operand !== null
        ? runtime.nodes.get(operand)
        : operand
    if (
      operand !== undefined &&
      !(right instanceof NumericValue) &&
      (typeof operand !== 'number' || !Number.isFinite(operand))
    )
      throw new TypeError('Scalar operands must belong to this runtime.')
    const derived = new ArithmeticValueNode(
      node,
      op,
      right as NumericValue | number | undefined,
      maximum,
      runtime.report,
      () => runtime.values.delete(derived),
    )
    return valueHandle(runtime, derived, derived.readableHandle())
  })
  const result = Object.assign(handle, operations, {
    to: ((
      input: readonly number[],
      output: readonly number[] | readonly string[],
      options?: NumericMapOptions,
    ) => {
      runtime.assert()
      if (output.some((v) => typeof v === 'string')) {
        if (!output.every((v) => typeof v === 'string'))
          throw new TypeError('A color mapping requires color strings for every stop.')
        const colors = output.map((value) => parseColor(runtime.document, value))
        const mapped = new ColorMappedNode(
          node,
          input,
          colors,
          options,
          runtime.report,
          () => runtime.values.delete(mapped),
        )
        const result = mapped.colorHandle()
        runtime.values.add(mapped)
        runtime.nodes.set(result, mapped)
        return result
      }
      const mapped = new DerivedValueNode(
        node,
        numericMap(input, output as readonly number[], options),
        runtime.report,
        () => runtime.values.delete(mapped),
      )
      return valueHandle(runtime, mapped, mapped.readableHandle())
    }) as WebReadableValue['to'],
  })
  runtime.values.add(node)
  runtime.nodes.set(result, node)
  return result
}

export function springValue(
  runtime: WebRuntime,
  source: WebReadableValue,
  options: WebSpringOptions = {},
) {
  runtime.assert()
  const input = runtime.nodes.get(source)
  if (!input || input.disposed || input.kind !== 'number')
    throw new TypeError(
      'A continuous spring requires a live input motion value from this runtime.',
    )
  const node = new SpringValueNode(
    runtime.scheduler,
    input,
    options,
    () => ({ reduced: runtime.reduced(), timeScale: runtime.settings.timeScale }),
    runtime.report,
    () => runtime.values.delete(node),
  )
  return valueHandle(runtime, node, node.springHandle())
}

export function bind(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebBindings,
): WebBinding {
  installValues(runtime)
  const binding = bindInLayer(runtime, target, values)
  return { dispose: binding.dispose }
}

export function bindInLayer(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebBindings,
  layer?: string,
): OwnedBinding {
  installValues(runtime)
  runtime.assert()
  runtime.targets(target)
  if (!values || typeof values !== 'object' || !Object.keys(values).length)
    throw new TypeError('bind() requires numeric motion values.')
  const surface = runtime.surfaces.get(target) ?? new Surface(runtime, target)
  const state = clone(surface.state)
  const added = new Map<string, LiveEntry>()
  for (const [name, value] of Object.entries(values)) {
    if (!keyframeProperties.includes(name as KeyframeProperty))
      throw new TypeError('Unsupported binding property.')
    const source = runtime.nodes.get(value)
    if (!source || source.disposed)
      throw new TypeError('Bindings require a live value from this runtime.')
    for (const property of expand(name as KeyframeProperty)) {
      if (name !== property && values[property]) continue
      if (name === 'borderRadius' && values[property.slice(0, -1) as KeyframeProperty])
        continue
      if (isColor(property) !== (source.kind === 'color'))
        throw new TypeError(
          'Color channels require a color mapping; numeric channels require numeric values.',
        )
      runtime.ensureRadius(state, surface, property)
      if (layer && !isTransform(property))
        throw new TypeError('Interaction layers require transform or opacity channels.')
      const key = keyOf(property, layer),
        entry = { property, source, layer }
      state.entries.delete(key)
      state.rest.delete(key)
      state.bindings.set(key, entry)
      added.set(key, entry)
    }
  }
  runtime.transaction(new Map([[surface, state]]), runtime.now())
  // Interaction consumers explicitly track changing image, row and header geometry.
  // Keep that lease active until their private contribution has been removed.
  const geometry = layer ? surface.observeGeometry() : undefined
  return {
    dispose: () => {
      try {
        unbind(runtime, surface, added)
      } finally {
        geometry?.dispose()
      }
    },
    owns: () =>
      !surface.disposed &&
      [...added].every(([key, entry]) => surface.state.bindings.get(key) === entry),
  }
}

export function unbind(
  runtime: WebRuntime,
  surface: Surface,
  selected: ReadonlyMap<string, LiveEntry>,
) {
  if (surface.disposed) return
  if (
    !surface.target.isConnected ||
    surface.target.ownerDocument !== runtime.document ||
    !surface.target.getClientRects().length
  ) {
    runtime.release(surface.target)
    return
  }
  const state = clone(surface.state)
  for (const [key, entry] of selected)
    if (state.bindings.get(key) === entry) {
      state.bindings.delete(key)
      if (entry.layer) state.rest.delete(key)
      else runtime.rest(state, key, entry.property, entry.source.get())
    }
  if (state.bindings.size !== surface.state.bindings.size) {
    try {
      runtime.transaction(new Map([[surface, state]]), runtime.now())
    } catch (error) {
      runtime.release(surface.target)
      throw error
    }
  }
}

export function readValue(runtime: WebRuntime, state: ValueState, at = runtime.now()) {
  let value = 0,
    velocity = 0,
    moving = false
  for (const [key, rest] of state.rests) if (!state.entries.has(key)) value += rest
  for (const entry of state.entries.values()) {
    const time = entry.owner.time(at)
    value += entry.track.valueAt(time)
    const running = !entry.owner.paused && !entry.owner.pending && !entry.owner.settled
    if (running) velocity += entry.track.velocityAt(time)
    moving ||= running
  }
  return { value, velocity, moving }
}

export function valueState(runtime: WebRuntime, source: MotionInputNode) {
  let state = runtime.valueStates.get(source)
  if (!state) {
    state = {
      source,
      entries: new Map(),
      rests: new Map([['', source.get()]]),
      cancel: () => resetValue(runtime, source),
    }
    runtime.valueStates.set(source, state)
    source.claimWriter(state.cancel)
    source.playback(
      () => readValue(runtime, state!),
      () => scheduleValues(runtime),
    )
  }
  return state
}

export function claimValue(runtime: WebRuntime, entry: ValueEntry) {
  installValues(runtime)
  const state = valueState(runtime, entry.source),
    key = entry.layer ?? ''
  const old = state.entries.get(key)
  if (old) removeValue(runtime, old, false)
  state.rests.delete(key)
  state.entries.set(key, entry)
  entry.owner.entries.add(entry)
  runtime.valueTracks.add(entry)
}

export function scheduleValues(runtime: WebRuntime) {
  if (
    [...runtime.valueTracks].some(
      (e) => e.source.observed && !e.owner.paused && !e.owner.pending && !e.owner.settled,
    )
  )
    runtime.scheduler.add(runtime.valueTask)
  else runtime.scheduler.remove(runtime.valueTask)
}

export function sampleValues(runtime: WebRuntime) {
  const at = runtime.now()
  for (const state of runtime.valueStates.values()) {
    const sample = readValue(runtime, state, at)
    state.source.writeSample(sample.value, sample.velocity)
  }
}

export function removeValue(runtime: WebRuntime, entry: ValueEntry, completed: boolean) {
  if (!runtime.valueTracks.has(entry)) return
  const state = runtime.valueStates.get(entry.source)!,
    key = entry.layer ?? ''
  const value = completed ? entry.track.to : entry.track.valueAt(entry.owner.time())
  runtime.valueTracks.delete(entry)
  state.entries.delete(key)
  if (completed || !key) state.rests.set(key, value)
  else state.rests.delete(key)
  entry.owner.entries.delete(entry)
  entry.owner.complete &&= completed
  const sample = readValue(runtime, state)
  entry.source.writeSample(sample.value, sample.velocity)
  entry.owner.refresh(runtime.now())
  scheduleValues(runtime)
}

export function resetValue(runtime: WebRuntime, source: MotionInputNode, layer?: string) {
  const state = runtime.valueStates.get(source)
  if (!state) return
  const sample = readValue(runtime, state)
  if (layer !== undefined) {
    if (!layer) throw new TypeError('A layer needs a nonempty name.')
    const entry = state.entries.get(layer)
    if (entry) removeValue(runtime, entry, false)
    state.rests.delete(layer)
    const next = readValue(runtime, state)
    source.writeSample(next.value, next.velocity)
  } else {
    for (const entry of [...state.entries.values()]) removeValue(runtime, entry, false)
    runtime.valueStates.delete(source)
    source.releaseWriter(state.cancel)
    source.playback()
    source.writeSample(sample.value, 0)
  }
  scheduleValues(runtime)
}

export function valueStep(
  runtime: WebRuntime,
  input: object,
  animation: number | readonly (number | null)[],
  options: WebValueAnimationOptions | SpringName | undefined,
) {
  const value = mutable(runtime, input),
    plan = valuePlan(options)
  valueTrack(animation, plan, value.get(), 0, {
    timeScale: runtime.settings.timeScale,
    reducedMotion: runtime.reduced(),
  })
  return () => animateValue(runtime, input, animation, plan)
}

export const valueSystem = {
  animateValue,
  mutable,
  resetValue,
  unbind,
  removeValue,
  sampleValues,
  scheduleValues,
  valueStep,
}
export type ValueSystem = typeof valueSystem

export function installValues(runtime: WebRuntime) {
  runtime.valueOps ??= valueSystem
}

export function mutable(runtime: WebRuntime, target: object): MotionInputNode {
  const node = runtime.nodes.get(target)
  if (!(node instanceof MotionInputNode) || node.disposed)
    throw new TypeError('Expected a live mutable motion value owned by this runtime.')
  return node
}

export function animateValue(
  runtime: WebRuntime,
  target: object,
  frames: number | readonly (number | null)[],
  options?: WebValueAnimationOptions | SpringName,
) {
  runtime.assert()
  const source = mutable(runtime, target),
    plan = valuePlan(options)
  const at = runtime.now(),
    state = runtime.valueStates.get(source),
    key = plan.layer ?? '',
    old = state?.entries.get(key)
  const from = old
    ? old.track.valueAt(old.owner.time(at))
    : (state?.rests.get(key) ?? (key ? 0 : source.get()))
  const velocity =
    old && !old.owner.paused && !old.owner.pending
      ? old.track.velocityAt(old.owner.time(at))
      : 0
  const track = valueTrack(frames, plan, from, velocity, {
    timeScale: runtime.settings.timeScale,
    reducedMotion: runtime.reduced(),
  })
  return playValueTrack(runtime, source, track, plan.layer)
}

export function playValueTrack(
  runtime: WebRuntime,
  source: MotionInputNode,
  track: Track,
  layer?: string,
) {
  installValues(runtime)
  const at = runtime.now()
  const points: Point[] = [] // Numeric readers use the analytical curve, not WAAPI keyframe expansion.
  const owner = new Owner(runtime, track.end, at)
  const entry: ValueEntry = {
    source,
    property: 'opacity',
    layer,
    track,
    points,
    owner,
  }
  // Keep the owner alive while preparing its clock, before replacing the old writer.
  owner.entries.add(entry)
  runtime.transaction(
    new Map(),
    at,
    new Map([
      [
        owner,
        {
          time: 0,
          paused: false,
          pending: runtime.document.timeline.currentTime === null,
        },
      ],
    ]),
  )
  claimValue(runtime, entry)
  sampleValues(runtime)
  scheduleValues(runtime)
  owner.refresh(at)
  return owner
}
