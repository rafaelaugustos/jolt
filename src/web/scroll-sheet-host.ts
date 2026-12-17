import type { CoreState } from './core.js'
import { contextOf, type Host, type WebMotion } from './context.js'
import { watchMounts } from './mounts.js'
import { interactionHost } from './features/hosts.js'
import type { WebInteraction } from './interaction.js'
import type { ScrollSheetHost } from './platform-host.js'

const hosts = new WeakMap<CoreState, ScrollSheetHost>()

/**
 * The engine's host once a feature attached the engine, and
 * otherwise the same contract on the core: interactions are released with the runtime, by
 * `release(target)` and when the document changes, without loading the engine.
 */
export function lifecycleFeature<T>(
  motion: WebMotion,
  create: (host: ScrollSheetHost, owner: Host) => T,
): T {
  const { host, adopt } = contextOf(motion)
  const make = () => {
    const engine = host.engine
    if (engine) {
      engine.assert()
      return create(
        {
          ...interactionHost(engine),
          identity: host.core ?? engine,
          document: engine.document,
        },
        host,
      )
    }
    const core = host.core!
    core.assert()
    let entry = hosts.get(core)
    if (!entry) hosts.set(core, (entry = coreHost(core)))
    return create(entry, host)
  }
  return adopt ? adopt(make, false) : make()
}

function coreHost(core: CoreState): ScrollSheetHost {
  const document = core.document,
    view = document.defaultView!,
    runtime = core.runtime
  const interactions = new Map<HTMLElement, Map<WebInteraction, () => void>>()
  const detach = (target: HTMLElement) => {
    for (const resource of [...(interactions.get(target)?.keys() ?? [])])
      resource.dispose()
  }
  const observe = watchMounts(document, interactions, detach, (entries) => {
    for (const refresh of [...entries.values()]) refresh()
  })
  core.releases.add(detach)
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
      observe(target)
      return () => {
        core.cleanups.delete(dispose)
        entries.delete(resource)
        if (!entries.size) interactions.delete(target)
        observe()
      }
    },
  }
}
