import type { WebRuntime } from '../runtime.js'
import type { WebScrollSource, WebScrollValueOptions, WebScrollValue } from '../scroll.js'
import { createScrollValue } from '../scroll-links.js'
import { engineValues } from '../value-host.js'
import { installValues } from '../value-system.js'

export function scrollValue(
  runtime: WebRuntime,
  source: WebScrollSource = runtime.document,
  options?: WebScrollValueOptions,
): WebScrollValue {
  runtime.assert()
  installValues(runtime)
  return createScrollValue(engineValues(runtime), { engine: runtime }, source, options)
}
