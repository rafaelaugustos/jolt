import type { Track } from '../core/track.js'
import type { Point } from './curve.js'
import { type WebRuntime, type ValueState, type ValueEntry, Owner } from './runtime.js'
import { remainder } from './interpreter/remainder.js'
import type { SpringName } from './types.js'
import { type WebValueAnimationOptions, valuePlan, valueTrack } from './value-playback.js'
import type { MotionInputNode } from './value.js'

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
  removeValue,
  sampleValues,
  scheduleValues,
  valueStep,
}
export type ValueSystem = typeof valueSystem

export function installValues(runtime: WebRuntime) {
  if (runtime.valueOps) return
  runtime.valueOps = valueSystem
  runtime.valuePlayer?.adopt(runtime, remainder)
}

export function mutable(runtime: WebRuntime, target: object): MotionInputNode {
  return runtime.mutable(target)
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
