import { bindInLayer, motionValue } from './values.js'
import { animateLayout, layoutBasis } from './layout.js'
import type { ListChanges } from '../../core/list-changes.js'
import type { ReorderKey } from '../../core/reorder.js'
import {
  type WebItem,
  type WebItemsOptions,
  type WebItemsAnimation,
  createItemsAnimation,
} from '../items.js'
import { validateLayout } from '../layout.js'
import { type WebListChangesOptions, createWebListChanges } from '../list-changes.js'
import { prepare } from '../plan.js'
import { type WebReorderOptions, createReorder } from '../reorder.js'
import { type WebRuntime, clone } from '../runtime.js'
import { type Keyframes, type SpringName, properties, keyOf } from '../types.js'
import { interactionHost } from './hosts.js'

export function animateItems(
  runtime: WebRuntime,
  items: readonly WebItem[],
  animation: Keyframes | string = 'fadeInUp',
  options: WebItemsOptions | SpringName = {},
): WebItemsAnimation {
  runtime.assert()
  let controller: WebItemsAnimation | undefined
  controller = createItemsAnimation(items, animation, options, {
    document: runtime.document,
    assert: () => runtime.assert(),
    alive: () => !runtime.disposed,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    prepare: (input, frames, transition) => {
      const targets = runtime.targets(input)
      const plans = prepare(frames, transition, runtime.presets, targets.length)
      const compiled = runtime.compileElements(targets, plans, runtime.now())
      if (
        compiled.some((surface) =>
          surface.plans.some(({ track }) => !Number.isFinite(track.end)),
        )
      )
        throw new RangeError('Item entrances must have finite duration.')
      return (index, settle) => {
        const tracks = plans[index]!
        const instant = settle
          ? tracks.map((plan) => ({
              ...plan,
              transition: {
                ...plan.transition,
                curve: {
                  type: 'tween' as const,
                  duration: 0,
                  ease: [(t: number) => t],
                  times: undefined,
                },
                delay: 0,
              },
            }))
          : tracks
        return runtime.play(targets[index]!, frames, undefined, undefined, [instant])
      }
    },
    forget: () => {
      if (controller) runtime.itemAnimations.delete(controller)
    },
  })
  runtime.itemAnimations.add(controller)
  return controller
}

export function listChanges<T, K extends ReorderKey = ReorderKey>(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebListChangesOptions<T, K>,
): ListChanges<T> {
  runtime.assert()
  runtime.targets(container)
  if (runtime.listControllers.has(container))
    throw new Error('This container already has a listChanges controller.')
  const transition = options.move ?? 'snappy'
  validateLayout(undefined, transition)
  const layer = `jolt:list:${++runtime.nextLayout}`
  const clear = (target: HTMLElement) => {
    const surface = runtime.surfaces.get(target)
    if (!surface || surface.disposed) return
    const state = clone(surface.state)
    for (const property of properties) {
      state.entries.delete(keyOf(property, layer))
      state.rest.delete(keyOf(property, layer))
    }
    runtime.transaction(new Map([[surface, state]]), runtime.now())
  }
  const controller = createWebListChanges(container, options, {
    scheduler: runtime.scheduler,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    animate: (target, x, y, enter) => {
      const lease = runtime.geometryLease(target),
        basis = layoutBasis(runtime.surfaces.get(target)!).inverse()
      const animation = runtime.play(
        target,
        {
          x: [basis.a * x + basis.c * y, 0],
          y: [basis.b * x + basis.d * y, 0],
          ...(enter ? { opacity: [0, 1] } : {}),
        },
        transition,
        layer,
      )
      let ended = false
      return {
        animation,
        dispose: () => {
          if (ended) return
          ended = true
          animation.stop()
          clear(target)
          lease.dispose()
        },
      }
    },
    exit: (target, pose) =>
      runtime.play(
        target,
        {
          x: pose.x,
          y: pose.y,
          scaleX: pose.scale,
          scaleY: pose.scale,
          opacity: pose.opacity,
        },
        transition,
      ),
    release: (target) => runtime.release(target),
    forget: () => runtime.listControllers.delete(container),
  })
  runtime.listControllers.set(container, controller)
  return controller
}

export function reorder<K extends ReorderKey>(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebReorderOptions<K>,
) {
  runtime.assert()
  runtime.targets(container)
  if (
    runtime.reorderInputs.has(container) &&
    !runtime.reorderInputs.get(container)!.disposed
  )
    throw new Error('The list already has reorder input.')
  const handle = createReorder(container, options, {
    ...interactionHost(runtime),
    animateLayout: animateLayout.bind(undefined, runtime),
    bindLayer: bindInLayer.bind(undefined, runtime),
    motionValue: motionValue.bind(undefined, runtime),
  })
  runtime.reorderInputs.set(container, handle)
  return handle
}
