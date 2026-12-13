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
import { assertDragSpace, renderedAncestors } from '../geometry.js'
import { prepare } from '../plan.js'
import { type WebRuntime, Surface, clone, Owner } from '../runtime.js'
import { keyOf } from '../types.js'
import type { WebBinding } from '../value.js'
import { motionValue } from './motion-value.js'
import { bind, mutable, playValueTrack } from './values.js'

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

// Keep the grabbed translation at its presented pose while siblings finish their FLIP.
// Pending or replacement passes reanchor the same branch around framework writes.
export function holdDragLayout(
  runtime: WebRuntime,
  target: HTMLElement,
  contactTime: number,
  contact?: PointerEvent,
) {
  const transforms = contact && runtime.contactTransforms.get(contact)
  const nodes = new Map<HTMLElement, HTMLElement | null>()
  const release = () => {
    for (const [node, parent] of nodes) {
      const count = runtime.heldLayoutNodes.get(node)!
      if (count > 1) runtime.heldLayoutNodes.set(node, count - 1)
      else {
        runtime.heldLayoutNodes.delete(node)
        const current = runtime.layoutFor(node)
        current?.releaseDrag(node)
        // An accepted drop can reparent the source synchronously in onDrop.
        if (parent && parent !== node.parentElement)
          runtime.layouts.get(parent)?.releaseDrag(node)
      }
    }
  }
  try {
    for (const node of renderedAncestors(target)) {
      if (!(node instanceof runtime.view.HTMLElement)) continue
      const count = runtime.heldLayoutNodes.get(node) ?? 0
      runtime.heldLayoutNodes.set(node, count + 1)
      nodes.set(node, node.parentElement)
      const operation = runtime.layoutFor(node)
      if (!count) operation?.claimPending(node, contactTime)
      const animation = operation?.translation(node)
      if (!count && animation instanceof Owner && !animation.settled) {
        const presented = runtime.document.timeline.currentTime
        const estimate = animation.time(
          typeof presented === 'number' ? presented : undefined,
        )
        runtime.control(animation, {
          time: runtime.surfaces
            .get(node)!
            .paintedLayoutTime(
              animation,
              operation!.layer,
              estimate,
              transforms?.get(animation),
            ),
          paused: true,
          pending: animation.pending,
        })
      }
    }
    return release
  } catch (error) {
    release()
    throw error
  }
}

function assertDrag(surface: Surface, allowTranslation: (node: Element) => boolean) {
  surface.assert()
  assertDragSpace(
    surface.target,
    new surface.runtime.view.DOMMatrix(surface.baseline).isIdentity,
    allowTranslation,
  )
}
