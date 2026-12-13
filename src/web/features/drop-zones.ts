import { type WebDropZoneOptions, createDropZones } from '../drop-zones.js'
import type { WebRuntime } from '../runtime.js'
import { drag } from './drag.js'
import { interactionHost } from './hosts.js'

export function dropZones(
  runtime: WebRuntime,
  source: HTMLElement,
  options: WebDropZoneOptions,
) {
  runtime.assert()
  runtime.targets(source)
  for (const entry of options?.targets ?? []) runtime.targets(entry.target)
  return createDropZones(
    source,
    options,
    interactionHost(runtime),
    drag.bind(undefined, runtime),
    () => {
      // Drop hit testing includes the final pointer-up sample, before the next RAF.
      const surface = runtime.surfaces.get(source)
      if (surface?.state.bindings.size) surface.render(runtime.now())
    },
  )
}
