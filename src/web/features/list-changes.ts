import type { ListChanges } from '../../core/list-changes.js'
import type { ReorderKey } from '../../core/reorder.js'
import { validateLayout } from '../layout.js'
import { type WebListChangesOptions, createWebListChanges } from '../list-changes.js'
import { type WebRuntime, clone } from '../runtime.js'
import { properties, keyOf } from '../types.js'
import { layoutBasis } from './layout.js'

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
