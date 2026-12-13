import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { dropZones as dropZonesInDropZones } from '../features/drop-zones.js'

export function dropZones(
  motion: WebMotion,
  source: HTMLElement,
  options: import('../drop-zones.js').WebDropZoneOptions,
): import('../drop-zones.js').DropZones
export function dropZones(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(dropZonesInDropZones, runtime, args))
}
