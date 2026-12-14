import type { WebRuntime } from '../runtime.js'
import type {
  WebScrollSource,
  WebScrollKeyframes,
  WebScrollOptions,
  WebScrollLink,
} from '../scroll.js'
import { createScrollLinked } from '../scroll-links.js'
import { engineValues } from '../value-host.js'
import { installValues } from '../value-system.js'

export function scrollLinked(
  runtime: WebRuntime,
  source: WebScrollSource,
  target: HTMLElement,
  frames: WebScrollKeyframes,
  options: WebScrollOptions,
): WebScrollLink {
  runtime.assert()
  installValues(runtime)
  return createScrollLinked(
    engineValues(runtime),
    { engine: runtime },
    source,
    target,
    frames,
    options,
  )
}
