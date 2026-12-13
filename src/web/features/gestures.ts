import { createTrack } from '../../core/track.js'
import { resolveTransition } from '../../core/transition.js'
import { sampled } from '../curve.js'
import {
  type WebDragOptions,
  dragOptions,
  createDrag,
  dragPlans,
  dragCurve,
} from '../drag.js'
import { type WebDropZoneOptions, createDropZones } from '../drop-zones.js'
import { assertDragSpace } from '../geometry.js'
import { type WebGesturesOptions, createGestures } from '../gestures.js'
import { prepare } from '../plan.js'
import {
  type WebPointerOptions,
  type WebPointerFollow,
  createPointerFollow,
} from '../pointer.js'
import { type WebRuntime, Surface, clone } from '../runtime.js'
import { keyOf } from '../types.js'
import type { WebBinding } from '../value.js'
import { interactionHost } from './hosts.js'
import { holdDragLayout } from './layout.js'
import { motionValue, bind, mutable, playValueTrack } from './values.js'

export function pointerFollow(
  runtime: WebRuntime,
  region: HTMLElement,
  options: WebPointerOptions = {},
): WebPointerFollow {
  runtime.assert()
  runtime.targets(region)
  let controller: WebPointerFollow | undefined
  controller = createPointerFollow(region, options, {
    runtime: runtime,
    scheduler: runtime.scheduler,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    forget: () => {
      if (controller) runtime.pointerFollowers.delete(controller)
    },
  })
  runtime.pointerFollowers.add(controller)
  return controller
}

export function gestures(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGesturesOptions = {},
) {
  runtime.assert()
  runtime.targets(target)
  if (
    runtime.drags.has(target) ||
    (!runtime.gestureInputs.get(target)?.disposed && runtime.gestureInputs.has(target))
  )
    throw new Error('The surface already has gesture input.')
  const handle = createGestures(target, options, {
    ...interactionHost(runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
  runtime.gestureInputs.set(target, handle)
  return handle
}

export function drag(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebDragOptions = {},
) {
  runtime.assert()
  runtime.targets(target)
  if (
    runtime.drags.has(target) ||
    (runtime.gestureInputs.has(target) && !runtime.gestureInputs.get(target)!.disposed)
  )
    throw new Error('The surface already has drag input.')
  const config = dragOptions(options)
  if (config.value) return dragValue(runtime, target, config)
  // Validate spring compilation before claiming a surface or changing input styles.
  prepare({ x: 1 }, { type: 'spring', ...config.spring }, runtime.presets, 1)
  const surface = runtime.surfaces.get(target) ?? new Surface(runtime, target)
  const allowLayout = (node: Element) => {
    if (!(node instanceof runtime.view.HTMLElement)) return false
    const operation = runtime.layoutFor(node)
    return (
      !!operation?.hasTranslation(node) &&
      !!runtime.surfaces.get(node)?.hasOnlyLayoutTransform(operation.layer)
    )
  }
  assertDrag(surface, allowLayout)
  if (!runtime.surfaces.has(target))
    runtime.transaction(new Map([[surface, clone(surface.state)]]), runtime.now())
  const axes = config.axis === 'both' ? (['x', 'y'] as const) : ([config.axis] as const)
  let releaseLayout: (() => void) | undefined
  let binding: WebBinding | undefined
  const inputs = new Map<'x' | 'y', import('../value.js').WebMotionValue>()
  const read = () => {
    const at = runtime.now()
    const channel = (property: 'x' | 'y') => {
      const key = keyOf(property),
        entry = surface.state.entries.get(key)
      return (
        surface.state.bindings.get(key)?.source.get() ??
        (entry
          ? sampled(entry.points, entry.owner.time(at))
          : (surface.state.rest.get(key)?.value ?? 0))
      )
    }
    return { x: channel('x'), y: channel('y') }
  }
  const cleanup = () => {
    const current = binding
    binding = undefined
    const values = [...inputs.values()]
    inputs.clear()
    try {
      current?.dispose()
    } finally {
      for (const value of values) value.dispose()
      releaseLayout?.()
      releaseLayout = undefined
    }
  }
  const drag = createDrag(target, config, {
    scheduler: runtime.scheduler,
    error: runtime.report,
    read,
    validate: () => assertDrag(surface, allowLayout),
    begin: (contactTime, contact) => {
      const current = read()
      try {
        releaseLayout = holdDragLayout(runtime, target, contactTime, contact)
        for (const axis of axes) inputs.set(axis, motionValue(runtime, current[axis]))
        binding = bind(runtime, target, Object.fromEntries(inputs))
      } catch (error) {
        cleanup()
        throw error
      }
    },
    owns: () =>
      [...inputs].every(
        ([axis, value]) =>
          surface.state.bindings.get(keyOf(axis))?.source === runtime.nodes.get(value),
      ),
    write: (point) => {
      for (const [axis, value] of inputs) value.set(point[axis])
    },
    cancel: cleanup,
    release: (point, velocity) => {
      try {
        if (config.release === 'decay')
          return runtime.play(target, {}, undefined, undefined, [
            dragPlans(config, velocity),
          ])
        return runtime.animate(
          target,
          Object.fromEntries(axes.map((axis) => [axis, point[axis]])),
          {
            type: 'spring',
            ...config.spring,
            ...Object.fromEntries(
              axes.map((axis) => [
                axis,
                { type: 'spring', ...config.spring, velocity: velocity[axis] },
              ]),
            ),
          },
        )
      } finally {
        cleanup()
      }
    },
    dispose: () => {
      cleanup()
      runtime.drags.delete(target)
      if (!target.isConnected || target.ownerDocument !== runtime.document)
        runtime.release(target)
    },
  })
  runtime.drags.set(target, drag)
  return drag.handle
}

export function dropZones(
  runtime: WebRuntime,
  source: HTMLElement,
  options: WebDropZoneOptions,
) {
  runtime.assert()
  runtime.targets(source)
  for (const entry of options?.targets ?? []) runtime.targets(entry.target)
  return createDropZones(
    source,
    options,
    interactionHost(runtime),
    drag.bind(undefined, runtime),
    () => {
      // Drop hit testing includes the final pointer-up sample, before the next RAF.
      const surface = runtime.surfaces.get(source)
      if (surface?.state.bindings.size) surface.render(runtime.now())
    },
  )
}

export function dragValue(
  runtime: WebRuntime,
  target: HTMLElement,
  config: ReturnType<typeof dragOptions>,
) {
  const source = mutable(runtime, config.value!)
  const axis = config.axis as 'x' | 'y'
  assertDragSpace(target, true)
  let owns = false
  const cancelled = () => {
    owns = false
    drag.handle.cancel()
  }
  const cleanup = () => {
    owns = false
    source.releaseWriter(cancelled)
  }
  const read = () => ({
    x: axis === 'x' ? source.get() : 0,
    y: axis === 'y' ? source.get() : 0,
  })
  const drag = createDrag(target, config, {
    scheduler: runtime.scheduler,
    error: runtime.report,
    read,
    validate: () => {
      assertDragSpace(target, true)
      mutable(runtime, config.value!)
    },
    begin: () => {
      source.claimWriter(cancelled)
      owns = true
    },
    owns: () => owns && !source.disposed,
    write: (point, speed) => source.writeSample(point[axis], speed[axis]),
    cancel: cleanup,
    release: (point, velocity) => {
      cleanup()
      if (config.release !== 'decay')
        return playValueTrack(
          runtime,
          source,
          createTrack(
            axis,
            [source.get(), point[axis]],
            resolveTransition(
              { type: 'spring', ...config.spring, velocity: velocity[axis] },
              axis,
              2,
            ),
            velocity[axis],
            { timeScale: runtime.settings.timeScale, reducedMotion: runtime.reduced() },
          ),
        )
      const track = createTrack(
        axis,
        [source.get(), source.get()],
        {
          curve: dragCurve(config, axis, velocity[axis]),
          delay: 0,
          repeat: 0,
          reverse: false,
        },
        velocity[axis],
        { timeScale: runtime.settings.timeScale, reducedMotion: runtime.reduced() },
      )
      return playValueTrack(runtime, source, track)
    },
    dispose: () => {
      cleanup()
      unlisten()
      runtime.drags.delete(target)
      runtime.observe()
    },
  })
  const unlisten = source.onDispose(() => drag.handle.dispose())
  runtime.drags.set(target, drag)
  runtime.observe()
  return drag.handle
}

function assertDrag(surface: Surface, allowTranslation: (node: Element) => boolean) {
  surface.assert()
  assertDragSpace(
    surface.target,
    new surface.runtime.view.DOMMatrix(surface.baseline).isIdentity,
    allowTranslation,
  )
}
