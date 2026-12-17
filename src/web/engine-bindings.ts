import type { OwnedBinding } from './interaction.js'
import {
  keyframeProperties,
  type KeyframeProperty,
  expand,
  isColor,
  isTransform,
} from './properties.js'
import type { LiveEntry, State, Surface, WebRuntime } from './runtime.js'
import { keyOf } from './types.js'
import type { WebBindings } from './value.js'

const clone = (state: State): State => ({
  bindings: new Map(state.bindings),
  entries: new Map(state.entries),
  rest: new Map(state.rest),
})

/**
 * Bind values on the engine, to base channels or to a private layer's transform
 * and opacity. Only bundles with values carry it.
 */
export function bindOnEngine(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebBindings,
  layer?: string,
): OwnedBinding & { some(): boolean } {
  runtime.assert()
  runtime.targets(target)
  if (!values || typeof values !== 'object' || !Object.keys(values).length)
    throw new TypeError('bind() requires numeric motion values.')
  runtime.unbinding ??= unbindOnEngine
  const surface = runtime.surfaceOf(target)
  const state = clone(surface.state)
  const added = new Map<string, LiveEntry>()
  for (const [name, value] of Object.entries(values)) {
    if (!keyframeProperties.includes(name as KeyframeProperty))
      throw new TypeError('Unsupported binding property.')
    const source = runtime.nodes.get(value)
    if (!source || source.disposed)
      throw new TypeError('Bindings require a live value from this runtime.')
    for (const property of expand(name as KeyframeProperty)) {
      if (name !== property && values[property]) continue
      if (name === 'borderRadius' && values[property.slice(0, -1) as KeyframeProperty])
        continue
      if (isColor(property) !== (source.kind === 'color'))
        throw new TypeError(
          'Color channels require a color mapping; numeric channels require numeric values.',
        )
      runtime.ensureRadius(state, surface, property)
      if (layer && !isTransform(property))
        throw new TypeError('Interaction layers require transform or opacity channels.')
      const key = keyOf(property, layer),
        entry = { property, source, layer }
      state.entries.delete(key)
      state.rest.delete(key)
      state.bindings.set(key, entry)
      added.set(key, entry)
    }
  }
  runtime.transaction(new Map([[surface, state]]), runtime.now())
  // Interaction consumers explicitly track changing image, row and header geometry.
  // Keep that lease active until their private contribution has been removed.
  const geometry = layer ? surface.observeGeometry() : undefined
  return {
    dispose: () => {
      try {
        unbindOnEngine(runtime, surface, added)
      } finally {
        geometry?.dispose()
      }
    },
    owns: () =>
      !surface.disposed &&
      [...added].every(([key, entry]) => surface.state.bindings.get(key) === entry),
    some: () =>
      !surface.disposed &&
      [...added].some(([key, entry]) => surface.state.bindings.get(key) === entry),
    timeline: () => !surface.disposed && surface.path === 'scroll-timeline',
  }
}

/** Measure a surface again and prepare its playback from the current state. */
export function rebuildOnEngine(runtime: WebRuntime, target: HTMLElement) {
  const surface = runtime.surfaces.get(target)
  if (!surface) return
  surface.refreshGeometry()
  runtime.transaction(new Map([[surface, clone(surface.state)]]), runtime.now())
}

function unbindOnEngine(
  runtime: WebRuntime,
  surface: Surface,
  selected: ReadonlyMap<string, LiveEntry>,
) {
  if (surface.disposed) return
  if (runtime.unavailable(surface.target)) {
    runtime.release(surface.target)
    return
  }
  const state = clone(surface.state)
  for (const [key, entry] of selected)
    if (state.bindings.get(key) === entry) {
      state.bindings.delete(key)
      if (entry.layer) state.rest.delete(key)
      else runtime.rest(state, key, entry.property, entry.source.get())
    }
  if (state.bindings.size !== surface.state.bindings.size) {
    try {
      runtime.transaction(new Map([[surface, state]]), runtime.now())
    } catch (error) {
      runtime.release(surface.target)
      throw error
    }
  }
}
