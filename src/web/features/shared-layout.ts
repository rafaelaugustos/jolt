import { type WebRuntime, clone } from '../runtime.js'
import {
  type WebSharedLayoutOptions,
  type WebSharedLayout,
  createSharedLayout,
} from '../shared-layout.js'
import { keyOf } from '../types.js'

export function sharedLayout(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebSharedLayoutOptions = {},
): WebSharedLayout {
  runtime.assert()
  runtime.targets(container)
  if (runtime.sharedLayouts.has(container))
    throw new Error('The container already has a shared layout owner.')
  const layer = `jolt:shared:${++runtime.nextShared}`
  const control = createSharedLayout(container, options, {
    scheduler: runtime.scheduler,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    animate: (target, frames, transition) => runtime.animate(target, frames, transition),
    hide: (target) => {
      runtime.play(target, { opacity: 0 }, { duration: 0 }, layer)
    },
    reveal: (target) => {
      const surface = runtime.surfaces.get(target)
      if (!surface || surface.disposed || !target.isConnected) return
      const state = clone(surface.state)
      state.rest.delete(keyOf('opacity', layer))
      state.entries.delete(keyOf('opacity', layer))
      try {
        runtime.transaction(new Map([[surface, state]]), runtime.now())
      } catch {
        runtime.release(target)
      }
    },
    release: (target) => runtime.release(target),
    forget: () => {
      runtime.sharedLayouts.delete(container)
      runtime.observe()
    },
  })
  runtime.sharedLayouts.set(container, control)
  runtime.observe()
  return control
}
