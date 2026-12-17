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
) {
  const registries = new WeakMap<CoreState, Registry<Binding>>()
  return function registryOf(core: CoreState): Registry<Binding> {
    let registry = registries.get(core)
    if (registry) return registry
    const bindings = new Map<HTMLElement, Binding>()
    let observed = new Set<Node>()
    const observer = new core.document.defaultView!.MutationObserver(() => {
      for (const [element, entry] of [...bindings])
        if (!element.isConnected || element.ownerDocument !== core.document) {
          bindings.delete(element)
          entry.detach()
        } else entry.refresh()
      observe()
    })
    const observe = () => {
      const roots = new Set<Node>()
      for (const element of bindings.keys()) roots.add(element.getRootNode())
      if (roots.size) roots.add(core.document)
      if (roots.size === observed.size && [...roots].every((root) => observed.has(root)))
        return
      observer.disconnect()
      observed = roots
      for (const root of roots) {
        observer.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            'disabled',
            'aria-disabled',
            'aria-busy',
            'inert',
            'open',
            'hidden',
          ],
        })
      }
    }
    const detach = (element: HTMLElement) => {
      bindings.get(element)?.detach()
      bindings.delete(element)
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
        else bindings.delete(target)
        observe()
      },
    }
    registries.set(core, registry)
    return registry
  }
}

// A composed gesture and a borrowed-value drag own the same pointer surface.
// Preserve ownership and live contacts when a later feature installs the engine.
export const surfaceInputs = /* @__PURE__ */ inputRegistry<{
  detach(): void
  refresh(): void
  move(engine: WebRuntime): void
}>((engine, _, input) => input.move(engine))
