import {
  type WebDiagnosticsOptions,
  type WebDiagnostics,
  DiagnosticCollector,
  type WebDiagnosticSnapshot,
} from '../diagnostics.js'
import type { WebRuntime } from '../runtime.js'

export function diagnostics(
  runtime: WebRuntime,
  options: WebDiagnosticsOptions,
): WebDiagnostics {
  runtime.assert()
  if (runtime.diagnostic) throw new Error('This runtime already has a diagnostics owner.')
  const collector: DiagnosticCollector = new DiagnosticCollector(
    options,
    () => diagnosticSnapshot(runtime, collector),
    () => {
      if (runtime.diagnostic === collector) runtime.diagnostic = undefined
    },
  )
  runtime.diagnostic = collector
  return collector.handle()
}

export function diagnosticSnapshot(
  runtime: WebRuntime,
  collector: DiagnosticCollector,
): Omit<WebDiagnosticSnapshot, 'events'> {
  return {
    disposed: runtime.disposed,
    resources: {
      surfaces: runtime.surfaces.size,
      animations: runtime.animations.size,
      values: runtime.values.size,
      paths: runtime.paths.size,
      itemAnimations: runtime.itemAnimations.size,
      stateControllers: runtime.stateControllers.size,
      groups: runtime.groups.size,
      timers: runtime.timers.size,
      scopes: runtime.scopes.size,
      pointerFollowers: runtime.pointerFollowers.size,
      propertyResources: runtime.propertyResources.size,
      renderActivities: runtime.renderActivities.size,
      viewportEntrances: runtime.viewportEntrances.size,
      presses: runtime.presses.size,
      drags: runtime.drags.size,
      interactions: [...runtime.interactions.values()].reduce(
        (sum, entries) => sum + entries.size,
        0,
      ),
      sizes: runtime.sizes.size,
      layouts: runtime.layouts.size,
      sharedLayouts: runtime.sharedLayouts.size,
      scrollSources: runtime.scrollSources.size,
      observers: runtime.observers.size,
      geometryObservers: [...runtime.surfaces.values()].reduce(
        (sum, surface) => sum + surface.geometryObservers,
        0,
      ),
      frameTasks: runtime.scheduler.size,
      framePending: runtime.scheduler.pending,
      preferenceListeners: runtime.preferenceListeners.size,
    },
    targets: [...runtime.surfaces.values()].map((surface) => ({
      id: collector.id(surface.target),
      execution: surface.path,
      channels: [
        ...[...surface.state.entries.values()].map((entry) => ({
          property: entry.property,
          layer: entry.layer,
          kind: 'animation' as const,
          owner: collector.id(entry.owner),
          paused: entry.owner.paused,
        })),
        ...[...surface.state.bindings.values()].map((entry) => ({
          property: entry.property,
          kind: 'value' as const,
          owner: collector.id(entry.source),
        })),
        ...[...surface.state.rest].map(([key, rest]) => ({
          property: rest.property,
          layer: (JSON.parse(key) as [string, string | null])[1] ?? undefined,
          kind: 'rest' as const,
        })),
      ],
    })),
  }
}
