import type { CoreState } from './core.js'
import { contextOf, type WebMotion } from './context.js'
import { interactionHost } from './features/hosts.js'
import type { WebInteraction } from './interaction.js'
import type { ScrollSheetHost } from './platform-host.js'

const hosts = new WeakMap<CoreState, ScrollSheetHost>()

/**
 * The engine's host once a feature attached the engine, as `./web/bottom-sheet` uses, and
 * otherwise the same contract on the core: interactions are released with the runtime, by
 * `release(target)` and when the document changes, without loading the engine.
 */
export function scrollSheetFeature<T>(
  motion: WebMotion,
  create: (host: ScrollSheetHost) => T,
): T {
  const { host, adopt } = contextOf(motion)
  const make = () => {
    const engine = host.engine
    if (engine) {
      engine.assert()
      return create({
        ...interactionHost(engine),
        identity: engine,
        document: engine.document,
      })
    }
    const core = host.core!
    core.assert()
    let entry = hosts.get(core)
    if (!entry) hosts.set(core, (entry = coreHost(core)))
    return create(entry)
  }
  return adopt ? adopt(make, false) : make()
}

function coreHost(core: CoreState): ScrollSheetHost {
  const document = core.document,
    view = document.defaultView!,
    runtime = core.runtime
  const interactions = new Map<HTMLElement, Map<WebInteraction, () => void>>()
  const observers = new Map<Node, MutationObserver>()
  const observe = () => {
    const roots = new Set<Node>(interactions.size ? [document] : [])
    for (const target of interactions.keys()) roots.add(target.getRootNode())
    for (const [root, observer] of observers)
      if (!roots.has(root)) {
        observer.disconnect()
        observers.delete(root)
      }
    for (const root of roots)
      if (!observers.has(root)) {
        const observer = new view.MutationObserver(() => {
          for (const entries of [...interactions.values()])
            for (const refresh of [...entries.values()]) refresh()
          observe()
        })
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
        observers.set(root, observer)
      }
  }
  core.releases.add((target) => {
    for (const resource of [...(interactions.get(target)?.keys() ?? [])])
      resource.dispose()
  })
  return {
    identity: core,
    document,
    error: (error) => view.reportError(error),
    reduced: () => runtime.reducedMotion(),
    onReduced: (listener) => runtime.onReducedMotion(() => listener()),
    register(target, resource, refresh) {
      const entries = interactions.get(target) ?? new Map<WebInteraction, () => void>()
      entries.set(resource, refresh)
      interactions.set(target, entries)
      const dispose = () => resource.dispose()
      core.cleanups.add(dispose)
      observe()
      return () => {
        core.cleanups.delete(dispose)
        entries.delete(resource)
        if (!entries.size) interactions.delete(target)
        observe()
      }
    },
  }
}
