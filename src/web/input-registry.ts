import { watchMounts } from './mounts.js'
import type { CoreState } from './core.js'
import type { WebRuntime } from './runtime.js'

interface Registry<Binding> {
  bindings: Map<HTMLElement, Binding>
  set(target: HTMLElement, binding: Binding | null): void
}

/**
 * The core's feedback bindings, with an observer of their roots: detached targets
 * lose their input and blocking ancestors cancel feedback, as on the engine. The
 * bindings move to the engine when it attaches.
 */
export function inputRegistry<Binding extends { detach(): void; refresh(): void }>(
  move: (engine: WebRuntime, element: HTMLElement, binding: Binding) => void,
  registries = new WeakMap<CoreState, Registry<Binding>>(),
) {
  return function registryOf(core: CoreState): Registry<Binding> {
    let registry = registries.get(core)
    if (registry) return registry
    const bindings = new Map<HTMLElement, Binding>()
    const observe = watchMounts(core.document, bindings, detach, (entry) =>
      entry.refresh(),
    )
    function detach(element: HTMLElement) {
      const entry = bindings.get(element)
      if (!entry) return
      bindings.delete(element)
      entry.detach()
      observe()
    }
    const end = () => {
      for (const element of bindings.keys()) detach(element)
    }
    core.cleanups.add(end)
    core.releases.add(detach)
    ;(core.moves ??= new Set()).add((engine) => {
      for (const [element, entry] of bindings) move(engine, element, entry)
      bindings.clear()
      observe()
      core.cleanups.delete(end)
      core.releases.delete(detach)
      engine.observe()
    })
    registry = {
      bindings,
      set(target, binding) {
        if (binding) bindings.set(target, binding)
        else if (!bindings.delete(target)) return
        observe(binding ? target : undefined)
      },
    }
    registries.set(core, registry)
    return registry
  }
}

// A composed gesture and a borrowed-value drag own the same pointer surface.
// Preserve ownership and live contacts when a later feature installs the engine.
interface Input {
  handle: import('./interaction.js').WebInteraction | import('./drag.js').WebDrag
  detach(): void
  refresh(): void
  move(engine: WebRuntime): void
}
export const surfaceRegistries = new WeakMap<CoreState, Registry<Input>>()
export const surfaceInputs = /* @__PURE__ */ inputRegistry<Input>(
  (engine, _, input) => input.move(engine),
  surfaceRegistries,
)
