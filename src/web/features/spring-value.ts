import { createSpringValue } from '../motion-values.js'
import type { WebRuntime } from '../runtime.js'
import type { WebSpringOptions } from '../spring-value.js'
import type { WebReadableValue } from '../value.js'
import { engineValues } from '../value-host.js'
import { installValues } from '../value-system.js'

export function springValue(
  runtime: WebRuntime,
  source: WebReadableValue,
  options: WebSpringOptions = {},
) {
  runtime.assert()
  installValues(runtime)
  return createSpringValue(engineValues(runtime), source, options)
}
