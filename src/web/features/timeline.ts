import { compilePath, type PathProperty } from '../../core/path-track.js'
import type { MotionPath } from '../../core/svg-path.js'
import {
  type TimelineCue,
  type TimelineCueOptions,
  createTimelineCues,
} from '../../core/timeline-cues.js'
import { type Track, createTrack } from '../../core/track.js'
import { springs as springDefinitions } from '../../core/transition.js'
import { type Point, flatten } from '../curve.js'
import { type Plan, prepare } from '../plan.js'
import { coreProperty } from '../properties.js'
import {
  type WebRuntime,
  Surface,
  Owner,
  type State,
  type ValueEntry,
  type Entry,
  clone,
} from '../runtime.js'
import { type WebSeekableStep, type WebSceneOptions, sceneSteps } from '../scene.js'
import { resolveProperty } from '../style.js'
import { type PlaybackAnimation, type Keyframes, keyOf } from '../types.js'
import { NumericValue, MotionInputNode } from '../value.js'
import { claimValue, sampleValues, scheduleValues } from './values.js'

export function withTimelineCues(
  runtime: WebRuntime,
  animation: import('../../core/sequence.js').PlayableAnimation,
  cues: readonly TimelineCue[],
  options: TimelineCueOptions = {},
) {
  runtime.assert()
  if (!runtime.playbacks.has(animation))
    throw new TypeError('Expected a playback handle from this runtime.')
  const controller = createTimelineCues(animation, cues, options, {
    timeScale: runtime.settings.timeScale,
    reduced: () => runtime.reduced(),
    after: (ms, callback) => runtime.timers.after(ms, callback),
    scope: () => runtime.scope(),
  })
  runtime.groups.add(controller)
  let held = false
  const visibility = () => {
    if (runtime.document.hidden && !controller.paused) {
      held = true
      controller.pause()
    } else if (!runtime.document.hidden && held) {
      held = false
      controller.play()
    }
  }
  runtime.groupVisibility.add(visibility)
  visibility()
  const done = () => {
    runtime.groups.delete(controller)
    runtime.groupVisibility.delete(visibility)
  }
  void controller.finished.then(done, done)
  return controller
}

export function seekableTimeline(
  runtime: WebRuntime,
  steps: readonly WebSeekableStep[],
  options: WebSceneOptions = {},
): PlaybackAnimation & { readonly ready: Promise<void> } {
  runtime.assert()
  const leaves = sceneSteps(steps, options)
  const prepared: {
    surface?: Surface
    source?: NumericValue
    plan: Plan
    track: Track
    points: Point[]
  }[] = []
  const surfaces = new Map<HTMLElement, Surface>()
  const claimed = new Map<object, Set<string>>()
  for (const leaf of leaves) {
    const source = 'value' in leaf ? runtime.nodes.get(leaf.value) : undefined
    let surface: Surface | undefined
    if ('value' in leaf) {
      if (!source || source.disposed || !(source instanceof MotionInputNode))
        throw new TypeError(
          'Scene values must be mutable numeric inputs owned by this runtime.',
        )
    } else {
      runtime.targets(leaf.target)
      surface =
        surfaces.get(leaf.target) ??
        runtime.surfaces.get(leaf.target) ??
        new Surface(runtime, leaf.target)
      surface.assert()
      surfaces.set(leaf.target, surface)
    }
    const transition =
      typeof leaf.transition === 'string'
        ? { ...springDefinitions[leaf.transition], layer: leaf.layer }
        : { ...(leaf.transition ?? { duration: 300 }), layer: leaf.layer }
    if (
      typeof leaf.transition === 'string' &&
      !Object.hasOwn(springDefinitions, leaf.transition)
    )
      throw new TypeError('Unknown scene spring.')
    const frames: Keyframes =
      'value' in leaf ? { opacity: leaf.keyframes } : leaf.keyframes
    const plans = prepare(frames, transition, runtime.presets, 1)[0]!
    const target = surface?.target ?? source!
    let keys = claimed.get(target)
    if (!keys) claimed.set(target, (keys = new Set()))
    const paths = new Map<MotionPath, ReturnType<typeof compilePath>>()
    for (const plan of plans) {
      const key = keyOf(plan.property, plan.layer)
      if (keys.has(key))
        throw new TypeError(
          'Each scene channel has one descriptor; combine its movements into keyframes.',
        )
      keys.add(key)
      plan.transition = { ...plan.transition, delay: plan.transition.delay + leaf.at }
      const values = plan.frames.map((v) => {
        if (v === null) throw new TypeError('Scene keyframes must be explicit.')
        if (surface) return resolveProperty(surface.target, plan.property, plan.source, v)
        if (typeof v !== 'number' || !Number.isFinite(v))
          throw new TypeError('Scene value tracks require finite numbers.')
        return v
      })
      if (plan.path && !paths.has(plan.path))
        paths.set(
          plan.path,
          compilePath(plan.path, plan.transition, {
            timeScale: runtime.settings.timeScale,
            reducedMotion: runtime.reduced(),
          }),
        )
      const track = plan.path
        ? paths.get(plan.path)!(plan.property as PathProperty, 0, plan.transition.delay)
        : createTrack(coreProperty(plan.property), values, plan.transition, 0, {
            timeScale: runtime.settings.timeScale,
            reducedMotion: runtime.reduced(),
          })
      prepared.push({
        surface,
        source,
        plan,
        track,
        points: flatten(track, runtime.maxKeyframes),
      })
    }
  }
  const at = runtime.now(),
    owner = new Owner(runtime, Math.max(0, ...prepared.map((p) => p.track.end)), at)
  const proposals = new Map<Surface, State>(),
    valueEntries: ValueEntry[] = []
  for (const item of prepared) {
    const { surface, source, plan, track, points } = item
    const entry: Entry = {
      property: plan.property,
      layer: plan.layer,
      track,
      points,
      owner,
    }
    if (surface) {
      const state = proposals.get(surface) ?? clone(surface.state)
      runtime.ensureRadius(state, surface, plan.property)
      const key = keyOf(plan.property, plan.layer)
      state.rest.delete(key)
      state.bindings.delete(key)
      state.entries.set(key, entry)
      proposals.set(surface, state)
    } else {
      const value: ValueEntry = {
        ...entry,
        source: source! as MotionInputNode,
      }
      valueEntries.push(value)
      owner.entries.add(value)
    }
  }
  runtime.transaction(
    proposals,
    at,
    new Map([
      [
        owner,
        {
          time: 0,
          paused: options.paused ?? false,
          pending: runtime.document.timeline.currentTime === null,
        },
      ],
    ]),
  )
  for (const entry of valueEntries) {
    claimValue(runtime, entry)
  }
  sampleValues(runtime)
  scheduleValues(runtime)
  owner.refresh(at)
  return owner
}
